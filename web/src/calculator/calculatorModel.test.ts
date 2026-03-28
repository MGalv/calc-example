import { describe, expect, it } from "vitest";
import { appendDigit, formatNum, parseDisplay } from "./calculatorModel";

describe("calculatorModel", () => {
  it("formatNum renders integers plainly", () => {
    expect(formatNum(42)).toBe("42");
  });

  it("parseDisplay treats incomplete input as 0", () => {
    expect(parseDisplay("-")).toBe(0);
    expect(parseDisplay(".")).toBe(0);
  });

  it("appendDigit avoids duplicate decimal", () => {
    expect(appendDigit("1.", ".", false).next).toBe("1.");
  });
});
