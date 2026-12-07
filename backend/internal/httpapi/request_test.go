package httpapi

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"testing"

	"calculator/backend/internal/calculator"
)

func TestDecodeErrorError(t *testing.T) {
	t.Parallel()
	err := &decodeError{
		status:  http.StatusBadRequest,
		code:    codeInvalidRequest,
		message: "Malformed JSON request.",
	}
	if got := err.Error(); got != "Malformed JSON request." {
		t.Fatalf("Error()=%q, want %q", got, "Malformed JSON request.")
	}
}

func TestMapDecodeError(t *testing.T) {
	t.Parallel()

	t.Run("max bytes typed error", func(t *testing.T) {
		t.Parallel()
		mapped := mapDecodeError(&http.MaxBytesError{Limit: maxRequestBodyBytes})
		decErr, ok := mapped.(*decodeError)
		if !ok {
			t.Fatalf("expected *decodeError, got %T", mapped)
		}
		if decErr.status != http.StatusRequestEntityTooLarge || decErr.code != codeRequestTooLarge {
			t.Fatalf("status=%d code=%q", decErr.status, decErr.code)
		}
	})

	t.Run("legacy max bytes message", func(t *testing.T) {
		t.Parallel()
		mapped := mapDecodeError(fmt.Errorf("http: request body too large"))
		decErr, ok := mapped.(*decodeError)
		if !ok {
			t.Fatalf("expected *decodeError, got %T", mapped)
		}
		if decErr.status != http.StatusRequestEntityTooLarge || decErr.code != codeRequestTooLarge {
			t.Fatalf("status=%d code=%q", decErr.status, decErr.code)
		}
	})

	t.Run("malformed fallback", func(t *testing.T) {
		t.Parallel()
		mapped := mapDecodeError(errors.New("unexpected EOF"))
		decErr, ok := mapped.(*decodeError)
		if !ok {
			t.Fatalf("expected *decodeError, got %T", mapped)
		}
		if decErr.status != http.StatusBadRequest || decErr.code != codeInvalidRequest {
			t.Fatalf("status=%d code=%q", decErr.status, decErr.code)
		}
		if decErr.message == "" {
			t.Fatal("expected non-empty message")
		}
	})
}

func TestMaterializeOperands(t *testing.T) {
	t.Parallel()

	one := 1.0
	two := 2.0
	posInf := math.Inf(1)
	negInf := math.Inf(-1)
	nan := math.NaN()

	t.Run("valid operands", func(t *testing.T) {
		t.Parallel()
		got, err := materializeOperands([]*float64{&one, &two})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if len(got) != 2 || got[0] != 1 || got[1] != 2 {
			t.Fatalf("got %#v", got)
		}
	})

	t.Run("null element", func(t *testing.T) {
		t.Parallel()
		_, err := materializeOperands([]*float64{&one, nil})
		calcErr, ok := err.(*calculator.Error)
		if !ok {
			t.Fatalf("expected *calculator.Error, got %T", err)
		}
		if calcErr.Code != calculator.CodeInvalidOperands {
			t.Fatalf("code=%q", calcErr.Code)
		}
	})

	t.Run("positive infinity", func(t *testing.T) {
		t.Parallel()
		_, err := materializeOperands([]*float64{&posInf})
		decErr, ok := err.(*decodeError)
		if !ok {
			t.Fatalf("expected *decodeError, got %T", err)
		}
		if decErr.status != http.StatusBadRequest || decErr.code != codeInvalidRequest {
			t.Fatalf("status=%d code=%q", decErr.status, decErr.code)
		}
	})

	t.Run("negative infinity", func(t *testing.T) {
		t.Parallel()
		_, err := materializeOperands([]*float64{&negInf})
		decErr, ok := err.(*decodeError)
		if !ok {
			t.Fatalf("expected *decodeError, got %T", err)
		}
		if decErr.status != http.StatusBadRequest || decErr.code != codeInvalidRequest {
			t.Fatalf("status=%d code=%q", decErr.status, decErr.code)
		}
	})

	t.Run("nan", func(t *testing.T) {
		t.Parallel()
		_, err := materializeOperands([]*float64{&nan})
		decErr, ok := err.(*decodeError)
		if !ok {
			t.Fatalf("expected *decodeError, got %T", err)
		}
		if decErr.status != http.StatusBadRequest || decErr.code != codeInvalidRequest {
			t.Fatalf("status=%d code=%q", decErr.status, decErr.code)
		}
	})
}
