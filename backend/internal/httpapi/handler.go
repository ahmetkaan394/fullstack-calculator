package httpapi

import (
	"errors"
	"net/http"

	"calculator/backend/internal/calculator"
)

// NewHandler returns the calculator HTTP API mux.
func NewHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v1/calculate", handleCalculate)
	mux.HandleFunc("/health", handleHealth)
	return mux
}

func handleHealth(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeMethodNotAllowed(w, http.MethodGet)
		return
	}
	writeJSON(w, http.StatusOK, healthResponse{Status: "ok"})
}

func handleCalculate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeMethodNotAllowed(w, http.MethodPost)
		return
	}

	operation, operands, err := decodeCalculateRequest(w, r)
	if err != nil {
		writeMappedError(w, err)
		return
	}

	result, err := calculator.Calculate(operation, operands)
	if err != nil {
		writeMappedError(w, err)
		return
	}

	writeSuccess(w, result)
}

func writeMappedError(w http.ResponseWriter, err error) {
	var decErr *decodeError
	if errors.As(err, &decErr) {
		writeAPIError(w, decErr.status, decErr.code, decErr.message)
		return
	}

	var calcErr *calculator.Error
	if errors.As(err, &calcErr) {
		writeCalculatorError(w, calcErr)
		return
	}

	writeInternalError(w)
}
