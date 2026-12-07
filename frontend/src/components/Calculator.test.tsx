import { act, render, screen, waitFor } from '@testing-library/react'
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

async function press(label: string | RegExp) {
  await userEvent.click(screen.getByRole('button', { name: label }))
}

describe('Calculator', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('renders the display and keypad', () => {
    render(<Calculator />)

    expect(getDisplay()).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Square root' }),
    ).toBeInTheDocument()
  })

  it('accepts numeric and decimal input', async () => {
    render(<Calculator />)

    await press('1')
    await press('2')
    await press('Decimal point')
    await press('5')

    expect(getDisplay()).toHaveTextContent('12.5')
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

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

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

  it('replaces a pending operator without calling the API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    render(<Calculator />)

    await press('2')
    await press('Add')
    await press('Subtract')

    expect(screen.getByTestId('expression')).toHaveTextContent('2 −')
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

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    await press('Add')
    await press('0')
    await press('Decimal point')
    await press('3')
    await press('Equals')

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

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
})
