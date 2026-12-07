import { useEffect, useRef } from 'react'
import type { BinaryOperation, UnaryOperation } from '../types/calculator'
import { useCalculator } from '../hooks/useCalculator'
import './Calculator.css'

type KeyDefinition =
  | {
      id: string
      label: string
      ariaLabel: string
      className?: string
      action: 'digit'
      value: string
    }
  | {
      id: string
      label: string
      ariaLabel: string
      className?: string
      action: 'decimal' | 'toggleSign' | 'backspace' | 'clear' | 'equals'
    }
  | {
      id: string
      label: string
      ariaLabel: string
      className?: string
      action: 'binary'
      value: BinaryOperation
    }
  | {
      id: string
      label: string
      ariaLabel: string
      className?: string
      action: 'unary'
      value: UnaryOperation
    }

const KEYS: KeyDefinition[] = [
  { id: 'clear', label: 'AC', ariaLabel: 'Clear all', className: 'key-util', action: 'clear' },
  {
    id: 'backspace',
    label: '⌫',
    ariaLabel: 'Backspace',
    className: 'key-util',
    action: 'backspace',
  },
  {
    id: 'percent',
    label: '%',
    ariaLabel: 'Percentage',
    className: 'key-op',
    action: 'unary',
    value: 'percentage',
  },
  {
    id: 'divide',
    label: '÷',
    ariaLabel: 'Divide',
    className: 'key-op',
    action: 'binary',
    value: 'divide',
  },
  { id: 'seven', label: '7', ariaLabel: '7', action: 'digit', value: '7' },
  { id: 'eight', label: '8', ariaLabel: '8', action: 'digit', value: '8' },
  { id: 'nine', label: '9', ariaLabel: '9', action: 'digit', value: '9' },
  {
    id: 'multiply',
    label: '×',
    ariaLabel: 'Multiply',
    className: 'key-op',
    action: 'binary',
    value: 'multiply',
  },
  { id: 'four', label: '4', ariaLabel: '4', action: 'digit', value: '4' },
  { id: 'five', label: '5', ariaLabel: '5', action: 'digit', value: '5' },
  { id: 'six', label: '6', ariaLabel: '6', action: 'digit', value: '6' },
  {
    id: 'subtract',
    label: '−',
    ariaLabel: 'Subtract',
    className: 'key-op',
    action: 'binary',
    value: 'subtract',
  },
  { id: 'one', label: '1', ariaLabel: '1', action: 'digit', value: '1' },
  { id: 'two', label: '2', ariaLabel: '2', action: 'digit', value: '2' },
  { id: 'three', label: '3', ariaLabel: '3', action: 'digit', value: '3' },
  {
    id: 'add',
    label: '+',
    ariaLabel: 'Add',
    className: 'key-op',
    action: 'binary',
    value: 'add',
  },
  {
    id: 'sign',
    label: '±',
    ariaLabel: 'Toggle sign',
    className: 'key-util',
    action: 'toggleSign',
  },
  { id: 'zero', label: '0', ariaLabel: '0', action: 'digit', value: '0' },
  { id: 'decimal', label: '.', ariaLabel: 'Decimal point', action: 'decimal' },
  {
    id: 'equals',
    label: '=',
    ariaLabel: 'Equals',
    className: 'key-equals',
    action: 'equals',
  },
  {
    id: 'sqrt',
    label: '√',
    ariaLabel: 'Square root',
    className: 'key-op key-wide',
    action: 'unary',
    value: 'sqrt',
  },
  {
    id: 'power',
    label: 'xʸ',
    ariaLabel: 'Exponentiation',
    className: 'key-op key-wide',
    action: 'binary',
    value: 'power',
  },
]

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  const tag = target.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  )
}

export function Calculator() {
  const calculator = useCalculator()
  const actionsRef = useRef(calculator)
  const isBusy = calculator.status === 'loading'
  const controlsDisabled = isBusy

  useEffect(() => {
    actionsRef.current = calculator
  })

  useEffect(() => {
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return
      }

      if (isEditableTarget(event.target)) {
        return
      }

      const actions = actionsRef.current
      const { key } = event

      if (/^[0-9]$/u.test(key)) {
        event.preventDefault()
        actions.inputDigit(key)
        return
      }

      switch (key) {
        case '.':
          event.preventDefault()
          actions.inputDecimal()
          break
        case '+':
          event.preventDefault()
          actions.selectBinaryOperation('add')
          break
        case '-':
          event.preventDefault()
          actions.selectBinaryOperation('subtract')
          break
        case '*':
          event.preventDefault()
          actions.selectBinaryOperation('multiply')
          break
        case '/':
          event.preventDefault()
          actions.selectBinaryOperation('divide')
          break
        case '^':
          event.preventDefault()
          actions.selectBinaryOperation('power')
          break
        case '%':
          event.preventDefault()
          actions.selectUnaryOperation('percentage')
          break
        case 'Enter':
        case '=':
          event.preventDefault()
          actions.equals()
          break
        case 'Backspace':
          event.preventDefault()
          actions.backspace()
          break
        case 'Escape':
          event.preventDefault()
          actions.clear()
          break
        default:
          break
      }
    }

    window.addEventListener('keydown', onWindowKeyDown)
    return () => {
      window.removeEventListener('keydown', onWindowKeyDown)
    }
  }, [])

  function handleKey(key: KeyDefinition) {
    switch (key.action) {
      case 'digit':
        calculator.inputDigit(key.value)
        break
      case 'decimal':
        calculator.inputDecimal()
        break
      case 'toggleSign':
        calculator.toggleSign()
        break
      case 'backspace':
        calculator.backspace()
        break
      case 'clear':
        calculator.clear()
        break
      case 'equals':
        calculator.equals()
        break
      case 'binary':
        calculator.selectBinaryOperation(key.value)
        break
      case 'unary':
        calculator.selectUnaryOperation(key.value)
        break
    }
  }

  let statusText = ''
  if (calculator.status === 'loading') {
    statusText = 'Calculating…'
  } else if (calculator.status === 'error' && calculator.errorMessage) {
    statusText = calculator.errorMessage
  }

  return (
    <section className="calculator" aria-label="Calculator">
      <div className="calculator-display" aria-live="polite">
        <div className="calculator-expression" data-testid="expression">
          {calculator.expression || '\u00A0'}
        </div>
        <div
          className="calculator-value"
          data-testid="display"
          aria-label="Current value"
        >
          {calculator.display}
        </div>
        <div
          className={`calculator-status${calculator.status === 'error' ? ' is-error' : ''}`}
          role="status"
          data-testid="status"
        >
          {statusText || '\u00A0'}
        </div>
      </div>

      <div className="calculator-keypad">
        {KEYS.map((key) => {
          const disabled = key.action === 'clear' ? false : controlsDisabled

          return (
            <button
              key={key.id}
              type="button"
              className={`calculator-key ${key.className ?? ''}`.trim()}
              aria-label={key.ariaLabel}
              disabled={disabled}
              onClick={() => {
                handleKey(key)
              }}
            >
              {key.label}
            </button>
          )
        })}
      </div>
    </section>
  )
}
