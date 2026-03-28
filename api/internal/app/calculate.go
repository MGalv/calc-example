package app

import (
	"errors"

	"calc-excercise/api/internal/domain"
)

// Problem is a client-safe error suitable for JSON responses (no stack traces).
type Problem struct {
	Code    string
	Message string
	Status  int
}

// CalculateService applies domain rules and maps domain errors to stable API problems.
type CalculateService struct{}

// Run executes a binary operation. On failure, returns a non-nil *Problem.
func (CalculateService) Run(opStr string, a, b float64) (float64, *Problem) {
	op, err := domain.ParseOp(opStr)
	if err != nil {
		return 0, &Problem{
			Code:    "VALIDATION_ERROR",
			Message: "unknown or missing operation",
			Status:  400,
		}
	}
	res, err := domain.Calculate(op, a, b)
	if err == nil {
		return res, nil
	}
	switch {
	case errors.Is(err, domain.ErrDivisionByZero):
		return 0, &Problem{
			Code:    "DIVISION_BY_ZERO",
			Message: "division by zero is not allowed",
			Status:  422,
		}
	case errors.Is(err, domain.ErrNonFiniteOperand):
		return 0, &Problem{
			Code:    "VALIDATION_ERROR",
			Message: "operands must be finite numbers",
			Status:  400,
		}
	case errors.Is(err, domain.ErrNegativeSqrt):
		return 0, &Problem{
			Code:    "INVALID_OPERAND",
			Message: "square root of negative number is not allowed",
			Status:  422,
		}
	case errors.Is(err, domain.ErrNonFiniteResult):
		return 0, &Problem{
			Code:    "INVALID_RESULT",
			Message: "operation produced a non-finite result",
			Status:  422,
		}
	default:
		return 0, &Problem{
			Code:    "VALIDATION_ERROR",
			Message: err.Error(),
			Status:  400,
		}
	}
}
