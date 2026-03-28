import "./calculator.css";
import { useCalculator } from "./useCalculator";

export function Calculator() {
  const {
    display,
    preview,
    error,
    clearShowsC,
    previewScrollRef,
    mainScrollRef,
    keyClass,
    disabled: dis,
    onDigit,
    onDecimal,
    onBinary,
    onEquals,
    onClearOrAll,
    onDel,
    runUnary,
  } = useCalculator();

  return (
    <div className="calculator-root">
      <div className="calculator-column">
        <div className="calculator-display">
          <div
            ref={previewScrollRef}
            className="calculator-scroll calculator-scroll--preview"
            data-testid="display-preview-scroll"
          >
            <div
              className="calculator-scroll__inner calculator-scroll__inner--preview"
              data-testid="display-preview"
              aria-live="polite"
            >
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
