import { useCallback, useEffect, useReducer, useRef } from 'react'
import { CalculateApiError, calculate } from '../api/client'
import type {
  BinaryOperation,
  CalculatorMode,
  CalculatorStatus,
  UnaryOperation,
} from '../types/calculator'
import {
  binaryOperationSymbol,
  formatDisplay,
} from '../utils/formatDisplay'

const MAX_INPUT_LENGTH = 16
const REQUEST_TIMEOUT_MS = 10_000

type CalculatorState = {
  display: string
  expression: string
  mode: CalculatorMode
  status: CalculatorStatus
  storedOperand: number | null
  pendingOperation: BinaryOperation | null
  currentValue: number | null
  errorMessage: string | null
  errorCode: string | null
}

type ClearAction = { type: 'clear' }
type SetLoadingAction = { type: 'set_loading' }
type SetErrorAction = {
  type: 'set_error'
  errorMessage: string
  errorCode: string
}
type ApplyResultAction = {
  type: 'apply_result'
  result: number
  expression: string
  mode: CalculatorMode
  storedOperand: number | null
  pendingOperation: BinaryOperation | null
}
type DigitAction = { type: 'digit'; digit: string }
type DecimalAction = { type: 'decimal' }
type ToggleSignAction = { type: 'toggle_sign' }
type BackspaceAction = { type: 'backspace' }
type SetPendingOperationAction = {
  type: 'set_pending_operation'
  operation: BinaryOperation
  storedOperand: number
  expression: string
}
type ReplacePendingOperationAction = {
  type: 'replace_pending_operation'
  operation: BinaryOperation
  expression: string
}

type Action =
  | ClearAction
  | SetLoadingAction
  | SetErrorAction
  | ApplyResultAction
  | DigitAction
  | DecimalAction
  | ToggleSignAction
  | BackspaceAction
  | SetPendingOperationAction
  | ReplacePendingOperationAction

export type CalculatorActions = {
  inputDigit: (digit: string) => void
  inputDecimal: () => void
  toggleSign: () => void
  backspace: () => void
  clear: () => void
  selectBinaryOperation: (operation: BinaryOperation) => void
  selectUnaryOperation: (operation: UnaryOperation) => void
  equals: () => void
}

const initialState: CalculatorState = {
  display: '0',
  expression: '',
  mode: 'entering',
  status: 'idle',
  storedOperand: null,
  pendingOperation: null,
  currentValue: null,
  errorMessage: null,
  errorCode: null,
}

function isCompleteNumber(value: string): boolean {
  if (value === '' || value === '-' || value === '.' || value === '-.') {
    return false
  }

  return /^-?(?:\d+\.?\d*|\.\d+)$/u.test(value)
}

