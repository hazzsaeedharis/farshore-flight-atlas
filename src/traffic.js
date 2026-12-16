import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  street,
  tileKey,
  tileSize,
  bridgePoint,
  bridgeAngle,
  deckHeight,
} from "./terrain.js";

// Paint the glass, lamps and body together so every cab shares one draw.
function vehicle(paint, taxi) {
  const parts = [];
  function panel(x, y, z, w, h, d, color, top = 1) {
    const g = new T.BoxGeometry(w, h, d);
    const pos = g.attributes.position,
      rgb = [];
    const c = new T.Color(color);
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) pos.setZ(i, pos.getZ(i) * top);
      const shade = g.attributes.normal.getY(i) > 0 ? 1 : 0.58;
      rgb.push(c.r * shade, c.g * shade, c.b * shade);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    parts.push(g.translate(x, y, z));
  }
  panel(0, 0.63, 0, 2, 0.75, 4.85, paint, 0.96);
  panel(0, 1.26, -0.12, 1.83, 0.64, 3.54, 0x243650, 0.59);
  panel(0, 1.6, -0.12, 1.8, 0.12, 2.1, paint);
  if (taxi) panel(0, 1.82, -0.1, 1.1, 0.32, 0.48, 0xfff4bf);
  for (const s of [-1, 1]) {
    panel(s * 0.65, 0.82, 2.4, 0.56, 0.26, 0.12, 0xffffff);
    panel(s * 0.66, 0.79, -2.4, 0.56, 0.3, 0.11, 0xff292f);
    panel(s * 0.93, 1.25, -0.27, 0.05, 0.6, 0.16, paint);
    for (const z of [-1.52, 1.52])
      panel(s * 0.94, 0.39, z, 0.25, 0.68, 0.78, 0x080a13);
  }
  return mergeGeometries(parts);
}

