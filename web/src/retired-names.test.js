import { expect, test } from "vitest";
import { CLAIMS, TAG_TEXT } from "./data/gatewayClaims.js";
import { HELP_SECTIONS } from "./helpContent.js";
import whyItMatters from "./data/whyItMatters.json";
import { WIRE } from "./data/wire.js";

// The page copy outside the story packs (gateway claims, help, why-it-matters, the rug-pull wire fixtures) belongs to the
// airline run: no bank and no earlier brand. The banking pack is a pack the viewer picks; its words stay in its own file.
const RETIRED = /bank|meridian|skyline|northwind|contoso|fabrikam|harbor|vellum|tessera|larkspur/i;

test("the page copy outside the packs names no bank and no earlier brand", () => {
  for (const [name, data] of Object.entries({ CLAIMS, TAG_TEXT, HELP_SECTIONS, whyItMatters, WIRE })) expect(JSON.stringify(data), name).not.toMatch(RETIRED);
});

test("the gateway copy names the airline's own server and the SkyMiles task", () => {
  const text = JSON.stringify([CLAIMS, HELP_SECTIONS]);
  expect(text).toContain("airguard__get_balance");
  expect(text).toContain("Check my SkyMiles balance");
});
