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
    sector: "Viridian system",
    description:
      "Skim turquoise inland seas and touch down among the limestone towers of Caldera Station.",
    color: "#b7ebbd",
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
    sector: "Sol system",
    description:
      "Fly straight from Hudson Terminal into the avenues. Set down on a rooftop, in the street or on the river.",
    color: "#b5caff",
    light: 0xffc299,
    sky: 0x7d89a8,
    ground: 0x294457,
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
    sector: "Helion system",
    description:
      "Follow the amber beacons across basalt spires to a remote outpost under a ringed giant.",
    color: "#f5bc8e",
    light: 0xffbf93,
    sky: 0xb48b88,
    ground: 0x75514a,
    height: 13,
  },
];

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const range = (f, site) => Math.hypot(site.x - f.x, site.z - f.z);
export const bearing = (f, site) => {
  const angle = Math.atan2(f.x - site.x, f.z - site.z) - f.yaw;
  return Math.atan2(Math.sin(angle), Math.cos(angle));
};
export function nearest(f) {
  return sites.reduce((a, b) => (range(f, a) < range(f, b) ? a : b));
}
export function vacuum(f, local) {
  const t = clamp(
    Math.max((f.y - 155) / 225, (range(f, local) - 700) / 360),
    0,
    1,
  );
  return t * t * (3 - 2 * t);
}
export function parked(site = sites[0]) {
  return {
    phase: "docked",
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
    target: sites[(sites.indexOf(site) + 1) % sites.length],
  };
}
export function launch(f) {
  if (f.phase !== "docked") return;
  f.phase = "launching";
  f.progress = 0;
  f.blocked = false;
  f.origin = f.y;
  f.throttle = f.surface === "Pad" ? 0.4 : 0;
}
export function assist(f) {
  if (f.phase === "touchdown") return;
  if (f.phase === "docked") launch(f);
  f.landing = false;
  f.auto = !f.auto;
}
export function land(f) {
  if (f.phase !== "flying" || !f.surface) return;
  f.landing = !f.landing;
  f.auto = false;
  f.throttle = 0;
}
export function step(f, keys, seconds, barriers = []) {
  if (f.phase === "docked") return;
  const dt = clamp(seconds, 0, 0.08);
  const local = nearest(f);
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
      if (f.target === local && f.surface === "Pad")
        f.target = sites[(sites.indexOf(local) + 1) % sites.length];
    }
    return;
  }
  const dist = range(f, f.target);
  const space = vacuum(f, local);
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  if (keys.size) f.auto = f.landing = false;
  const trim = keys.has("brake") && f.phase === "flying" && f.speed < 3;
  const lift = f.landing && f.speed < 2 ? -1 : axis("up", "down"),
    roll = axis("right", "left"),
    rudder = axis("yawRight", "yawLeft");
  f.throttle = clamp(f.throttle + axis("faster", "slower") * dt * 0.55, 0, 1);
  if (keys.has("brake")) f.throttle = 0;
  const maxSpeed = 92 + space * 265;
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
    const obstacle = local.id === "new-york" ? 130 : 76;
    const departure = local !== f.target;
    const approach =
      local === f.target &&
      dist > 32 &&
      (local.id !== "new-york" || f.z < local.z);
    const altitude =
      dist < 2
        ? -1
        : Math.max(
            departure || approach ? obstacle : 0,
            Math.min(520, dist * 0.48),
          );
    if ((departure || approach) && f.y < obstacle - 5) speed = 0;
    f.throttle = speed / maxSpeed;
    vertical = clamp(
      (altitude - f.y) * 1.3,
      -Math.min(116, 4 + f.y * 0.51),
      78 + 85 * space,
    );
    pitch = clamp(
      Math.atan2(vertical, Math.max(18, speed)) * 0.75,
      -0.53,
      0.61,
    );
  }
  f.bank = damp(f.bank, bank, 4.1, dt);
  f.pitch = damp(f.pitch, pitch * clamp(f.speed / 22, 0, 1), 3.8, dt);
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
  const along = trim ? axis("faster", "slower") : 0;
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
  if (vertical === undefined) {
    const hover = 1 - clamp(f.speed / 25, 0, 1);
    const descent = f.landing ? clamp((f.y - f.ground) * 0.85, 5, 23) : 6;
    vertical = f.speed * Math.sin(f.pitch) + lift * hover * descent;
  }
  f.climb = damp(f.climb, vertical, 5, dt);
  f.y += f.climb * dt;
  const pad = range(f, local);
  const ground = test(f.x - local.x, f.z - local.z);
  f.ground = ground.top;
  f.surface = pad <= 700 ? ground.kind : null;
  if (!f.surface || space > 0) f.landing = false;
  const final =
    f.surface &&
    f.speed < 9 &&
    Math.abs(f.bank) < 0.23 &&
    (f.auto ? f.surface === "Pad" : lift < 0);
  // Keep the wings clear in a bank and lift out beyond the edge of local scenery.
  const floor = Math.max(
    ground.top +
      (final
        ? 0
        : Math.max(
            1.5,
            9 * Math.abs(Math.sin(f.bank)),
            6 * Math.abs(Math.sin(f.pitch)),
          )),
    Math.min(380, (pad - 700) * 1.12 - local.height),
  );
  if (final && f.y <= ground.top + 0.28 && f.climb <= 0 && f.climb >= -8) {
    f.contact = {
      x: f.x - local.x,
      z: f.z - local.z,
      angle: Math.atan2(Math.sin(f.yaw), Math.cos(f.yaw)),
    };
    f.phase = "touchdown";
    f.y = ground.top;
    f.progress = f.speed = f.pitch = f.bank = f.climb = f.throttle = 0;
    f.trimX = f.trimZ = 0;
    f.landing = f.auto = false;
    return;
  }
  f.y = clamp(f.y, floor, 1800);
  if (f.y === floor || f.y === 1800) f.climb = 0;
  f.phase = space === 1 ? "space" : space > 0 ? "atmosphere" : "flying";
}
