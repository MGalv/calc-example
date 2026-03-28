package httpserver

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestWriteError_EnvelopeShape(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	writeError(rec, http.StatusTeapot, "TEST_CODE", "hello", "rid-9") // 418
	var out map[string]any
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	errObj, ok := out["error"].(map[string]any)
	if !ok {
		t.Fatalf("error object: %v", out["error"])
	}
	if errObj["code"] != "TEST_CODE" || errObj["message"] != "hello" || errObj["request_id"] != "rid-9" {
		t.Fatalf("envelope: %+v", errObj)
	}
}

func TestWriteJSON_EscapesHTMLInStrings(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	type payload struct {
		Msg string `json:"msg"`
	}
	writeJSON(rec, 200, payload{Msg: "<script>"})
	body := rec.Body.String()
	if strings.Contains(body, "<script>") {
		t.Fatalf("expected escaped JSON, got %q", body)
	}
}
