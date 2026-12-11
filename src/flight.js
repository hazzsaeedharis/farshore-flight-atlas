export const sites = [
  {
    id: "aurelia",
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
const ease = (t) => t * t * (3 - 2 * t);
export function parked() {
  return {
    phase: "docked",
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    bank: 0,
    speed: 0,
    progress: 0,
    throttle: 0.4,
  };
}
export function launch(f) {
  if (f.phase !== "docked") return;
  Object.assign(f, parked(), { phase: "launching" });
}
export function enterOrbit(f) {
  if (f.phase !== "flying") return;
  Object.assign(f, { phase: "orbit", x: 0, y: 38, z: 0, yaw: 0, bank: 0 });
}
export function approach(f) {
  if (f.phase !== "orbit") return;
  Object.assign(f, { phase: "flying", x: 0, y: 75, z: 170, yaw: 0, bank: 0 });
}
export function recover(f) {
  if (f.phase !== "flying") return;
  f.start = {
    x: f.x,
    y: f.y,
    z: f.z,
    yaw: f.yaw,
    bank: f.bank,
    speed: f.speed,
  };
  f.progress = 0;
  f.phase = "returning";
}
export function step(f, keys, seconds) {
  const dt = clamp(seconds, 0, 0.08);
  if (f.phase === "launching") {
    f.progress = Math.min(1, f.progress + dt / 2.4);
    const t = ease(f.progress);
    f.y = 17 * t;
    f.z = -26 * t * t;
    f.speed = 16 * t;
    if (f.progress === 1) f.phase = "flying";
  } else if (f.phase === "flying" || f.phase === "orbit") {
    const turn = Number(keys.has("right")) - Number(keys.has("left"));
    const lift = Number(keys.has("up")) - Number(keys.has("down"));
    f.bank += (turn * 0.52 - f.bank) * (1 - Math.exp(-3.2 * dt));
    f.yaw -= f.bank * 1.65 * dt;
    f.speed += (8 + 66 * f.throttle - f.speed) * (1 - Math.exp(-1.3 * dt));
    f.x -= Math.sin(f.yaw) * f.speed * dt;
    f.z -= Math.cos(f.yaw) * f.speed * dt;
    f.y = clamp(f.y + lift * (12 + f.speed * 0.23) * dt, 12, 210);
    if (f.phase === "flying" && Math.hypot(f.x, f.z) >= 760) recover(f);
  } else if (f.phase === "returning") {
    f.progress = Math.min(1, f.progress + dt / 5.2);
    const t = ease(Math.min(1, f.progress / 0.74));
    const s = f.start;
    f.x = s.x * (1 - t);
    f.z = s.z * (1 - t);
    const clearance = Math.max(s.y, 26);
    f.y =
      s.y +
      (clearance - s.y) * t +
      6 * Math.sin(Math.PI * t) -
      clearance * ease(clamp((f.progress - 0.74) / 0.26, 0, 1));
    f.yaw = s.yaw - Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw)) * t;
    f.speed = s.speed * (1 - t);
    f.bank = s.bank * (1 - t);
    if (f.progress === 1) Object.assign(f, parked(), { start: undefined });
  }
}
