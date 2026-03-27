package domain

import "errors"

// ErrNonFiniteOperand indicates a or b was NaN or ±Inf.
var ErrNonFiniteOperand = errors.New("operand must be a finite number")
