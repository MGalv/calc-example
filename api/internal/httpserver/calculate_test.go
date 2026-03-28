package httpserver

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"calc-excercise/api/internal/app"
)

func TestCalculate_OK(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	body := `{"op":"add","a":2,"b":3}`
	req, err := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")

	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("status %d", res.StatusCode)
	}
	var out struct {
		Data struct {
			Result float64 `json:"result"`
		} `json:"data"`
	}
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	if out.Data.Result != 5 {
		t.Fatalf("result %v", out.Data.Result)
	}
}

func TestCalculate_Power(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	body := `{"op":"power","a":2,"b":2}`
	req, err := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")

	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("status %d", res.StatusCode)
	}
	var out struct {
		Data struct {
			Result float64 `json:"result"`
		} `json:"data"`
	}
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	if out.Data.Result != 4 {
		t.Fatalf("result %v want 4", out.Data.Result)
	}
}

func TestCalculate_DivisionByZero(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	body := `{"op":"divide","a":1,"b":0}`
	req, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("status %d want 422", res.StatusCode)
	}
	var out errorEnvelope
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	if out.Error.Code != "DIVISION_BY_ZERO" {
		t.Fatalf("code %q", out.Error.Code)
	}
}

func TestCalculate_NonFiniteResult(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	body := `{"op":"power","a":0,"b":-1}`
	req, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("status %d want 422", res.StatusCode)
	}
	var out errorEnvelope
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	if out.Error.Code != "INVALID_RESULT" {
		t.Fatalf("code %q want INVALID_RESULT", out.Error.Code)
	}
}

func TestCalculate_InvalidJSON(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	req, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(`not json`))
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("status %d want 400", res.StatusCode)
	}
}

func TestCalculate_PayloadTooLarge(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	// Valid JSON with enough whitespace between tokens to exceed MaxBytesReader (decoder reads until limit).
	large := "{" + strings.Repeat("\n", maxBodyBytes) + `"op":"add","a":1,"b":2}`
	req, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(large))
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("status %d want 413", res.StatusCode)
	}
}

func TestCalculate_MethodNotAllowed(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	req, _ := http.NewRequest(http.MethodGet, srv.URL, nil)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("status %d want 405", res.StatusCode)
	}
}

func TestCalculate_UnknownOp(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	body := `{"op":"nope","a":1,"b":2}`
	req, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("status %d want 400", res.StatusCode)
	}
	var out errorEnvelope
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	if out.Error.Code != "VALIDATION_ERROR" {
		t.Fatalf("code %q", out.Error.Code)
	}
}

func TestCalculate_EmptyBody(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	req, _ := http.NewRequest(http.MethodPost, srv.URL, nil)
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("status %d want 400", res.StatusCode)
	}
}

func TestCalculate_TrailingJSON(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(&CalculateHandler{Svc: app.CalculateService{}})
	t.Cleanup(srv.Close)

	body := `{"op":"add","a":1,"b":2}{}`
	req, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("status %d want 400", res.StatusCode)
	}
}

func TestFullStack_RequestIDAndCORS(t *testing.T) {
	t.Parallel()
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	ts := httptest.NewServer(NewHandler(log))
	t.Cleanup(ts.Close)

	body := `{"op":"multiply","a":3,"b":4}`
	req, _ := http.NewRequest(http.MethodPost, ts.URL+"/v1/calculate", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", "http://localhost:5173")
	req.Header.Set("X-Request-ID", "test-req-id-1")

	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.Header.Get("X-Request-ID") != "test-req-id-1" {
		t.Fatalf("echo X-Request-ID: got %q", res.Header.Get("X-Request-ID"))
	}
	if got := res.Header.Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Fatalf("CORS origin: %q", got)
	}
}
