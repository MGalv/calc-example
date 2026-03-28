import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { calculate } from "../api/calculate";
import {
  appendDigit,
  flushRecoveryInReact,
  formatNum,
  parseDisplay,
  recoveryContext,
  scrollLineToEnd,
  setErrorFromUnknown,
  SYM,
  type BinaryOp,
} from "./calculatorModel";
import { resolvePercentKey } from "./percentSemantics";

export function useCalculator() {
  const [display, setDisplay] = useState("0");
  const [preview, setPreview] = useState("");
  const [accumulator, setAccumulator] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<BinaryOp | null>(null);
  const [overwrite, setOverwrite] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [litKey, setLitKey] = useState<string | null>(null);

  const previewScrollRef = useRef<HTMLDivElement>(null);
  const mainScrollRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    scrollLineToEnd(previewScrollRef.current);
  }, [preview]);

  useLayoutEffect(() => {
    scrollLineToEnd(mainScrollRef.current);
  }, [display]);

  useEffect(() => {
    const onResize = () => {
      scrollLineToEnd(previewScrollRef.current);
      scrollLineToEnd(mainScrollRef.current);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const clearShowsC = useMemo(() => {
    if (error) {
      return false;
    }
    const idleAllClear =
      accumulator === null &&
      pendingOp === null &&
      preview === "" &&
      display === "0" &&
      overwrite;
    const postEquals =
      accumulator === null && pendingOp === null && preview.includes("=");
    return !idleAllClear && !postEquals;
  }, [accumulator, pendingOp, preview, display, overwrite, error]);

  const flash = useCallback((keyId: string) => {
    setLitKey(keyId);
    window.setTimeout(() => setLitKey(null), 110);
  }, []);

  const prepareCtx = useCallback(
    (disp: string, ow: boolean, acc: number | null, pend: BinaryOp | null) => {
      const ctx = recoveryContext(error, disp, ow, acc, pend);
      flushRecoveryInReact(ctx, {
        setDisplay,
        setPreview,
        setAccumulator,
        setPendingOp,
        setOverwrite,
        setError,
      });
      return ctx;
    },
    [error],
  );

  const runUnary = useCallback(
    async (op: "sqrt" | "percent", keyId: string) => {
      const ctx = prepareCtx(display, overwrite, accumulator, pendingOp);
      flash(keyId);
      const v = parseDisplay(ctx.disp);
      setLoading(true);
      try {
        if (op === "percent") {
          const r = await resolvePercentKey(ctx.acc, ctx.pend, v, calculate);
          if (r.mode === "binary") {
            setDisplay(formatNum(r.newOperand));
            setOverwrite(true);
            setPreview(`${formatNum(r.acc)} ${SYM[r.pend]} ${formatNum(r.newOperand)}`);
            setAccumulator(r.acc);
            setPendingOp(r.pend);
          } else {
            setDisplay(formatNum(r.value));
            setOverwrite(true);
            setPreview(`${formatNum(v)}% → ${formatNum(r.value)}`);
            setAccumulator(null);
            setPendingOp(null);
          }
          return;
        }

        const r = await calculate({ op: "sqrt", a: v, b: 0 });
        setDisplay(formatNum(r));
        setOverwrite(true);
        setPreview(`√(${formatNum(v)})`);
        setAccumulator(null);
        setPendingOp(null);
      } catch (e) {
        setErrorFromUnknown(setError, e);
      } finally {
        setLoading(false);
      }
    },
    [accumulator, display, flash, overwrite, pendingOp, prepareCtx],
  );

  const evalBinary = useCallback(async (left: number, right: number, op: BinaryOp): Promise<number> => {
    return calculate({ op, a: left, b: right });
  }, []);

  const onEquals = useCallback(async () => {
    if (loading) {
      return;
    }
    const ctx = prepareCtx(display, overwrite, accumulator, pendingOp);
    flash("eq");
    if (ctx.acc === null || ctx.pend === null) {
      if (!ctx.hadError && preview !== "") {
        setPreview("");
      }
      return;
    }
    const right = parseDisplay(ctx.disp);
    setLoading(true);
    try {
      const r = await evalBinary(ctx.acc, right, ctx.pend);
      setPreview(`${formatNum(ctx.acc)} ${SYM[ctx.pend]} ${formatNum(right)} =`);
      setDisplay(formatNum(r));
      setAccumulator(null);
      setPendingOp(null);
      setOverwrite(true);
    } catch (e) {
      setErrorFromUnknown(setError, e);
    } finally {
      setLoading(false);
    }
  }, [accumulator, display, evalBinary, loading, overwrite, pendingOp, preview, flash, prepareCtx]);

  const onBinary = useCallback(
    async (op: BinaryOp, keyId: string) => {
      if (loading) {
        return;
      }
      const ctx = prepareCtx(display, overwrite, accumulator, pendingOp);
      flash(keyId);
      const input = parseDisplay(ctx.disp);

      if (ctx.acc !== null && ctx.pend !== null) {
        setLoading(true);
        try {
          const r = await evalBinary(ctx.acc, input, ctx.pend);
          setAccumulator(r);
          setPendingOp(op);
          setPreview(`${formatNum(r)} ${SYM[op]}`);
          setDisplay("0");
          setOverwrite(true);
        } catch (e) {
          setErrorFromUnknown(setError, e);
        } finally {
          setLoading(false);
        }
        return;
      }

      setAccumulator(input);
      setPendingOp(op);
      setPreview(`${formatNum(input)} ${SYM[op]}`);
      setDisplay("0");
      setOverwrite(true);
    },
    [accumulator, display, evalBinary, loading, overwrite, pendingOp, flash, prepareCtx],
  );

  const onDigit = useCallback(
    (d: string, keyId: string) => {
      if (loading) {
        return;
      }
      const ctx = prepareCtx(display, overwrite, accumulator, pendingOp);
      const startNewOperation =
        !ctx.hadError && ctx.acc === null && ctx.pend === null && preview !== "" && ctx.ow;
      if (startNewOperation) {
        setPreview("");
      }
      flash(keyId);
      const { next, overwrite: ow } = appendDigit(ctx.disp, d, ctx.ow);
      setDisplay(next);
      setOverwrite(ow);
    },
    [accumulator, display, loading, overwrite, pendingOp, preview, flash, prepareCtx],
  );

  const onDecimal = useCallback(
    (keyId: string) => {
      onDigit(".", keyId);
    },
    [onDigit],
  );

  const onAc = useCallback(
    (keyId: string) => {
      flash(keyId);
      setDisplay("0");
      setPreview("");
      setAccumulator(null);
      setPendingOp(null);
      setOverwrite(true);
      setError(null);
    },
    [flash],
  );

  const onClearEntry = useCallback(
    (keyId: string) => {
      flash(keyId);
      setDisplay("0");
      setOverwrite(true);
    },
    [flash],
  );

  const onClearOrAll = useCallback(
    (keyId: string) => {
      if (clearShowsC) {
        onClearEntry(keyId);
      } else {
        onAc(keyId);
      }
    },
    [clearShowsC, onClearEntry, onAc],
  );

  const onDel = useCallback(
    (keyId: string) => {
      if (loading) {
        return;
      }
      const ctx = prepareCtx(display, overwrite, accumulator, pendingOp);
      flash(keyId);
      const disp = ctx.disp;
      if (disp.length <= 1 || (disp.startsWith("-") && disp.length <= 2)) {
        setDisplay("0");
        setOverwrite(true);
        return;
      }
      setDisplay(disp.slice(0, -1));
      setOverwrite(false);
    },
    [accumulator, display, loading, overwrite, pendingOp, flash, prepareCtx],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) {
        return;
      }

      const run = (action: () => void) => {
        e.preventDefault();
        action();
      };

      if (e.key >= "0" && e.key <= "9") {
        run(() => onDigit(e.key, `d-${e.key}`));
        return;
      }
      switch (e.key) {
        case ".":
          run(() => onDecimal("dot"));
          break;
        case "+":
          run(() => void onBinary("add", "op-add"));
          break;
        case "-":
          run(() => void onBinary("subtract", "op-sub"));
          break;
        case "*":
        case "x":
        case "X":
          run(() => void onBinary("multiply", "op-mul"));
          break;
        case "/":
          run(() => void onBinary("divide", "op-div"));
          break;
        case "^":
          run(() => void onBinary("power", "op-pow"));
          break;
        case "Enter":
        case "=":
          run(() => void onEquals());
          break;
        case "Escape":
          run(() => onClearOrAll("clear"));
          break;
        case "Backspace":
          run(() => onDel("del"));
          break;
        case "%":
          run(() => void runUnary("percent", "pct"));
          break;
        case "c":
        case "C":
          run(() => onClearOrAll("clear"));
          break;
        case "s":
        case "S":
          run(() => void runUnary("sqrt", "sqrt"));
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDigit, onDecimal, onBinary, onEquals, onClearOrAll, onDel, runUnary]);

  const keyClass = (id: string, variant: "num" | "fn" | "op" | "ac" | "cyan") =>
    `calculator-key calculator-key--${variant}${litKey === id ? " calculator-key--lit" : ""}`;

  return {
    display,
    preview,
    error,
    loading,
    clearShowsC,
    previewScrollRef,
    mainScrollRef,
    keyClass,
    disabled: loading,
    onDigit,
    onDecimal,
    onBinary,
    onEquals,
    onClearOrAll,
    onDel,
    runUnary,
  };
}
