package domain

import (
	"errors"
	"math"
	"testing"
)

func TestCalculate(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name    string
		op      Op
		a, b    float64
		want    float64
		wantErr error
	}{
		{"add", OpAdd, 2, 3, 5, nil},
		{"subtract", OpSubtract, 10, 4, 6, nil},
		{"multiply", OpMultiply, 7, 6, 42, nil},
		{"divide", OpDivide, 9, 3, 3, nil},
		{"divide by zero", OpDivide, 1, 0, 0, ErrDivisionByZero},
		{"nan", OpAdd, math.NaN(), 1, 0, ErrNonFiniteOperand},
		{"inf", OpAdd, 1, math.Inf(1), 0, ErrNonFiniteOperand},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			got, err := Calculate(tt.op, tt.a, tt.b)
			if tt.wantErr != nil {
				if err == nil || !errors.Is(err, tt.wantErr) {
					t.Fatalf("Calculate() err = %v, want %v", err, tt.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatalf("Calculate() unexpected err: %v", err)
			}
			if got != tt.want {
				t.Fatalf("Calculate() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestParseOp(t *testing.T) {
	t.Parallel()
	op, err := ParseOp("add")
	if err != nil || op != OpAdd {
		t.Fatalf("ParseOp(add) = %v, %v", op, err)
	}
	_, err = ParseOp("nope")
	if err != ErrUnknownOp {
		t.Fatalf("ParseOp(nope) err = %v, want ErrUnknownOp", err)
	}
}
