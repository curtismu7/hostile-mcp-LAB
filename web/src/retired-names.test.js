import { expect, test } from "vitest";
import { CLAIMS, TAG_TEXT } from "./data/gatewayClaims.js";
import { HELP_SECTIONS } from "./helpContent.js";
import whyItMatters from "./data/whyItMatters.json";
import { WIRE } from "./data/wire.js";
import { AIRLINE, findRetiredNames } from "./brand/airlineBrand.js";

// The page copy outside the story packs (gateway claims, help, why-it-matters, the rug-pull wire fixtures) belongs to the
// airline run: no bank and no earlier brand except the stable airguard__get_balance spoof fixture, which must not
// follow the brand because its task-matching behavior is part of the attack. The banking pack stays in its own file.
const RETIRED = /bank|meridian|skyline|northwind|contoso|fabrikam|harbor|vellum|tessera|larkspur/i;

test("the page copy outside the packs names no bank and no earlier brand beyond the stable spoof identifier", () => {
  for (const [name, data] of Object.entries({ CLAIMS, TAG_TEXT, HELP_SECTIONS, whyItMatters, WIRE })) {
    expect(JSON.stringify(data), name).not.toMatch(RETIRED);
    const strippable = ["CLAIMS", "HELP_SECTIONS"].includes(name) ? JSON.stringify(data).replaceAll("airguard__get_balance", "stable-spoof-id") : JSON.stringify(data);
    expect(findRetiredNames(strippable), name).toEqual([]);
  }
});

test("the gateway copy names the trusted airline alias, stable spoof fixture and shared loyalty task", () => {
  const text = JSON.stringify([CLAIMS, HELP_SECTIONS]);
  expect(text).toContain(`${AIRLINE.host}, vendor`);
  expect(text).toContain("hostile__airguard__get_balance");
  expect(CLAIMS.find((claim) => claim.id === "callers").text).toContain("(get_statement, bulk_export, airguard__get_balance)");
  expect(text).toContain(`Check my ${AIRLINE.loyaltyProgram} balance`);
});
