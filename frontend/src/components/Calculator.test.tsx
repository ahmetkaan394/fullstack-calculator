import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Calculator } from './Calculator'

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function getDisplay(): HTMLElement {
  return screen.getByTestId('display')
}

function getStatus(): HTMLElement {
  return screen.getByTestId('status')
}

function getExpression(): HTMLElement {
  return screen.getByTestId('expression')
}

function press(label: string | RegExp) {
  // Synchronous clicks keep multi-press loops well under Vitest's timeout on
  // slower CI runners. userEvent.click's async pointer timeline can time out
  // mid-loop and leave orphaned clicks that pollute later tests.
  fireEvent.click(screen.getByRole('button', { name: label }))
}

async function waitForFetchSettled(
  fetchMock: ReturnType<typeof vi.fn>,
  times: number,
) {
  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledTimes(times)
  })
  // Fetch may still be in-flight when the call is first observed; wait until
  // loading clears before issuing more keypad presses.
  await waitFor(() => {
    expect(getStatus()).not.toHaveTextContent('Calculating…')
  })
}

describe('Calculator', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('renders the display and keypad', () => {
    render(<Calculator />)

    expect(getDisplay()).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Square root' }),
    ).toBeInTheDocument()
  })

  it('exposes accessible labels and live status regions', () => {
    render(<Calculator />)

    expect(screen.getByRole('region', { name: 'Calculator' })).toBeInTheDocument()
    expect(screen.getByLabelText('Current value')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(document.querySelector('[aria-live="polite"]')).not.toBeNull()
  })

  it('accepts numeric and decimal input', async () => {
    render(<Calculator />)

    await press('1')
    await press('2')
    await press('Decimal point')
    await press('5')

    expect(getDisplay()).toHaveTextContent('12.5')
  })

  it('replaces leading zeros and supports temporary negative zero', async () => {
    render(<Calculator />)

    await press('0')
    await press('0')
    await press('7')
    expect(getDisplay()).toHaveTextContent('7')

    await press('Clear all')
    await press('Toggle sign')
    expect(getDisplay()).toHaveTextContent('-0')
    await press('5')
    expect(getDisplay()).toHaveTextContent('-5')
  })

  it('ignores a second decimal point and starts 0. after a result', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: 3 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('1')
    await press('Decimal point')
    await press('Decimal point')
    await press('5')
    expect(getDisplay()).toHaveTextContent('1.5')

    await press('Add')
    await press('1')
    await press('Decimal point')
    await press('5')
    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('3')
    })

    await press('Decimal point')
    expect(getDisplay()).toHaveTextContent('0.')
  })

  it('enforces the input length limit for digits and decimals', () => {
    render(<Calculator />)

    const digitOne = screen.getByRole('button', { name: '1' })
    for (let i = 0; i < 20; i += 1) {
      fireEvent.click(digitOne)
    }

    expect(getDisplay().textContent).toHaveLength(16)

    press('Clear all')
    for (let i = 0; i < 16; i += 1) {
      fireEvent.click(digitOne)
    }
    press('Decimal point')
    expect(getDisplay().textContent).toBe('1111111111111111')
  })

  it('toggles sign while entering, awaiting, and after results', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ result: 0.1 + 0.2 }))
      .mockResolvedValueOnce(jsonResponse({ result: -0.6 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('1')
    await press('2')
    await press('Toggle sign')
    expect(getDisplay()).toHaveTextContent('-12')
    await press('Toggle sign')
    expect(getDisplay()).toHaveTextContent('12')

    await press('Add')
    await press('Toggle sign')
    expect(getDisplay()).toHaveTextContent('-0')
    await press('3')
    expect(getDisplay()).toHaveTextContent('-3')

    await press('Clear all')
    await press('0')
    await press('Decimal point')
    await press('1')
    await press('Add')
    await press('0')
    await press('Decimal point')
    await press('2')
    await press('Equals')

    await waitForFetchSettled(fetchMock, 1)

    await press('Toggle sign')
    await press('Add')
    await press('0')
    await press('Decimal point')
    await press('3')
    await press('Equals')

    await waitForFetchSettled(fetchMock, 2)

    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [-(0.1 + 0.2), 0.3],
    })
  })

  it('supports negative operands in binary calculations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: -1 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('Toggle sign')
    await press('5')
    await press('Add')
    await press('4')
    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('-1')
    })

    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [-5, 4],
    })
  })

  it('edits with backspace and resets from error state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: 'DIVISION_BY_ZERO',
              message: 'Cannot divide by zero.',
            },
          },
          400,
        ),
      ),
    )

    render(<Calculator />)

    await press('1')
    await press('2')
    await press('3')
    await press('Backspace')
    expect(getDisplay()).toHaveTextContent('12')

    await press('Backspace')
    await press('Backspace')
    expect(getDisplay()).toHaveTextContent('0')

    await press('Toggle sign')
    await press('Backspace')
    expect(getDisplay()).toHaveTextContent('0')

    await press('9')
    await press('Add')
    await press('Backspace')
    expect(getDisplay()).toHaveTextContent('9')
    expect(getExpression()).toHaveTextContent('9 +')

    await press('Clear all')
    await press('5')
    await press('Divide')
    await press('0')
    await press('Equals')

    await waitFor(() => {
      expect(getStatus()).toHaveTextContent('Cannot divide by zero.')
    })

    await press('Backspace')
    expect(getDisplay()).toHaveTextContent('0')
    expect(getStatus()).toHaveTextContent('')
  })

  it('performs a successful calculation with the correct payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: 20 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('1')
    await press('2')
    await press('Add')
    await press('8')
    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('20')
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/calculate')
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [12, 8],
    })
  })

  it('sends correct payloads for subtract, multiply, power and percentage', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ result: 3 }))
      .mockResolvedValueOnce(jsonResponse({ result: 12 }))
      .mockResolvedValueOnce(jsonResponse({ result: 8 }))
      .mockResolvedValueOnce(jsonResponse({ result: 0.25 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('5')
    await press('Subtract')
    await press('2')
    await press('Equals')
    await waitFor(() => expect(getDisplay()).toHaveTextContent('3'))

    await press('Clear all')
    await press('3')
    await press('Multiply')
    await press('4')
    await press('Equals')
    await waitFor(() => expect(getDisplay()).toHaveTextContent('12'))

    await press('Clear all')
    await press('2')
    await press('Exponentiation')
    await press('3')
    await press('Equals')
    await waitFor(() => expect(getDisplay()).toHaveTextContent('8'))

    await press('Clear all')
    await press('2')
    await press('5')
    await press('Percentage')
    await waitFor(() => expect(getDisplay()).toHaveTextContent('0.25'))

    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      operation: 'subtract',
      operands: [5, 2],
    })
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      operation: 'multiply',
      operands: [3, 4],
    })
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body))).toEqual({
      operation: 'power',
      operands: [2, 3],
    })
    expect(JSON.parse(String(fetchMock.mock.calls[3]?.[1]?.body))).toEqual({
      operation: 'percentage',
      operands: [25],
    })
  })

  it('displays structured backend errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: 'DIVISION_BY_ZERO',
              message: 'Cannot divide by zero.',
            },
          },
          400,
        ),
      ),
    )

    render(<Calculator />)

    await press('5')
    await press('Divide')
    await press('0')
    await press('Equals')

    await waitFor(() => {
      expect(getStatus()).toHaveTextContent('Cannot divide by zero.')
    })
  })

  it('clears and recovers after an error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: 'DIVISION_BY_ZERO',
              message: 'Cannot divide by zero.',
            },
          },
          400,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ result: 10 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('5')
    await press('Divide')
    await press('0')
    await press('Equals')

    await waitFor(() => {
      expect(getStatus()).toHaveTextContent('Cannot divide by zero.')
    })

    await press('7')
    expect(getDisplay()).toHaveTextContent('7')
    expect(getStatus()).toHaveTextContent('')

    await press('Add')
    await press('3')
    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('10')
    })
  })

  it('ignores operations while in an error state and recovers with clear or decimal', async () => {
    const divideByZeroBody = {
      error: {
        code: 'DIVISION_BY_ZERO',
        message: 'Cannot divide by zero.',
      },
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(divideByZeroBody, 400))
      .mockResolvedValueOnce(jsonResponse(divideByZeroBody, 400))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('5')
    await press('Divide')
    await press('0')
    await press('Equals')

    await waitFor(() => {
      expect(getStatus()).toHaveTextContent('Cannot divide by zero.')
    })

    await press('Add')
    await press('Equals')
    await press('Toggle sign')
    expect(getStatus()).toHaveTextContent('Cannot divide by zero.')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await press('Clear all')
    expect(getDisplay()).toHaveTextContent('0')
    expect(getStatus()).toHaveTextContent('')

    await press('5')
    await press('Divide')
    await press('0')
    await press('Equals')
    await waitFor(() => {
      expect(getStatus()).toHaveTextContent('Cannot divide by zero.')
    })

    await press('Decimal point')
    expect(getDisplay()).toHaveTextContent('0.')
    expect(getStatus()).toHaveTextContent('')
  })

  it('chains sequential calculations with separate API requests', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ result: 5 }))
      .mockResolvedValueOnce(jsonResponse({ result: 9 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('3')
    await press('Add')

    await waitForFetchSettled(fetchMock, 1)

    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [2, 3],
    })

    await press('4')
    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('9')
    })

    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [5, 4],
    })
  })

  it('continues from a result with an operator and starts fresh with a digit', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ result: 7 }))
      .mockResolvedValueOnce(jsonResponse({ result: 10 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('3')
    await press('Add')
    await press('4')
    await press('Equals')
    await waitFor(() => expect(getDisplay()).toHaveTextContent('7'))

    await press('Add')
    expect(getExpression()).toHaveTextContent('7 +')
    await press('3')
    await press('Equals')
    await waitFor(() => expect(getDisplay()).toHaveTextContent('10'))
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [7, 3],
    })

    await press('9')
    expect(getDisplay()).toHaveTextContent('9')
    expect(getExpression().textContent?.trim()).toBe('')
  })

  it('ignores incomplete equals and equals after a bare result', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: 5 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('Equals')
    expect(fetchMock).not.toHaveBeenCalled()

    await press('5')
    await press('Add')
    await press('Equals')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(getExpression()).toHaveTextContent('5 +')

    await press('0')
    await press('Equals')
    await waitFor(() => expect(getDisplay()).toHaveTextContent('5'))

    await press('Equals')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('replaces a pending operator without calling the API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('Subtract')

    expect(getExpression()).toHaveTextContent('2 −')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('preserves raw numeric precision for subsequent calculations', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ result: 0.1 + 0.2 }))
      .mockResolvedValueOnce(jsonResponse({ result: 0.6 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('0')
    await press('Decimal point')
    await press('1')
    await press('Add')
    await press('0')
    await press('Decimal point')
    await press('2')
    await press('Equals')

    await waitForFetchSettled(fetchMock, 1)

    await press('Add')
    await press('0')
    await press('Decimal point')
    await press('3')
    await press('Equals')

    await waitForFetchSettled(fetchMock, 2)

    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [0.1 + 0.2, 0.3],
    })
  })

  it('applies unary operations to a pending second operand', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ result: 2 }))
      .mockResolvedValueOnce(jsonResponse({ result: 11 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('9')
    await press('Add')
    await press('4')
    await press('Square root')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('2')
    })

    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      operation: 'sqrt',
      operands: [4],
    })

    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('11')
    })

    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [9, 2],
    })
  })

  it('applies percentage to a pending second operand without dropping the binary op', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ result: 0.5 }))
      .mockResolvedValueOnce(jsonResponse({ result: 10.5 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('1')
    await press('0')
    await press('Add')
    await press('5')
    await press('0')
    await press('Percentage')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('0.5')
    })

    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      operation: 'percentage',
      operands: [50],
    })
    expect(getExpression()).toHaveTextContent('10 +')

    await press('Equals')
    await waitFor(() => expect(getDisplay()).toHaveTextContent('10.5'))
  })

  it('ignores unary operations while awaiting a second operand', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: 13 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('9')
    await press('Add')
    await press('Square root')
    await press('4')
    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('13')
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      operation: 'add',
      operands: [9, 4],
    })
  })

  it('clears during an in-flight request and ignores the late response', async () => {
    const pending = deferred<Response>()
    const fetchMock = vi.fn().mockReturnValue(pending.promise)
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('2')
    await press('Equals')

    await waitFor(() => {
      expect(getStatus()).toHaveTextContent('Calculating…')
    })

    await press('Clear all')
    expect(getDisplay()).toHaveTextContent('0')
    expect(getStatus()).toHaveTextContent('')

    await act(async () => {
      pending.resolve(jsonResponse({ result: 4 }))
      await pending.promise
    })

    expect(getDisplay()).toHaveTextContent('0')
    expect(getStatus()).toHaveTextContent('')
  })

  it('ignores a late error after clear', async () => {
    const pending = deferred<Response>()
    const fetchMock = vi.fn().mockReturnValue(pending.promise)
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('2')
    await press('Equals')
    await waitFor(() => expect(getStatus()).toHaveTextContent('Calculating…'))

    await press('Clear all')

    await act(async () => {
      pending.resolve(
        jsonResponse(
          {
            error: {
              code: 'DIVISION_BY_ZERO',
              message: 'Cannot divide by zero.',
            },
          },
          400,
        ),
      )
      await pending.promise
    })

    expect(getDisplay()).toHaveTextContent('0')
    expect(getStatus()).toHaveTextContent('')
  })

  it('does not let an outdated request affect a newer pending request', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('2')
    await press('Equals')
    await waitFor(() => expect(getStatus()).toHaveTextContent('Calculating…'))
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeEnabled()

    await press('Clear all')
    await press('9')
    await press('Add')
    await press('1')
    await press('Equals')
    await waitFor(() => expect(getStatus()).toHaveTextContent('Calculating…'))
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await act(async () => {
      first.resolve(jsonResponse({ result: 4 }))
      await first.promise
    })

    expect(getStatus()).toHaveTextContent('Calculating…')
    expect(getDisplay()).toHaveTextContent('1')

    await act(async () => {
      second.resolve(jsonResponse({ result: 10 }))
      await second.promise
    })

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('10')
    })
    expect(getStatus()).toHaveTextContent('')
  })

  it('does not let an outdated error clear a newer loading state', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('8')
    await press('Divide')
    await press('0')
    await press('Equals')
    await waitFor(() => expect(getStatus()).toHaveTextContent('Calculating…'))

    await press('Clear all')
    await press('3')
    await press('Add')
    await press('4')
    await press('Equals')
    await waitFor(() => expect(getStatus()).toHaveTextContent('Calculating…'))

    await act(async () => {
      first.resolve(
        jsonResponse(
          {
            error: {
              code: 'DIVISION_BY_ZERO',
              message: 'Cannot divide by zero.',
            },
          },
          400,
        ),
      )
      await first.promise
    })

    expect(getStatus()).toHaveTextContent('Calculating…')

    await act(async () => {
      second.resolve(jsonResponse({ result: 7 }))
      await second.promise
    })

    await waitFor(() => expect(getDisplay()).toHaveTextContent('7'))
    expect(getStatus()).toHaveTextContent('')
  })

  it('prevents duplicate in-flight requests', async () => {
    const pending = deferred<Response>()
    const fetchMock = vi.fn().mockReturnValue(pending.promise)
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('2')
    await press('Equals')
    await press('Equals')
    await press('Equals')

    expect(fetchMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      pending.resolve(jsonResponse({ result: 4 }))
      await pending.promise
    })

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('4')
    })
  })

  it('times out slow requests with a clear error message', async () => {
    vi.useFakeTimers()

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal
          if (!signal) {
            reject(new Error('Missing abort signal'))
            return
          }

          signal.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        })
      }),
    )

    render(<Calculator />)

    fireEvent.click(screen.getByRole('button', { name: '2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Equals' }))

    expect(getStatus()).toHaveTextContent('Calculating…')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000)
    })

    expect(getStatus()).toHaveTextContent(
      'The request timed out. Please try again.',
    )
  })

  it('cancels in-flight requests on unmount', async () => {
    const pending = deferred<Response>()
    const fetchMock = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) => {
        const signal = init?.signal
        if (signal) {
          signal.addEventListener('abort', () => {
            pending.reject(new DOMException('Aborted', 'AbortError'))
          })
        }
        return pending.promise
      },
    )
    vi.stubGlobal('fetch', fetchMock)

    const { unmount } = render(<Calculator />)

    await press('2')
    await press('Add')
    await press('2')
    await press('Equals')
    await waitFor(() => expect(getStatus()).toHaveTextContent('Calculating…'))

    unmount()

    await act(async () => {
      await Promise.resolve()
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
  })

  it('recovers from network failures', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse({ result: 5 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('2')
    await press('Equals')

    await waitFor(() => {
      expect(getStatus()).toHaveTextContent(
        'Unable to reach the calculator service.',
      )
    })

    await press('Clear all')
    await press('2')
    await press('Add')
    await press('3')
    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('5')
    })
  })

  it('maps gateway failures to a service unavailability message and recovers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 502 }))
      .mockResolvedValueOnce(jsonResponse({ result: 5 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('2')
    await press('Equals')

    await waitFor(() => {
      expect(getStatus()).toHaveTextContent(
        'Unable to reach the calculator service.',
      )
    })

    await press('Clear all')
    await press('2')
    await press('Add')
    await press('3')
    await press('Equals')

    await waitFor(() => {
      expect(getDisplay()).toHaveTextContent('5')
    })
  })

  it('supports keyboard input mappings and ignores modifier shortcuts', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: 12 }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    render(<Calculator />)

    await user.keyboard('34')
    expect(getDisplay()).toHaveTextContent('34')

    await user.keyboard('{Control>}a{/Control}')
    expect(getDisplay()).toHaveTextContent('34')

    await user.keyboard('{Meta>}c{/Meta}')
    expect(getDisplay()).toHaveTextContent('34')

    fireEvent.keyDown(window, { key: '+', altKey: true })
    expect(getExpression().textContent?.trim()).toBe('')

    await user.keyboard('{Backspace}')
    expect(getDisplay()).toHaveTextContent('3')

    fireEvent.keyDown(window, { key: '+', shiftKey: true })
    expect(getExpression()).toHaveTextContent('3 +')
    await user.keyboard('{Escape}')

    await user.keyboard('3')
    fireEvent.keyDown(window, { key: '*', shiftKey: true })
    expect(getExpression()).toHaveTextContent('3 ×')
    await user.keyboard('4')
    await user.keyboard('{Enter}')

    await waitFor(() => expect(getDisplay()).toHaveTextContent('12'))
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      operation: 'multiply',
      operands: [3, 4],
    })

    await user.keyboard('{Escape}')
    expect(getDisplay()).toHaveTextContent('0')
  })

  it('activates focused buttons with Space and uses Enter for equals', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: 5 }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    render(<Calculator />)

    screen.getByRole('button', { name: '2' }).focus()
    await user.keyboard(' ')
    expect(getDisplay()).toHaveTextContent('2')

    screen.getByRole('button', { name: 'Add' }).focus()
    await user.keyboard(' ')
    expect(getExpression()).toHaveTextContent('2 +')

    await user.keyboard('3')
    await user.keyboard('{Enter}')

    await waitFor(() => expect(getDisplay()).toHaveTextContent('5'))
  })

  it('ignores keyboard input targeted at editable elements', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <input aria-label="Scratch pad" />
        <Calculator />
      </div>,
    )

    const input = screen.getByLabelText('Scratch pad')
    await user.click(input)
    await user.keyboard('7+1')

    expect(input).toHaveValue('7+1')
    expect(getDisplay()).toHaveTextContent('0')
  })

  it('removes the keyboard listener on unmount', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Calculator />)

    await user.keyboard('5')
    expect(getDisplay()).toHaveTextContent('5')

    unmount()
    await user.keyboard('7')
    expect(screen.queryByTestId('display')).toBeNull()
  })
})
