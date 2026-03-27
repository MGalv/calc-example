import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

describe("App", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders calculator heading", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: /calculator/i })).toBeInTheDocument();
  });

  it("shows client hint when operands are empty", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/enter both operands/i);
  });

  it("submits and shows result from API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: { result: 9 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    render(<App />);
    fireEvent.change(screen.getByTestId("input-a"), { target: { value: "4" } });
    fireEvent.change(screen.getByTestId("input-b"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));

    await waitFor(() => {
      expect(screen.getByTestId("calc-result")).toHaveTextContent("9");
    });
  });

  it("shows server error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "DIVISION_BY_ZERO",
              message: "division by zero is not allowed",
              request_id: "x",
            },
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    render(<App />);
    fireEvent.change(screen.getByTestId("input-a"), { target: { value: "1" } });
    fireEvent.change(screen.getByTestId("input-b"), { target: { value: "0" } });
    fireEvent.change(screen.getByTestId("select-op"), { target: { value: "divide" } });
    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/division by zero/i);
    });
  });
});
