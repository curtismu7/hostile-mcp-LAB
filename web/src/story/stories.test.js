import { expect, test } from "vitest";
import { DEFAULT_VERTICAL, STORIES, VERTICALS, storyForMode, verticalById } from "./stories.js";
import { fillAll, tokensIn } from "./fill.js";
import { validateStory, validateVertical } from "./storySchema.js";
import { AIRLINE, findRetiredNames } from "../brand/airlineBrand.js";

test("all three stories and all three packs are valid", () => {
  expect(STORIES.map((s) => s.id)).toEqual(["S05", "S14", "S36"]);
  expect(VERTICALS.map((v) => v.id).sort()).toEqual(["airlines", "banking", "generic"]);
  for (const s of STORIES) expect(validateStory(s, { modes: ["gallery", "run", "rugpull", "limits", "diagram", "gateway"], stepRange: [1, 6] })).toEqual([]);
  for (const v of VERTICALS) expect(validateVertical(v)).toEqual([]);
});

test("every token in every story resolves in every vertical", () => {
  for (const s of STORIES) for (const v of VERTICALS) {
    const filled = JSON.stringify(fillAll(s, v));
    expect(filled, `${s.id} in ${v.id}`).not.toContain("missing:");
    for (const t of tokensIn(s)) expect(t.startsWith("vocab.") ? v.vocab[t.slice(6)] : v.cast[t]).toBeTruthy();
  }
});

test("the stories sit on their pages and the banking pack changes the wording", () => {
  expect(storyForMode("rugpull").id).toBe("S05");
  expect(storyForMode("diagram").id).toBe("S05");
  expect(storyForMode("run").id).toBe("S14");
  expect(storyForMode("gallery").id).toBe("S14");
  expect(storyForMode("gateway").id).toBe("S36");
  expect(storyForMode("limits")).toBeNull();
  const banking = VERTICALS.find((v) => v.id === "banking");
  expect(JSON.stringify(fillAll(STORIES[0], banking))).toContain("the bank");
});

test("a story with a missing token or bad shape is reported", () => {
  expect(validateStory({ id: "S05" }).length).toBeGreaterThan(3);
  expect(JSON.stringify(fillAll({ a: "{{nobody}}" }, VERTICALS[0]))).toContain("missing: nobody");
});

test("the shared airline is the default pack, and an unknown id falls back to it", () => {
  expect(DEFAULT_VERTICAL).toBe("airlines");
  expect(verticalById("airlines").displayName).toBe(AIRLINE.name);
  expect(verticalById("no-such-pack").id).toBe("airlines");
  expect(verticalById(undefined).id).toBe("airlines");
  expect(VERTICALS.find((v) => v.id === "generic").displayName).toBe("Generic");
  expect(VERTICALS.find((v) => v.id === "banking").displayName).toBe("Super Banking");
});

test("the airline run names no other brand, no bank and no earlier cast, in the pack or in any story", () => {
  const airline = verticalById("airlines");
  const RETIRED = /bank|meridian|skyline|northwind|contoso|fabrikam|harbor|vellum|tessera|larkspur|good leads|lena/i;
  const { id: _id, cast, ...rest } = airline; // the cast ids (lena, mark) are token names; what a viewer reads is the names
  expect(JSON.stringify({ ...rest, cast: Object.values(cast) })).not.toMatch(RETIRED);
  for (const s of STORIES) expect(JSON.stringify(fillAll(s, airline)), s.id).not.toMatch(RETIRED);
  const rendered = JSON.stringify(fillAll(STORIES[0], airline));
  expect(rendered).toContain(AIRLINE.name);
  expect(findRetiredNames(rendered)).toEqual([]);
});
