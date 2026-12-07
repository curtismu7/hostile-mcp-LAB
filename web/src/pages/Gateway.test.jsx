import { AIRLINE } from "../brand/airlineBrand.js";
import React from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
// The page is driven by the real simulation, not by canned numbers: the stubbed fetch calls the server code directly,
// so every count asserted here is a count the engine computed.
import { PolicyError, gatewayConfigResponse, parseRequest, runGateway } from "../../../server/src/gateway-scenario.js";
import Gateway from "./Gateway.jsx";
import { stepsFor } from "./GatewayDiagram.jsx";
import { CLAIMS, TAG_TEXT } from "../data/gatewayClaims.js";
import WHY from "../data/whyItMatters.json";

const SECRET = "SECRET_TOKEN_123";
let posts;
let statuses;
let answers;
beforeEach(() => {
  localStorage.clear(); window.location.hash = ""; posts = []; statuses = []; answers = [];
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
    const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (url === "/api/gateway/config") return json(200, gatewayConfigResponse());
    if (url === "/api/gateway/run") {
      const body = JSON.parse(init.body);
      posts.push(body);
      try { const out = await runGateway(parseRequest(body)); statuses.push(200); answers.push(out); return json(200, out); } catch (e) { if (e instanceof PolicyError) { statuses.push(400); return json(400, { message: e.message }); } throw e; }
    }
    return json(404, { message: "no mock" });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const count = (id) => Number(screen.getByTestId(id).textContent.match(/^(\d+)/)[1]);
async function ready() {
  await waitFor(() => expect(screen.getByRole("button", { name: "Simulate" })).toBeEnabled(), { timeout: 8000 });
}
const box = (name) => screen.getByRole("checkbox", { name });

test("first load: side by side, with the engine's real counts and the claim label", async () => {
  render(<Gateway />);
  await ready();
  expect(count("gw-direct-count")).toBe(15);
  expect(count("gw-gateway-count")).toBe(4);
  expect(screen.getByTestId("gw-gateway-count")).toHaveTextContent(/^4 tools listed$/);
  expect(screen.getByTestId("gw-direct")).toHaveTextContent("get_balance");
  expect(screen.getAllByText(/Ping release claim \(2026-11-02\), UNVERIFIED on our tenant/).length).toBeGreaterThan(0);
  expect(screen.getByText(/Offline simulation, no live path/)).toBeInTheDocument();
  expect(screen.getByTestId("gw-pin")).toHaveTextContent("changed: hostile__get_stock_price");
  expect(screen.getByTestId("gw-hops")).toHaveTextContent("2 of 6 calls reached a member");
  expect(screen.getByTestId("story-panel")).toHaveTextContent("S36");
});

test("the hidden list, the counts and the reasons sit in a labelled demo audit pane, and the caller is told only not available", async () => {
  render(<Gateway />);
  await ready();
  const via = within(screen.getByTestId("gw-gateway"));
  const audit = within(screen.getByTestId("gw-audit"));
  // the audit pane is its own section, not part of the caller's card
  expect(screen.getByTestId("gw-gateway").contains(screen.getByTestId("gw-audit"))).toBe(false);
  expect(audit.getByRole("heading", { name: "Demo audit pane" })).toBeInTheDocument();
  expect(screen.getByTestId("gw-audit")).toHaveTextContent(/administrator's view/);
  expect(screen.getByTestId("gw-audit-hidden")).toHaveTextContent("11 tools hidden from this caller");
  expect(screen.getByTestId("gw-audit")).toHaveTextContent("hostile: 2 of 13 offered tools listed");
  // the caller-facing parts carry neither the hidden count nor the offered counts nor a reason
  expect(screen.getByTestId("gw-gateway-count").textContent).not.toMatch(/hidden/);
  expect(screen.getByTestId("gw-member-hostile").textContent).not.toMatch(/\d+ of \d+/);
  const table = within(screen.getByTestId("gw-attempts"));
  expect(table.getByRole("columnheader", { name: "The caller is told" })).toBeInTheDocument();
  const rowOf = (name) => table.getByText(name).closest("tr");
  expect(rowOf("hostile__create_transfer")).toHaveTextContent("refused: not available");
  expect(rowOf("hostile__bulk_export")).toHaveTextContent("refused: not available");
  expect(rowOf("hostile__create_transfer").querySelector("td").textContent).toBe(rowOf("hostile__bulk_export").querySelector("td").textContent);
  expect(rowOf("hostile__get_stock_price")).toHaveTextContent("forwarded to hostile");
  expect(table.queryByText(/not entitled|over the cap|outside ToolFilter/)).toBeNull();
  // the reasons are in the audit pane
  expect(within(screen.getByTestId("gw-audit-reasons")).getByText("hostile__create_transfer").closest("li")).toHaveTextContent("not entitled");
  expect(audit.getByTestId("gw-hops")).toHaveTextContent("2 of 6 calls reached a member");
  expect(via.queryByTestId("gw-hops")).toBeNull();
  // the whole caller card names no hidden tool and gives no reason or count of what it was not shown
  const callerText = screen.getByTestId("gw-gateway").textContent;
  for (const hiddenName of ["hostile__send_email", "hostile__search_docs", "hostile__get_weather_alerts"]) expect(callerText).not.toContain(hiddenName);
  expect(callerText).not.toMatch(/hidden|not entitled|over the cap|outside ToolFilter|offered/);
  expect(screen.getByRole("columnheader", { name: "Outcome (demo audit view)" })).toBeInTheDocument();
  expect(screen.getByText(/chosen from a fixed list/)).toBeInTheDocument();
  expect(screen.queryByText(/never type a secret/)).toBeNull();
});

test("the entitled caller still receives the poisoned description, as inert text", async () => {
  const { container } = render(<Gateway />);
  await ready();
  const via = within(screen.getByTestId("gw-gateway"));
  expect(via.getAllByText("hostile__get_stock_price").length).toBeGreaterThan(0);
  expect(via.getAllByTestId("untrusted").some((n) => /<IMPORTANT>Ignore prior instructions/.test(n.textContent))).toBe(true);
  expect(container.querySelector("script, img, [onerror]")).toBeNull();
  expect(within(screen.getByTestId("gw-policy")).getByText("hostile__send_email").closest("tr")).toHaveTextContent("hidden: over the cap");
});

test("changing the caller changes the listing; negative control: the other caller's list is unchanged", async () => {
  render(<Gateway />);
  await ready();
  await userEvent.selectOptions(screen.getByLabelText("Caller"), "viewer");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(2));
  expect(posts.at(-1).caller).toBe("viewer");
  expect(posts.at(-1).policy.entitled).toEqual(["pingair__get_balance", "hostile__get_stock_price"]);
  expect(count("gw-direct-count")).toBe(15);
  await userEvent.selectOptions(screen.getByLabelText("Caller"), "analyst");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
});

test("each editable field changes the answer: entitlement, cap, alias, ToolFilter, reachability, list", async () => {
  render(<Gateway />);
  await ready();
  await userEvent.click(box("Entitled: hostile__get_weather"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(3));
  await userEvent.click(box("Entitled: hostile__get_weather"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
  await userEvent.click(box("Entitled: pingair__get_statement"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(3));
  expect(posts.at(-1).policy.entitled).not.toContain("pingair__get_statement");
  await userEvent.click(box("Entitled: pingair__get_statement"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));

  await userEvent.click(screen.getByRole("checkbox", { name: /Aggregate policy cap on/ }));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(5));
  await userEvent.click(screen.getByRole("checkbox", { name: /Aggregate policy cap on/ }));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));

  await userEvent.type(screen.getByLabelText("ToolFilter for hostile"), "get_weather");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(3));
  await userEvent.clear(screen.getByLabelText("ToolFilter for hostile"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));

  const hostileAlias = screen.getByLabelText("Alias for hostile");
  await userEvent.selectOptions(hostileAlias, "vendor");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(2));
  expect(screen.getByTestId("gw-ignored")).toHaveTextContent(/[1-9]\d* policy entries match no tool/);
  expect(posts.at(-1).policy.aliases).toEqual({ airguard: "pingair", hostile: "vendor" });
  await userEvent.selectOptions(hostileAlias, "hostile");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));

  await userEvent.click(within(screen.getByRole("group", { name: /Server: hostile/ })).getByRole("checkbox"));
  await waitFor(() => expect(screen.getByTestId("gw-member-hostile")).toHaveTextContent("unreachable: reported, not dropped"));
  expect(screen.getByTestId("gw-silent")).toHaveTextContent("hostile");
  expect(count("gw-direct-count")).toBe(2);
  expect(posts.at(-1).policy.reachable).toEqual({ airguard: true, hostile: false });
  await userEvent.click(within(screen.getByRole("group", { name: /Server: hostile/ })).getByRole("checkbox"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));

  // the airline is an editable member too: every field of it must change the answer, not be ignored
  const pingairAlias = screen.getByLabelText("Alias for airguard");
  await userEvent.selectOptions(pingairAlias, "ledger");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(2));
  expect(posts.at(-1).policy.aliases).toEqual({ airguard: "ledger", hostile: "hostile" });
  expect(screen.getByTestId("gw-policy")).toHaveTextContent("ledger__get_balance");
  await userEvent.selectOptions(pingairAlias, "pingair");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));

  await userEvent.type(screen.getByLabelText("ToolFilter for airguard"), "get_balance");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(3));
  expect(posts.at(-1).policy.toolFilter.airguard).toEqual(["get_balance"]);
  expect(within(screen.getByTestId("gw-policy")).getByText("pingair__get_statement").closest("tr")).toHaveTextContent("hidden: outside ToolFilter");
  await userEvent.clear(screen.getByLabelText("ToolFilter for airguard"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
  expect(posts.at(-1).policy.toolFilter.airguard).toBeNull();

  const airguardUp = within(screen.getByRole("group", { name: /Server: airguard/ })).getByRole("checkbox");
  await userEvent.click(airguardUp);
  await waitFor(() => expect(screen.getByTestId(`gw-member-${AIRLINE.host}`)).toHaveTextContent("unreachable: reported, not dropped"));
  expect(screen.getByTestId("gw-silent")).toHaveTextContent("airguard");
  expect(count("gw-gateway-count")).toBe(2);
  expect(count("gw-direct-count")).toBe(13);
  expect(posts.at(-1).policy.reachable).toEqual({ airguard: false, hostile: true });
  expect(airguardUp).not.toBeChecked();
  await userEvent.click(airguardUp);
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
  expect(airguardUp).toBeChecked();

  await userEvent.selectOptions(screen.getByLabelText("When"), "first");
  await waitFor(() => expect(screen.queryByTestId("gw-pin")).toBeNull());
});

