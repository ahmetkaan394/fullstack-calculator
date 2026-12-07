package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHealth(t *testing.T) {
	t.Parallel()
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	NewHandler().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d, want %d", rec.Code, http.StatusOK)
	}
	assertContentTypeJSON(t, rec)
	var body healthResponse
	decodeBody(t, rec, &body)
	if body.Status != "ok" {
		t.Fatalf("status=%q, want ok", body.Status)
	}
}

func TestCalculateSuccess(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		body string
		want float64
	}{
		{name: "add", body: `{"operation":"add","operands":[12,8]}`, want: 20},
		{name: "subtract", body: `{"operation":"subtract","operands":[9,4]}`, want: 5},
		{name: "multiply", body: `{"operation":"multiply","operands":[6,7]}`, want: 42},
		{name: "divide", body: `{"operation":"divide","operands":[10,4]}`, want: 2.5},
		{name: "power", body: `{"operation":"power","operands":[2,8]}`, want: 256},
		{name: "sqrt", body: `{"operation":"sqrt","operands":[9]}`, want: 3},
		{name: "percentage", body: `{"operation":"percentage","operands":[25]}`, want: 0.25},
		{name: "trailing whitespace", body: "{\"operation\":\"add\",\"operands\":[1,2]}  \n\t", want: 3},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			rec := doJSON(t, http.MethodPost, "/api/v1/calculate", tc.body)
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			assertContentTypeJSON(t, rec)
			var body successResponse
			decodeBody(t, rec, &body)
			if body.Result != tc.want {
				t.Fatalf("result=%v, want %v", body.Result, tc.want)
			}
		})
	}
}

