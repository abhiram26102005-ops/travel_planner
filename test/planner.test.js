import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { createItineraryText, optimizeItinerary } from "../web/planner.js";

const catalogUrl = new URL("../web/shared/activities.json", import.meta.url);
const activities = JSON.parse(await readFile(catalogUrl, "utf8"));

test("shared activity catalog contains unique, usable ideas", () => {
  const names = new Set(activities.map((activity) => activity.name));
  assert.ok(activities.length >= 30);
  assert.equal(names.size, activities.length);
  for (const activity of activities) {
    assert.ok(activity.name);
    assert.ok(activity.category);
    assert.ok(Number.isInteger(activity.cost) && activity.cost >= 0);
    assert.ok(activity.effort >= 1 && activity.effort <= 4);
  }
});

test("planner respects pace, trip length and catalog availability", () => {
  for (const [pace, perDay] of [["Relaxed", 2], ["Balanced", 3], ["Packed", 4]]) {
    const plan = optimizeItinerary(activities, { days: 3, budget: 600, pace });
    assert.equal(plan.days.length, 3);
    assert.equal(plan.activities.length, Math.min(3 * perDay, 42, activities.length));
    assert.equal(new Set(plan.activities.map((activity) => activity.name)).size, plan.activities.length);
    assert.equal(plan.estimatedTotal, plan.activities.reduce((sum, activity) => sum + activity.cost, 0));
  }
});

test("planner favors selected interests and keeps affordable plans in budget", () => {
  const plan = optimizeItinerary(activities, {
    days: 2,
    budget: 120,
    pace: "Balanced",
    interests: ["Food", "Nature"],
  });
  assert.ok(plan.activities.some((activity) => ["Food", "Nature"].includes(activity.category)));
  assert.ok(plan.estimatedTotal <= 120);
});

test("planner caps long packed trips at 42 activities", () => {
  const plan = optimizeItinerary(activities, { days: 14, budget: 100000, pace: "Packed" });
  assert.equal(plan.activities.length, Math.min(42, activities.length));
  assert.equal(plan.days.length, 14);
});

test("shared itinerary text includes the destination and day assignments", () => {
  const plan = optimizeItinerary(activities, { days: 1, budget: 100, pace: "Relaxed" });
  const text = createItineraryText("Kyoto", plan);
  assert.match(text, /^My 1-day trip to Kyoto/);
  assert.match(text, /Estimated activity spend: \$\d+/);
  assert.ok(text.includes("Day 1 · "));
});
