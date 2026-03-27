package httpserver

import (
	"log/slog"
	"net/http"
	"os"
	"strings"

	"calc-excercise/api/internal/app"
)

// NewHandler builds the full middleware stack and router.
func NewHandler(log *slog.Logger) http.Handler {
	corsOrigins := parseOrigins(os.Getenv("CORS_ORIGINS"))
	if len(corsOrigins) == 0 {
		corsOrigins = []string{
			"http://localhost:5173",
			"http://127.0.0.1:5173",
			"http://localhost:8080",
			"http://127.0.0.1:8080",
		}
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", health)
	mux.HandleFunc("GET /readyz", health)
	mux.Handle("POST /v1/calculate", &CalculateHandler{Svc: app.CalculateService{}})

	var h http.Handler = mux
	h = CORSMiddleware(corsOrigins)(h)
	h = RateLimitMiddleware(30, 60)(h)
	h = AccessLogMiddleware(log)(h)
	h = RequestIDMiddleware()(h)
	h = RecoverMiddleware(log)(h)
	return h
}

func health(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`{"status":"ok"}`))
}

func parseOrigins(s string) []string {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	parts := strings.Split(s, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}