export function traffic(root, city, glow) {
  const batches = [],
    pose = new T.Object3D(),
    tint = new T.Color();
  function instances(geometry, material, count) {
    const m = new T.InstancedMesh(geometry, material, count);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batches.push(m);
    root.add(m);
    return m;
  }
  const paint = new T.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
  });
  const cars = [0xffb400, 0xb7cfe7, 0xb43843, 0x44567b].map((c, i) =>
    instances(vehicle(c, i === 0), paint, 160),
  );
  const pool = instances(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: glow,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    1200,
  );
  const solid = instances(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ toneMapped: false }),
    2000,
  );
  function put(m, x, y, z, angle, w = 1, h = 1, d = 1, color) {
    if (m.count >= m.instanceMatrix.count) return;
    pose.position.set(x, street + y, z);
    pose.rotation.y = angle;
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    if (color !== undefined) m.setColorAt(m.count, tint.setHex(color));
    m.setMatrixAt(m.count++, pose.matrix);
  }
  let cellX,
    cellZ,
    roads = [];
  function lanes(a, b) {
    cellX = a;
    cellZ = b;
    roads = [];
    for (let i = a - 2; i <= a + 2; i++)
      for (let j = b - 2; j <= b + 2; j++) {
        for (const path of city.tiles.get(tileKey(i, j))?.roads || []) {
          if (path[0] < 12) continue;
          for (let k = 3; k < path.length; k += 2) {
            let x = path[k - 2],
              z = path[k - 1],
              dx = path[k] - x,
              dz = path[k + 1] - z;
            const len = Math.hypot(dx, dz);
            if (len < 18) continue;
            const east = Math.abs(dz) > Math.abs(dx);
            if (east ? dz > 0 : dx < 0) {
              x += dx;
              z += dz;
              dx = -dx;
              dz = -dz;
            }
            roads.push({
              x,
              z,
              len,
              dx: dx / len,
              dz: dz / len,
              width: path[0],
              east,
            });
          }
        }
      }
  }
  return {
    update(x, y, z, time) {
      for (const m of batches) m.count = 0;
      if (y > 540) return;
      const a = Math.floor(x / tileSize),
        b = Math.floor(z / tileSize);
      if (a !== cellX || b !== cellZ) lanes(a, b);
      if (Math.hypot(x - 5255, z + 3434) < 1100) {
        for (let i = 0; i < 80; i++) {
          const side = i % 2 ? 1 : -1;
          const u =
            side * (((i * 113 + time * (15 + (i % 3) * 3)) % 1140) - 570);
          const [cx, cz] = bridgePoint(u, side * (4.8 + (i % 3) * 3.35));
          put(
            cars[i % 4],
            cx,
            deckHeight(u) + 0.24,
            cz,
            bridgeAngle + (side * Math.PI) / 2,
          );
        }
      }
      const clear = (cx, cz) =>
        y < street + 7 && (cx - x) ** 2 + (cz - z) ** 2 < 14 ** 2;
      for (const road of roads) {
        const { dx, dz, width, len } = road;
        const along = (x - road.x) * dx + (z - road.z) * dz;
        const across = (x - road.x) * dz - (z - road.z) * dx;
        if (Math.abs(across) > 410 || along < -410 || along > len + 410)
          continue;
        const angle = Math.atan2(dx, dz);
        const main = width >= 20;
        const lights = Math.round(len / (main ? 32 : 48));
        for (let i = 0; i < lights; i++) {
          const u = (len * (i + 0.5)) / lights;
          const lx = road.x + u * dx,
            lz = road.z + u * dz;
          if ((lx - x) ** 2 + (lz - z) ** 2 > 400 ** 2) continue;
          for (const s of [-1, 1]) {
            if (!main && s === 1) continue;
            const r = s * (width * 0.5 + 0.4),
              px = lx + dz * r,
              pz = lz - dx * r;
            if (clear(px, pz)) continue;
            put(solid, px, 3.6, pz, angle, 0.17, 7.2, 0.17, 0x657595);
            put(
              solid,
              px - s * dz,
              7.2,
              pz + s * dx,
              angle,
              2.2,
              0.17,
              0.22,
              0x96a6b8,
            );
            put(
              solid,
              px - s * dz * 2,
              7.1,
              pz + s * dx * 2,
              angle,
              0.95,
              0.25,
              0.55,
              0xffefb5,
            );
            put(
              pool,
              px - s * dz * 3,
              0.22,
              pz + s * dx * 3,
              angle,
              16,
              1,
              29,
              0x965226,
            );
          }
        }
        // A platoon takes whole signal cycles between intersections.
        const clock = time + (road.east ? 0 : 8);
        const phase = clock % 16;
        if (width === 22 && len > 65 && (road.z - z) ** 2 + x * x < 360 ** 2) {
          for (const side of [-1, 1]) {
            const sz = road.z + side * 12;
            if (clear(side * 5, sz) || clear(side * 11, sz)) continue;
            put(solid, side * 11, 3.8, sz, 0, 0.24, 7.6, 0.24, 0xffad39);
            put(solid, side * 8, 7.6, sz, 0, 6.3, 0.24, 0.24, 0xffad39);
            for (const px of [5, 9]) {
              put(solid, side * px, 6.7, sz, 0, 0.75, 1.9, 0.65, 0xee9122);
              const active = phase < 5.8 ? 0 : phase < 7 ? 1 : 2;
              for (let i = 0; i < 3; i++)
                put(
                  solid,
                  side * px,
                  6.14 + i * 0.55,
                  sz,
                  0,
                  0.43,
                  0.42,
                  0.71,
                  i === active ? [0x39ff96, 0xffca33, 0xff202f][i] : 0x252031,
                );
            }
          }
        }
        if (
          len < 46 ||
          (road.x < -1400 && road.x > -5490 && road.z < -1220 && road.z > -2050)
        )
          continue;
        const cycles = Math.max(1, Math.round(len / 164));
        for (let lane = 0; lane < (main ? 4 : 2); lane++) {
          const s = lane % 2 ? 1 : -1,
            offset = s * width * (lane < 2 ? 0.114 : 0.331);
          const count = main && len > 108 ? 3 : len < 80 || !main ? 1 : 2;
          for (let n = 0; n < cycles * count; n++) {
            const start =
              16 * Math.floor(n / count) +
              1.85 +
              lane * 0.38 +
              (n % count) * 1.6;
            const elapsed = clock + 16 * cycles - start;
            const progress = (elapsed / (16 * cycles)) % 1;
            const u = len * (s > 0 ? progress : 1 - progress);
            if (Math.abs(along - u) > 370) continue;
            const cx = road.x + dx * u - dz * offset,
              cz = road.z + dz * u + dx * offset;
            if ((cx - x) ** 2 + (cz - z) ** 2 > 370 ** 2 || clear(cx, cz))
              continue;
            const wave =
              Math.floor(elapsed / (16 * cycles)) * cycles +
              Math.floor(n / count);
            const model =
              Math.abs(
                wave * 13 +
                  (n % count) * 3 +
                  lane * 17 +
                  Math.round((road.x * dz - road.z * dx) / 80),
              ) % 7;
            const yaw = angle + (s < 0 ? Math.PI : 0);
            put(cars[model < 4 ? 0 : model - 3], cx, 0.17, cz, yaw);
            put(
              pool,
              cx + dx * s * 5,
              0.21,
              cz + dz * s * 5,
              yaw,
              4.9,
              1,
              10,
              0x94bbdf,
            );
            put(
              pool,
              cx - dx * s * 3,
              0.21,
              cz - dz * s * 3,
              yaw,
              3.2,
              1,
              4,
              0xbe1322,
            );
          }
        }
      }
      for (const m of batches) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const m of batches) m.dispose();
    },
  };
}
