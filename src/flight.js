import { surfaceAt } from "./terrain.js";
export const sites = [
  {
    id: "aurelia",
    x: 0,
    z: 0,
    name: "Aurelia",
    type: "Ocean planet",
    port: "Caldera Station",
    code: "AUR",
    light: 0xffe9bd,
    sky: 0x9ecbb2,
    ground: 0x367c79,
    height: 14,
  },
  {
    id: "new-york",
    x: 0,
    z: -4200,
    name: "New York",
    type: "Earth",
    port: "Hudson Terminal",
    code: "NYC",
    light: 0x99baff,
    sky: 0x17223f,
    ground: 0x091734,
    height: 19,
  },
  {
    id: "vesper",
    x: 3640,
    z: -2100,
    name: "Vesper",
    type: "Volcanic moon",
    port: "Ashfall Outpost",
    code: "VSP",
    light: 0xffbf93,
    sky: 0xb48b88,
    ground: 0x75514a,
    height: 13,
  },
];

// Viewpoints use the same local coordinates as the New York terrain.
export const sights = [
  {
    name: "Statue of Liberty",
    x: 8896,
    z: -989,
    y: 48,
    yaw: 3.1,
    portraitYaw: 2.91,
  },
  {
    name: "Brooklyn Bridge",
    x: 5600,
    z: -3710,
    y: 85,
    yaw: 2.06,
    portraitYaw: 2.37,
  },
  { name: "Central Park", x: -2740, z: -1402, y: 84, yaw: -1.17 },
];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const approachRadius = 1550;
export const range = (f, site) => Math.hypot(site.x - f.x, site.z - f.z);
export const bearing = (f, site) => {
  const angle = Math.atan2(f.x - site.x, f.z - site.z) - f.yaw;
  return Math.atan2(Math.sin(angle), Math.cos(angle));
};
export function nearest(f) {
  // Overlapping surface maps can only exchange ships in space.
  if (f.y < 850 || f.transit) return f.local;
  return sites.reduce((a, b) => (range(f, a) < range(f, b) ? a : b));
}
export function vacuum(f) {
  const t = clamp((f.y - 570) / 280, 0, 1);
  return t * t * (3 - 2 * t);
}
export function parked(site = sites[0]) {
  return {
    phase: "docked",
    local: site,
    tour: false,
    x: site.x,
    y: 0,
    z: site.z,
    yaw: 0,
    bank: 0,
    pitch: 0,
    speed: 0,
    climb: 0,
    throttle: 0,
    progress: 0,
    auto: false,
    landing: false,
    ground: 0,
    surface: "Pad",
    blocked: false,
    trimX: 0,
    trimZ: 0,
    transit: false,
    viewpoint: null,
    arrived: null,
    target: sites[(sites.indexOf(site) + 1) % sites.length],
  };
}
export function launch(f) {
  if (f.phase !== "docked") return;
  f.phase = "launching";
  f.progress = 0;
  f.blocked = false;
  f.origin = f.y;
  f.throttle = 0;
}
// Start over the Hudson, aligned with the clear corridor across Midtown.
export function flyover() {
  const local = sites[1];
  return {
    ...parked(local),
    phase: "flying",
    tour: true,
    z: local.z + 540,
    y: 152,
    ground: -local.height,
    surface: "Water",
    speed: 76,
    throttle: 0.83,
  };
}
export function takeControl(f) {
  f.auto = f.tour = f.landing = false;
  f.wait = 0;
  f.viewpoint = null;
  f.arrived = null;
}
export function travel(f, site, sight) {
  takeControl(f);
  f.target = site;
  if (sight && f.local === sites[1] && site === f.local) {
    f.viewpoint = { ...sight, z: sight.z + site.z };
  } else if (f.phase === "docked" && site === f.local && f.surface === "Pad")
    return;
  assist(f);
}
export function assist(f) {
  if (f.phase === "touchdown") return;
  if (f.phase === "docked") launch(f);
  f.landing = false;
  f.auto = !f.auto;
  if (f.auto) f.transit = f.local !== f.target || f.phase === "space";
}
export function land(f) {
  if (f.phase !== "flying" || !f.surface) return;
  f.viewpoint = null;
  f.arrived = null;
  f.landing = !f.landing;
  f.auto = f.tour = false;
  f.throttle = 0;
}
export function step(f, keys, seconds, barriers = []) {
  const dt = clamp(seconds, 0, 0.08);
  if (keys.size) takeControl(f);
  if (f.phase === "docked") {
    if (!f.tour || (f.wait -= dt) > 0) return;
    assist(f);
  }
  const local = f.local;
  if (f.phase === "touchdown") {
    f.progress = clamp(f.progress + dt / 1.65, 0, 1);
    const remaining = 1 - f.progress * f.progress * (3 - 2 * f.progress);
    if (f.surface === "Pad") {
      f.x = local.x + f.contact.x * remaining;
      f.z = local.z + f.contact.z * remaining;
      f.yaw = f.contact.angle * remaining;
    }
    if (!remaining) {
      f.phase = "docked";
      f.wait = 5;
      if (f.target === local && f.surface === "Pad")
        f.target = sites[(sites.indexOf(local) + 1) % sites.length];
    }
    return;
  }
  const view = f.viewpoint;
  const dist = range(f, view || f.target);
  const space = vacuum(f);
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  if (f.tour && !f.auto && f.z < local.z - 2350 && f.speed < 2) assist(f);
  const trim = keys.has("brake") && f.phase === "flying" && f.speed < 3;
  const lift = f.landing && f.speed < 2 ? -1 : axis("up", "down"),
    roll = axis("right", "left"),
    rudder = axis("yawRight", "yawLeft");
  // Thrust follows held input. Releasing it brings the craft to a hover.
  f.throttle = keys.has("brake") ? 0 : keys.has("faster") ? 0.68 : 0;
  const maxSpeed = 115 + space * 242;
  let pitch = lift * 0.73,
    bank = trim ? 0 : roll * 0.95,
    turn = rudder * 0.6,
    vertical;
  let speed =
    (keys.has("boost") && !keys.has("brake") ? 1 : f.throttle) * maxSpeed;
  if (f.phase === "launching") {
    f.progress = clamp(f.progress + dt / 1.85, 0, 1);
    const t = f.progress;
    f.y = f.origin + 14 * t * t * (3 - 2 * t);
    f.climb = (84 * t * (1 - t)) / 1.85;
    pitch = 0;
    speed = 0;
    if (t === 1) f.phase = "flying";
  } else if (f.tour && !f.auto) {
    const east = local.z - f.z;
    const square = clamp((Math.abs(east - 1460) - 145) / 245, 0, 1);
    speed = clamp((2380 - east) * 1.6, 0, 24 + 57 * square);
    f.throttle = speed / maxSpeed;
    const altitude = 1 + 22 * square + Math.max(0, 220 - east) * 0.17;
    vertical = clamp((altitude - f.y) * 2, -16, 11);
  } else if (f.auto && view) {
    // Clear the skyline first, then descend vertically at the chosen vantage point.
    const close = dist < 2;
    const dy = (close ? view.y : 558) - f.y;
    const angle = close ? view.yaw - f.yaw : bearing(f, view);
    const error = Math.atan2(Math.sin(angle), Math.cos(angle));
    turn = -clamp(error * 2.6, -1.1, 1.1);
    vertical = clamp(dy * 1.35, -92, 96);
    speed = close
      ? 0
      : Math.min(290, Math.sqrt(dist * 72), dist * 0.95) *
        Math.max(0, Math.cos(error)) ** 4 *
        clamp((f.y - 520) / 32, 0, 1);
    f.throttle = Math.min(1, speed / maxSpeed);
    if (
      close &&
      Math.abs(dy) < 0.3 &&
      Math.abs(error) < 0.01 &&
      f.speed < 0.25
    ) {
      takeControl(f);
      f.arrived = view;
    }
  } else if (f.auto) {
    const error = dist > 1.6 ? bearing(f, f.target) : 0;
    const course = clamp(error * 2.7, -1.15, 1.15);
    turn = -course;
    bank = -course * 0.56;
    // Brake before turning, then fly a descending glide path into a hover.
    speed =
      Math.min(maxSpeed, dist * 0.78, Math.sqrt(dist * 76)) *
      Math.max(0, Math.cos(error)) ** 3;
    if (dist < 1.6) speed = 0;
    // Climb out of a street or valley before crossing a nearby wall.
    const departure = local !== f.target || f.transit;
    const approach = !departure && dist > 34;
    // The last 750 m around Hudson Terminal are clear above 210 m.
    const clearance =
      local.id === "new-york"
        ? 210 + 348 * clamp((dist - 320) / 430, 0, 1)
        : 76;
    const obstacle = departure
      ? local.id === "new-york"
        ? 558
        : 76
      : clearance * clamp((dist - 22) / 102, 0, 1);
    const altitude = departure
      ? 960
      : dist < 2
        ? -1
        : Math.max(obstacle, Math.min(f.y < 570 ? 558 : 960, dist * 0.64));
    if (departure || approach)
      speed *= clamp((f.y - obstacle + 4) / (departure ? 45 : 4), 0, 1);
    // Leave the local surface before entering another planet's coordinates.
    if (departure && dist < 950 && f.y < 850) speed = 0;
    f.throttle = speed / maxSpeed;
    vertical = clamp(
      (altitude - f.y) * 1.3,
      -Math.min(98, 4 + f.y * 0.51),
      105 + 16 * space,
    );
    pitch = clamp(
      Math.atan2(f.climb, Math.max(60, f.speed)) * 0.68,
      -0.53,
      0.61,
    );
  }
  f.bank = damp(f.bank, bank, 4.1, dt);
  f.pitch = damp(
    f.pitch,
    pitch * clamp(f.speed / (f.auto ? 65 : 22), 0, 1),
    f.auto ? 2.4 : 3.8,
    dt,
  );
  if (!f.auto) turn += Math.tan(f.bank) * (0.78 - 0.31 * space);
  f.yaw -= turn * dt;
  f.speed = damp(
    f.speed,
    speed,
    !f.auto && speed === 0 ? 3.5 : speed < f.speed ? 2.45 : 1.55,
    dt,
  );
  if (f.phase === "launching") return;
  // In a braked hover, small inputs translate the craft without turning it.
  const side = trim ? roll : 0;
  const along = trim
    ? axis("faster", "slower")
    : keys.has("slower") && f.speed < 3
      ? -1
      : 0;
  const rate = 9 / Math.max(1, Math.hypot(side, along));
  f.trimX = damp(f.trimX, side * rate, 11, dt);
  f.trimZ = damp(f.trimZ, along * rate, 11, dt);
  const forward = (f.speed * Math.cos(f.pitch) + f.trimZ) * dt;
  const lateral = f.trimX * dt;
  const x = f.x - local.x,
    z = f.z - local.z;
  const dx = -Math.sin(f.yaw) * forward + Math.cos(f.yaw) * lateral;
  const dz = -Math.cos(f.yaw) * forward - Math.sin(f.yaw) * lateral;
  if (
    Math.abs(forward) + Math.abs(lateral) > 0.0001 ||
    lift > 0 ||
    roll ||
    rudder ||
    f.landing
  )
    f.blocked = false;
  // A low pass can slide along a wall, but cannot go through it or pop onto a roof.
  const test = (u, v) => surfaceAt(local, u, v, barriers);
  const limit = Math.max(f.ground, f.y - 0.1);
  if (test(x + dx, z).top <= limit) f.x += dx;
  else f.blocked = true;
  if (test(f.x - local.x, z + dz).top <= limit) f.z += dz;
  else f.blocked = true;
  if (f.blocked) {
    f.speed = 0;
    f.throttle = 0;
    f.trimX = f.trimZ = 0;
  }
  // Finish the atmospheric climb if the pilot takes over with the globe already in view.
  if (!f.auto && f.transit && f.phase === "atmosphere") {
    if (Math.abs(bearing(f, f.target)) > Math.PI / 2) f.transit = false;
    else vertical = 105;
  }
  if (vertical === undefined) {
    const hover = 1 - clamp(f.speed / 25, 0, 1);
    const descent =
      lift > 0
        ? 45 + space * 90
        : clamp((f.y - f.ground) * 0.85, 5, 62 + space * 80);
    vertical = f.speed * Math.sin(f.pitch) + lift * hover * descent;
  }
  f.climb = damp(f.climb, vertical, f.auto && f.y > 55 ? 3.1 : 5, dt);
  f.y += f.climb * dt;
  const ground = test(f.x - local.x, f.z - local.z);
  f.ground = ground.top;
  f.surface = ground.kind;
  if (!f.surface || space > 0) f.landing = false;
  const final =
    f.surface &&
    f.speed < 9 &&
    Math.abs(f.bank) < 0.23 &&
    (f.auto ? f.surface === "Pad" : lift < 0);
  const floor =
    ground.top +
    (final
      ? 0
      : Math.max(
          1.5,
          9 * Math.abs(Math.sin(f.bank)),
          6 * Math.abs(Math.sin(f.pitch)),
        ));
  if (final && f.y <= ground.top + 0.28 && f.climb <= 0 && f.climb >= -8) {
    f.contact = {
      x: f.x - local.x,
      z: f.z - local.z,
      angle: Math.atan2(Math.sin(f.yaw), Math.cos(f.yaw)),
    };
    f.transit = false;
    f.phase = "touchdown";
    f.y = ground.top;
    f.progress = f.speed = f.pitch = f.bank = f.climb = f.throttle = 0;
    f.trimX = f.trimZ = 0;
    f.landing = f.auto = false;
    return;
  }
  // Hold orbit through the handoff frame, before nearest() can lock the old map.
  const minimum = f.transit && space === 1 ? 850 : floor;
  f.y = clamp(f.y, minimum, 1800);
  if (f.y === minimum || f.y === 1800) f.climb = 0;
  if (space === 1 || f.y >= 850) {
    const heading = Math.abs(bearing(f, f.target));
    if (
      !f.auto &&
      f.local !== f.target &&
      f.speed > 25 &&
      heading < Math.PI / 6
    )
      f.transit = true;
    if (
      range(f, f.target) <= approachRadius ||
      (!f.auto && heading > Math.PI / 2)
    )
      f.transit = false;
  }
  f.local = nearest(f);
  const air = vacuum(f);
  f.phase = air === 1 ? "space" : air > 0 ? "atmosphere" : "flying";
}
