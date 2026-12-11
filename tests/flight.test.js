import test from "node:test";
import assert from "node:assert/strict";
import {
  parked,
  launch,
  recover,
  step,
  enterOrbit,
  approach,
} from "../src/flight.js";
function advance(f, seconds, keys = new Set()) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) step(f, keys, 1 / 60);
}
test("launch reaches free flight and climb and bank change the trajectory", () => {
  const f = parked();
  launch(f);
  advance(f, 2.5);
  assert.equal(f.phase, "flying");
  const altitude = f.y;
  advance(f, 1, new Set(["up", "right"]));
  assert.ok(f.y > altitude && f.bank > 0 && f.yaw < 0 && f.x > 0);
});
test("recovery from an arbitrary heading touches down on the selected pad", () => {
  const f = {
    ...parked(),
    phase: "flying",
    x: -121,
    y: 64,
    z: 330,
    yaw: 7.8,
    bank: 0.3,
    speed: 45,
  };
  recover(f);
  advance(f, 5.4);
  assert.deepEqual([f.phase, f.x, f.y, f.z, f.speed], ["docked", 0, 0, 0, 0]);
  launch(f);
  assert.equal(f.phase, "launching");
});
test("exiting local airspace starts recovery and stale inputs cannot move a docked ship", () => {
  const f = { ...parked(), phase: "flying", z: -761 };
  step(f, new Set(), 0.016);
  assert.equal(f.phase, "returning");
  advance(f, 5.5, new Set(["down"]));
  const before = { ...f };
  advance(f, 1, new Set(["up", "right"]));
  assert.deepEqual(f, before);
});

test("orbital flight keeps steering beyond local airspace and returns on a guided approach", () => {
  const f = parked();
  launch(f);
  advance(f, 2.5);
  enterOrbit(f);
  advance(f, 35, new Set(["up"]));
  assert.equal(f.phase, "orbit");
  assert.ok(Math.hypot(f.x, f.z) > 760);
  assert.ok(f.y > 38);
  approach(f);
  assert.equal(f.phase, "flying");
  recover(f);
  advance(f, 5.5);
  assert.equal(f.phase, "docked");
});
