import { describe, expect, it, vi } from "vitest";
import { resolvePercentKey } from "./percentSemantics";

describe("resolvePercentKey", () => {
  it("unary: divides display by 100", async () => {
    const calc = vi.fn().mockImplementation(async (p: { op: string; a: number }) => {
      if (p.op === "percent") {
        return p.a / 100;
      }
      throw new Error("unexpected");
    });
    const r = await resolvePercentKey(null, null, 25, calc);
    expect(r).toEqual({ mode: "unary", value: 0.25 });
    expect(calc).toHaveBeenCalledWith({ op: "percent", a: 25, b: 0 });
  });

  it("binary add: new operand is acc * (v/100)", async () => {
    const calc = vi.fn().mockImplementation(async (p: { op: string; a: number; b: number }) => {
      if (p.op === "percent") {
        return p.a / 100;
      }
      if (p.op === "multiply") {
        return p.a * p.b;
      }
      throw new Error("unexpected");
    });
    const r = await resolvePercentKey(200, "add", 10, calc);
    expect(r).toEqual({ mode: "binary", newOperand: 20, acc: 200, pend: "add" });
    expect(calc).toHaveBeenCalledTimes(2);
  });

  it("binary multiply: second operand is v/100", async () => {
    const calc = vi.fn().mockImplementation(async (p: { op: string; a: number }) => {
      if (p.op === "percent") {
        return p.a / 100;
      }
      throw new Error("unexpected");
    });
    const r = await resolvePercentKey(200, "multiply", 10, calc);
    expect(r).toEqual({ mode: "binary", newOperand: 0.1, acc: 200, pend: "multiply" });
  });
});
