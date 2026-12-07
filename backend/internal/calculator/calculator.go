package calculator

import "math"

const (
	opAdd        = "add"
	opSubtract   = "subtract"
	opMultiply   = "multiply"
	opDivide     = "divide"
	opPower      = "power"
	opSqrt       = "sqrt"
	opPercentage = "percentage"
)

// Calculate evaluates a supported arithmetic operation over float64 operands.
func Calculate(operation string, operands []float64) (float64, error) {
	if operation == "" {
		return 0, newError(CodeInvalidOperation, "Operation is required.")
	}

	switch operation {
	case opAdd, opSubtract, opMultiply, opDivide, opPower:
		if err := requireArity(operands, 2); err != nil {
			return 0, err
		}
	case opSqrt, opPercentage:
		if err := requireArity(operands, 1); err != nil {
			return 0, err
		}
	default:
		return 0, newError(CodeInvalidOperation, "Unsupported operation.")
	}

	for _, v := range operands {
		if !isFinite(v) {
			return 0, newError(CodeInvalidOperands, "Operands must be finite numbers.")
		}
	}

	var result float64
	switch operation {
	case opAdd:
		result = operands[0] + operands[1]
	case opSubtract:
		result = operands[0] - operands[1]
	case opMultiply:
		result = operands[0] * operands[1]
	case opDivide:
		if operands[1] == 0 {
			return 0, newError(CodeDivisionByZero, "Cannot divide by zero.")
		}
		result = operands[0] / operands[1]
	case opPower:
		powered, err := power(operands[0], operands[1])
		if err != nil {
			return 0, err
		}
		return ensureFiniteResult(powered)
	case opSqrt:
		if operands[0] < 0 {
			return 0, newError(CodeInvalidDomain, "Cannot take the square root of a negative number.")
		}
		result = math.Sqrt(operands[0])
	case opPercentage:
		result = operands[0] / 100
	}

	return ensureFiniteResult(result)
}

func requireArity(operands []float64, n int) error {
	if len(operands) != n {
		return newError(CodeInvalidOperands, "Incorrect number of operands for operation.")
	}
	return nil
}

func power(base, exponent float64) (float64, error) {
	// 0^0 is undefined; do not accept math.Pow's IEEE result of 1.
	if base == 0 && exponent == 0 {
		return 0, newError(CodeInvalidDomain, "Zero raised to the power of zero is undefined.")
	}

	// 0^negative is undefined in the reals.
	if base == 0 && exponent < 0 {
		return 0, newError(CodeInvalidDomain, "Zero raised to a negative power is undefined.")
	}

	// Negative base with a non-integer exponent is not real-valued.
	if base < 0 && !isInteger(exponent) {
		return 0, newError(CodeInvalidDomain, "Negative base with a non-integer exponent is undefined in real numbers.")
	}

	result := math.Pow(base, exponent)
	if math.IsNaN(result) {
		return 0, newError(CodeInvalidDomain, "Exponentiation is undefined for the given operands.")
	}
	return result, nil
}

func isInteger(v float64) bool {
	_, frac := math.Modf(math.Abs(v))
	return frac == 0
}

func isFinite(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0)
}

func ensureFiniteResult(result float64) (float64, error) {
	if !isFinite(result) {
		return 0, newError(CodeInvalidResult, "Result is not a finite number.")
	}
	return result, nil
}
