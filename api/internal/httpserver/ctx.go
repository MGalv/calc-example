package httpserver

import (
	"context"
	"net/http"
)

type ctxKey int

const requestIDKey ctxKey = 1

func requestIDFromContext(ctx context.Context) string {
	v, _ := ctx.Value(requestIDKey).(string)
	return v
}

func requestIDFromRequest(r *http.Request) string {
	return requestIDFromContext(r.Context())
}
