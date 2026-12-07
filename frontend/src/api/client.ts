import type {
  ApiErrorBody,
  CalculateRequest,
  CalculateSuccess,
} from '../types/calculator'

export class CalculateApiError extends Error {
  readonly code: string
  readonly status: number
  readonly kind: 'api' | 'network' | 'invalid_response' | 'timeout'

  constructor(
    message: string,
    options: {
      code: string
      status: number
      kind: 'api' | 'network' | 'invalid_response' | 'timeout'
    },
  ) {
    super(message)
    this.name = 'CalculateApiError'
    this.code = options.code
    this.status = options.status
    this.kind = options.kind
  }
}

const CALCULATE_URL = '/api/v1/calculate'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    isRecord(value) &&
    typeof value.code === 'string' &&
    value.code.length > 0 &&
    typeof value.message === 'string' &&
    value.message.length > 0
  )
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new CalculateApiError('Unexpected response from server.', {
      code: 'INVALID_RESPONSE',
      status: 0,
      kind: 'invalid_response',
    })
  }
}

function extractStructuredError(
  payload: unknown,
  status: number,
): CalculateApiError | null {
  if (!isRecord(payload) || !isApiErrorBody(payload.error)) {
    return null
  }

  return new CalculateApiError(payload.error.message, {
    code: payload.error.code,
    status,
    kind: 'api',
  })
}

function extractSuccess(payload: unknown): CalculateSuccess {
  if (
    !isRecord(payload) ||
    typeof payload.result !== 'number' ||
    !Number.isFinite(payload.result)
  ) {
    throw new CalculateApiError('Unexpected response from server.', {
      code: 'INVALID_RESPONSE',
      status: 0,
      kind: 'invalid_response',
    })
  }

  return { result: payload.result }
}

export async function calculate(
  request: CalculateRequest,
  signal?: AbortSignal,
): Promise<CalculateSuccess> {
  let response: Response

  try {
    response = await fetch(CALCULATE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }

    throw new CalculateApiError('Unable to reach the calculator service.', {
      code: 'NETWORK_ERROR',
      status: 0,
      kind: 'network',
    })
  }

  const text = await response.text()

  if (text.trim() === '') {
    throw new CalculateApiError('Unexpected response from server.', {
      code: 'INVALID_RESPONSE',
      status: response.status,
      kind: 'invalid_response',
    })
  }

  const payload = parseJson(text)

  if (!response.ok) {
    const structured = extractStructuredError(payload, response.status)
    if (structured) {
      throw structured
    }

    throw new CalculateApiError('Unexpected response from server.', {
      code: 'INVALID_RESPONSE',
      status: response.status,
      kind: 'invalid_response',
    })
  }

  return extractSuccess(payload)
}