func TestCalculateErrors(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name       string
		method     string
		path       string
		body       string
		wantStatus int
		wantCode   string
		wantAllow  string
	}{
		{
			name:       "malformed json",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{not-json`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "empty body",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       ``,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "top-level null",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `null`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "top-level array",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `[]`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "top-level number",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `42`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "missing operation",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operands":[1,2]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERATION",
		},
		{
			name:       "null operation",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":null,"operands":[1,2]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERATION",
		},
		{
			name:       "empty operation",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"","operands":[1,2]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERATION",
		},
		{
			name:       "unknown operation",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"modulo","operands":[1,2]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERATION",
		},
		{
			name:       "missing operands",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add"}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERANDS",
		},
		{
			name:       "null operands",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":null}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERANDS",
		},
		{
			name:       "null operand element",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":[1,null]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERANDS",
		},
		{
			name:       "empty operands array",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":[]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERANDS",
		},
		{
			name:       "wrong operand count",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":[1]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_OPERANDS",
		},
		{
			name:       "string operand",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":[1,"x"]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "boolean operand",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":[true,2]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "number outside float64",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":[1e309,1]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "unknown field",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":[1,2],"extra":true}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "multiple json objects",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"add","operands":[1,2]}{"operation":"add","operands":[3,4]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   codeInvalidRequest,
		},
		{
			name:       "division by zero",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"divide","operands":[1,0]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "DIVISION_BY_ZERO",
		},
		{
			name:       "domain error sqrt",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"sqrt","operands":[-1]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_DOMAIN",
		},
		{
			name:       "arithmetic overflow",
			method:     http.MethodPost,
			path:       "/api/v1/calculate",
			body:       `{"operation":"multiply","operands":[1e308,10]}`,
			wantStatus: http.StatusBadRequest,
			wantCode:   "INVALID_RESULT",
		},
		{
			name:       "get calculate",
			method:     http.MethodGet,
			path:       "/api/v1/calculate",
			body:       ``,
			wantStatus: http.StatusMethodNotAllowed,
			wantCode:   codeMethodNotAllowed,
			wantAllow:  http.MethodPost,
		},
		{
			name:       "post health",
			method:     http.MethodPost,
			path:       "/health",
			body:       `{}`,
			wantStatus: http.StatusMethodNotAllowed,
			wantCode:   codeMethodNotAllowed,
			wantAllow:  http.MethodGet,
		},
		{
			name:       "head health",
			method:     http.MethodHead,
			path:       "/health",
			body:       ``,
			wantStatus: http.StatusMethodNotAllowed,
			wantCode:   codeMethodNotAllowed,
			wantAllow:  http.MethodGet,
		},
	}

	for _, tc := range tests {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			rec := doJSON(t, tc.method, tc.path, tc.body)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status=%d, want %d body=%s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			assertContentTypeJSON(t, rec)
			if tc.wantAllow != "" && rec.Header().Get("Allow") != tc.wantAllow {
				t.Fatalf("Allow=%q, want %q", rec.Header().Get("Allow"), tc.wantAllow)
			}
			// HEAD responses may omit bodies depending on server; our handler writes JSON.
			var body errorResponse
			decodeBody(t, rec, &body)
			if body.Error.Code != tc.wantCode {
				t.Fatalf("code=%q, want %q message=%q", body.Error.Code, tc.wantCode, body.Error.Message)
			}
			if body.Error.Message == "" {
				t.Fatal("expected non-empty error message")
			}
		})
	}
}

func TestWriteMappedInternalError(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	writeMappedError(rec, errors.New("unexpected failure"))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d, want %d", rec.Code, http.StatusInternalServerError)
	}
	assertContentTypeJSON(t, rec)
	var body errorResponse
	decodeBody(t, rec, &body)
	if body.Error.Code != codeInternalError {
		t.Fatalf("code=%q, want %q", body.Error.Code, codeInternalError)
	}
	if body.Error.Message == "" {
		t.Fatal("expected non-empty error message")
	}
}

func TestOversizedRequestBody(t *testing.T) {
	t.Parallel()
	// Body larger than 1 MiB.
	payload := `{"operation":"add","operands":[1,2],"pad":"` + strings.Repeat("a", maxRequestBodyBytes) + `"}`
	rec := doJSON(t, http.MethodPost, "/api/v1/calculate", payload)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d, want %d body=%s", rec.Code, http.StatusRequestEntityTooLarge, rec.Body.String())
	}
	assertContentTypeJSON(t, rec)
	var body errorResponse
	decodeBody(t, rec, &body)
	if body.Error.Code != codeRequestTooLarge {
		t.Fatalf("code=%q, want %q", body.Error.Code, codeRequestTooLarge)
	}
}

func TestOversizedTrailingContent(t *testing.T) {
	t.Parallel()
	// Valid object followed by a huge JSON string so trailing decode reads until MaxBytesReader trips.
	prefix := `{"operation":"add","operands":[1,2]}`
	trailing := `"` + strings.Repeat("a", maxRequestBodyBytes) + `"`
	rec := doJSON(t, http.MethodPost, "/api/v1/calculate", prefix+trailing)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d, want %d body=%s", rec.Code, http.StatusRequestEntityTooLarge, rec.Body.String())
	}
	assertContentTypeJSON(t, rec)
	var body errorResponse
	decodeBody(t, rec, &body)
	if body.Error.Code != codeRequestTooLarge {
		t.Fatalf("code=%q, want %q", body.Error.Code, codeRequestTooLarge)
	}
}

func doJSON(t *testing.T, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	var reader io.Reader
	if body != "" || method == http.MethodPost {
		reader = bytes.NewBufferString(body)
	}
	req := httptest.NewRequest(method, path, reader)
	if method == http.MethodPost {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	NewHandler().ServeHTTP(rec, req)
	return rec
}

func decodeBody(t *testing.T, rec *httptest.ResponseRecorder, dest any) {
	t.Helper()
	if err := json.Unmarshal(rec.Body.Bytes(), dest); err != nil {
		t.Fatalf("decode response: %v body=%s", err, rec.Body.String())
	}
}

func assertContentTypeJSON(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	ct := rec.Header().Get("Content-Type")
	if !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type=%q, want application/json", ct)
	}
}
