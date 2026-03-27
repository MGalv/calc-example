package httpserver

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"calc-excercise/api/internal/app"
)

// CalculateHandler handles POST /v1/calculate.
type CalculateHandler struct {
	Svc app.CalculateService
}

type calculateRequest struct {
	Op string  `json:"op"`
	A  float64 `json:"a"`
	B  float64 `json:"b"`
}

func (h *CalculateHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "VALIDATION_ERROR", "method not allowed", requestIDFromRequest(r))
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	var req calculateRequest
	if err := dec.Decode(&req); err != nil {
		var mbe *http.MaxBytesError
		switch {
		case errors.As(err, &mbe):
			writeError(w, http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE",
				"request body too large", requestIDFromRequest(r))
		case errors.Is(err, io.EOF):
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "empty request body", requestIDFromRequest(r))
		default:
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "invalid JSON", requestIDFromRequest(r))
		}
		return
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "unexpected trailing JSON", requestIDFromRequest(r))
		return
	}

	if req.Op == "" {
		writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", "op is required", requestIDFromRequest(r))
		return
	}

	// Idempotency-Key reserved for future mutating APIs; ignored in Phase 1.
	_ = r.Header.Get("Idempotency-Key")

	res, prob := h.Svc.Run(req.Op, req.A, req.B)
	if prob != nil {
		writeError(w, prob.Status, prob.Code, prob.Message, requestIDFromRequest(r))
		return
	}
	writeSuccess(w, res)
}
