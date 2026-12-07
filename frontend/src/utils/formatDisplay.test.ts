import { describe, expect, it } from 'vitest'
import { binaryOperationSymbol, formatDisplay } from './formatDisplay'

describe('formatDisplay', () => {
  it('formats integers and decimals without trailing zeros', () => {
    expect(formatDisplay(20)).toBe('20')
    expect(formatDisplay(0.5)).toBe('0.5')
    expect(formatDisplay(1.25)).toBe('1.25')
  })

  it('displays negative zero as 0', () => {
    expect(formatDisplay(-0)).toBe('0')
  })

  it('trims floating-point artifacts for common decimal sums', () => {
    expect(formatDisplay(0.1 + 0.2)).toBe('0.3')
  })

  it('uses scientific notation for very large values', () => {
    expect(formatDisplay(1e12)).toMatch(/^-?1e12$/u)
    expect(formatDisplay(1e15)).toMatch(/e15$/u)
    expect(formatDisplay(Number.MAX_VALUE)).toMatch(/e\+?308$/iu)
  })

  it('uses scientific notation for very small non-zero values', () => {
    expect(formatDisplay(1e-7)).toMatch(/^1e-7$/u)
    expect(formatDisplay(Number.MIN_VALUE)).toMatch(/e-/iu)
  })

  it('keeps values at scientific boundaries in decimal form when required', () => {
    expect(formatDisplay(1e-6)).toBe('0.000001')
    expect(formatDisplay(999_999_999_999)).toBe('999999999999')
  })

  it('formats negative scientific values', () => {
    expect(formatDisplay(-1e12)).toMatch(/^-1e12$/u)
    expect(formatDisplay(-1e-7)).toMatch(/^-1e-7$/u)
  })

  it('rounds to twelve significant digits', () => {
    expect(formatDisplay(1.2345678901234)).toBe('1.23456789012')
  })

  it('falls back to scientific notation when toPrecision yields an exponent', () => {
    expect(formatDisplay(999_999_999_999.9)).toMatch(/^1e12$/u)
  })

  it('keeps mid-range values in decimal form', () => {
    expect(formatDisplay(123456.789)).toBe('123456.789')
  })

  it('returns Error for non-finite values', () => {
    expect(formatDisplay(Number.POSITIVE_INFINITY)).toBe('Error')
    expect(formatDisplay(Number.NEGATIVE_INFINITY)).toBe('Error')
    expect(formatDisplay(Number.NaN)).toBe('Error')
  })
})

describe('binaryOperationSymbol', () => {
  it('maps operations to display symbols', () => {
    expect(binaryOperationSymbol('add')).toBe('+')
    expect(binaryOperationSymbol('subtract')).toBe('−')
    expect(binaryOperationSymbol('multiply')).toBe('×')
    expect(binaryOperationSymbol('divide')).toBe('÷')
    expect(binaryOperationSymbol('power')).toBe('^')
  })
})
