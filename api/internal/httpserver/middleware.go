package httpserver

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"log/slog"
	"net"
	"net/http"
	"os"
	"runtime/debug"
	"strings"
	"sync"
	"time"

	"golang.org/x/time/rate"
)

const maxBodyBytes = 16 << 10 // 16 KiB

// RecoverMiddleware catches panics, logs stack server-side, returns 500 JSON without stack.
func RecoverMiddleware(log *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if rec := recover(); rec != nil {
					stack := debug.Stack()
					log.Error("panic recovered",
						"recovered", rec,
						"stack", string(stack),
						"request_id", requestIDFromRequest(r),
						"path", r.URL.Path,
					)
					writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR",
						"an unexpected error occurred", requestIDFromRequest(r))
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}

// RequestIDMiddleware sets or propagates X-Request-ID (echo client value when present).
func RequestIDMiddleware() func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			id := strings.TrimSpace(r.Header.Get("X-Request-ID"))
			if id == "" {
				id = newRequestID()
			}
			ctx := context.WithValue(r.Context(), requestIDKey, id)
			r = r.WithContext(ctx)
			w.Header().Set("X-Request-ID", id)
			next.ServeHTTP(w, r)
		})
	}
}

func newRequestID() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return time.Now().UTC().Format("20060102150405.000000000")
	}
	return hex.EncodeToString(b[:])
}

// AccessLogMiddleware logs one line per request with request_id, method, path, status, duration.
func AccessLogMiddleware(log *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			lw := &responseWriter{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(lw, r)
			log.Info("request",
				"request_id", requestIDFromRequest(r),
				"method", r.Method,
				"path", r.URL.Path,
				"status", lw.status,
				"duration_ms", time.Since(start).Milliseconds(),
			)
		})
	}
}

type responseWriter struct {
	http.ResponseWriter
	status int
}

func (w *responseWriter) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

// RateLimitMiddleware applies a token bucket per client IP (simple in-memory; dev/single-node).
func RateLimitMiddleware(rps float64, burst int) func(http.Handler) http.Handler {
	lim := newIPRateLimiter(rps, burst)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip := clientIP(r)
			if !lim.allow(ip) {
				writeError(w, http.StatusTooManyRequests, "RATE_LIMITED",
					"too many requests", requestIDFromRequest(r))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

const (
	rateLimitMaxIPs   = 4096
	rateLimitIdleDrop = 30 * time.Minute
)

type ipEntry struct {
	lim      *rate.Limiter
	lastSeen time.Time
}

type ipRateLimiter struct {
	mu       sync.Mutex
	ips      map[string]*ipEntry
	rate     rate.Limit
	burst    int
	maxIPs   int
	idleDrop time.Duration
}

func newIPRateLimiter(rps float64, burst int) *ipRateLimiter {
	return &ipRateLimiter{
		ips:      make(map[string]*ipEntry),
		rate:     rate.Limit(rps),
		burst:    burst,
		maxIPs:   rateLimitMaxIPs,
		idleDrop: rateLimitIdleDrop,
	}
}

func (l *ipRateLimiter) allow(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	e, ok := l.ips[ip]
	if !ok {
		if len(l.ips) >= l.maxIPs {
			l.pruneIdleUnlocked(now)
		}
		if len(l.ips) >= l.maxIPs {
			for addr := range l.ips {
				delete(l.ips, addr)
				break
			}
		}
		e = &ipEntry{lim: rate.NewLimiter(l.rate, l.burst), lastSeen: now}
		l.ips[ip] = e
	}
	e.lastSeen = now
	return e.lim.Allow()
}

func (l *ipRateLimiter) pruneIdleUnlocked(now time.Time) {
	cutoff := now.Add(-l.idleDrop)
	for addr, e := range l.ips {
		if e.lastSeen.Before(cutoff) {
			delete(l.ips, addr)
		}
	}
}

// clientIP returns the remote address for rate limiting. By default only
// RemoteAddr is used so clients cannot spoof X-Forwarded-For. Set
// TRUST_X_FORWARDED_FOR=1 when the API sits behind a trusted reverse proxy
// that sets X-Forwarded-For correctly.
func clientIP(r *http.Request) string {
	if trustXForwardedFor() {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			return strings.TrimSpace(parts[0])
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func trustXForwardedFor() bool {
	v := strings.ToLower(strings.TrimSpace(os.Getenv("TRUST_X_FORWARDED_FOR")))
	return v == "1" || v == "true" || v == "yes"
}

// CORSMiddleware allows configured origins (comma-separated env CORS_ORIGINS), defaults to local dev.
func CORSMiddleware(allowedOrigins []string) func(http.Handler) http.Handler {
	allow := make(map[string]struct{}, len(allowedOrigins))
	for _, o := range allowedOrigins {
		o = strings.TrimSpace(o)
		if o != "" {
			allow[o] = struct{}{}
		}
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if origin != "" {
				if _, ok := allow[origin]; ok {
					w.Header().Set("Access-Control-Allow-Origin", origin)
					w.Header().Set("Access-Control-Allow-Credentials", "true")
				}
			}
			w.Header().Add("Vary", "Origin")
			if r.Method == http.MethodOptions {
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Request-ID, Idempotency-Key")
				w.Header().Set("Access-Control-Max-Age", "86400")
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
