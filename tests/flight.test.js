import test from "node:test";
import assert from "node:assert/strict";
import {
  parked,
  launch,
  land,
  assist,
  step,
  sites,
  range,
  nearest,
  bearing,
  vacuum,
} from "../src/flight.js";
import {
  cameraFraction,
  cityBlocks,
  surfaceAt,
  waterfront,
} from "../src/terrain.js";
const city = cityBlocks();
function advance(f, seconds, ...commands) {
  const keys = new Set(commands);
  for (let i = 0; i < Math.round(seconds * 60); i++)
    step(f, keys, 1 / 60, nearest(f) === sites[1] ? city : []);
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
test("manual touchdown works over the deck and away from it", () => {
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
  advance(f, 5, "down", "brake");
  assert.equal(f.phase, "docked");
  assert.equal(f.surface, "Water");
  assert.equal(f.y, -sites[0].height);
  assert.ok(range(f, sites[0]) > 40);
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
          step(f, keys, dt, nearest(f) === sites[1] ? city : []);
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
test("fly between towers, land in the street and lift off from the same spot", () => {
  const ny = sites[1],
    f = parked(ny);
  launch(f);
  advance(f, 8);
  assert.equal(f.surface, "Street");
  assert.equal(f.y, 14);
  assert.ok(ny.z - f.z > 185 && ny.z - f.z < 225);
  assert.ok(city.some((b) => b.top > f.y && Math.abs(b.z - f.z + ny.z) < 30));
  advance(f, 3, "brake");
  land(f);
  advance(f, 1);
  assert.ok(f.landing && f.y < 14);
  advance(f, 0.3, "up");
  assert.ok(!f.landing);
  land(f);
  advance(f, 7);
  assert.equal(f.phase, "docked");
  assert.equal(f.y, waterfront.top);
  const { x, z } = f;
  launch(f);
  advance(f, 3);
  assert.equal(f.y, waterfront.top + 14);
  assert.equal(f.x, x);
  assert.equal(f.z, z);
  f.target = ny;
  assist(f);
  advance(f, 30);
  assert.equal(f.phase, "docked");
  assert.equal(range(f, ny), 0);
});
test("roofs support landing and takeoff at their own elevations", () => {
  const ny = sites[1];
  for (const b of city) {
    const f = {
      ...parked(ny),
      phase: "flying",
      x: b.x,
      z: ny.z + b.z,
      y: b.top + 17,
      yaw: 1.32,
    };
    advance(f, 6, "down");
    assert.equal(f.phase, "docked");
    assert.equal(f.surface, "Rooftop");
    assert.equal(f.y, b.top);
    assert.equal(f.yaw, 1.32);
    launch(f);
    advance(f, 2);
    assert.equal(f.y, b.top + 14);
    assert.equal(f.z, ny.z + b.z);
    assert.equal(f.x, b.x);
  }
});
test("walls stop a low pass at boost speed without popping the ship up", () => {
  const ny = sites[1],
    f = {
      ...parked(ny),
      phase: "flying",
      z: ny.z - 84,
      y: 2,
      yaw: -Math.PI / 2,
      speed: 92,
    };
  const keys = new Set(["boost"]);
  for (let i = 0; i < 20; i++) step(f, keys, 0.08, city);
  assert.ok(f.x < 8 && f.y === 2 && f.speed < 1);
  assert.ok(cameraFraction(0, 5, -84, 30, 3, 0, city) < 0.6);
  assert.equal(cameraFraction(0, 5, -84, 0, 3, -50, city), 1);
  assert.equal(cameraFraction(0, 150, -84, 30, 3, 0, city), 1);
  assert.ok(!surfaceAt(ny, 17, -84, city).kind);
});
test("open ground on Vesper supports touchdown and relaunch", () => {
  const f = {
    ...parked(sites[2]),
    phase: "flying",
    y: 32,
    z: sites[2].z - 117,
  };
  land(f);
  advance(f, 9);
  assert.equal(f.phase, "docked");
  assert.equal(f.y, -sites[2].height);
  assert.equal(f.surface, "Basalt");
  launch(f);
  advance(f, 2);
  assert.equal(f.y, 14 - sites[2].height);
});
test("precision hover moves sideways onto a roof, then stops without changing heading", () => {
  const ny = sites[1];
  const f = { ...parked(ny), phase: "flying", y: 76, z: ny.z - 84 };
  advance(f, 3.8, "brake", "right");
  advance(f, 1);
  assert.equal(f.yaw, 0);
  assert.ok(Math.abs(f.x - 34) < 0.5);
  assert.equal(f.surface, "Rooftop");
  assert.equal(f.ground, 52);
  land(f);
  advance(f, 8);
  assert.equal(f.phase, "docked");
  assert.equal(f.y, 52);
  assert.equal(f.surface, "Rooftop");
  launch(f);
  advance(f, 2);
  advance(f, 1, "brake", "slower");
  assert.ok(f.z > ny.z - 77);
});
