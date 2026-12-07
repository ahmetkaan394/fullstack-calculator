import { afterEach, describe, expect, it, vi } from 'vitest'
import { CalculateApiError, calculate } from './client'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('calculate', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('returns a finite numeric result on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ result: 20 })))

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

    await expect(
      calculate({ operation: 'divide', operands: [1, 0] }),
    ).rejects.toMatchObject({
      name: 'CalculateApiError',
      code: 'DIVISION_BY_ZERO',
      message: 'Cannot divide by zero.',
      kind: 'api',
      status: 400,
    })
  })

  it('preserves structured backend errors even for HTTP 500', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: 'INTERNAL_ERROR',
              message: 'An unexpected error occurred.',
            },
          },
          500,
        ),
      ),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      kind: 'api',
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      status: 500,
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
      status: 0,
    })
  })

  it('maps empty gateway responses as service unavailability', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 502 })),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      kind: 'network',
      message: 'Unable to reach the calculator service.',
      status: 502,
    })
  })

  it('maps non-JSON gateway responses as service unavailability', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<html>Bad Gateway</html>', {
          status: 503,
          headers: { 'Content-Type': 'text/html' },
        }),
      ),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      kind: 'network',
      code: 'NETWORK_ERROR',
      status: 503,
    })
  })

  it('maps unstructured gateway JSON as service unavailability', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ message: 'upstream unavailable' }, 504),
      ),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      kind: 'network',
      status: 504,
    })
  })

  it('does not treat unstructured HTTP 500 as a connectivity failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ oops: true }, 500)),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      kind: 'invalid_response',
      code: 'INVALID_RESPONSE',
      message: 'Unexpected response from server.',
      status: 500,
    })
  })

  it('rejects empty response bodies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 200 })),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      kind: 'invalid_response',
      message: 'Unexpected response from server.',
      status: 200,
    })
  })

  it('rejects whitespace-only response bodies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('   \n', { status: 200 })),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      kind: 'invalid_response',
      status: 200,
    })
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

  it('rejects incomplete structured error bodies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ error: { code: '', message: 'Missing code' } }, 400),
      ),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({
      kind: 'invalid_response',
      status: 400,
    })
  })

  it('rejects missing results', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})))

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({ kind: 'invalid_response' })
  })

  it('rejects non-numeric results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ result: '20' })),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({ kind: 'invalid_response' })
  })

  it('rejects non-finite results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ result: Number.POSITIVE_INFINITY }),
      ),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toMatchObject({ kind: 'invalid_response' })
  })

  it('rejects NaN results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ result: Number.NaN })),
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

  it('is an instance of CalculateApiError for invalid responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 200 })),
    )

    await expect(
      calculate({ operation: 'add', operands: [1, 2] }),
    ).rejects.toBeInstanceOf(CalculateApiError)
  })
})