function parseInputNumber(value: string): number | null {
  if (!isCompleteNumber(value)) {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function resolveCurrentOperand(state: CalculatorState): number | null {
  if (state.currentValue !== null) {
    return state.currentValue
  }

  return parseInputNumber(state.display)
}

function startFreshEntry(digitOrDecimal: 'digit' | 'decimal', digit?: string): {
  display: string
  mode: CalculatorMode
  currentValue: null
  status: 'idle'
  errorMessage: null
  errorCode: null
  expression: string
  storedOperand: null
  pendingOperation: null
} {
  return {
    display: digitOrDecimal === 'decimal' ? '0.' : (digit ?? '0'),
    mode: 'entering',
    currentValue: null,
    status: 'idle',
    errorMessage: null,
    errorCode: null,
    expression: '',
    storedOperand: null,
    pendingOperation: null,
  }
}

function appendDigit(display: string, digit: string): string {
  if (display === '0') {
    return digit
  }

  if (display === '-0') {
    return `-${digit}`
  }

  if (display.length >= MAX_INPUT_LENGTH) {
    return display
  }

  return `${display}${digit}`
}

function toggleDisplaySign(display: string): string {
  if (display.startsWith('-')) {
    return display.slice(1) || '0'
  }

  if (display === '0' || display === '0.') {
    return display === '0.' ? '-0.' : '-0'
  }

  return `-${display}`
}

function reducer(state: CalculatorState, action: Action): CalculatorState {
  switch (action.type) {
    case 'clear':
      return { ...initialState }

    case 'set_loading':
      return {
        ...state,
        status: 'loading',
        errorMessage: null,
        errorCode: null,
      }

    case 'set_error':
      return {
        ...state,
        status: 'error',
        errorMessage: action.errorMessage,
        errorCode: action.errorCode,
        expression: '',
        storedOperand: null,
        pendingOperation: null,
        currentValue: null,
        mode: 'entering',
        display: state.display,
      }

    case 'apply_result':
      return {
        ...state,
        status: 'idle',
        errorMessage: null,
        errorCode: null,
        display: formatDisplay(action.result),
        expression: action.expression,
        mode: action.mode,
        storedOperand: action.storedOperand,
        pendingOperation: action.pendingOperation,
        currentValue: action.result,
      }

    case 'digit': {
      if (state.status === 'loading') {
        return state
      }

      if (state.status === 'error') {
        return {
          ...initialState,
          ...startFreshEntry('digit', action.digit),
        }
      }

      if (state.mode === 'awaitingOperand' || state.mode === 'result') {
        return {
          ...state,
          display: action.digit,
          mode: 'entering',
          currentValue: null,
          expression:
            state.mode === 'result' && state.pendingOperation === null
              ? ''
              : state.expression,
          storedOperand:
            state.mode === 'result' && state.pendingOperation === null
              ? null
              : state.storedOperand,
          pendingOperation:
            state.mode === 'result' && state.pendingOperation === null
              ? null
              : state.pendingOperation,
        }
      }

      return {
        ...state,
        display: appendDigit(state.display, action.digit),
        currentValue: null,
      }
    }

    case 'decimal': {
      if (state.status === 'loading') {
        return state
      }

      if (state.status === 'error') {
        return {
          ...initialState,
          ...startFreshEntry('decimal'),
        }
      }

      if (state.mode === 'awaitingOperand' || state.mode === 'result') {
        return {
          ...state,
          display: '0.',
          mode: 'entering',
          currentValue: null,
          expression:
            state.mode === 'result' && state.pendingOperation === null
              ? ''
              : state.expression,
          storedOperand:
            state.mode === 'result' && state.pendingOperation === null
              ? null
              : state.storedOperand,
          pendingOperation:
            state.mode === 'result' && state.pendingOperation === null
              ? null
              : state.pendingOperation,
        }
      }

      if (state.display.includes('.')) {
        return state
      }

      if (state.display.length >= MAX_INPUT_LENGTH) {
        return state
      }

      return {
        ...state,
        display: `${state.display}.`,
        currentValue: null,
      }
    }

    case 'toggle_sign': {
      if (state.status === 'loading' || state.status === 'error') {
        return state
      }

      if (state.mode === 'awaitingOperand') {
        return {
          ...state,
          display: '-0',
          mode: 'entering',
          currentValue: null,
        }
      }

      if (state.currentValue !== null && state.mode === 'result') {
        const nextValue = -state.currentValue
        return {
          ...state,
          currentValue: nextValue,
          display: formatDisplay(nextValue),
        }
      }

      if (state.mode !== 'entering') {
        return state
      }

      return {
        ...state,
        display: toggleDisplaySign(state.display),
        currentValue: null,
      }
    }

    case 'backspace': {
      if (state.status === 'loading') {
        return state
      }

      if (state.status === 'error') {
        return { ...initialState }
      }

      if (state.mode === 'awaitingOperand' || state.mode === 'result') {
        return state
      }

      const next = state.display.slice(0, -1)
      if (next === '' || next === '-') {
        return {
          ...state,
          display: '0',
          currentValue: null,
        }
      }

      return {
        ...state,
        display: next,
        currentValue: null,
      }
    }

    case 'set_pending_operation':
      return {
        ...state,
        status: 'idle',
        errorMessage: null,
        errorCode: null,
        storedOperand: action.storedOperand,
        pendingOperation: action.operation,
        expression: action.expression,
        mode: 'awaitingOperand',
        display: formatDisplay(action.storedOperand),
        currentValue: action.storedOperand,
      }

    case 'replace_pending_operation':
      return {
        ...state,
        pendingOperation: action.operation,
        expression: action.expression,
        mode: 'awaitingOperand',
      }

    default:
      return state
  }
}

function toUserError(error: unknown): { message: string; code: string } {
  if (error instanceof CalculateApiError) {
    return { message: error.message, code: error.code }
  }

  return {
    message: 'Unexpected response from server.',
    code: 'INVALID_RESPONSE',
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function useCalculator(): CalculatorState & CalculatorActions {
  const [state, dispatch] = useReducer(reducer, initialState)
  const stateRef = useRef(state)
  const requestIdRef = useRef(0)
  const loadingRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortReasonRef = useRef<'clear' | 'unmount' | 'timeout' | 'replace' | null>(
    null,
  )

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const clearTimeoutHandle = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  const cancelActiveRequest = useCallback(
    (reason: 'clear' | 'unmount' | 'timeout' | 'replace') => {
      clearTimeoutHandle()
      if (abortRef.current) {
        abortReasonRef.current = reason
        abortRef.current.abort()
        abortRef.current = null
      }
      if (reason === 'clear' || reason === 'unmount') {
        loadingRef.current = false
        requestIdRef.current += 1
      } else if (reason === 'replace') {
        requestIdRef.current += 1
      }
    },
    [clearTimeoutHandle],
  )

  useEffect(() => {
    return () => {
      cancelActiveRequest('unmount')
    }
  }, [cancelActiveRequest])

  const runCalculation = useCallback(
    async (options: {
      operation: BinaryOperation | UnaryOperation
      operands: number[]
      onSuccess: (result: number) => void
      expressionDuringLoad?: string
    }) => {
      if (loadingRef.current) {
        return
      }

      cancelActiveRequest('replace')

      const requestId = requestIdRef.current + 1
      requestIdRef.current = requestId
      loadingRef.current = true

      const controller = new AbortController()
      abortRef.current = controller
      abortReasonRef.current = null

      dispatch({ type: 'set_loading' })

      timeoutRef.current = setTimeout(() => {
        abortReasonRef.current = 'timeout'
        controller.abort()
      }, REQUEST_TIMEOUT_MS)

      try {
        const { result } = await calculate(
          {
            operation: options.operation,
            operands: options.operands,
          },
          controller.signal,
        )

        if (requestId !== requestIdRef.current) {
          return
        }

        clearTimeoutHandle()
        abortRef.current = null
        loadingRef.current = false
        options.onSuccess(result)
      } catch (error) {
        if (requestId !== requestIdRef.current) {
          return
        }

        clearTimeoutHandle()
        abortRef.current = null
        loadingRef.current = false

        if (isAbortError(error)) {
          const reason = abortReasonRef.current
          abortReasonRef.current = null

          if (reason === 'timeout') {
            dispatch({
              type: 'set_error',
              errorMessage: 'The request timed out. Please try again.',
              errorCode: 'TIMEOUT',
            })
          }

          return
        }

        const mapped = toUserError(error)
        dispatch({
          type: 'set_error',
          errorMessage: mapped.message,
          errorCode: mapped.code,
        })
      }
    },
    [cancelActiveRequest, clearTimeoutHandle],
  )

  const clear = useCallback(() => {
    cancelActiveRequest('clear')
    dispatch({ type: 'clear' })
  }, [cancelActiveRequest])

  const inputDigit = useCallback((digit: string) => {
    dispatch({ type: 'digit', digit })
  }, [])

  const inputDecimal = useCallback(() => {
    dispatch({ type: 'decimal' })
  }, [])

  const toggleSign = useCallback(() => {
    dispatch({ type: 'toggle_sign' })
  }, [])

  const backspace = useCallback(() => {
    dispatch({ type: 'backspace' })
  }, [])

  const selectBinaryOperation = useCallback(
    (operation: BinaryOperation) => {
      const current = stateRef.current

      if (current.status === 'loading' || current.status === 'error') {
        return
      }

      if (current.mode === 'awaitingOperand' && current.pendingOperation) {
        const left = current.storedOperand
        if (left === null) {
          return
        }

        dispatch({
          type: 'replace_pending_operation',
          operation,
          expression: `${formatDisplay(left)} ${binaryOperationSymbol(operation)}`,
        })
        return
      }

      const right = resolveCurrentOperand(current)
      if (right === null) {
        return
      }

      if (
        current.pendingOperation &&
        current.storedOperand !== null &&
        current.mode !== 'awaitingOperand'
      ) {
        const left = current.storedOperand
        const pending = current.pendingOperation

        void runCalculation({
          operation: pending,
          operands: [left, right],
          onSuccess: (result) => {
            dispatch({
              type: 'apply_result',
              result,
              expression: `${formatDisplay(result)} ${binaryOperationSymbol(operation)}`,
              mode: 'awaitingOperand',
              storedOperand: result,
              pendingOperation: operation,
            })
          },
        })
        return
      }

      dispatch({
        type: 'set_pending_operation',
        operation,
        storedOperand: right,
        expression: `${formatDisplay(right)} ${binaryOperationSymbol(operation)}`,
      })
    },
    [runCalculation],
  )

  const selectUnaryOperation = useCallback(
    (operation: UnaryOperation) => {
      const current = stateRef.current

      if (current.status === 'loading' || current.status === 'error') {
        return
      }

      if (current.pendingOperation && current.mode === 'awaitingOperand') {
        return
      }

      const operand = resolveCurrentOperand(current)
      if (operand === null) {
        return
      }

      const keepPending =
        current.pendingOperation !== null &&
        current.storedOperand !== null &&
        current.mode !== 'awaitingOperand'

      void runCalculation({
        operation,
        operands: [operand],
        onSuccess: (result) => {
          if (keepPending) {
            dispatch({
              type: 'apply_result',
              result,
              expression: current.expression,
              mode: 'result',
              storedOperand: current.storedOperand,
              pendingOperation: current.pendingOperation,
            })
            return
          }

          dispatch({
            type: 'apply_result',
            result,
            expression: '',
            mode: 'result',
            storedOperand: null,
            pendingOperation: null,
          })
        },
      })
    },
    [runCalculation],
  )

  const equals = useCallback(() => {
    const current = stateRef.current

    if (current.status === 'loading' || current.status === 'error') {
      return
    }

    if (
      current.pendingOperation === null ||
      current.storedOperand === null ||
      current.mode === 'awaitingOperand'
    ) {
      return
    }

    const right = resolveCurrentOperand(current)
    if (right === null) {
      return
    }

    const left = current.storedOperand
    const operation = current.pendingOperation
    const expression = `${formatDisplay(left)} ${binaryOperationSymbol(operation)} ${formatDisplay(right)} =`

    void runCalculation({
      operation,
      operands: [left, right],
      onSuccess: (result) => {
        dispatch({
          type: 'apply_result',
          result,
          expression,
          mode: 'result',
          storedOperand: null,
          pendingOperation: null,
        })
      },
    })
  }, [runCalculation])

  return {
    ...state,
    inputDigit,
    inputDecimal,
    toggleSign,
    backspace,
    clear,
    selectBinaryOperation,
    selectUnaryOperation,
    equals,
  }
}
