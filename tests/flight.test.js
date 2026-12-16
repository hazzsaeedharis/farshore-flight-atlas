import test from "node:test";
import assert from "node:assert/strict";
import {
  parked,
  flyover,
  travel,
  launch,
  land,
  assist,
  step,
  sites,
  sights,
  range,
  nearest,
  bearing,
  planetAhead,
  vacuum,
} from "../src/flight.js";
import {
  bridgePoint,
  bridgeAngle,
  girderY,
  cameraFraction,
  cityMap,
  district,
  surfaceAt,
  street,
} from "../src/terrain.js";
import { Group, Matrix4, Texture } from "three";
import { traffic } from "../src/traffic.js";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const city = [];
city.city = cityMap(
  JSON.parse(
    gunzipSync(readFileSync(new URL("../src/nyc.bin", import.meta.url))),
  ),
  JSON.parse(
    gunzipSync(readFileSync(new URL("../src/park.bin", import.meta.url))),
  ),
);
const ny = sites[1];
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
  advance(f, 15, "up", "boost");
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
      if (f.y < 890 && distance > 1800) keys.add("up");
      if (distance > f.speed / 3.5 + 5 && distance > 12) keys.add("faster");
      if (distance < 1500 && f.y > distance * 0.6) keys.add("down");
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
  advance(f, 3.8, "faster");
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
  advance(f, 5.1, "faster");
  assert.equal(f.surface, "Street");
  assert.equal(f.y, 14);
  assert.ok(ny.z - f.z > 185 && ny.z - f.z < 225);
  assert.ok(surfaceAt(ny, 45, f.z - ny.z, city).top > f.y);
  advance(f, 3, "brake");
  land(f);
  advance(f, 1);
  assert.ok(f.landing && f.y < 14);
  advance(f, 0.3, "up");
  assert.ok(!f.landing);
  land(f);
  advance(f, 7);
  assert.equal(f.phase, "docked");
  assert.equal(f.y, street);
  const { x, z } = f;
  launch(f);
  advance(f, 3);
  assert.equal(f.y, street + 14);
  assert.equal(f.x, x);
  assert.equal(f.z, z);
  f.target = ny;
  assist(f);
  advance(f, 30);
  assert.equal(f.phase, "docked");
  assert.equal(range(f, ny), 0);
});
test("clear locations across the five boroughs support landing and relaunch in place", () => {
  for (const [x, z, place, kind] of [
    [0, -1230, "42nd Street", "Street"],
    [-3061, -1620, "Central Park", "Water"],
    [-3310, -1610, "Central Park", "Park"],
    [-13250, 150, "Upper Manhattan", "Street"],
    [5931, -4400, "Brooklyn", "Park"],
    [15685, -400, "Staten Island", "Rooftop"],
    [4750, -2000, "Downtown", "Rooftop"],
    [-9705, -2275, "The Bronx", "Street"],
    [-3013, -6467, "Queens", "Rooftop"],
    [0, 950, "Hudson River", "Water"],
    [5745, -2010, "Lower Manhattan", "Rooftop"],
  ]) {
    const floor = surfaceAt(ny, x, z, city);
    assert.equal(district(city.city, x, z), place);
    assert.equal(floor.kind, kind);
    const f = {
      ...parked(ny),
      phase: "flying",
      x,
      z: ny.z + z,
      y: floor.top + 19,
      yaw: 1.32,
    };
    advance(f, 8, "down");
    assert.equal(f.phase, "docked", place);
    assert.equal(f.local, ny);
    assert.equal(f.surface, kind);
    assert.equal(f.y, floor.top);
    launch(f);
    advance(f, 2.4);
    assert.deepEqual(
      [f.x, f.z, f.y, f.yaw],
      [x, ny.z + z, floor.top + 14, 1.32],
    );
    travel(f, ny);
    for (let i = 0; i < 60 * 200 && f.phase !== "docked"; i++) {
      step(f, new Set(), 1 / 60, city);
      assert.equal(f.local, ny);
      assert.notEqual(f.phase, "space");
    }
    assert.equal(f.phase, "docked", place);
    assert.equal(range(f, ny), 0);
  }
});
test("walls stop a low pass at boost speed and retract the camera", () => {
  const f = {
    ...parked(ny),
    phase: "flying",
    z: ny.z - 202,
    y: 2,
    yaw: -Math.PI / 2,
    speed: 115,
  };
  for (let i = 0; i < 20; i++) step(f, new Set(["boost"]), 0.08, city);
  assert.ok(f.x < 11 && f.y === 2 && f.speed < 1);
  assert.ok(cameraFraction(0, 5, -202, 50, 3, 0, city) < 0.6);
  assert.equal(cameraFraction(0, 5, -202, 0, 3, -50, city), 1);
  assert.equal(cameraFraction(0, 200, -202, 50, 3, 0, city), 1);
  assert.ok(!surfaceAt(ny, 18, -202, city).kind);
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
test("precision hover slides onto a roof beyond the old boundary", () => {
  const f = { ...parked(ny), phase: "flying", y: 187, z: ny.z - 1450 };
  advance(f, 4.6, "brake", "right");
  advance(f, 1);
  assert.equal(f.yaw, 0);
  assert.ok(Math.abs(f.x - 41.4) < 0.5);
  assert.equal(f.surface, "Rooftop");
  assert.equal(f.ground, 150);
  land(f);
  advance(f, 8);
  assert.equal(f.phase, "docked");
  assert.equal(f.y, 150);
  launch(f);
  advance(f, 2);
  advance(f, 1, "brake", "slower");
  assert.ok(f.z > ny.z - 1443);
});
test("a full eastbound flight stays low, releasing thrust hovers and landing needs no button", () => {
  const f = flyover();
  advance(f, 27, "faster");
  advance(f, 3);
  assert.ok(!f.tour && !f.auto && f.speed < 0.1);
  assert.ok(f.z < ny.z - 1400 && f.phase === "flying");
  advance(f, 12, "down");
  assert.equal(f.phase, "docked");
  assert.equal(f.surface, "Street");
});
test("tour flies through Midtown then cycles through all three worlds without input", () => {
  const f = flyover(),
    visited = [];
  let last;
  for (let i = 0; i < 165 * 25; i++) {
    step(f, new Set(), 1 / 25, f.local === ny ? city : []);
    assert.ok(!f.blocked);
    if (f.phase === "docked" && last !== f.phase) visited.push(f.local.code);
    last = f.phase;
  }
  assert.deepEqual(visited, ["VSP", "AUR", "NYC"]);
});
test("other surfaces continue past their old radius", () => {
  for (const site of [sites[0], sites[2]]) {
    const f = { ...parked(site), x: site.x + 4200, y: 8, phase: "flying" };
    advance(f, 9, "down");
    assert.equal(f.phase, "docked");
    assert.equal(f.y, -site.height);
    assert.equal(f.local, site);
  }
});

test("Midtown pass names the sights and slows down low over Times Square", () => {
  const f = flyover(),
    seen = new Set();
  for (let i = 0; i < 55 * 30; i++) {
    step(f, new Set(), 1 / 30, city);
    const spot = district(city.city, f.x, f.z - ny.z);
    seen.add(spot);
    if (spot === "Times Square") {
      assert.ok(f.speed < 36 && f.y - street >= 15 && f.y - street < 20);
    }
    if (f.auto) break;
  }
  for (const name of [
    "42nd Street",
    "Times Square",
    "Bryant Park",
    "Grand Central Terminal",
  ])
    assert.ok(seen.has(name), name);
  for (const [x, z, name] of [
    [685, -1974, "Empire State Building"],
    [-46, -2575, "Chrysler Building"],
    [5253, -1860, "One World Trade Center"],
  ])
    assert.equal(district(city.city, x, z), name);
});

test("traffic moves, stays clear of a parked ship and vanishes at high altitude", () => {
  const root = new Group();
  const cars = traffic(root, city.city, new Texture());
  const m = new Matrix4();
  function positions(time, y) {
    cars.update(0, y, -1480, time);
    const result = [];
    for (const mesh of root.children) {
      assert.ok(mesh.count <= mesh.instanceMatrix.count);
      if (!mesh.material.vertexColors) continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        result.push([m.elements[12], m.elements[14]]);
      }
    }
    return result;
  }
  const moving = positions(3, 10);
  assert.ok(moving.some(([x, z]) => Math.hypot(x, z + 1480) < 14));
  assert.notDeepEqual(positions(3.2, 10), moving);
  assert.ok(
    positions(3, street).every(([x, z]) => Math.hypot(x, z + 1480) >= 14),
  );
  assert.equal(positions(4, 600).length, 0);
  cars.dispose();
});

test("the return to the Hudson descends progressively instead of diving over the pad", () => {
  for (const from of [sites[0], sites[2]]) {
    const f = parked(from);
    travel(f, ny);
    let approach = false;
    for (let i = 0; i < 45 * 30 && f.phase !== "docked"; i++) {
      const before = f.pitch;
      step(f, new Set(), 1 / 30, f.local === ny ? city : []);
      assert.ok(Math.abs(f.pitch - before) < 0.055);
      if (f.local === ny && range(f, ny) < 145 && range(f, ny) > 115) {
        assert.ok(f.y < 410 && f.climb < -45);
        approach = true;
      }
    }
    assert.ok(approach);
    assert.equal(f.phase, "docked");
  }
});

test("taking over and diving early on a Vesper transfer never reenters New York", () => {
  for (const fps of [13, 60]) {
    const f = flyover();
    travel(f, sites[2]);
    for (let i = 0; i < fps * 20 && f.phase !== "space"; i++)
      step(f, new Set(), 1 / fps, city);
    assert.equal(f.phase, "space");
    for (let i = 0; i < fps * 3; i++) step(f, new Set(["down"]), 1 / fps, city);
    assert.equal(f.phase, "space");
    for (let i = 0; i < fps * 30 && f.phase === "space"; i++)
      step(f, new Set(["faster", "down"]), 1 / fps, f.local === ny ? city : []);
    assert.equal(f.phase, "atmosphere");
    assert.equal(f.local, sites[2]);
    assert.ok(!f.auto);
    assist(f);
    advance(f, 35);
    assert.equal(f.phase, "docked");
    assert.equal(f.local, sites[2]);
  }
});

test("flyovers clear the skyline, face each sight and can depart directly for Vesper", () => {
  for (const sight of sights) {
    const f = flyover();
    travel(f, ny, sight);
    for (let i = 0; i < 80 * 20 && !f.arrived; i++) {
      step(f, new Set(), 1 / 20, city);
      assert.equal(f.local, ny);
      assert.ok(!f.blocked);
    }
    assert.ok(f.arrived, sight.name);
    assert.equal(district(city.city, f.x, f.z - ny.z), sight.name);
    assert.ok(Math.cos(f.yaw - sight.yaw) > 0.99);
    assert.ok(Math.abs(f.y - sight.y) < 1);
    travel(f, sites[2]);
    for (let i = 0; i < 85 * 20 && f.phase !== "docked"; i++)
      step(f, new Set(), 1 / 20, f.local === ny ? city : []);
    assert.equal(f.phase, "docked");
    assert.equal(f.local, sites[2]);
  }
});
test("trees, the statue and bridge cables block landing", () => {
  const [x, z] = city.city.trees;
  for (const [a, b] of [
    [x, z],
    [8845, -824],
    [5255, -3434],
  ]) {
    const floor = surfaceAt(ny, a, b, city);
    assert.ok(floor.top > street);
    assert.equal(floor.kind, null);
  }
});

test("the atmospheric climb survives manual takeover, but turning back allows a return", () => {
  const f = flyover();
  travel(f, sites[2]);
  for (let i = 0; i < 600 && f.phase !== "atmosphere"; i++)
    step(f, new Set(), 1 / 30, city);
  advance(f, 5, "down", "faster");
  assert.equal(f.phase, "space");
  advance(f, 3.8, "yawRight", "brake");
  advance(f, 8, "down");
  assert.equal(f.phase, "flying");
  assert.equal(f.local, ny);
});

test("turning left, hovering at 607 m and flying forward reaches Vesper without a menu", () => {
  const f = flyover();
  function hold(frames, ...commands) {
    for (let i = 0; i < frames; i++)
      step(f, new Set(commands), 1 / 20, f.local === ny ? city : []);
  }
  hold(60, "brake");
  hold(80, "left");
  hold(60);
  hold(202, "up");
  hold(60);
  assert.equal(Math.round(f.y), 607);
  assert.equal(Math.round(f.speed), 0);
  assert.equal(f.local, ny);
  assert.ok(!f.transit);
  assert.equal(planetAhead(f), sites[2]);
  hold(80, "faster");
  assert.equal(f.phase, "space");
  hold(290, "faster");
  assert.equal(f.local, sites[2]);
  assert.equal(f.phase, "flying");
  assert.equal(f.auto, false);
  hold(60);
  hold(320, "down");
  assert.equal(f.local, sites[2]);
  assert.equal(f.phase, "docked");
});

test("holding thrust through a left turn from Aurelia toward Vesper changes course", () => {
  const f = { ...parked(ny), phase: "atmosphere", y: 607, yaw: Math.PI };
  advance(f, 0.5, "faster");
  assert.equal(f.target, sites[0]);
  advance(f, 1.45, "faster", "left");
  advance(f, 1.5, "faster");
  assert.ok(Math.abs(bearing(f, sites[2])) < 0.05);
  assert.equal(f.target, sites[2]);
  assert.ok(f.transit);
  advance(f, 17, "faster");
  assert.equal(f.local, sites[2]);
  assert.equal(f.phase, "flying");
});

test("the atmospheric cue only offers planets on an intercept course", () => {
  for (const local of sites)
    for (const target of sites) {
      if (local === target) continue;
      const f = { ...parked(local), phase: "atmosphere", y: 607 };
      f.yaw = bearing(f, target) + (22 * Math.PI) / 180;
      assert.equal(planetAhead(f), undefined);
      f.yaw -= (2 * Math.PI) / 180;
      assert.equal(planetAhead(f), target);
      advance(f, 25, "faster");
      assert.equal(f.local, target);
      assert.equal(f.phase, "flying");
    }
});

test("a manual approach replaces a stale city waypoint, even during an early dive", () => {
  for (const fps of [13, 60]) {
    const f = {
      ...parked(ny),
      phase: "atmosphere",
      x: 1600,
      y: 607,
      z: -3350,
      target: ny,
    };
    f.yaw = bearing(f, sites[2]);
    for (let i = 0; i < fps * 30 && f.phase !== "flying"; i++)
      step(f, new Set(["faster", "down"]), 1 / fps, f.local === ny ? city : []);
    assert.equal(f.local, sites[2]);
    assert.equal(f.target, sites[2]);
    assert.equal(f.phase, "flying");
  }
});

function riverFlight(u, v, y = -4) {
  const [x, z] = bridgePoint(u, v);
  return {
    ...parked(ny),
    phase: "flying",
    x,
    y,
    z: ny.z + z,
    ground: -ny.height,
    surface: "Water",
    yaw: bridgeAngle + (v < 0 ? Math.PI : 0),
  };
}

test("the Brooklyn Bridge viewpoint lines up a low pass and clears on the far side", () => {
  const f = flyover();
  travel(f, ny, sights[1]);
  advance(f, 60);
  assert.ok(f.arrived);
  assert.equal(f.surface, "Water");
  let under = false;
  for (let i = 0; i < 8 * 60; i++) {
    step(f, new Set(["faster"]), 1 / 60, city);
    assert.ok(!f.blocked);
    assert.ok(Math.abs(f.y + 4) < 1);
    under ||= f.underBridge;
  }
  assert.ok(under && !f.underBridge && f.x < 5255);
});

test("the span admits low flight in both directions but blocks the piers, girders and cables", () => {
  for (const direction of [1, -1]) {
    for (const [u, y, clear] of [
      [0, -4, true],
      [160, 9, true],
      [243, -4, false],
      [0, 21, false],
      [50, 29, false],
    ]) {
      const f = riverFlight(u, 80 * direction, y);
      let under = false;
      for (let i = 0; i < 28; i++) {
        step(f, new Set(["boost"]), 0.08, city);
        under ||= f.underBridge;
      }
      assert.equal(under, clear);
      assert.equal(f.blocked, !clear);
      assert.equal(f.y, y);
    }
  }
  const [x, z] = bridgePoint(0, 0);
  assert.equal(cameraFraction(x, 0, z, 32, 6, 9, city), 1);
  assert.ok(cameraFraction(x, 0, z, 0, 45, 0, city) < 0.5);
});

test("hover, climb, water landing, takeoff and guided departure under the bridge", () => {
  const f = riverFlight(0, 0);
  advance(f, 3, "up");
  assert.ok(f.underBridge && f.y < girderY && f.climb === 0);
  assert.equal(f.surface, "Water");
  land(f);
  advance(f, 10);
  assert.equal(f.phase, "docked");
  assert.equal(f.y, -ny.height);
  launch(f);
  advance(f, 3);
  assert.ok(f.underBridge && f.y < girderY);
  travel(f, sites[2]);
  advance(f, 60);
  assert.equal(f.phase, "docked");
  assert.equal(f.local, sites[2]);
});
