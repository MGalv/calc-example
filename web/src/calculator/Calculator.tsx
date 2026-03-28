import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ApiCalculateError, calculate } from "../api/calculate";
import "./calculator.css";

type BinaryOp = "add" | "subtract" | "multiply" | "divide" | "power";

const SYM: Record<BinaryOp, string> = {
  add: "+",
  subtract: "−",
  multiply: "×",
  divide: "÷",
  power: "^",
};

function formatNum(n: number): string {
  if (!Number.isFinite(n)) {
    return "Error";
  }
  if (Number.isInteger(n) && Math.abs(n) < 1e15) {
    return String(n);
  }
  return n.toPrecision(12).replace(/\.?0+$/, "").replace(/e[+-]?0+$/, "");
}

function parseDisplay(s: string): number {
  const t = s.trim();
  if (t === "" || t === "-" || t === "." || t === "-.") {
    return 0;
  }
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}

function appendDigit(display: string, d: string, overwrite: boolean): { next: string; overwrite: boolean } {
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
function recoveryContext(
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

function flushRecoveryInReact(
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

function scrollLineToEnd(el: HTMLElement | null) {
  if (!el) {
    return;
  }
  el.scrollLeft = el.scrollWidth - el.clientWidth;
}

export function Calculator() {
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

  const runUnary = useCallback(
    async (op: "sqrt" | "percent", keyId: string) => {
      const ctx = recoveryContext(error, display, overwrite, accumulator, pendingOp);
      flushRecoveryInReact(ctx, {
        setDisplay,
        setPreview,
        setAccumulator,
        setPendingOp,
        setOverwrite,
        setError,
      });
      flash(keyId);
      const v = parseDisplay(ctx.disp);
      setLoading(true);
      try {
        const r = await calculate({ op, a: v, b: 0 });
        setDisplay(formatNum(r));
        setOverwrite(true);
        setPreview(op === "sqrt" ? `√(${formatNum(v)})` : `${formatNum(v)}%`);
        setAccumulator(null);
        setPendingOp(null);
      } catch (e) {
        if (e instanceof ApiCalculateError) {
          setError(e.message);
        } else {
          setError("Network error");
        }
      } finally {
        setLoading(false);
      }
    },
    [accumulator, display, error, flash, overwrite, pendingOp],
  );

  const evalBinary = useCallback(
    async (left: number, right: number, op: BinaryOp): Promise<number> => {
      return calculate({ op, a: left, b: right });
    },
    [],
  );

  const onEquals = useCallback(async () => {
    if (loading) {
      return;
    }
    const ctx = recoveryContext(error, display, overwrite, accumulator, pendingOp);
    flushRecoveryInReact(ctx, {
      setDisplay,
      setPreview,
      setAccumulator,
      setPendingOp,
      setOverwrite,
      setError,
    });
    flash("eq");
    if (ctx.acc === null || ctx.pend === null) {
      // Result line showing (e.g. after =) but no op in progress: Enter only clears preview.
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
      if (e instanceof ApiCalculateError) {
        setError(e.message);
      } else {
        setError("Network error");
      }
    } finally {
      setLoading(false);
    }
  }, [accumulator, display, error, evalBinary, loading, overwrite, pendingOp, preview, flash]);

  const onBinary = useCallback(
    async (op: BinaryOp, keyId: string) => {
      if (loading) {
        return;
      }
      const ctx = recoveryContext(error, display, overwrite, accumulator, pendingOp);
      flushRecoveryInReact(ctx, {
        setDisplay,
        setPreview,
        setAccumulator,
        setPendingOp,
        setOverwrite,
        setError,
      });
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
          if (e instanceof ApiCalculateError) {
            setError(e.message);
          } else {
            setError("Network error");
          }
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
    [accumulator, display, error, evalBinary, loading, overwrite, pendingOp, flash],
  );

  const onDigit = useCallback(
    (d: string, keyId: string) => {
      if (loading) {
        return;
      }
      const ctx = recoveryContext(error, display, overwrite, accumulator, pendingOp);
      flushRecoveryInReact(ctx, {
        setDisplay,
        setPreview,
        setAccumulator,
        setPendingOp,
        setOverwrite,
        setError,
      });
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
    [accumulator, display, error, loading, overwrite, pendingOp, preview, flash],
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
      const ctx = recoveryContext(error, display, overwrite, accumulator, pendingOp);
      flushRecoveryInReact(ctx, {
        setDisplay,
        setPreview,
        setAccumulator,
        setPendingOp,
        setOverwrite,
        setError,
      });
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
    [accumulator, display, error, loading, overwrite, pendingOp, flash],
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

  const dis = loading;

  return (
    <div className="calculator-root">
      <div className="calculator-column">
        <div className="calculator-display">
          <div
            ref={previewScrollRef}
            className="calculator-scroll calculator-scroll--preview"
            data-testid="display-preview-scroll"
          >
            <div className="calculator-scroll__inner calculator-scroll__inner--preview" data-testid="display-preview" aria-live="polite">
              {preview}
            </div>
          </div>
          <div ref={mainScrollRef} className="calculator-scroll calculator-scroll--main" data-testid="display-main-scroll">
            <div className="calculator-scroll__inner calculator-scroll__inner--main" data-testid="display-main">
              {display}
            </div>
          </div>
        </div>

        {error ? (
          <div className="calculator-error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="calculator-grid" role="group" aria-label="Calculator keypad">
          <span className="calculator-grid__pad" aria-hidden="true" />
          <span className="calculator-grid__pad" aria-hidden="true" />
          <span className="calculator-grid__pad" aria-hidden="true" />
          <button
            type="button"
            className={`${keyClass("clear", "ac")} calculator-grid__ac`}
            disabled={dis}
            aria-label={clearShowsC ? "Clear entry" : "All clear"}
            onClick={() => onClearOrAll("clear")}
          >
            {clearShowsC ? "C" : "AC"}
          </button>
          <span className="calculator-grid__pad" aria-hidden="true" />
          <span className="calculator-grid__col5-block" aria-hidden="true" />

          <button
            type="button"
            className={keyClass("op-pow", "cyan")}
            disabled={dis}
            onClick={() => void onBinary("power", "op-pow")}
            aria-label="Power"
          >
            ^
          </button>
          <button
            type="button"
            className={keyClass("sqrt", "fn")}
            disabled={dis}
            onClick={() => void runUnary("sqrt", "sqrt")}
          >
            √
          </button>
          <button
            type="button"
            className={keyClass("pct", "fn")}
            disabled={dis}
            onClick={() => void runUnary("percent", "pct")}
          >
            %
          </button>
          <button
            type="button"
            className={keyClass("del", "fn")}
            disabled={dis}
            onClick={() => onDel("del")}
            aria-label="Delete"
          >
            ⌫
          </button>

          {["7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              className={keyClass(`d-${d}`, "num")}
              disabled={dis}
              onClick={() => onDigit(d, `d-${d}`)}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            className={keyClass("op-add", "op")}
            disabled={dis}
            onClick={() => void onBinary("add", "op-add")}
          >
            +
          </button>

          {["4", "5", "6"].map((d) => (
            <button
              key={d}
              type="button"
              className={keyClass(`d-${d}`, "num")}
              disabled={dis}
              onClick={() => onDigit(d, `d-${d}`)}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            className={keyClass("op-sub", "op")}
            disabled={dis}
            onClick={() => void onBinary("subtract", "op-sub")}
          >
            −
          </button>

          {["1", "2", "3"].map((d) => (
            <button
              key={d}
              type="button"
              className={keyClass(`d-${d}`, "num")}
              disabled={dis}
              onClick={() => onDigit(d, `d-${d}`)}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            className={keyClass("op-mul", "op")}
            disabled={dis}
            onClick={() => void onBinary("multiply", "op-mul")}
          >
            ×
          </button>

          <button
            type="button"
            className={keyClass("dot", "cyan")}
            disabled={dis}
            onClick={() => onDecimal("dot")}
          >
            .
          </button>
          <button
            type="button"
            className={keyClass("d-0", "num")}
            disabled={dis}
            onClick={() => onDigit("0", "d-0")}
          >
            0
          </button>
          <button
            type="button"
            className={keyClass("eq", "cyan")}
            disabled={dis}
            onClick={() => void onEquals()}
          >
            =
          </button>
          <button
            type="button"
            className={keyClass("op-div", "op")}
            disabled={dis}
            onClick={() => void onBinary("divide", "op-div")}
          >
            ÷
          </button>
        </div>
      </div>

      <p className="calculator-hint">
        Keyboard: digits, . + − * / x X ^ , Enter = , Esc / C = clear , Backspace ⌫ , % , s = √
      </p>
    </div>
  );
}
