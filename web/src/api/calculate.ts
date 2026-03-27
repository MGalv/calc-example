/**
 * Client for POST /v1/calculate. Server is the source of truth for math;
 * this module only serializes requests and maps HTTP + JSON errors.
 */

export type Op = "add" | "subtract" | "multiply" | "divide";

export interface CalculatePayload {
  op: Op;
  a: number;
  b: number;
}

export class ApiCalculateError extends Error {
  readonly code: string;
  readonly requestId: string;
  readonly status: number;

  constructor(code: string, message: string, requestId: string, status: number) {
    super(message);
    this.name = "ApiCalculateError";
    this.code = code;
    this.requestId = requestId;
    this.status = status;
  }
}

function calculateEndpoint(): string {
  const base = (import.meta.env.VITE_API_BASE ?? "").trim().replace(/\/$/, "");
  if (!base) {
    return "/v1/calculate";
  }
  return `${base}/v1/calculate`;
}

export async function calculate(payload: CalculatePayload): Promise<number> {
  const res = await fetch(calculateEndpoint(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiCalculateError(
      "INVALID_RESPONSE",
      "Server returned non-JSON",
      "",
      res.status,
    );
  }

  if (!res.ok) {
    const err = body as { error?: { code?: string; message?: string; request_id?: string } } | null;
    const code = err?.error?.code ?? "UNKNOWN";
    const message = err?.error?.message ?? (res.statusText || "Request failed");
    const requestId = err?.error?.request_id ?? "";
    throw new ApiCalculateError(code, message, requestId, res.status);
  }

  const data = body as { data?: { result?: number } } | null;
  const result = data?.data?.result;
  if (typeof result !== "number" || Number.isNaN(result)) {
    throw new ApiCalculateError(
      "INVALID_RESPONSE",
      "Missing result in response",
      "",
      res.status,
    );
  }

  return result;
}
