package httpapi

import (
	"encoding/json"
	"net/http"

	"calculator/backend/internal/calculator"
)

const (
	codeInvalidRequest   = "INVALID_REQUEST"
	codeRequestTooLarge  = "REQUEST_TOO_LARGE"
	codeMethodNotAllowed = "METHOD_NOT_ALLOWED"
	codeInternalError    = "INTERNAL_ERROR"
)

type errorBody struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type errorResponse struct {
	Error errorBody `json:"error"`
}

type successResponse struct {
	Result float64 `json:"result"`
}

type healthResponse struct {
	Status string `json:"status"`
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeSuccess(w http.ResponseWriter, result float64) {
	writeJSON(w, http.StatusOK, successResponse{Result: result})
}

func writeAPIError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, errorResponse{
		Error: errorBody{Code: code, Message: message},
	})
}

func writeMethodNotAllowed(w http.ResponseWriter, allow string) {
	w.Header().Set("Allow", allow)
	writeAPIError(w, http.StatusMethodNotAllowed, codeMethodNotAllowed, "Method not allowed.")
}

func writeCalculatorError(w http.ResponseWriter, err *calculator.Error) {
	writeAPIError(w, http.StatusBadRequest, string(err.Code), err.Message)
}

func writeInternalError(w http.ResponseWriter) {
	writeAPIError(w, http.StatusInternalServerError, codeInternalError, "An unexpected error occurred.")
}