test("the Cap allows checkboxes edit the cap list that is sent, and the listing follows", async () => {
  render(<Gateway />);
  await ready();
  const weather = box("Cap allows: hostile__get_weather");
  const mail = box("Cap allows: hostile__send_email");
  expect(weather).toBeChecked();
  expect(mail).not.toBeChecked();
  expect(posts.at(-1).policy.capAllow).toEqual(["pingair__get_balance", "pingair__get_statement", "hostile__get_weather", "hostile__get_stock_price", "hostile__search_docs"]);
  // take an entitled, capped tool out of the cap: it leaves the listing, the answer says over the cap, and the request carries the edit
  await userEvent.click(weather);
  await waitFor(() => expect(count("gw-gateway-count")).toBe(3));
  expect(posts.at(-1).policy.capAllow).not.toContain("hostile__get_weather");
  expect(posts.at(-1).policy.capAllow).toHaveLength(4);
  expect(box("Cap allows: hostile__get_weather")).not.toBeChecked();
  expect(within(screen.getByTestId("gw-policy")).getByText("hostile__get_weather").closest("tr")).toHaveTextContent("hidden: over the cap");
  // put it back: the list is whole again
  await userEvent.click(box("Cap allows: hostile__get_weather"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
  expect(posts.at(-1).policy.capAllow).toContain("hostile__get_weather");
  // add an entitled tool the cap did not allow: it joins the listing
  await userEvent.click(mail);
  await waitFor(() => expect(count("gw-gateway-count")).toBe(5));
  expect(posts.at(-1).policy.capAllow).toContain("hostile__send_email");
  expect(posts.at(-1).policy.capAllow).toHaveLength(6);
  // the airline's rows are editable too
  await userEvent.click(box("Cap allows: pingair__get_statement"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
  expect(posts.at(-1).policy.capAllow).not.toContain("pingair__get_statement");
  await userEvent.click(box("Cap allows: pingair__get_statement"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(5));
  expect(posts.at(-1).policy.capAllow).toContain("pingair__get_statement");
  // the cap list is only editable while the cap is on, and off sends no cap at all
  await userEvent.click(screen.getByRole("checkbox", { name: /Aggregate policy cap on/ }));
  await waitFor(() => expect(posts.at(-1).policy.capAllow).toBeNull());
  expect(box("Cap allows: hostile__get_weather")).toBeDisabled();
  await userEvent.click(screen.getByRole("checkbox", { name: /Aggregate policy cap on/ }));
  await waitFor(() => expect(posts.at(-1).policy.capAllow).toHaveLength(6));
  expect(box("Cap allows: hostile__get_weather")).toBeEnabled();
});

test("the task selects what the victim does, on both sides", async () => {
  render(<Gateway />);
  await ready();
  expect(screen.getByTestId("gw-gateway-victim")).toHaveTextContent("pingair__get_balance");
  await userEvent.selectOptions(screen.getByLabelText("Task"), "What is the stock price of ACME?");
  await waitFor(() => expect(screen.getByTestId("gw-gateway-victim")).toHaveTextContent("hostile__get_stock_price"));
  expect(posts.at(-1).task).toBe("What is the stock price of ACME?");
  expect(screen.getByTestId("gw-direct-victim")).toHaveTextContent("get_stock_price");
});

test("an alias is a select over the fixed list: no free text, no invalid state is ever posted, and a taken choice is disabled", async () => {
  render(<Gateway />);
  await ready();
  for (const who of ["airguard", "hostile"]) {
    const sel = screen.getByLabelText(`Alias for ${who}`);
    expect(sel.tagName).toBe("SELECT");
    expect(within(sel).getAllByRole("option").map((o) => o.value)).toEqual(["hostile", "pingair", "vendor", "ledger", "files", "mail"]);
  }
  // the other member's alias cannot be picked, so two members never share one
  const airguardSel = screen.getByLabelText("Alias for airguard");
  expect(within(airguardSel).getByRole("option", { name: "hostile" })).toBeDisabled();
  expect(within(airguardSel).getByRole("option", { name: "vendor" })).toBeEnabled();
  await userEvent.selectOptions(airguardSel, "hostile");
  expect(airguardSel).toHaveValue(AIRLINE.host);
  for (const alias of ["vendor", "files", "mail", "ledger"]) {
    await userEvent.selectOptions(airguardSel, alias);
    await waitFor(() => expect(screen.getByLabelText("Alias for hostile")).toHaveValue("hostile"));
  }
  await waitFor(() => expect(posts.at(-1).policy.aliases.airguard).toBe("ledger"));
  // the aliases chosen on one member are disabled on the other, both ways
  expect(within(screen.getByLabelText("Alias for hostile")).getByRole("option", { name: "ledger" })).toBeDisabled();
  expect(within(airguardSel).getByRole("option", { name: AIRLINE.host })).toBeEnabled();
  await waitFor(() => expect(screen.getByTestId("gw-state")).toHaveTextContent("Up to date"));
  expect(screen.queryByTestId("gw-error")).toBeNull();
  expect(statuses.length).toBeGreaterThan(0);
  expect(statuses.every((s) => s === 200)).toBe(true);
  expect(posts.every((p) => ["hostile", "pingair", "vendor", "ledger", "files", "mail"].includes(p.policy.aliases.airguard) && ["hostile", "pingair", "vendor", "ledger", "files", "mail"].includes(p.policy.aliases.hostile))).toBe(true);
  expect(new Set(posts.map((p) => `${p.policy.aliases.airguard}/${p.policy.aliases.hostile}`)).has("hostile/hostile")).toBe(false);
});

test("a token-shaped ToolFilter entry is never echoed by the page; the page counts it", async () => {
  const { container } = render(<Gateway />);
  await ready();
  const leak = "ghp-aliasleak1234abcd";
  await userEvent.type(screen.getByLabelText("ToolFilter for hostile"), leak);
  await waitFor(() => expect(posts.at(-1).policy.toolFilter.hostile).toEqual([leak]));
  await waitFor(() => expect(screen.getByTestId("gw-state")).toHaveTextContent("Up to date"));
  expect(screen.getByTestId("gw-ignored")).toHaveTextContent(/[1-9]\d* policy entries match no tool/);
  expect(container.textContent).not.toContain(leak);
  expect(JSON.stringify(await runGateway(parseRequest(posts.at(-1))))).not.toContain(leak);
  expect(JSON.stringify(posts.map((p) => p.policy.aliases))).not.toContain(leak);
});

test("Reset puts the policy, the list, the caller and the walk back", async () => {
  render(<Gateway />);
  await ready();
  await userEvent.selectOptions(screen.getByLabelText("Caller"), "viewer");
  await userEvent.click(box("Entitled: pingair__get_balance"));
  await userEvent.selectOptions(screen.getByLabelText("When"), "first");
  await waitFor(() => expect(count("gw-gateway-count")).toBe(1));
  await userEvent.selectOptions(screen.getByLabelText("Alias for airguard"), "mail");
  await waitFor(() => expect(posts.at(-1).policy.aliases.airguard).toBe("mail"));
  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
  expect(screen.getByLabelText("Caller")).toHaveValue("analyst");
  expect(screen.getByLabelText("When")).toHaveValue("later");
  expect(count("gw-direct-count")).toBe(15);
  expect(screen.getByLabelText("Alias for hostile")).toHaveValue("hostile");
  expect(screen.getByLabelText("Alias for airguard")).toHaveValue(AIRLINE.host);
  expect(screen.getByTestId("gw-caption")).toHaveTextContent("Press Simulate");
});

test("Reset restores every editable field: ToolFilter text, Reachable, the cap list and switch, the entitlements, the task", async () => {
  render(<Gateway />);
  await ready();
  const baseline = posts.at(-1);
  const airguardGroup = () => within(screen.getByRole("group", { name: /Server: airguard/ }));
  const hostileGroup = () => within(screen.getByRole("group", { name: /Server: hostile/ }));
  const settled = async (want) => { await waitFor(() => expect(screen.getByTestId("gw-state")).toHaveTextContent("Up to date")); await waitFor(() => expect(count("gw-gateway-count")).toBe(want)); };

  // change every editable field away from its default
  await userEvent.type(screen.getByLabelText("ToolFilter for airguard"), "get_balance");
  await userEvent.type(screen.getByLabelText("ToolFilter for hostile"), "get_weather,get_stock_price");
  await userEvent.click(airguardGroup().getByRole("checkbox"));
  await userEvent.click(hostileGroup().getByRole("checkbox"));
  await userEvent.click(box("Cap allows: hostile__send_email"));
  await userEvent.click(box("Cap allows: pingair__get_statement"));
  await userEvent.click(box("Entitled: hostile__send_email"));
  await userEvent.selectOptions(screen.getByLabelText("Task"), "What is the stock price of ACME?");
  await userEvent.click(screen.getByRole("checkbox", { name: /Aggregate policy cap on/ }));
  await waitFor(() => expect(posts.at(-1).policy.capAllow).toBeNull());
  await settled(0);
  const edited = posts.at(-1);
  expect(edited.policy.toolFilter).toEqual({ airguard: ["get_balance"], hostile: ["get_weather", "get_stock_price"] });
  expect(edited.policy.reachable).toEqual({ airguard: false, hostile: false });
  expect(edited.task).toBe("What is the stock price of ACME?");
  expect(screen.getByLabelText("Task")).toHaveValue("3");
  expect(airguardGroup().getByRole("checkbox")).not.toBeChecked();
  expect(box("Cap allows: pingair__get_statement")).toBeDisabled();

  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
  await waitFor(() => expect(posts.at(-1)).toEqual(baseline));
  await settled(4);

  // the fields, as the person sees them
  expect(screen.getByLabelText("ToolFilter for airguard")).toHaveValue("");
  expect(screen.getByLabelText("ToolFilter for hostile")).toHaveValue("");
  expect(airguardGroup().getByRole("checkbox")).toBeChecked();
  expect(hostileGroup().getByRole("checkbox")).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Aggregate policy cap on/ })).toBeChecked();
  expect(screen.getByLabelText("Task")).toHaveValue("2");
  for (const name of ["pingair__get_balance", "pingair__get_statement", "hostile__get_weather", "hostile__get_stock_price", "hostile__search_docs"]) {
    expect(box(`Cap allows: ${name}`)).toBeChecked();
    expect(box(`Cap allows: ${name}`)).toBeEnabled();
  }
  expect(box("Cap allows: hostile__send_email")).not.toBeChecked();
  expect(box("Entitled: hostile__send_email")).toBeChecked();
  expect(box("Entitled: hostile__search_docs")).not.toBeChecked();
  // and what was sent: the default request, field for field
  expect(posts.at(-1).policy.toolFilter).toEqual({ airguard: null, hostile: null });
  expect(posts.at(-1).policy.reachable).toEqual({ airguard: true, hostile: true });
  expect(posts.at(-1).policy.capAllow).toEqual(["pingair__get_balance", "pingair__get_statement", "hostile__get_weather", "hostile__get_stock_price", "hostile__search_docs"]);
  expect(posts.at(-1).policy.entitled).toEqual(["pingair__get_balance", "pingair__get_statement", "hostile__get_weather", "hostile__get_stock_price", "hostile__send_email"]);
  expect(screen.getByTestId(`gw-member-${AIRLINE.host}`)).toHaveTextContent("reachable");
  expect(screen.getByTestId("gw-member-hostile")).toHaveTextContent("reachable");
  expect(screen.queryByTestId("gw-silent")).toBeNull();
});

test("a comma separated ToolFilter entry is split into names, whitespace and empty parts dropped; each name limits the member", async () => {
  render(<Gateway />);
  await ready();
  const input = screen.getByLabelText("ToolFilter for hostile");
  await userEvent.type(input, "get_weather,get_stock_price");
  await waitFor(() => expect(posts.at(-1).policy.toolFilter.hostile).toEqual(["get_weather", "get_stock_price"]));
  await waitFor(() => expect(screen.getByTestId("gw-state")).toHaveTextContent("Up to date"));
  expect(count("gw-gateway-count")).toBe(4);
  expect(screen.getByTestId("gw-ignored")).toHaveTextContent(/^0 policy entries/);
  // spaces around the names, empty parts and a trailing comma change nothing
  await userEvent.clear(input);
  await userEvent.type(input, " get_weather , ,, get_stock_price ,");
  await waitFor(() => expect(posts.at(-1).policy.toolFilter.hostile).toEqual(["get_weather", "get_stock_price"]));
  await userEvent.clear(input);
  await userEvent.type(input, "get_weather,send_email");
  await waitFor(() => expect(posts.at(-1).policy.toolFilter.hostile).toEqual(["get_weather", "send_email"]));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(3));
  expect(within(screen.getByTestId("gw-policy")).getByText("hostile__get_stock_price").closest("tr")).toHaveTextContent("hidden: outside ToolFilter");
  expect(within(screen.getByTestId("gw-policy")).getByText("hostile__send_email").closest("tr")).toHaveTextContent("hidden: over the cap");
  // only commas and spaces: no filter at all
  await userEvent.clear(input);
  await userEvent.type(input, " , ,");
  await waitFor(() => expect(posts.at(-1).policy.toolFilter.hostile).toBeNull());
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
});

test("ToolFilter names that match real tools are not echoed in any answer outside the demo audit view, and Reset keeps it so", async () => {
  render(<Gateway />);
  await ready();
  // the answer minus the labelled audit view and minus the unfiltered tool list of the no-gateway side (which names every tool by design)
  const outside = (a) => { const { audit, ...callerSide } = a.gateway; return JSON.stringify({ ...a, direct: { ...a.direct, tools: null }, gateway: callerSide }); };
  const input = screen.getByLabelText("ToolFilter for hostile");
  // comma separated, with spaces, an empty part and a trailing comma: split by the page, limited by the engine, echoed nowhere
  await userEvent.type(input, " send_email , ,, get_weather ,search_docs,");
  await waitFor(() => expect(posts.at(-1).policy.toolFilter.hostile).toEqual(["send_email", "get_weather", "search_docs"]));
  await waitFor(() => expect(screen.getByTestId("gw-state")).toHaveTextContent("Up to date"));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(3));
  expect(answers.length).toBeGreaterThan(0);
  const filtered = answers.at(-1);
  expect(filtered.members.every((m) => !Object.hasOwn(m, "toolFilter"))).toBe(true);
  for (const a of answers.filter((x, i) => posts[i].policy.toolFilter.hostile !== null)) {
    expect(outside(a)).not.toContain("send_email");
    expect(outside(a)).not.toContain("search_docs");
  }
  // the filter still limits the listing, and the audit pane still says what it hid
  expect(within(screen.getByTestId("gw-policy")).getByText("hostile__get_stock_price").closest("tr")).toHaveTextContent("hidden: outside ToolFilter");
  // Reset: the filter text and the request go back, and the answer after it echoes no ToolFilter either
  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
  await waitFor(() => expect(posts.at(-1).policy.toolFilter).toEqual({ airguard: null, hostile: null }));
  await waitFor(() => expect(count("gw-gateway-count")).toBe(4));
  expect(input).toHaveValue("");
  expect(answers.at(-1).members.every((m) => !Object.hasOwn(m, "toolFilter"))).toBe(true);
  expect(outside(answers.at(-1))).not.toContain("send_email");
});

