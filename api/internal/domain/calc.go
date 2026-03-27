package domain

import (
	"errors"
	"math"
)

// Op names the binary operation for Calculate.
type Op string

const (
	OpAdd      Op = "add"
	OpSubtract Op = "subtract"
	OpMultiply Op = "multiply"
	OpDivide   Op = "divide"
)

var (
	// ErrDivisionByZero is returned when op is divide and b == 0.
	ErrDivisionByZero = errors.New("division by zero")
	// ErrUnknownOp is returned when op is not supported.
	ErrUnknownOp = errors.New("unknown operation")
)

// Calculate performs a binary float operation. Operands must be finite (not NaN/Inf).
func Calculate(op Op, a, b float64) (float64, error) {
	if !isFinite(a) || !isFinite(b) {
		return 0, ErrNonFiniteOperand
	}
	switch op {
	case OpAdd:
		return a + b, nil
	case OpSubtract:
		return a - b, nil
	case OpMultiply:
		return a * b, nil
	case OpDivide:
		if b == 0 {
			return 0, ErrDivisionByZero
		}
		return a / b, nil
	default:
		return 0, ErrUnknownOp
	}
}

// ParseOp normalizes and validates the operation string.
func ParseOp(s string) (Op, error) {
	switch Op(s) {
	case OpAdd, OpSubtract, OpMultiply, OpDivide:
		return Op(s), nil
	default:
		return "", ErrUnknownOp
	}
}

func isFinite(f float64) bool {
	return !math.IsNaN(f) && !math.IsInf(f, 0)
}
