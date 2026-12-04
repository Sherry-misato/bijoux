import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function source(name) {
  const file = readFileSync(new URL("./" + name + ".ts", import.meta.url), "utf8");
  return ts.transpileModule(file, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
}
const moduleUrl = (text) => "data:text/javascript;base64," + Buffer.from(text).toString("base64");
const data = moduleUrl(source("recommendation-data"));
const configuration = moduleUrl(source("recommendation-config"));
const { emptyContext, defaultPreferences } = await import(data);
const { rankRecommendations } = await import(moduleUrl(source("rank-recommendations")
  .replace("./recommendation-data", data).replace("./recommendation-config", configuration)));

const base = { name: "Test", posture: "seated", seconds: 60, tone: "gentle", level: "beginner", steps: [], articleIds: [] };
const yoga = { ...base, id: "yoga", category: "yoga" };
const breath = { ...base, id: "breath", category: "breath" };
const ballet = { ...base, id: "plie", category: "ballet", posture: "standing", tone: "active", level: "ballet" };
const walk = { ...base, id: "walk", category: "walk", posture: "standing", tone: "active", seconds: 180 };
const input = { catalog: [yoga, breath, ballet, walk], context: emptyContext, preferences: defaultPreferences, history: [], recent: [] };
const ids = (results) => results.map(({ exercise }) => exercise.id);

test("cold start uses hard eligibility without fabricating health or satisfaction reasons", () => {
  const results = rankRecommendations(input);
  assert.deepEqual(ids(results), ["breath", "yoga"]);
  assert.ok(results.every(({ score, reasons }) => Number.isFinite(score) &&
    !reasons.some((reason) => /疲労感|集中力|高く評価/.test(reason))));
});

test("safety, availability, posture, experience and avoid lists are hard filters", () => {
  assert.deepEqual(rankRecommendations({ ...input, context: { ...emptyContext, stop: true } }), []);
  assert.deepEqual(ids(rankRecommendations({ ...input, preferences: { ...defaultPreferences, minutes: 0 } })), []);
  assert.deepEqual(ids(rankRecommendations({ ...input, preferences: { ...defaultPreferences, avoid: ["breath"], avoidCategories: ["yoga"] } })), []);
  assert.deepEqual(ids(rankRecommendations({ ...input, preferences: { ...defaultPreferences, environment: "room", posture: "standing", experience: "ballet" } })), ["plie"]);
  assert.deepEqual(ids(rankRecommendations({ ...input, preferences: { ...defaultPreferences, environment: "path", minutes: 1 } })), []);
  assert.deepEqual(ids(rankRecommendations({ ...input, preferences: { ...defaultPreferences, environment: "path" } })), ["walk"]);
});

test("adjustable weights change ordering and suppress disabled factors in reasons", () => {
  const scenario = { ...input, preferences: { ...defaultPreferences, likes: ["yoga"] },
    history: [{ exerciseId: "breath", category: "breath", satisfaction: 5 }, { exerciseId: "yoga", category: "yoga", satisfaction: 1 }] };
  const preferences = rankRecommendations({ ...scenario, weights: { context: 0, satisfaction: 0, preferences: 100, environment: 0, diversity: 0 } });
  assert.equal(preferences[0].exercise.id, "yoga");
  assert.ok(!preferences[0].reasons.some((reason) => reason.includes("高く評価")));
  const satisfaction = rankRecommendations({ ...scenario, weights: { context: 0, satisfaction: 100, preferences: 0, environment: 0, diversity: 0 } });
  assert.equal(satisfaction[0].exercise.id, "breath");
  assert.ok(satisfaction[0].reasons.some((reason) => reason.includes("高く評価")));
});

test("recent activity and reroll exclusions favor variety", () => {
  assert.deepEqual(ids(rankRecommendations({ ...input, recent: [{ exerciseId: "breath", category: "breath" }] })), ["yoga", "breath"]);
  assert.deepEqual(ids(rankRecommendations({ ...input, exclude: ["breath"] })), ["yoga"]);
});

test("optional context changes the result only when used", () => {
  const scenario = { ...input, catalog: [yoga, { ...base, tone: "active", id: "activity", category: "stretch" }] };
  const results = rankRecommendations({ ...scenario, context: { ...emptyContext, fatigue: 8, focus: 2 } });
  assert.equal(results[0].exercise.id, "yoga");
  assert.ok(results[0].reasons.some((reason) => reason.includes("疲労感")));
  assert.ok(results.every(({ reasons }) => !reasons.some((reason) => reason.includes("集中力"))));
});
