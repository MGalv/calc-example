package domain

import "errors"

// ErrNonFiniteOperand indicates a or b was NaN or ±Inf.
var ErrNonFiniteOperand = errors.New("operand must be a finite number")

// ErrNonFiniteResult indicates the computed value is NaN or ±Inf (overflow or undefined operation).
var ErrNonFiniteResult = errors.New("result must be a finite number")
