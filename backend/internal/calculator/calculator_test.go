package calculator

import (
	"math"
	"testing"
)

const floatTol = 1e-9

func TestCalculateSuccess(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name      string
		operation string
		operands  []float64
		want      float64
		approx    bool
	}{
		{name: "add positives", operation: "add", operands: []float64{12, 8}, want: 20},
		{name: "add negatives", operation: "add", operands: []float64{-3, -7}, want: -10},
		{name: "add with zero", operation: "add", operands: []float64{5, 0}, want: 5},
		{name: "add decimals", operation: "add", operands: []float64{0.1, 0.2}, want: 0.3, approx: true},
		{name: "subtract", operation: "subtract", operands: []float64{10, 4}, want: 6},
		{name: "subtract negative result", operation: "subtract", operands: []float64{2, 9}, want: -7},
		{name: "multiply", operation: "multiply", operands: []float64{6, 7}, want: 42},
		{name: "multiply by zero", operation: "multiply", operands: []float64{9, 0}, want: 0},
		{name: "multiply negatives", operation: "multiply", operands: []float64{-2, -3}, want: 6},
		{name: "divide", operation: "divide", operands: []float64{10, 4}, want: 2.5},
		{name: "divide negative", operation: "divide", operands: []float64{-9, 3}, want: -3},
		{name: "power integer", operation: "power", operands: []float64{2, 10}, want: 1024},
		{name: "power fractional", operation: "power", operands: []float64{9, 0.5}, want: 3},
		{name: "power negative base integer exp", operation: "power", operands: []float64{-2, 3}, want: -8},
		{name: "power negative exponent", operation: "power", operands: []float64{2, -3}, want: 0.125},
		{name: "power negative base negative integer exp", operation: "power", operands: []float64{-2, -2}, want: 0.25},
		{name: "power negative base even integer", operation: "power", operands: []float64{-2, 4}, want: 16},
		{name: "power any base to zero", operation: "power", operands: []float64{5, 0}, want: 1},
		{name: "power negative base to zero", operation: "power", operands: []float64{-4, 0}, want: 1},
		{name: "sqrt", operation: "sqrt", operands: []float64{9}, want: 3},
		{name: "sqrt zero", operation: "sqrt", operands: []float64{0}, want: 0},
		{name: "sqrt decimal", operation: "sqrt", operands: []float64{2.25}, want: 1.5},
		{name: "percentage", operation: "percentage", operands: []float64{50}, want: 0.5},
		{name: "percentage zero", operation: "percentage", operands: []float64{0}, want: 0},
		{name: "percentage negative", operation: "percentage", operands: []float64{-25}, want: -0.25},
		// 1e-200 * 1e-200 underflows the float64 range to +0.
		{name: "underflow multiply to zero", operation: "multiply", operands: []float64{1e-200, 1e-200}, want: 0},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, err := Calculate(tc.operation, tc.operands)
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if tc.approx {
				if math.Abs(got-tc.want) > floatTol {
					t.Fatalf("got %v, want ~%v", got, tc.want)
				}
				return
			}
			if got != tc.want {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestSqrtNegativeZero(t *testing.T) {
	t.Parallel()
	negZero := math.Copysign(0, -1)
	got, err := Calculate("sqrt", []float64{negZero})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != 0 {
		t.Fatalf("got %v, want 0", got)
	}
	if !math.Signbit(got) {
		t.Fatalf("expected negative zero result, got signbit=false (%v)", got)
	}
}

func TestCalculateErrors(t *testing.T) {
	t.Parallel()

	negZero := math.Copysign(0, -1)

	tests := []struct {
		name      string
		operation string
		operands  []float64
		wantCode  ErrorCode
	}{
		{name: "empty operation", operation: "", operands: []float64{1, 2}, wantCode: CodeInvalidOperation},
		{name: "unknown operation", operation: "modulo", operands: []float64{1, 2}, wantCode: CodeInvalidOperation},
		{name: "add one operand", operation: "add", operands: []float64{1}, wantCode: CodeInvalidOperands},
		{name: "add three operands", operation: "add", operands: []float64{1, 2, 3}, wantCode: CodeInvalidOperands},
		{name: "sqrt two operands", operation: "sqrt", operands: []float64{1, 2}, wantCode: CodeInvalidOperands},
		{name: "percentage zero operands", operation: "percentage", operands: nil, wantCode: CodeInvalidOperands},
		{name: "empty operands", operation: "add", operands: []float64{}, wantCode: CodeInvalidOperands},
		{name: "divide by zero", operation: "divide", operands: []float64{1, 0}, wantCode: CodeDivisionByZero},
		{name: "divide by negative zero", operation: "divide", operands: []float64{1, negZero}, wantCode: CodeDivisionByZero},
		{name: "sqrt negative", operation: "sqrt", operands: []float64{-1}, wantCode: CodeInvalidDomain},
		{name: "power zero to zero", operation: "power", operands: []float64{0, 0}, wantCode: CodeInvalidDomain},
		{name: "power zero to negative", operation: "power", operands: []float64{0, -1}, wantCode: CodeInvalidDomain},
		{name: "power negative non-integer", operation: "power", operands: []float64{-2, 0.5}, wantCode: CodeInvalidDomain},
		{name: "nan operand", operation: "add", operands: []float64{math.NaN(), 1}, wantCode: CodeInvalidOperands},
		{name: "inf operand", operation: "add", operands: []float64{math.Inf(1), 1}, wantCode: CodeInvalidOperands},
		{name: "negative inf operand", operation: "add", operands: []float64{math.Inf(-1), 1}, wantCode: CodeInvalidOperands},
		{name: "overflow add", operation: "add", operands: []float64{1e308, 1e308}, wantCode: CodeInvalidResult},
		{name: "overflow subtract", operation: "subtract", operands: []float64{-1e308, 1e308}, wantCode: CodeInvalidResult},
		{name: "overflow power", operation: "power", operands: []float64{1e308, 2}, wantCode: CodeInvalidResult},
		{name: "overflow multiply", operation: "multiply", operands: []float64{1e308, 10}, wantCode: CodeInvalidResult},
		{name: "power negative fractional exp", operation: "power", operands: []float64{-8, 1.0 / 3.0}, wantCode: CodeInvalidDomain},
		{name: "power zero to negative fraction", operation: "power", operands: []float64{0, -0.5}, wantCode: CodeInvalidDomain},
		{name: "power negative zero to zero", operation: "power", operands: []float64{negZero, 0}, wantCode: CodeInvalidDomain},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			_, err := Calculate(tc.operation, tc.operands)
			if err == nil {
				t.Fatal("expected error, got nil")
			}
			calcErr, ok := err.(*Error)
			if !ok {
				t.Fatalf("expected *Error, got %T", err)
			}
			if calcErr.Code != tc.wantCode {
				t.Fatalf("got code %q, want %q (message=%q)", calcErr.Code, tc.wantCode, calcErr.Message)
			}
		})
	}
}

func TestErrorString(t *testing.T) {
	t.Parallel()
	err := newError(CodeDivisionByZero, "Cannot divide by zero.")
	if err.Error() != "Cannot divide by zero." {
		t.Fatalf("unexpected Error(): %q", err.Error())
	}
}
