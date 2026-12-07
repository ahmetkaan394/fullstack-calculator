import { afterEach, describe, expect, it, vi } from 'vitest'
import { CalculateApiError, calculate } from './client'

describe('calculate', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('returns a finite numeric result on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ result: 20 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    await expect(
      calculate({ operation: 'add', operands: [12, 8] }),
    ).resolves.toEqual({ result: 20 })

    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/calculate',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ operation: 'add', operands: [12, 8] }),
      }),
    )
  })

  it('throws a structured API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'DIVISION_BY_ZERO',
              message: 'Cannot divide by zero.',
            },
          }),
          { status: 400 },
        ),
      ),
    )

    await expect(
      calculate({ operation: 'divide', operands: [1, 0] }),
    ).rejects.toMatchObject({
      name: 'CalculateApiError',
      code: 'DIVISION_BY_ZERO',
      message: 'Cannot divide by zero.',
      kind: 'api',
    })
  })

  it('maps network failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      kind: 'network',
      message: 'Unable to reach the calculator service.',
    })
  })

  it('rejects empty response bodies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 200 })),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toBeInstanceOf(CalculateApiError)
  })

  it('rejects malformed JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{bad', { status: 200 })),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({ kind: 'invalid_response' })
  })

  it('rejects non-finite results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ result: Number.POSITIVE_INFINITY }), {
          status: 200,
        }),
      ),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({ kind: 'invalid_response' })
  })

  it('propagates abort errors', async () => {
    const controller = new AbortController()

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          const signal = init?.signal
          if (!signal) {
            reject(new Error('Missing abort signal'))
            return
          }

          if (signal.aborted) {
            reject(new DOMException('Aborted', 'AbortError'))
            return
          }

          signal.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        })
      }),
    )

    const pending = calculate(
      { operation: 'add', operands: [1, 2] },
      controller.signal,
    )
    controller.abort()

    await expect(pending).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof DOMException && error.name === 'AbortError',
    )
  })
})
