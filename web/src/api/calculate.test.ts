import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiCalculateError, calculate } from "./calculate";

describe("calculate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("POSTs to /v1/calculate when VITE_API_BASE is unset", async () => {
    vi.stubEnv("VITE_API_BASE", "");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { result: 42 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const r = await calculate({ op: "add", a: 1, b: 2 });
    expect(r).toBe(42);
    expect(fetchMock).toHaveBeenCalledWith(
      "/v1/calculate",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ op: "add", a: 1, b: 2 }),
      }),
    );
  });

  it("uses absolute base from VITE_API_BASE", async () => {
    vi.stubEnv("VITE_API_BASE", "http://localhost:8080");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { result: 3 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await calculate({ op: "multiply", a: 2, b: 1.5 });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8080/v1/calculate",
      expect.anything(),
    );
  });

  it("throws ApiCalculateError on error envelope", async () => {
    vi.stubEnv("VITE_API_BASE", "");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "DIVISION_BY_ZERO",
              message: "division by zero is not allowed",
              request_id: "rid-1",
            },
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    let caught: unknown;
    try {
      await calculate({ op: "divide", a: 1, b: 0 });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ApiCalculateError);
    expect((caught as ApiCalculateError).code).toBe("DIVISION_BY_ZERO");
    expect((caught as ApiCalculateError).status).toBe(422);
  });

  it("throws INVALID_RESPONSE when body is not JSON", async () => {
    vi.stubEnv("VITE_API_BASE", "");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("not json", { status: 500, headers: { "Content-Type": "text/plain" } }),
      ),
    );
    await expect(calculate({ op: "add", a: 1, b: 1 })).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });

  it("throws INVALID_RESPONSE when result is missing", async () => {
    vi.stubEnv("VITE_API_BASE", "");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    await expect(calculate({ op: "add", a: 1, b: 1 })).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});