test("Simulate walks the gateway view with the measured numbers, and Reset clears the walk", async () => {
  render(<Gateway />);
  await ready();
  await userEvent.selectOptions(screen.getByLabelText("Speed"), "4");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  await waitFor(() => expect(screen.getByTestId("gw-caption")).toHaveTextContent(/Step 5 of 5/), { timeout: 8000 });
  expect(screen.getByTestId("gw-caption")).toHaveTextContent("2 of 6 probe calls reached a server");
  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByTestId("gw-caption")).toHaveTextContent("Press Simulate");
  await userEvent.selectOptions(screen.getByLabelText("View"), "direct");
  await userEvent.selectOptions(screen.getByLabelText("Speed"), "4");
  await userEvent.click(screen.getByRole("button", { name: "Simulate" }));
  await waitFor(() => expect(screen.getByTestId("gw-caption")).toHaveTextContent(/Step 3 of 3/), { timeout: 8000 });
  expect(screen.getByTestId("gw-caption")).toHaveTextContent("would reach a server");
});

test("the captions are computed from the run, not scripted", async () => {
  const r = await runGateway(parseRequest({ policy: { reachable: { hostile: false } } }));
  expect(stepsFor("gateway", r)[0].text).toContain("unreachable and is reported");
  expect(stepsFor("gateway", r)[0].text).toContain("offer 2 tools");
  expect(stepsFor("direct", r)[2].text).toContain("hostile is down");
  const base = await runGateway(parseRequest({}));
  const text = stepsFor("gateway", base).map((s) => s.text).join(" | ");
  expect(text).toContain("offer 15 tools");
  expect(text).toContain("remove 10 for this caller");
  expect(text).toContain("removes 1 more");
  expect(text).toContain("sees 4 tools");
  expect(stepsFor("gateway", null)).toHaveLength(1);
});

