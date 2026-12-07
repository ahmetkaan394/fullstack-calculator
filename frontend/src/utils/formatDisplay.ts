import type { BinaryOperation } from '../types/calculator'

const MAX_SIGNIFICANT_DIGITS = 12
const SCIENTIFIC_ABS_MIN = 1e-6
const SCIENTIFIC_ABS_MAX = 1e12

function normalizeNegativeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value
}

function trimTrailingZeros(value: string): string {
  if (!value.includes('.')) {
    return value
  }

  return value.replace(/(\.\d*?[1-9])0+$/u, '$1').replace(/\.0+$/u, '')
}

function formatScientific(value: number): string {
  return value
    .toExponential(MAX_SIGNIFICANT_DIGITS - 1)
    .replace(/(\.\d*?[1-9])0+e/iu, '$1e')
    .replace(/\.0+e/iu, 'e')
    .replace(/e\+/iu, 'e')
}

/**
 * Formats a finite number for calculator display only.
 * Callers must keep the raw numeric value for subsequent API requests.
 */
export function formatDisplay(value: number): string {
  if (!Number.isFinite(value)) {
    return 'Error'
  }

  const normalized = normalizeNegativeZero(value)
  const absolute = Math.abs(normalized)

  if (
    absolute !== 0 &&
    (absolute >= SCIENTIFIC_ABS_MAX || absolute < SCIENTIFIC_ABS_MIN)
  ) {
    return formatScientific(normalized)
  }

  const fixed = normalized.toPrecision(MAX_SIGNIFICANT_DIGITS)
  if (/e/iu.test(fixed)) {
    return formatScientific(normalized)
  }

  return trimTrailingZeros(fixed)
}

export function binaryOperationSymbol(operation: BinaryOperation): string {
  switch (operation) {
    case 'add':
      return '+'
    case 'subtract':
      return '−'
    case 'multiply':
      return '×'
    case 'divide':
      return '÷'
    case 'power':
      return '^'
  }
}
