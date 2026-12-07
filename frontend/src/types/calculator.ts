export type Operation =
  | 'add'
  | 'subtract'
  | 'multiply'
  | 'divide'
  | 'power'
  | 'sqrt'
  | 'percentage'

export type BinaryOperation =
  | 'add'
  | 'subtract'
  | 'multiply'
  | 'divide'
  | 'power'

export type UnaryOperation = 'sqrt' | 'percentage'

export type CalculateRequest = {
  operation: Operation
  operands: number[]
}

export type CalculateSuccess = {
  result: number
}

export type ApiErrorBody = {
  code: string
  message: string
}

export type CalculateErrorResponse = {
  error: ApiErrorBody
}

export type CalculatorMode = 'entering' | 'awaitingOperand' | 'result'

export type CalculatorStatus = 'idle' | 'loading' | 'error'
