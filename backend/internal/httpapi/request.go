package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"strings"

	"calculator/backend/internal/calculator"
)

const maxRequestBodyBytes = 1 << 20 // 1 MiB

type calculateRequest struct {
	Operation *string    `json:"operation"`
	Operands  []*float64 `json:"operands"`
}

type decodeError struct {
	status  int
	code    string
	message string
}

func (e *decodeError) Error() string {
	return e.message
}

func decodeCalculateRequest(w http.ResponseWriter, r *http.Request) (string, []float64, error) {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)

	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()

	var req *calculateRequest
	if err := decoder.Decode(&req); err != nil {
		return "", nil, mapDecodeError(err)
	}
	if req == nil {
		return "", nil, &decodeError{
			status:  http.StatusBadRequest,
			code:    codeInvalidRequest,
			message: "Request body must be a JSON object.",
		}
	}

	// Accept trailing whitespace only; reject additional JSON values.
	var trailing json.RawMessage
	if err := decoder.Decode(&trailing); err != io.EOF {
		if err == nil {
			return "", nil, &decodeError{
				status:  http.StatusBadRequest,
				code:    codeInvalidRequest,
				message: "Unexpected trailing JSON content.",
			}
		}
		return "", nil, mapDecodeError(err)
	}

	if req.Operation == nil || strings.TrimSpace(*req.Operation) == "" {
		return "", nil, &calculator.Error{
			Code:    calculator.CodeInvalidOperation,
			Message: "Operation is required.",
		}
	}

	if req.Operands == nil {
		return "", nil, &calculator.Error{
			Code:    calculator.CodeInvalidOperands,
			Message: "Operands are required.",
		}
	}

	operands, err := materializeOperands(req.Operands)
	if err != nil {
		return "", nil, err
	}

	return strings.TrimSpace(*req.Operation), operands, nil
}

// materializeOperands converts decoded operand pointers into float64 values.
// Null elements and non-finite values are rejected before they reach the calculator.
func materializeOperands(raw []*float64) ([]float64, error) {
	operands := make([]float64, len(raw))
	for i, ptr := range raw {
		if ptr == nil {
			return nil, &calculator.Error{
				Code:    calculator.CodeInvalidOperands,
				Message: "Operands must not contain null values.",
			}
		}
		if math.IsInf(*ptr, 0) || math.IsNaN(*ptr) {
			// Defensive: non-finite values must not reach the calculator.
			// Out-of-range JSON numbers may surface as decode errors on newer Go versions.
			return nil, &decodeError{
				status:  http.StatusBadRequest,
				code:    codeInvalidRequest,
				message: "Operand is outside the float64 range.",
			}
		}
		operands[i] = *ptr
	}
	return operands, nil
}

func mapDecodeError(err error) error {
	var maxBytesErr *http.MaxBytesError
	if errors.As(err, &maxBytesErr) {
		return &decodeError{
			status:  http.StatusRequestEntityTooLarge,
			code:    codeRequestTooLarge,
			message: "Request body is too large.",
		}
	}

	if err != nil && strings.Contains(err.Error(), "http: request body too large") {
		return &decodeError{
			status:  http.StatusRequestEntityTooLarge,
			code:    codeRequestTooLarge,
			message: "Request body is too large.",
		}
	}

	return &decodeError{
		status:  http.StatusBadRequest,
		code:    codeInvalidRequest,
		message: "Malformed JSON request.",
	}
}
