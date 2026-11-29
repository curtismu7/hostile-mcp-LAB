import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import App, { PAGES } from "./App.jsx";
import { catalog, mockFetch } from "./test/fixtures.js";

beforeEach(() => { window.location.hash = ""; localStorage.clear(); sessionStorage.clear(); vi.stubGlobal("fetch", vi.fn(mockFetch({ "GET /api/catalog": catalog, "GET /api/info": { source: "mock", realAvailable: false } }))); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the mode modal carries the hostile-on-purpose line over every page, and the old hostile-server banner is gone", async () => {
  render(<App />);
  await screen.findByTestId("mode-modal"); // it waits for /api/info: nothing shows while the mode is unknown
  for (const [id, label] of PAGES) {
    await userEvent.click(screen.getByRole("link", { name: label }));
    expect(screen.getByTestId("mode-modal")).toHaveAttribute("data-mode", "mock");
    expect(screen.getByTestId("mode-modal")).toHaveTextContent(/MOCK/);
    expect(screen.getByTestId("mode-modal")).toHaveTextContent(/deliberately hostile/i);
    expect(screen.getByTestId("mode-modal")).toHaveTextContent(/inert/i);
    expect(screen.queryByTestId("banner")).toBeNull();
    expect(document.querySelector("main > .banner")).toBeNull();
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    expect(window.location.hash).toBe(`#/${id}`);
  }
});

