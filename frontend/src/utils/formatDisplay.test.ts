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

  it('uses scientific notation for very large values', () => {
    expect(formatDisplay(1e12)).toMatch(/e12$/u)
  })

  it('uses scientific notation for very small non-zero values', () => {
    expect(formatDisplay(1e-7)).toMatch(/e-7$/u)
  })

  it('keeps mid-range values in decimal form', () => {
    expect(formatDisplay(123456.789)).toBe('123456.789')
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
