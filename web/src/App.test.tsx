import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

function mockFetchJson(data: unknown, status = 200) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("App", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders calculator display and keypad", () => {
    vi.stubGlobal("fetch", mockFetchJson({ data: { result: 0 } }));
    render(<App />);
    expect(screen.getByTestId("display-main")).toHaveTextContent("0");
    expect(screen.getByRole("group", { name: /calculator keypad/i })).toBeInTheDocument();
  });

  it("computes 4 + 5 = 9 via API and shows preview", async () => {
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
    fireEvent.click(screen.getByRole("button", { name: "4" }));
    fireEvent.click(screen.getByRole("button", { name: "+" }));
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    fireEvent.click(screen.getByRole("button", { name: "=" }));

    await waitFor(() => {
      expect(screen.getByTestId("display-main")).toHaveTextContent("9");
    });
    expect(screen.getByTestId("display-preview")).toHaveTextContent(/4\s*\+\s*5\s*=/);
  });

  it("shows server error in alert", async () => {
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
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    fireEvent.click(screen.getByRole("button", { name: "÷" }));
    fireEvent.click(screen.getByRole("button", { name: "0" }));
    fireEvent.click(screen.getByRole("button", { name: "=" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/division by zero/i);
    });
  });

  it("unary percent uses API and shows preview arrow", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        const body = init?.body ? (JSON.parse(String(init.body)) as { op: string; a: number }) : { op: "", a: 0 };
        if (body.op === "percent") {
          return new Response(JSON.stringify({ data: { result: body.a / 100 } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ data: { result: 0 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    fireEvent.click(screen.getByRole("button", { name: "%" }));

    await waitFor(() => {
      expect(screen.getByTestId("display-main")).toHaveTextContent("0.25");
    });
    expect(screen.getByTestId("display-preview")).toHaveTextContent(/25%\s*→\s*0\.25/);
  });
});
