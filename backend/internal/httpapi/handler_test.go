package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestHealth(t *testing.T) {
	t.Parallel()
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	mustHandler(t, "").ServeHTTP(rec, req)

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

func TestValidateStaticDir(t *testing.T) {
	t.Parallel()

	t.Run("missing directory", func(t *testing.T) {
		t.Parallel()
		err := ValidateStaticDir(filepath.Join(t.TempDir(), "missing"))
		if err == nil {
			t.Fatal("expected error")
		}
	})

	t.Run("path is a file", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		filePath := filepath.Join(dir, "not-a-dir")
		if err := os.WriteFile(filePath, []byte("x"), 0o644); err != nil {
			t.Fatalf("write file: %v", err)
		}
		err := ValidateStaticDir(filePath)
		if err == nil {
			t.Fatal("expected error")
		}
	})

	t.Run("missing index.html", func(t *testing.T) {
		t.Parallel()
		err := ValidateStaticDir(t.TempDir())
		if err == nil {
			t.Fatal("expected error")
		}
	})

	t.Run("index.html is a directory", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		if err := os.Mkdir(filepath.Join(dir, "index.html"), 0o755); err != nil {
			t.Fatalf("mkdir index.html: %v", err)
		}
		err := ValidateStaticDir(dir)
		if err == nil {
			t.Fatal("expected error")
		}
	})

	t.Run("valid", func(t *testing.T) {
		t.Parallel()
		dir := writeStaticFixture(t, map[string]string{
			"index.html": "<html>ok</html>",
		})
		if err := ValidateStaticDir(dir); err != nil {
			t.Fatalf("ValidateStaticDir: %v", err)
		}
	})
}

func TestNewHandlerRejectsInvalidStaticDir(t *testing.T) {
	t.Parallel()
	_, err := NewHandler(filepath.Join(t.TempDir(), "missing"))
	if err == nil {
		t.Fatal("expected error")
	}
}

func TestStaticServing(t *testing.T) {
	t.Parallel()

	dir := writeStaticFixture(t, map[string]string{
		"index.html":       "<!doctype html><title>calc</title>",
		"assets/app.js":    "console.log('hi')",
		"assets/style.css": "body{margin:0}",
	})
	handler := mustHandler(t, dir)

	t.Run("serves index at root", func(t *testing.T) {
		t.Parallel()
		rec := serve(t, handler, http.MethodGet, "/")
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d, want %d body=%s", rec.Code, http.StatusOK, rec.Body.String())
		}
		if !strings.Contains(rec.Body.String(), "calc") {
			t.Fatalf("body=%q, want index content", rec.Body.String())
		}
	})

	t.Run("serves existing asset", func(t *testing.T) {
		t.Parallel()
		rec := serve(t, handler, http.MethodGet, "/assets/app.js")
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d, want %d body=%s", rec.Code, http.StatusOK, rec.Body.String())
		}
		if got := rec.Body.String(); got != "console.log('hi')" {
			t.Fatalf("body=%q, want asset content", got)
		}
	})

	t.Run("missing file returns 404 not html", func(t *testing.T) {
		t.Parallel()
		rec := serve(t, handler, http.MethodGet, "/assets/missing.js")
		if rec.Code != http.StatusNotFound {
			t.Fatalf("status=%d, want %d", rec.Code, http.StatusNotFound)
		}
		if strings.Contains(rec.Body.String(), "calc") {
			t.Fatalf("unexpected index.html for missing asset: %s", rec.Body.String())
		}
	})

	t.Run("unknown path returns 404 not html", func(t *testing.T) {
		t.Parallel()
		rec := serve(t, handler, http.MethodGet, "/not-a-page")
		if rec.Code != http.StatusNotFound {
			t.Fatalf("status=%d, want %d", rec.Code, http.StatusNotFound)
		}
		if strings.Contains(rec.Body.String(), "calc") {
			t.Fatalf("unexpected index.html for unknown path: %s", rec.Body.String())
		}
	})

	t.Run("directory without index returns 404", func(t *testing.T) {
		t.Parallel()
		rec := serve(t, handler, http.MethodGet, "/assets/")
		if rec.Code != http.StatusNotFound {
			t.Fatalf("status=%d, want %d (no directory listing)", rec.Code, http.StatusNotFound)
		}
	})

	t.Run("post to static path rejected", func(t *testing.T) {
		t.Parallel()
		rec := serve(t, handler, http.MethodPost, "/")
		if rec.Code != http.StatusMethodNotAllowed {
			t.Fatalf("status=%d, want %d body=%s", rec.Code, http.StatusMethodNotAllowed, rec.Body.String())
		}
		if allow := rec.Header().Get("Allow"); allow != "GET, HEAD" {
			t.Fatalf("Allow=%q, want %q", allow, "GET, HEAD")
		}
		if strings.Contains(rec.Body.String(), "calc") {
			t.Fatalf("POST / unexpectedly returned index.html")
		}
	})

	t.Run("health still works with static enabled", func(t *testing.T) {
		t.Parallel()
		rec := serve(t, handler, http.MethodGet, "/health")
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d, want %d", rec.Code, http.StatusOK)
		}
		assertContentTypeJSON(t, rec)
	})

	t.Run("calculate still works with static enabled", func(t *testing.T) {
		t.Parallel()
		req := httptest.NewRequest(http.MethodPost, "/api/v1/calculate", strings.NewReader(`{"operation":"add","operands":[1,2]}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		var body successResponse
		decodeBody(t, rec, &body)
		if body.Result != 3 {
			t.Fatalf("result=%v, want 3", body.Result)
		}
	})
}

func TestUnknownAPIPathsNeverServeHTML(t *testing.T) {
	t.Parallel()

	dir := writeStaticFixture(t, map[string]string{
		"index.html": "<html>frontend</html>",
	})
	withStatic := mustHandler(t, dir)
	apiOnly := mustHandler(t, "")

	methods := []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodDelete}
	paths := []string{"/api/v1/unknown", "/api/other", "/api/"}

	for _, handler := range []http.Handler{withStatic, apiOnly} {
		handler := handler
		for _, method := range methods {
			method := method
			for _, path := range paths {
				path := path
				t.Run(method+" "+path, func(t *testing.T) {
					t.Parallel()
					rec := serve(t, handler, method, path)
					if rec.Code != http.StatusNotFound {
						t.Fatalf("status=%d, want %d body=%s", rec.Code, http.StatusNotFound, rec.Body.String())
					}
					if strings.Contains(rec.Body.String(), "frontend") {
						t.Fatalf("API 404 returned frontend HTML: %s", rec.Body.String())
					}
				})
			}
		}
	}
}

func TestAPIOnlyRootIsNotFound(t *testing.T) {
	t.Parallel()
	rec := serve(t, mustHandler(t, ""), http.MethodGet, "/")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status=%d, want %d", rec.Code, http.StatusNotFound)
	}
}

func mustHandler(t *testing.T, staticDir string) http.Handler {
	t.Helper()
	handler, err := NewHandler(staticDir)
	if err != nil {
		t.Fatalf("NewHandler(%q): %v", staticDir, err)
	}
	return handler
}

func writeStaticFixture(t *testing.T, files map[string]string) string {
	t.Helper()
	dir := t.TempDir()
	for name, content := range files {
		path := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatalf("mkdir %s: %v", filepath.Dir(path), err)
		}
		if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
			t.Fatalf("write %s: %v", path, err)
		}
	}
	return dir
}

func serve(t *testing.T, handler http.Handler, method, path string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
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
	mustHandler(t, "").ServeHTTP(rec, req)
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