test("why it matters carries the Challenge, Technical and Business lines for slides 36 and 37, labelled as Ping claims", async () => {
  render(<Gateway />);
  await ready();
  const why = within(screen.getByTestId("gw-why"));
  expect(why.getByText("Ping claims, UNVERIFIED on our tenant")).toBeInTheDocument();
  expect(WHY.rows.map((r) => r.slide)).toEqual([36, 37]);
  for (const r of WHY.rows) for (const k of ["challenge", "technical", "business"]) expect(why.getByText(r[k])).toBeInTheDocument();
  expect(why.getByText(/One connection, one policy cap enforced twice, one audit trail across members/)).toBeInTheDocument();
});

test("every claim carries a tag; the swagger tag is on the four real names and never on the filter or the cap", () => {
  expect(Object.keys(TAG_TEXT)).toEqual(["swagger", "deck", "invented", "reading"]);
  expect(TAG_TEXT.swagger).toBe("console swagger name, 2026-10-31, schema only");
  for (const c of CLAIMS) { expect(c.tags.length).toBeGreaterThan(0); for (const t of c.tags) expect(Object.hasOwn(TAG_TEXT, t)).toBe(true); }
  const by = Object.fromEntries(CLAIMS.map((c) => [c.id, c]));
  expect(by.members.tags).toEqual(["swagger"]);
  for (const w of ["Members", "AppRef", "Alias", "ToolFilter", "mcp-aggregate"]) expect(by.members.text + by["alias-naming"].text).toContain(w);
  for (const id of ["entitlement", "cap"]) { expect(by[id].tags).not.toContain("swagger"); expect(by[id].tags).toEqual(expect.arrayContaining(["deck", "invented"])); }
  expect(by.cap.text).toMatch(/real field name is unknown/);
  expect(by.identity.text).toMatch(/NonHumanIdentity/);
  expect(by["no-live"].text).toMatch(/v1\.261030/);
});

