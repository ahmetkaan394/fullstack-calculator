package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestListenAddrDefaultWhenUnset(t *testing.T) {
	t.Setenv("PORT", "9999") // register cleanup of original env
	if err := os.Unsetenv("PORT"); err != nil {
		t.Fatalf("Unsetenv: %v", err)
	}
	if got := listenAddr(); got != ":8080" {
		t.Fatalf("listenAddr()=%q, want %q", got, ":8080")
	}
}

func TestListenAddrDefaultWhenEmpty(t *testing.T) {
	t.Setenv("PORT", "")
	if got := listenAddr(); got != ":8080" {
		t.Fatalf("listenAddr()=%q, want %q", got, ":8080")
	}
}

func TestListenAddrCustomPort(t *testing.T) {
	t.Setenv("PORT", "9090")
	if got := listenAddr(); got != ":9090" {
		t.Fatalf("listenAddr()=%q, want %q", got, ":9090")
	}
}

func TestStaticDirFromEnv(t *testing.T) {
	t.Setenv("STATIC_DIR", "/app/static")
	if got := staticDir(); got != "/app/static" {
		t.Fatalf("staticDir()=%q, want /app/static", got)
	}

	t.Setenv("STATIC_DIR", "")
	if got := staticDir(); got != "" {
		t.Fatalf("staticDir()=%q, want empty", got)
	}
}

func TestNewServerConfiguration(t *testing.T) {
	server, err := newServer(":8123", "")
	if err != nil {
		t.Fatalf("newServer: %v", err)
	}

	if server.Addr != ":8123" {
		t.Fatalf("Addr=%q, want %q", server.Addr, ":8123")
	}
	if server.ReadHeaderTimeout != 5*time.Second {
		t.Fatalf("ReadHeaderTimeout=%v, want 5s", server.ReadHeaderTimeout)
	}
	if server.ReadTimeout != 10*time.Second {
		t.Fatalf("ReadTimeout=%v, want 10s", server.ReadTimeout)
	}
	if server.WriteTimeout != 10*time.Second {
		t.Fatalf("WriteTimeout=%v, want 10s", server.WriteTimeout)
	}
	if server.IdleTimeout != 60*time.Second {
		t.Fatalf("IdleTimeout=%v, want 60s", server.IdleTimeout)
	}
	if server.Handler == nil {
		t.Fatal("Handler is nil")
	}

	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	server.Handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("health status=%d, want %d", rec.Code, http.StatusOK)
	}
	ct := rec.Header().Get("Content-Type")
	if !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type=%q, want application/json", ct)
	}
	var body struct {
		Status string `json:"status"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode health body: %v", err)
	}
	if body.Status != "ok" {
		t.Fatalf("status=%q, want ok", body.Status)
	}
}

func TestNewServerRejectsInvalidStaticDir(t *testing.T) {
	_, err := newServer(":8123", filepath.Join(t.TempDir(), "missing"))
	if err == nil {
		t.Fatal("expected error for missing static directory")
	}
}

func TestNewServerAcceptsValidStaticDir(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte("<html>ok</html>"), 0o644); err != nil {
		t.Fatalf("write index.html: %v", err)
	}

	server, err := newServer(":8123", dir)
	if err != nil {
		t.Fatalf("newServer: %v", err)
	}

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	server.Handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d, want %d body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), "ok") {
		t.Fatalf("body=%q, want index content", rec.Body.String())
	}
}
