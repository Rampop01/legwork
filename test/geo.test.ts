import { test } from "node:test";
import assert from "node:assert/strict";
import { distanceKm, validLatLng } from "../src/geo.ts";

test("distance: Lagos to London is about 5,000 km", () => {
  assert.ok(Math.abs(distanceKm(6.45, 3.47, 51.5, -0.12) - 5020) < 30);
});
test("distance: a few hundred metres across Lekki", () => {
  const d = distanceKm(6.4474, 3.4723, 6.4500, 3.4740);
  assert.ok(d > 0.2 && d < 0.5);
});
test("coordinates are validated", () => {
  assert.ok(validLatLng(6.4, 3.4));
  assert.ok(!validLatLng(91, 0));
  assert.ok(!validLatLng("6", 3));
  assert.ok(!validLatLng(NaN, 3));
});
