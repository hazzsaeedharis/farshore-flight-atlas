import * as T from "three";
import { street, tileSize, tileKey, cityMap } from "./terrain.js";
import { traffic } from "./traffic.js";
import { timesSquare } from "./square.js";
import { centralPark, harbor } from "./scenery.js";
import { crown } from "./landmarks.js";
import mapURL from "./nyc.bin?url";

import parkURL from "./park.bin?url";
import libertyURL from "./liberty.bin?url";

async function unpack(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("NYC map unavailable");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream);
}
export async function loadCity() {
  const [map, park, liberty] = await Promise.all([
    unpack(mapURL).then((r) => r.json()),
    unpack(parkURL).then((r) => r.json()),
    unpack(libertyURL).then((r) => r.arrayBuffer()),
  ]);
  return cityMap(map, park, liberty);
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
      "#202e43",
      "#342533",
      "#243046",
      "#35394d",
      "#412933",
      "#504552",
    ][style];
    const glass = [
      "#12243e",
      "#101526",
      "#102038",
      "#15283e",
      "#14182a",
      "#191f33",
    ][style];
    const w = [30, 19, 29, 25, 17, 21][style],
      h = [27, 22, 22, 25, 20, 24][style];
    const top = style * 256;
    paint(0, top, 1024, 256, wall);
    for (let y = top; y < top + 256; y += 32) {
      const lit = 0.09 + rand() * (style % 2 ? 0.28 : 0.57);
      const lamp = ["#ffda93", "#fff1cd", "#b3d9ff", "#ffae6c", "#e7faff"][
        Math.floor(rand() * 5)
      ];
      paint(0, y, 1024, 3, "#14182199");
      for (let x = 0; x < 1024; x += 32) {
        const a = x + (32 - w) / 2;
        const on = rand() < lit;
        paint(a, y + 4, w, h, on ? lamp : glass);
        paint(
          a,
          y + 4,
          w,
          2 + rand() * h * 0.65,
          on ? "#17162b99" : "#54709c33",
        );
        if (on) {
          paint(a, y + 5, w, h - 2, rand() < 0.5 ? "#30243a88" : "#44262b22");
          paint(a + rand() * (w - 6), y + h - 4, 6, 8, "#17172aab");
          paint(a, y + 5, w, 2, "#fffde466");
        }
        paint(x + 15, y + 4, 2, h, "#11192c99");
        paint(a, y + 4, w, 1, "#b8dfff44");
      }
    }
  }
  paint(0, 1536, 1024, 256, "#2e3447");
  for (let i = 0; i < 32; i++) {
    paint(32 * i, 1536, 1, 256, "#1b2335");
    paint(0, 1536 + 32 * i, 1024, 1, "#1b2335");
    if (i % 3 === 0) {
      paint(i * 32 + 4, 1544, 55, 47, "#242b32");
      paint(i * 32 + 2, 1540, 51, 46, "#555c6a");
      for (let j = 0; j < 6; j++)
        paint(i * 32 + 7, 1547 + j * 6, 39, 3, "#414952");
    }
  }
  paint(0, 1792, 1024, 256, "#1c2335");
  for (const s of [-1, 1]) {
    for (let i = 0; i < 1600; i++)
      paint(
        rand() * 1024,
        1920 + s * rand() * 127,
        rand() * 36,
        1,
        "#a8bfff10",
      );
    paint(0, 1920 + s * 3, 1024, 2, "#d68f38");
    paint(0, 1920 + s * 112, 1024, 3, "#abb3bb");
    for (let k = 0; k < 8; k++) paint(k * 128, 1920 + s * 55, 53, 3, "#a2adbd");
  }
  for (let k = 0; k < 14; k++) paint(16, 1800 + k * 18, 38, 10, "#7f8293");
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

