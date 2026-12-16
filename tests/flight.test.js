import test from "node:test";
import assert from "node:assert/strict";
import {
  parked,
  launch,
  assist,
  step,
  sites,
  range,
  nearest,
  bearing,
  vacuum,
} from "../src/flight.js";
function advance(f, seconds, ...commands) {
  const keys = new Set(commands);
  for (let i = 0; i < Math.round(seconds * 60); i++) step(f, keys, 1 / 60);
}
test("manual climb, bank, rudder and braking respond gradually", () => {
  const f = parked();
  launch(f);
  advance(f, 2.4);
  const speed = f.speed;
  advance(f, 0.8, "up", "right", "faster");
  assert.ok(f.y > 20 && f.speed > speed && f.x > 0 && f.yaw < 0 && f.bank > 0);
  const yaw = f.yaw;
  advance(f, 1.5, "yawLeft", "brake");
  assert.ok(f.speed < 1 && f.throttle === 0 && f.yaw > yaw);
  advance(f, 8, "up", "boost");
  assert.equal(f.phase, "space");
  assert.equal(vacuum(f, nearest(f)), 1);
});
test("manual climb, coast, descent and braking reach another world without autopilot", () => {
  for (const fps of [13, 60]) {
    const f = parked();
    launch(f);
    let reachedSpace = false;
    for (let i = 0; i < fps * 70 && f.phase !== "docked"; i++) {
      const keys = new Set();
      const distance = range(f, sites[1]);
      if (f.y < 380 && distance > 1800) keys.add("up");
      if (distance < 1200 && f.y > distance * 0.35) keys.add("down");
      if (distance < f.speed / 3.5 + 4) keys.add("brake");
      if (distance < 10) keys.add("down");
      step(f, keys, 1 / fps);
      reachedSpace ||= f.phase === "space";
      assert.ok(!f.auto);
    }
    assert.ok(reachedSpace);
    assert.equal(f.phase, "docked");
    assert.equal(range(f, sites[1]), 0);
  }
});
test("manual touchdown requires a slow descent over the deck", () => {
  const f = parked();
  launch(f);
  advance(f, 2.1, "brake");
  advance(f, 3, "brake", "down");
  assert.equal(f.phase, "touchdown");
  advance(f, 2);
  assert.equal(f.phase, "docked");
  launch(f);
  advance(f, 3.8);
  advance(f, 4, "down", "brake");
  assert.ok(f.y >= 4 && f.phase === "flying");
});
test("autopilot travels all ordered routes continuously, including reentry and touchdown", () => {
  for (const a of sites)
    for (const b of sites)
      if (a !== b) {
        const f = parked(a);
        f.target = b;
        assist(f);
        const phases = [f.phase];
        const keys = new Set();
        for (let i = 0; i < 1800 && f.phase !== "docked"; i++) {
          const dt = [0.016, 0.031, 0.072][i % 3];
          const { x, y, z } = f;
          step(f, keys, dt);
          if (phases.at(-1) !== f.phase) phases.push(f.phase);
          assert.ok(Math.hypot(f.x - x, f.y - y, f.z - z) < dt * 410);
        }
        assert.deepEqual(phases, [
          "launching",
          "flying",
          "atmosphere",
          "space",
          "atmosphere",
          "flying",
          "touchdown",
          "docked",
        ]);
        assert.equal(range(f, b), 0);
        assert.equal(f.y, 0);
        assert.equal(f.speed, 0);
      }
});
test("rerouting preserves position, manual input cancels guidance, and the craft can return", () => {
  const f = parked();
  assist(f);
  advance(f, 10);
  const { x, z, y } = f;
  f.target = sites[2];
  assert.ok(bearing(f, f.target) < 0);
  advance(f, 1 / 60);
  assert.ok(Math.hypot(x - f.x, y - f.y, z - f.z) < 7);
  advance(f, 0.25, "right");
  assert.equal(f.auto, false);
  f.target = sites[0];
  assist(f);
  advance(f, 40);
  assert.equal(f.phase, "docked");
  assert.equal(nearest(f), sites[0]);
});
