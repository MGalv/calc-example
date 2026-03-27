package phase0

import "testing"

func TestModulePath(t *testing.T) {
	if ModulePath != "calc-excercise/api" {
		t.Fatalf("unexpected ModulePath: %q", ModulePath)
	}
}
