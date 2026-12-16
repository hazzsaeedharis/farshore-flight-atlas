import * as T from "three";
import { street, tileSize, tileKey, cityMap } from "./terrain.js";
import mapURL from "./nyc.bin?url";

export async function loadCity() {
  const response = await fetch(mapURL);
  if (!response.ok) throw new Error("NYC map unavailable");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return cityMap(await new Response(stream).json());
}

// A single atlas keeps glass, stone, brick, rooftops and roads in one draw per block.
function atlas(rand) {
  const tile = document.createElement("canvas");
  tile.width = 1024;
  tile.height = 2048;
  const g = tile.getContext("2d");
  function paint(x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }
  for (let style = 0; style < 6; style++) {
    const wall = [
      "#344558",
      "#b9896d",
      "#404855",
      "#9ca1a1",
      "#734640",
      "#d2bda6",
    ][style];
    const glass = [
      "#385b74",
      "#252934",
      "#284154",
      "#526475",
      "#302e36",
      "#393b43",
    ][style];
    const w = [30, 19, 29, 25, 17, 21][style],
      h = [27, 22, 22, 25, 20, 24][style];
    const top = style * 256;
    paint(0, top, 1024, 256, wall);
    for (let y = top; y < top + 256; y += 32) {
      const lit = 0.04 + rand() * 0.27;
      paint(0, y, 1024, 3, "#14182199");
      for (let x = 0; x < 1024; x += 32) {
        const a = x + (32 - w) / 2;
        const on = rand() < lit;
        paint(
          a,
          y + 4,
          w,
          h,
          on
            ? ["#ffda95", "#ffc584", "#c4e6f4", "#efab60"][
                Math.floor(rand() * 4)
              ]
            : glass,
        );
        paint(a, y + 4, w, 3 + rand() * 11, on ? "#52352c91" : "#12192366");
        paint(a, y + 7, w, h - 4, rand() < 0.5 ? "#fff1c310" : "#09162633");
        paint(x + 15, y + 4, 2, h, "#171f2566");
        paint(a, y + 5, 2, h - 1, "#d4ebff55");
      }
    }
  }
  paint(0, 1536, 1024, 256, "#59616a");
  for (let i = 0; i < 32; i++) {
    paint(32 * i, 1536, 1, 256, "#353c47");
    paint(0, 1536 + 32 * i, 1024, 1, "#353c47");
    if (i % 3 === 0) {
      paint(i * 32 + 4, 1544, 55, 47, "#242b32");
      paint(i * 32 + 2, 1540, 51, 46, "#939b9c");
      for (let j = 0; j < 6; j++)
        paint(i * 32 + 7, 1547 + j * 6, 39, 3, "#414952");
    }
  }
  paint(0, 1792, 1024, 256, "#303642");
  for (const s of [-1, 1]) {
    paint(0, 1920 + s * 3, 1024, 2, "#fdb543");
    paint(0, 1920 + s * 112, 1024, 3, "#dddace");
    for (let k = 0; k < 8; k++) paint(k * 128, 1920 + s * 55, 53, 3, "#cfd3d1");
  }
  for (let k = 0; k < 14; k++) paint(16, 1800 + k * 18, 38, 10, "#ddddcc");
  const map = new T.CanvasTexture(tile);
  map.wrapS = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function mesh(vertices, uv, colors, indices, material) {
  const g = new T.BufferGeometry();
  for (const [name, values, n] of [
    ["position", vertices, 3],
    ["uv", uv, 2],
    ["color", colors, 3],
  ])
    if (values.length)
      g.setAttribute(name, new T.Float32BufferAttribute(values, n));
  g.setIndex(indices);
  return new T.Mesh(g, material);
}
function face(p) {
  const pts = [];
  for (let i = 1; i < p.length; i += 2) pts.push(new T.Vector2(p[i], p[i + 1]));
  return T.ShapeUtils.triangulateShape(pts, []);
}
function ground(outlines, y, material) {
  const vertices = [],
    indices = [];
  for (const p of outlines) {
    const first = vertices.length / 3;
    for (let i = 1; i < p.length; i += 2) vertices.push(p[i], y, p[i + 1]);
    for (const [a, b, c] of face(p))
      indices.push(first + a, first + c, first + b);
  }
  return mesh(vertices, [], [], indices, material);
}

function block(tile, material, far, shadow) {
  const v = [],
    uv = [],
    colors = [],
    ix = [],
    shadows = [],
    shadowIx = [];
  function vertex(x, y, z, u, style, t, shade) {
    v.push(x, street + y, z);
    uv.push(u, 1 - (style + 0.01 + t * 0.98) / 8);
    colors.push(shade, shade, shade);
  }
  function quad() {
    const n = v.length / 3;
    ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  for (const p of tile.roofs) {
    const height = p[0];
    if (far && height < (far === 1 ? 12 : 68)) continue;
    const seed = Math.abs(p[1] * 757 + p[2] * 173);
    const style = height > 68 ? [0, 2, 3, 0, 5][seed % 5] : seed % 6;
    const tint = 0.49 + (seed % 29) / 45;
    const first = v.length / 3;
    let north = Infinity,
      south = -Infinity;
    for (let i = 2; i < p.length; i += 2) {
      north = Math.min(north, p[i]);
      south = Math.max(south, p[i]);
    }
    for (let i = 1; i < p.length; i += 2)
      vertex(
        p[i],
        height,
        p[i + 1],
        p[i] / 53,
        6,
        (p[i + 1] - north) / Math.max(1, south - north),
        tint * 0.8,
      );
    for (const [a, b, c] of face(p)) ix.push(first + a, first + c, first + b);
    for (let i = 1, j = p.length - 2; i < p.length; j = i, i += 2) {
      const x = p[j],
        z = p[j + 1],
        X = p[i],
        Z = p[i + 1],
        dx = X - x,
        dz = Z - z;
      const len = Math.hypot(dx, dz);
      if (!len) continue;
      if (!far) {
        const h = Math.min(height, 130) * 0.85,
          n = shadows.length / 3,
          level = street + 0.19;
        shadows.push(
          x,
          level,
          z,
          X,
          level,
          Z,
          X + h,
          level,
          Z - h,
          x + h,
          level,
          z - h,
        );
        shadowIx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
      const end = Math.max(1, Math.round(len / 2.5)) / 32;
      const light =
        tint * (0.4 + 0.81 * Math.max(0, (dx * 0.82 + dz * 0.55) / len));
      const floors = Math.max(1, Math.round(height / 3.45));
      const step = far === 2 ? floors : 8;
      for (let f = 0; f < floors; f += step) {
        const next = Math.min(f + step, floors);
        const low = (f * height) / floors,
          high = (next * height) / floors;
        const dark = light * (0.42 + 0.75 * Math.min(1, low / 65));
        const bright = light * (0.42 + 0.75 * Math.min(1, high / 65));
        const start = far === 2 ? 0 : 1 - (next - f) / 8;
        quad();
        vertex(x, low, z, 0, style, 1, dark);
        vertex(X, low, Z, end, style, 1, dark);
        vertex(X, high, Z, end, style, start, bright);
        vertex(x, high, z, 0, style, start, bright);
      }
    }
  }
  if (far < 2)
    for (const p of tile.roads) {
      for (let i = 3; i < p.length; i += 2) {
        const x = p[i - 2],
          z = p[i - 1],
          X = p[i],
          Z = p[i + 1],
          dx = X - x,
          dz = Z - z;
        const len = Math.hypot(dx, dz);
        if (!len) continue;
        const a = ((dz / len) * p[0]) / 2,
          b = ((-dx / len) * p[0]) / 2;
        const repeats = Math.max(1, Math.round(len / 75));
        quad();
        vertex(x + a, 0.16, z + b, 0, 7, 0, 1);
        vertex(x - a, 0.16, z - b, 0, 7, 1, 1);
        vertex(X - a, 0.16, Z - b, repeats, 7, 1, 1);
        vertex(X + a, 0.16, Z + b, repeats, 7, 0, 1);
      }
    }
  const buildings = mesh(v, uv, colors, ix, material);
  if (shadows.length) buildings.add(mesh(shadows, [], [], shadowIx, shadow));
  return buildings;
}

export function buildCity(root, rand, city) {
  const surface = (color) =>
    new T.MeshBasicMaterial({ color, side: T.DoubleSide });
  const stone = surface(0x545967),
    green = surface(0x354f38);
  const shadow = new T.MeshBasicMaterial({
    color: 0x111828,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.46,
    depthFunc: T.LessDepth,
  });
  shadow.forceSinglePass = true;
  const buildings = new T.MeshBasicMaterial({
    map: atlas(rand),
    vertexColors: true,
    side: T.DoubleSide,
  });
  root.add(
    ground(city.land, street, stone),
    ground(city.parks, street + 0.08, green),
  );
  const active = new Map();
  let lastX, lastZ;
  function update(x, z, opacity) {
    shadow.opacity = 0.46 * opacity;
    for (const mat of [stone, green, buildings]) {
      mat.transparent = opacity < 1;
      mat.opacity = opacity;
    }
    const a = Math.floor(x / tileSize),
      b = Math.floor(z / tileSize);
    if (a === lastX && b === lastZ) return;
    lastX = a;
    lastZ = b;
    const keep = new Set();
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        const dist = Math.max(Math.abs(i), Math.abs(j));
        const far = dist <= 2 ? 0 : dist <= 4 ? 1 : 2;
        const k = tileKey(a + i, b + j),
          tile = city.tiles.get(k);
        if (!tile || (!tile.roofs.length && (!tile.roads.length || far === 2)))
          continue;
        const key = 3 * k + far;
        keep.add(key);
        if (!active.has(key)) {
          const part = block(tile, buildings, far, shadow);
          if (!part.geometry.index.count) {
            part.geometry.dispose();
            continue;
          }
          root.add(part);
          active.set(key, part);
        }
      }
    for (const [key, part] of active)
      if (!keep.has(key)) {
        root.remove(part);
        part.traverse((o) => o.geometry.dispose());
        active.delete(key);
      }
  }
  return { update, dispose: () => buildings.map.dispose() };
}