test("page order: the shell bar first, then main with the release-claim banner as its first child (the mode modal sits beside main)", async () => {
  render(<App />);
  await screen.findByTestId("mode-modal");
  const bar = document.querySelector("header.shell-bar");
  const main = document.querySelector("main#main");
  expect(bar).not.toBeNull();
  expect(bar.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(main.firstElementChild).toBe(screen.getByTestId("claim-banner"));
  expect(main.contains(screen.getByTestId("mode-modal"))).toBe(false);
  expect(within(bar).getByRole("navigation", { name: "Pages" })).toHaveClass("shell-nav");
  expect(within(bar).getByTestId("top-menu")).toHaveClass("shell-right");
  expect(within(bar).getByTestId("mode-badge")).toHaveTextContent("Mock");
});

test("the release-claim banner is on every page, and stays in presenter mode", async () => {
  render(<App />);
  const claim = /Ping release claim \(2026-11-02\), UNVERIFIED on our tenant/;
  const check = () => {
    expect(screen.getByTestId("claim-banner")).toHaveTextContent(claim);
    expect(screen.getByTestId("claim-banner")).toHaveTextContent(/no live mode/);
    expect(screen.getByTestId("claim-banner")).not.toHaveAttribute("data-admin-only");
  };
  for (const [, label] of PAGES) { await userEvent.click(screen.getByRole("link", { name: label })); check(); }
  await userEvent.click(screen.getByTestId("presenter"));
  expect(document.documentElement.dataset.present).toBe("1");
  for (const [, label] of PAGES) { await userEvent.click(screen.getByRole("link", { name: label })); check(); }
  expect(PAGES.map(([id]) => id)).toContain("gateway");
});

test("a skip link is the first tab stop, then the nav in order, then the toolbar; activating it focuses the main region", async () => {
  render(<App />);
  fireEvent.click(await screen.findByTestId("mode-modal-ok")); // the Mock modal takes focus when it opens; the page's own tab order is what this test is about
  const user = userEvent.setup();
  const order = [];
  for (let i = 0; i < 10; i++) { await user.tab(); order.push(document.activeElement.textContent); }
  expect(order).toEqual(["Skip to content", ...PAGES.map(([, l]) => l), "MockReal", "Present", "Talk track", "Help", "Reset", "AutoLightDark"].slice(0, 10));
  await user.click(screen.getByRole("link", { name: "Skip to content" }));
  expect(document.activeElement).toBe(document.getElementById("main"));
  expect(window.location.hash).toBe("");
});

test("the presenter toggle and the theme button set their flags on the document", async () => {
  render(<App />);
  await userEvent.click(screen.getByTestId("presenter"));
  expect(document.documentElement.dataset.present).toBe("1");
  await userEvent.click(screen.getByTestId("presenter"));
  expect(document.documentElement.dataset.present).toBeUndefined();
  await userEvent.selectOptions(screen.getByTestId("theme-select"), "light");
  expect(document.documentElement.dataset.theme).toBe("light");
  await userEvent.selectOptions(screen.getByTestId("theme-select"), "dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
});

test("the hosted build says Hosted, simulated in the Mock modal; the local build does not; no mock-banner element remains", async () => {
  vi.stubGlobal("fetch", vi.fn(mockFetch({ "GET /api/catalog": catalog, "GET /api/health": { mode: "mock-only" }, "GET /api/info": { source: "mock", realAvailable: false } })));
  render(<App />);
  await waitFor(() => expect(screen.getByTestId("mode-modal")).toHaveTextContent("Hosted, simulated: sample data only, nothing leaves this server"));
  expect(screen.getByTestId("mode-modal")).toHaveTextContent(/deliberately hostile/);
  expect(screen.queryByTestId("mock-banner")).toBeNull();
  cleanup();
  vi.stubGlobal("fetch", vi.fn(mockFetch({ "GET /api/catalog": catalog, "GET /api/health": { state: "ready" }, "GET /api/info": { source: "mock", realAvailable: false } })));
  render(<App />);
  await screen.findByTestId("mode-modal");
  expect(screen.getByTestId("mode-modal")).not.toHaveTextContent(/Hosted, simulated/);
});

test("Got it closes the modal for the session and a remount does not bring it back; the release-claim banner stays", async () => {
  const { unmount } = render(<App />);
  fireEvent.click(await screen.findByTestId("mode-modal-ok"));
  expect(screen.queryByTestId("mode-modal")).toBeNull();
  expect(screen.getByTestId("claim-banner")).toBeInTheDocument();
  unmount();
  render(<App />);
  await screen.findByTestId("claim-banner");
  expect(screen.queryByTestId("mode-modal")).toBeNull();
});

test("a server that says Real shows REAL (held /api/info: MOCK first), even after MOCK was dismissed", async () => {
  const { unmount } = render(<App />);
  fireEvent.click(await screen.findByTestId("mode-modal-ok"));
  unmount();
  let release;
  const held = new Promise((r) => { release = r; });
  const inner = mockFetch({ "GET /api/catalog": catalog, "GET /api/info": { source: "real", realAvailable: true } });
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => { if (url === "/api/info") await held; return inner(url, init); }));
  render(<App />);
  await screen.findByTestId("claim-banner");
  expect(screen.queryByTestId("mode-modal")).toBeNull(); // MOCK was dismissed
  release();
  await waitFor(() => expect(screen.getByTestId("mode-modal")).toHaveAttribute("data-mode", "real"));
  expect(screen.getByTestId("mode-modal")).toHaveTextContent(/stay simulated/);
});

test("no modal while the mode is unknown: a failed /api/info shows none", async () => {
  vi.stubGlobal("fetch", vi.fn(mockFetch({ "GET /api/catalog": catalog })));
  render(<App />);
  await screen.findByTestId("claim-banner");
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByTestId("mode-modal")).toBeNull();
});

test("the gateway card is mounted (and /api/gateway-check called) in Real only, never in Mock even when a gateway is configured", async () => {
  const calls = [];
  const run = (info) => {
    const inner = mockFetch({ "GET /api/catalog": catalog, "GET /api/info": info, "POST /api/gateway-check": { app: "hostile-mcp", caller: "x", gateway: "https://gw.example.invalid", listing: { ok: true, tools: [], ms: 1 } } });
    vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => { calls.push(`${init.method || "GET"} ${url}`); return inner(url, init); }));
    return render(<App />);
  };
  const mock = run({ source: "mock", realAvailable: true });
  await screen.findByTestId("mode-modal");
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByTestId("privilege-check")).toBeNull();
  expect(calls).not.toContain("POST /api/gateway-check");
  mock.unmount();
  run({ source: "real", realAvailable: true });
  await screen.findByTestId("privilege-check");
  await waitFor(() => expect(calls).toContain("POST /api/gateway-check"));
});
