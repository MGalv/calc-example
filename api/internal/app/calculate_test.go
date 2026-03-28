package app

import (
	"math"
	"testing"
)

func TestCalculateService_Run_Success(t *testing.T) {
	t.Parallel()
	var svc CalculateService
	res, prob := svc.Run("add", 2, 3)
	if prob != nil {
		t.Fatalf("unexpected problem: %+v", prob)
	}
	if res != 5 {
		t.Fatalf("result %v", res)
	}
}

func TestCalculateService_Run_Mapping(t *testing.T) {
	t.Parallel()
	var svc CalculateService
	tests := []struct {
		name       string
		op         string
		a, b       float64
		wantCode   string
		wantStatus int
	}{
		{"unknown op", "typo", 1, 2, "VALIDATION_ERROR", 400},
		{"divide by zero", "divide", 1, 0, "DIVISION_BY_ZERO", 422},
		{"negative sqrt", "sqrt", -1, 0, "INVALID_OPERAND", 422},
		{"non-finite operand a", "add", math.NaN(), 1, "VALIDATION_ERROR", 400},
		{"non-finite result", "power", 0, -1, "INVALID_RESULT", 422},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			_, prob := svc.Run(tt.op, tt.a, tt.b)
			if prob == nil {
				t.Fatal("expected problem")
			}
			if prob.Code != tt.wantCode {
				t.Errorf("code %q want %q", prob.Code, tt.wantCode)
			}
			if prob.Status != tt.wantStatus {
				t.Errorf("status %d want %d", prob.Status, tt.wantStatus)
			}
		})
	}
}
