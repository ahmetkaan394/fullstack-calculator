package httpapi

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"calculator/backend/internal/calculator"
)

// NewHandler returns the calculator HTTP API mux.
// When staticDir is empty, only the API and health endpoints are registered.
// When staticDir is non-empty, it must contain index.html; static files are
// served from "/" without directory listings or SPA fallback.
func NewHandler(staticDir string) (http.Handler, error) {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v1/calculate", handleCalculate)
	mux.HandleFunc("/health", handleHealth)
	// Catch-all under /api/ so unknown API paths never hit the static handler.
	mux.HandleFunc("/api/", handleAPINotFound)

	if staticDir == "" {
		return mux, nil
	}

	if err := ValidateStaticDir(staticDir); err != nil {
		return nil, err
	}

	fileServer := http.FileServer(noListFileSystem{root: http.Dir(staticDir)})
	mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, http.StatusText(http.StatusMethodNotAllowed), http.StatusMethodNotAllowed)
			return
		}
		fileServer.ServeHTTP(w, r)
	}))
	return mux, nil
}

// ValidateStaticDir checks that dir exists and contains a non-directory index.html.
func ValidateStaticDir(dir string) error {
	info, err := os.Stat(dir)
	if err != nil {
		return fmt.Errorf("static directory %q: %w", dir, err)
	}
	if !info.IsDir() {
		return fmt.Errorf("static directory %q is not a directory", dir)
	}

	indexPath := filepath.Join(dir, "index.html")
	indexInfo, err := os.Stat(indexPath)
	if err != nil {
		return fmt.Errorf("static directory %q: index.html: %w", dir, err)
	}
	if indexInfo.IsDir() {
		return fmt.Errorf("static directory %q: index.html is a directory", dir)
	}
	return nil
}

func handleAPINotFound(w http.ResponseWriter, r *http.Request) {
	http.NotFound(w, r)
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

// noListFileSystem wraps http.Dir and rejects directory browsing.
// Directories that contain index.html remain openable so FileServer can serve them.
type noListFileSystem struct {
	root http.FileSystem
}

func (fs noListFileSystem) Open(name string) (http.File, error) {
	f, err := fs.root.Open(name)
	if err != nil {
		return nil, err
	}

	stat, err := f.Stat()
	if err != nil {
		_ = f.Close()
		return nil, err
	}
	if !stat.IsDir() {
		return f, nil
	}

	index := strings.TrimSuffix(name, "/") + "/index.html"
	if _, err := fs.root.Open(index); err != nil {
		_ = f.Close()
		return nil, err
	}
	return f, nil
}
