import { type FormEvent, useCallback, useState } from "react";
import { ApiCalculateError, calculate, type Op } from "./api/calculate";

const OPS: { value: Op; label: string }[] = [
  { value: "add", label: "Add (+)" },
  { value: "subtract", label: "Subtract (−)" },
  { value: "multiply", label: "Multiply (×)" },
  { value: "divide", label: "Divide (÷)" },
];

function formatResult(n: number): string {
  if (Number.isInteger(n)) {
    return String(n);
  }
  return n.toLocaleString(undefined, { maximumFractionDigits: 12 });
}

export function App() {
  const [op, setOp] = useState<Op>("add");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [result, setResult] = useState<number | null>(null);
  const [clientHint, setClientHint] = useState<string | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setServerMessage(null);
      setClientHint(null);
      setResult(null);

      const as = a.trim();
      const bs = b.trim();
      if (as === "" || bs === "") {
        setClientHint("Enter both operands before calculating.");
        return;
      }

      const an = Number(as);
      const bn = Number(bs);
      if (Number.isNaN(an) || Number.isNaN(bn)) {
        setClientHint("Operands must be valid numbers (server validates range).");
        return;
      }

      setLoading(true);
      try {
        const value = await calculate({ op, a: an, b: bn });
        setResult(value);
      } catch (err) {
        if (err instanceof ApiCalculateError) {
          setServerMessage(err.message);
        } else {
          setServerMessage("Could not reach the server. Is the API running?");
        }
      } finally {
        setLoading(false);
      }
    },
    [a, b, op],
  );

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: "42rem" }}>
        <h1 className="title">Calculator</h1>
        <p className="subtitle is-6">
          Operations run on the server. This form only helps you enter values and shows responses.
        </p>

        <form onSubmit={onSubmit} noValidate>
          <div className="columns is-multiline is-mobile">
            <div className="column is-12-mobile is-4-tablet">
              <div className="field">
                <label className="label" htmlFor="calc-op">
                  Operation
                </label>
                <div className="control">
                  <div className="select is-fullwidth">
                    <select
                      id="calc-op"
                      data-testid="select-op"
                      value={op}
                      onChange={(e) => setOp(e.target.value as Op)}
                      disabled={loading}
                    >
                      {OPS.map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
            <div className="column is-6-mobile is-4-tablet">
              <div className="field">
                <label className="label" htmlFor="calc-a">
                  a
                </label>
                <div className="control">
                  <input
                    id="calc-a"
                    data-testid="input-a"
                    className="input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="First operand"
                    value={a}
                    onChange={(e) => setA(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>
            <div className="column is-6-mobile is-4-tablet">
              <div className="field">
                <label className="label" htmlFor="calc-b">
                  b
                </label>
                <div className="control">
                  <input
                    id="calc-b"
                    data-testid="input-b"
                    className="input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="Second operand"
                    value={b}
                    onChange={(e) => setB(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="field is-grouped">
            <div className="control">
              <button
                type="submit"
                className={`button is-primary ${loading ? "is-loading" : ""}`}
                aria-label="Calculate"
              >
                Calculate
              </button>
            </div>
          </div>
        </form>

        {clientHint ? (
          <div className="notification is-warning is-light mt-4" role="status">
            {clientHint}
          </div>
        ) : null}

        {serverMessage ? (
          <div className="notification is-danger is-light mt-4" role="alert">
            {serverMessage}
          </div>
        ) : null}

        {result !== null ? (
          <div className="box mt-4">
            <p className="heading">Result</p>
            <p className="title is-4" data-testid="calc-result">
              {formatResult(result)}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
