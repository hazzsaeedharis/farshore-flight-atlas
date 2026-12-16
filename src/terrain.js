// Local coordinates are relative to the port. The city mesh and flight model
// use the same footprints, including the open avenue straight off the pad.
export const block = 68;
export const waterfront = { x: 0, z: -254, w: 680, d: 408, top: -15 };

export function cityBlocks() {
  let seed = 539;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const towers = [];
  for (let row = 0; row < 6; row++) {
    for (let col = -5; col < 5; col++) {
      const x = (col + 0.5) * block;
      const z = -50 - (row + 0.5) * block;
      const h = Math.round(32 + rand() ** 1.6 * (row === 0 ? 56 : 98));
      towers.push({
        x,
        z,
        w: 32 + Math.floor(rand() * 10),
        d: 32 + Math.floor(rand() * 10),
        top: waterfront.top + h,
        kind: "Rooftop",
      });
    }
  }
  return towers;
}

const inside = (x, z, b, margin) =>
  Math.abs(x - b.x) <= b.w / 2 + margin &&
  Math.abs(z - b.z) <= b.d / 2 + margin;
const terminal = { x: -24, z: 2, w: 8, d: 10, top: 10 };
const pier = { x: -16, z: 2, w: 11, d: 3.3, top: 1 };

// The swept wings reach just over 10 m from the centre in a turn.
const radius = 10.5;
export function surfaceAt(site, x, z, barriers) {
  const dist = Math.hypot(x, z);
  if (dist <= 10) return { top: 0, kind: "Pad" };
  if (inside(x, z, terminal, radius)) return { top: terminal.top };
  if (inside(x, z, pier, radius)) return { top: pier.top };
  if (dist < 13 + radius) return { top: 0 };
  let rock;
  for (const b of barriers) {
    if (b.r) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < b.r * 1.5 + radius && (!rock || b.top > rock.top)) {
        const clear = site.id === "vesper" && d + 4.5 < b.r * 0.45;
        rock = { top: b.top, kind: clear ? "Plateau" : null };
      }
    } else if (inside(x, z, b, radius)) {
      return { top: b.top, kind: inside(x, z, b, -4.5) ? b.kind : null };
    }
  }
  if (rock) return rock;
  if (site.id === "new-york" && inside(x, z, waterfront, radius)) {
    return {
      top: waterfront.top,
      kind: inside(x, z, waterfront, -4.5) ? "Street" : null,
    };
  }
  return { top: -site.height, kind: site.id === "vesper" ? "Basalt" : "Water" };
}

// Raise the chase camera toward overhead before a wall can hide the ship.
export function cameraFraction(x, y, z, dx, dy, dz, barriers) {
  let t = 1;
  for (const b of barriers) {
    if (b.r || b.top < Math.min(y, y + dy)) continue;
    const rx = b.w / 2 + 2,
      rz = b.d / 2 + 2;
    const ax = (b.x - rx - x) / (dx || 1e-8),
      bx = (b.x + rx - x) / (dx || 1e-8);
    const az = (b.z - rz - z) / (dz || 1e-8),
      bz = (b.z + rz - z) / (dz || 1e-8);
    const near = Math.max(0, Math.min(ax, bx), Math.min(az, bz));
    const far = Math.min(t, Math.max(ax, bx), Math.max(az, bz));
    if (near < far && Math.min(y + dy * near, y + dy * far) < b.top) t = near;
  }
  return t;
}
