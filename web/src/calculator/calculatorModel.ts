import { ApiCalculateError } from "../api/calculate";

export type BinaryOp = "add" | "subtract" | "multiply" | "divide" | "power";

export const SYM: Record<BinaryOp, string> = {
  add: "+",
  subtract: "−",
  multiply: "×",
  divide: "÷",
  power: "^",
};

export function formatNum(n: number): string {
  if (!Number.isFinite(n)) {
    return "Error";
  }
  if (Number.isInteger(n) && Math.abs(n) < 1e15) {
    return String(n);
  }
  return n.toPrecision(12).replace(/\.?0+$/, "").replace(/e[+-]?0+$/, "");
}

export function parseDisplay(s: string): number {
  const t = s.trim();
  if (t === "" || t === "-" || t === "." || t === "-.") {
    return 0;
  }
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

export function appendDigit(
  display: string,
  d: string,
  overwrite: boolean,
): { next: string; overwrite: boolean } {
  if (overwrite) {
    if (d === ".") {
      return { next: "0.", overwrite: false };
    }
    return { next: d === "0" ? "0" : d, overwrite: false };
  }
  if (d === "." && display.includes(".")) {
    return { next: display, overwrite: false };
  }
  if (display === "0" && d !== ".") {
    return { next: d, overwrite: false };
  }
  return { next: display + d, overwrite: false };
}

/** After a failed API call, the next key acts like AC (same as when the clear key shows AC), then applies that key. */
export function recoveryContext(
  err: string | null,
  display: string,
  overwrite: boolean,
  accumulator: number | null,
  pendingOp: BinaryOp | null,
): {
  hadError: boolean;
  disp: string;
  ow: boolean;
  acc: number | null;
  pend: BinaryOp | null;
} {
  if (err != null) {
    return { hadError: true, disp: "0", ow: true, acc: null, pend: null };
  }
  return { hadError: false, disp: display, ow: overwrite, acc: accumulator, pend: pendingOp };
}

export function flushRecoveryInReact(
  ctx: { hadError: boolean },
  set: {
    setDisplay: (s: string) => void;
    setPreview: (s: string) => void;
    setAccumulator: (n: number | null) => void;
    setPendingOp: (o: BinaryOp | null) => void;
    setOverwrite: (b: boolean) => void;
    setError: (e: string | null) => void;
  },
) {
  if (!ctx.hadError) {
    return;
  }
  set.setDisplay("0");
  set.setPreview("");
  set.setAccumulator(null);
  set.setPendingOp(null);
  set.setOverwrite(true);
  set.setError(null);
}

export function setErrorFromUnknown(setError: (msg: string | null) => void, err: unknown) {
  if (err instanceof ApiCalculateError) {
    setError(err.message);
  } else {
    setError("Network error");
  }
}

export function scrollLineToEnd(el: HTMLElement | null) {
  if (!el) {
    return;
  }
  el.scrollLeft = el.scrollWidth - el.clientWidth;
}
