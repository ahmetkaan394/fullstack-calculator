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

function isGatewayFailureStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504
}

function serviceUnavailableError(status: number): CalculateApiError {
  return new CalculateApiError('Unable to reach the calculator service.', {
    code: 'NETWORK_ERROR',
    status,
    kind: 'network',
  })
}

function unexpectedResponseError(status: number): CalculateApiError {
  return new CalculateApiError('Unexpected response from server.', {
    code: 'INVALID_RESPONSE',
    status,
    kind: 'invalid_response',
  })
}

function parseJson(text: string, status: number): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    if (isGatewayFailureStatus(status)) {
      throw serviceUnavailableError(status)
    }

    throw unexpectedResponseError(0)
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
    throw unexpectedResponseError(0)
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

    throw serviceUnavailableError(0)
  }

  const text = await response.text()

  if (text.trim() === '') {
    if (isGatewayFailureStatus(response.status)) {
      throw serviceUnavailableError(response.status)
    }

    throw unexpectedResponseError(response.status)
  }

  const payload = parseJson(text, response.status)

  if (!response.ok) {
    const structured = extractStructuredError(payload, response.status)
    if (structured) {
      throw structured
    }

    if (isGatewayFailureStatus(response.status)) {
      throw serviceUnavailableError(response.status)
    }

    throw unexpectedResponseError(response.status)
  }

  return extractSuccess(payload)
}