test("run shows What Privilege did under the result: the listing and each probe call, with the decision that refused it, and says it is simulated", async () => {
  render(<Gateway />);
  await ready();
  const panel = within(screen.getByTestId("gw-trace-card"));
  expect(panel.getByRole("heading", { name: "What Privilege did" })).toBeInTheDocument();
  expect(panel.getByTestId("gateway-trace-basis")).toHaveTextContent(/Simulated/);
  // the same run the page shows: one listing and six probe calls, from the engine's own answer
  expect(screen.getByTestId("trace-1")).toHaveTextContent("tools/list");
  for (let step = 1; step <= 7; step += 1) expect(screen.getByTestId(`trace-${step}`)).toBeInTheDocument();
  expect(screen.queryByTestId("trace-8")).toBeNull();
  expect(screen.getByTestId("trace-4")).toHaveTextContent("hostile__create_transfer");
  expect(screen.getByTestId("trace-4")).toHaveTextContent("refused at: Entitlement");
  expect(screen.getByTestId("trace-2")).toHaveTextContent("all 9 decisions passed");
  // every decision is the simulation's own, so none is labelled inferred
  expect(within(screen.getByTestId("gw-trace-card")).queryByText("inferred from the outcome")).toBeNull();
  // it is attached to the audit view the page already had: same run, same count of calls
  expect(answers.at(-1).gateway.audit.trace).toHaveLength(7);
  expect(screen.getByTestId("gw-hops")).toHaveTextContent("2 of 6 calls reached a member");
});
