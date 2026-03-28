import type { CalculatePayload } from "../api/calculate";
import type { BinaryOp } from "./calculatorModel";

export type PercentKeyResult =
  | { mode: "unary"; value: number }
  | { mode: "binary"; newOperand: number; acc: number; pend: BinaryOp };

/**
 * Pure API-composition for the % key: unary `a/100`, or relative operand when `acc`/`pend` are set.
 * @see docs/PERCENT_TEST_MATRIX.md
 */
export async function resolvePercentKey(
  acc: number | null,
  pend: BinaryOp | null,
  displayValue: number,
  calc: (p: CalculatePayload) => Promise<number>,
): Promise<PercentKeyResult> {
  const pct = await calc({ op: "percent", a: displayValue, b: 0 });
  if (acc === null || pend === null) {
    return { mode: "unary", value: pct };
  }
  if (pend === "add" || pend === "subtract") {
    const newOperand = await calc({ op: "multiply", a: acc, b: pct });
    return { mode: "binary", newOperand, acc, pend };
  }
  return { mode: "binary", newOperand: pct, acc, pend };
}
