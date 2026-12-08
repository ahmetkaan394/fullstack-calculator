package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"calculator/backend/internal/httpapi"
)

func main() {
	addr := listenAddr()
	server, err := newServer(addr, staticDir())
	if err != nil {
		log.Fatalf("server configuration error: %v", err)
	}

	log.Printf("calculator listening on %s", addr)
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("server error: %v", err)
	}
}

func listenAddr() string {
	if port := os.Getenv("PORT"); port != "" {
		return ":" + port
	}
	return ":8080"
}

func staticDir() string {
	return os.Getenv("STATIC_DIR")
}

func newServer(addr, staticRoot string) (*http.Server, error) {
	handler, err := httpapi.NewHandler(staticRoot)
	if err != nil {
		return nil, err
	}

	return &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       60 * time.Second,
	}, nil
}
