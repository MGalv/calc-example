package httpserver

import (
	"encoding/json"
	"net/http"
)

type errorEnvelope struct {
	Error struct {
		Code      string `json:"code"`
		Message   string `json:"message"`
		RequestID string `json:"request_id"`
	} `json:"error"`
}

type successEnvelope struct {
	Data struct {
		Result float64 `json:"result"`
	} `json:"data"`
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(true)
	_ = enc.Encode(v)
}

func writeError(w http.ResponseWriter, status int, code, message, requestID string) {
	var e errorEnvelope
	e.Error.Code = code
	e.Error.Message = message
	e.Error.RequestID = requestID
	writeJSON(w, status, e)
}

func writeSuccess(w http.ResponseWriter, result float64) {
	var s successEnvelope
	s.Data.Result = result
	writeJSON(w, http.StatusOK, s)
}