function block(tile, material, far, shadow, trim) {
  const landmarks = [];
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
    if (height >= 319) {
      const lights = crown(p, trim);
      if (lights) {
        landmarks.push(lights);
        continue;
      }
    }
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
      const light = tint * (0.85 + 0.5 * Math.abs(dx / len));
      const floors = Math.max(1, Math.round(height / 3.45));
      const step = far === 2 ? 24 : 8;
      for (let f = 0; f < floors; f += step) {
        const next = Math.min(f + step, floors);
        const low = (f * height) / floors,
          high = (next * height) / floors;
        const dark = light * (0.69 + 0.58 * Math.min(1, low / 65));
        const bright = light * (0.69 + 0.58 * Math.min(1, high / 65));
        const start = 1 - (next - f) / step;
        const u = ((seed + (11 * f) / 8) % 32) / 32;
        quad();
        vertex(x, low, z, u, style, 1, dark);
        vertex(X, low, Z, u + end, style, 1, dark);
        vertex(X, high, Z, u + end, style, start, bright);
        vertex(x, high, z, u, style, start, bright);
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
  buildings.layers.enable(1);
  buildings.renderOrder = -2;
  for (const light of landmarks) {
    light.layers.enable(1);
    light.renderOrder = -2;
    buildings.add(light);
  }
  if (shadows.length) buildings.add(mesh(shadows, [], [], shadowIx, shadow));
  return buildings;
}

export function buildCity(root, rand, city, glow, water) {
  const square = timesSquare(root, glow);
  const streets = traffic(root, city, glow);
  const surface = (color) =>
    new T.MeshBasicMaterial({ color, side: T.DoubleSide });
  const stone = surface(0x313247),
    green = surface(0x102e33);
  const shadow = new T.MeshBasicMaterial({
    color: 0x111828,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.24,
    depthFunc: T.LessDepth,
  });
  shadow.forceSinglePass = true;
  const buildings = new T.MeshBasicMaterial({
    map: atlas(rand),
    toneMapped: false,
    vertexColors: true,
    side: T.DoubleSide,
  });
  const land = ground(city.land, street, stone);
  const parks = ground(city.parks, street + 0.08, green);
  land.renderOrder = -5;
  parks.renderOrder = -4;
  root.add(land, parks);
  const trim = new T.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
  });
  const island = city.land.find((p) => p[1] === 8727 && p[2] === -821);
  const lawn = ground([island], street + 0.09, green);
  lawn.renderOrder = -3;
  const lakes = ground(city.lakes, street + 0.21, water);
  lakes.renderOrder = -2.5;
  root.add(lawn, lakes);
  const harborLights = harbor(root, city, trim, glow);
  const park = centralPark(root, rand, city, trim);
  park.renderOrder = -3;
  const materials = [stone, green, buildings, trim, park.material];
  // Keep the same shader during the atmospheric fade.
  for (const mat of materials) {
    mat.transparent = true;
    mat.forceSinglePass = true;
  }
  const active = new Map(),
    pending = [];
  let lastX, lastZ;
  function remove(key) {
    const part = active.get(key);
    if (!part) return;
    root.remove(part);
    part.traverse((o) => o.geometry.dispose());
    active.delete(key);
  }
  function queue(a, b) {
    lastX = a;
    lastZ = b;
    pending.length = 0;
    const keep = new Set();
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        const dist = Math.max(Math.abs(i), Math.abs(j));
        const far = dist <= 2 ? 0 : dist <= 4 ? 1 : 2;
        const key = tileKey(a + i, b + j),
          tile = city.tiles.get(key);
        if (!tile || (!tile.roofs.length && (!tile.roads.length || far === 2)))
          continue;
        keep.add(key);
        if (active.get(key)?.userData.far !== far)
          pending.push({ key, far, tile, dist });
      }
    for (const key of active.keys()) if (!keep.has(key)) remove(key);
    pending.sort((u, v) => v.dist - u.dist);
  }
  function update(x, z, opacity, time, y) {
    streets.update(x, y, z, time);
    harborLights.opacity = opacity;
    for (const trees of park.children) {
      const p = trees.boundingSphere.center;
      trees.visible = (x - p.x) ** 2 + (z - p.z) ** 2 < 2350 ** 2;
    }
    square.update(x, z, time, opacity);
    shadow.opacity = 0.24 * opacity;
    for (const mat of materials) mat.opacity = opacity;
    const a = Math.floor(x / tileSize),
      b = Math.floor(z / tileSize);
    // Keep the previous detail level visible until its replacement is ready.
    const first = lastX === undefined && opacity === 1;
    if (a !== lastX || b !== lastZ) queue(a, b);
    const deadline = performance.now() + 4;
    while (pending.length) {
      const { key, far, tile } = pending.pop();
      const part = block(tile, buildings, far, shadow, trim);
      remove(key);
      if (part.geometry.index.count || part.children.length) {
        part.userData.far = far;
        root.add(part);
        active.set(key, part);
      } else part.geometry.dispose();
      if (!first && performance.now() > deadline) break;
    }
  }
  return {
    update,
    dispose() {
      park.material.map.dispose();
      harborLights.dispose();
      for (const tree of park.children) tree.dispose();
      buildings.map.dispose();
      trim.dispose();
      streets.dispose();
      square.dispose();
    },
  };
}
