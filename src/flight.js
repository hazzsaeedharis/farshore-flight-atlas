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
      "Approach Lower Manhattan over the harbor lights and land on the illuminated Hudson platform.",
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
    Math.max((f.y - 110) / 270, (range(f, local) - 520) / 430),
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
    target: sites[(sites.indexOf(site) + 1) % sites.length],
  };
}
export function launch(f) {
  if (f.phase !== "docked") return;
  f.phase = "launching";
  f.progress = 0;
  f.throttle = 0.4;
}
export function assist(f) {
  if (f.phase === "touchdown") return;
  if (f.phase === "docked") launch(f);
  f.auto = !f.auto;
}
export function step(f, keys, seconds, barriers = []) {
  if (f.phase === "docked") return;
  const dt = clamp(seconds, 0, 0.08);
  const local = nearest(f);
  if (f.phase === "touchdown") {
    f.progress = clamp(f.progress + dt / 1.65, 0, 1);
    const remaining = 1 - f.progress * f.progress * (3 - 2 * f.progress);
    f.x = local.x + f.contact.x * remaining;
    f.z = local.z + f.contact.z * remaining;
    f.yaw = f.contact.angle * remaining;
    if (!remaining) {
      f.phase = "docked";
      if (f.target === local)
        f.target = sites[(sites.indexOf(local) + 1) % sites.length];
    }
    return;
  }
  const dist = range(f, f.target);
  const space = vacuum(f, local);
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  const lift = axis("up", "down"),
    roll = axis("right", "left"),
    rudder = axis("yawRight", "yawLeft");
  if (keys.size) f.auto = false;
  f.throttle = clamp(f.throttle + axis("faster", "slower") * dt * 0.55, 0, 1);
  if (keys.has("brake")) f.throttle = 0;
  const maxSpeed = 92 + space * 265;
  let pitch = lift * 0.73,
    bank = roll * 0.95,
    turn = rudder * 0.6,
    vertical;
  let speed =
    (keys.has("boost") && !keys.has("brake") ? 1 : f.throttle) * maxSpeed;
  if (f.phase === "launching") {
    f.progress = clamp(f.progress + dt / 1.85, 0, 1);
    const t = f.progress;
    f.y = 14 * t * t * (3 - 2 * t);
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
    f.throttle = speed / maxSpeed;
    const altitude = dist < 2 ? -1 : Math.min(520, dist * 0.48);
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
  const forward = f.speed * Math.cos(f.pitch) * dt;
  f.x -= Math.sin(f.yaw) * forward;
  f.z -= Math.cos(f.yaw) * forward;
  if (vertical === undefined) {
    const hover = 1 - clamp(f.speed / 25, 0, 1);
    vertical = f.speed * Math.sin(f.pitch) + lift * hover * 6;
  }
  f.climb = damp(f.climb, vertical, 5, dt);
  f.y += f.climb * dt;
  const pad = range(f, local);
  // A low-speed descent over the deck is the only way to dock.
  const final = pad <= 10 && f.speed < 9 && Math.abs(f.bank) < 0.23;
  // Follow the curvature away from each local flight area.
  let floor = final ? 0 : Math.max(4, Math.min(380, (pad - 410) * 0.7));
  if (f.y < 140 && pad < 800) {
    for (const b of barriers) {
      const d = Math.hypot(f.x - local.x - b.x, f.z - local.z - b.z);
      floor = Math.max(floor, (b.top + 9) * clamp((b.r + 36 - d) / 27, 0, 1));
    }
  }
  if (final && f.y <= 0.28 && f.climb <= 0 && f.climb >= -8) {
    f.contact = {
      x: f.x - local.x,
      z: f.z - local.z,
      angle: Math.atan2(Math.sin(f.yaw), Math.cos(f.yaw)),
    };
    f.phase = "touchdown";
    f.progress = f.y = f.speed = f.pitch = f.bank = f.climb = f.throttle = 0;
    f.auto = false;
    return;
  }
  f.y = clamp(f.y, floor, 1800);
  if (f.y === floor || f.y === 1800) f.climb = 0;
  f.phase = space === 1 ? "space" : space > 0 ? "atmosphere" : "flying";
}
