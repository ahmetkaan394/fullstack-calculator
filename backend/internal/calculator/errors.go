package calculator

// ErrorCode identifies a calculator domain failure for API mapping.
type ErrorCode string

const (
	CodeInvalidOperation ErrorCode = "INVALID_OPERATION"
	CodeInvalidOperands  ErrorCode = "INVALID_OPERANDS"
	CodeDivisionByZero   ErrorCode = "DIVISION_BY_ZERO"
	CodeInvalidDomain    ErrorCode = "INVALID_DOMAIN"
	CodeInvalidResult    ErrorCode = "INVALID_RESULT"
)

// Error is a typed calculator failure with a stable machine-readable code.
type Error struct {
	Code    ErrorCode
	Message string
}

func (e *Error) Error() string {
	return e.Message
}

func newError(code ErrorCode, message string) *Error {
	return &Error{Code: code, Message: message}
}
