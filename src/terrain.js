// Each packed outline is [height or feature code, x0, z0, x1, z1, ...] in metres.
export const street = -15;
export const tileSize = 480;
export const tileKey = (x, z) => x * 65536 + z;
const cell = (n) => Math.floor(n / tileSize);
const radius = 10.5;

export function cityMap([land, parks, roads, roofs]) {
  const tiles = new Map();
  function getTile(key) {
    if (!tiles.has(key))
      tiles.set(key, { roofs: [], roads: [], land: [], parks: [], solid: [] });
    return tiles.get(key);
  }
  function index(p, group, margin) {
    let west = Infinity,
      north = Infinity,
      east = -Infinity,
      south = -Infinity;
    for (let i = 1; i < p.length; i += 2) {
      west = Math.min(west, p[i]);
      east = Math.max(east, p[i]);
      north = Math.min(north, p[i + 1]);
      south = Math.max(south, p[i + 1]);
    }
    for (let i = cell(west - margin); i <= cell(east + margin); i++)
      for (let j = cell(north - margin); j <= cell(south + margin); j++) {
        const key = tileKey(i, j);
        getTile(key)[group].push(p);
      }
  }
  for (const p of land) index(p, "land", radius);
  for (const p of parks) index(p, "parks", 0);
  // Roads only render once. Collision footprints also span neighbouring tiles.
  for (const p of roads) {
    const key = tileKey(cell(p[1]), cell(p[2]));
    getTile(key).roads.push(p);
  }
  for (const p of roofs) {
    index(p, "solid", radius);
    tiles.get(tileKey(cell(p[1]), cell(p[2]))).roofs.push(p);
  }
  return {
    land,
    parks,
    tiles,
    at: (x, z) => tiles.get(tileKey(cell(x), cell(z))),
  };
}

// Signed clearance to the nearest wall. Positive inside the outline.
function clearance(p, x, z) {
  let inside = false,
    closest = Infinity;
  for (let i = 1, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ax = p[j] - x,
      az = p[j + 1] - z,
      bx = p[i] - x,
      bz = p[i + 1] - z;
    const dx = bx - ax,
      dz = bz - az;
    if (az > 0 !== bz > 0 && ax > (az * dx) / dz) inside = !inside;
    const t = Math.max(
      0,
      Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)),
    );
    closest = Math.min(closest, (ax + dx * t) ** 2 + (az + dz * t) ** 2);
  }
  return (inside ? 1 : -1) * Math.sqrt(closest);
}

function citySurface(tile, x, z) {
  if (!tile) return;
  let height = 0,
    supported = false;
  for (const p of tile.solid) {
    if (p[0] < height) continue;
    const d = clearance(p, x, z);
    if (d < -radius) continue;
    if (p[0] > height) supported = false;
    height = p[0];
    supported ||= d >= 4.5;
  }
  if (height)
    return { top: street + height, kind: supported ? "Rooftop" : null };
  let shore = -Infinity;
  for (const p of tile.land) shore = Math.max(shore, clearance(p, x, z));
  if (shore >= -radius)
    return {
      top: street,
      kind:
        shore < 4.5
          ? null
          : tile.parks.some((p) => clearance(p, x, z) > 0)
            ? "Park"
            : "Street",
    };
}

const inside = (x, z, b, margin) =>
  Math.abs(x - b.x) <= b.w / 2 + margin &&
  Math.abs(z - b.z) <= b.d / 2 + margin;
const terminal = { x: -24, z: 2, w: 8, d: 10, top: 10 };
const pier = { x: -16, z: 2, w: 11, d: 3.3, top: 1 };

export function surfaceAt(site, x, z, barriers) {
  const dist = Math.hypot(x, z);
  if (dist <= 10) return { top: 0, kind: "Pad" };
  if (inside(x, z, terminal, radius)) return { top: terminal.top };
  if (inside(x, z, pier, radius)) return { top: pier.top };
  if (dist < 13 + radius) return { top: 0 };
  if (site.id === "new-york" && barriers.city) {
    const surface = citySurface(barriers.city.at(x, z), x, z);
    if (surface) return surface;
  }
  let rock;
  for (const b of barriers) {
    if (b.r) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < b.r * 1.5 + radius && (!rock || b.top > rock.top)) {
        const clear = site.id === "vesper" && d + 4.5 < b.r * 0.45;
        rock = { top: b.top, kind: clear ? "Plateau" : null };
      }
    } else if (inside(x, z, b, radius)) {
      return { top: b.top, kind: null };
    }
  }
  return (
    rock || {
      top: -site.height,
      kind: site.id === "vesper" ? "Basalt" : "Water",
    }
  );
}

// Clip the chase camera against the same walls used for landing.
export function cameraFraction(x, y, z, dx, dy, dz, barriers) {
  const city = barriers.city;
  if (!city) return 1;
  let t = 1;
  for (let i = cell(Math.min(x, x + dx)); i <= cell(Math.max(x, x + dx)); i++)
    for (
      let j = cell(Math.min(z, z + dz));
      j <= cell(Math.max(z, z + dz));
      j++
    ) {
      const tile = city.tiles.get(tileKey(i, j));
      if (!tile) continue;
      for (const p of tile.solid) {
        if (p[0] + street < Math.min(y, y + dy)) continue;
        for (let k = 1, l = p.length - 2; k < p.length; l = k, k += 2) {
          const ax = p[l] - x,
            az = p[l + 1] - z,
            ex = p[k] - p[l],
            ez = p[k + 1] - p[l + 1];
          const denom = dx * ez - dz * ex;
          if (!denom) continue;
          const ray = (ax * ez - az * ex) / denom,
            edge = (ax * dz - az * dx) / denom;
          if (
            edge >= 0 &&
            edge <= 1 &&
            ray >= 0 &&
            ray < t &&
            y + dy * ray <= p[0] + street
          )
            t = Math.max(0, ray - 2 / Math.hypot(dx, dz));
        }
      }
    }
  return t;
}

export function district(city, x, z) {
  const area = city.at(x, z)?.land.find((p) => clearance(p, x, z) > 0)?.[0];
  if (!area)
    return z > -100 && x > -5800 && x < 5700
      ? "Hudson River"
      : "New York waters";
  if (area !== 1)
    return ["", "", "The Bronx", "Brooklyn", "Queens", "Staten Island"][area];
  if (x > -630 && x < 82 && z > -1640 && z < -1340) return "Times Square";
  if (x > -28 && x < 166 && z < -1764 && z > -2040) return "Bryant Park";
  if (x > -174 && x < 22 && z < -2310 && z > -2470)
    return "Grand Central Terminal";
  if (Math.hypot(x - 685, z + 1974) < 108) return "Empire State Building";
  if (Math.hypot(x - 5253, z + 1860) < 125) return "One World Trade Center";
  if (Math.hypot(x + 46, z + 2575) < 88) return "Chrysler Building";
  if (Math.abs(x) < 44 && z < -100 && z > -3250) return "42nd Street";
  if (
    x < -1390 &&
    x > -5500 &&
    z < -1220 &&
    z > -2060 &&
    city.at(x, z)?.parks.some((p) => clearance(p, x, z) > 0)
  )
    return "Central Park";
  if (x > 4900) return "Lower Manhattan";
  if (x > 2050) return "Downtown";
  if (x < -5550) return "Upper Manhattan";
  return "Midtown";
}
