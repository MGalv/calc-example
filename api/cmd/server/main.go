package main

import (
	"log"
	"log/slog"
	"net/http"
	"os"

	"calc-excercise/api/internal/httpserver"
)

func main() {
	addr := ":8080"
	if p := os.Getenv("PORT"); p != "" {
		addr = ":" + p
	}

	logJSON := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	h := httpserver.NewHandler(logJSON)

	srv := &http.Server{
		Addr:     addr,
		Handler:  h,
		ErrorLog: log.New(os.Stderr, "server: ", log.LstdFlags),
	}

	logJSON.Info("api listening", "addr", addr)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
