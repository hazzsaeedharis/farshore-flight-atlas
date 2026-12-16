import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function batch(root) {
  const groups = new Map();
  root.updateMatrixWorld(true);
  for (const obj of [...root.children]) {
    if (!obj.isMesh || Array.isArray(obj.material)) continue;
    const g = obj.geometry.index
      ? obj.geometry.toNonIndexed()
      : obj.geometry.clone();
    g.applyMatrix4(obj.matrix);
    if (!g.attributes.uv)
      g.setAttribute(
        "uv",
        new T.BufferAttribute(
          new Float32Array(g.attributes.position.count * 2),
          2,
        ),
      );
    if (!groups.has(obj.material)) groups.set(obj.material, []);
    groups.get(obj.material).push(g);
    root.remove(obj);
    obj.geometry.dispose();
  }
  for (const [material, gs] of groups) {
    const mesh = new T.Mesh(mergeGeometries(gs), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    gs.forEach((g) => g.dispose());
  }
}
export function spacecraft(glow) {
  const root = new T.Group(),
    gear = new T.Group();
  const exhaust = new T.SpriteMaterial({
    map: glow,
    color: 0x64ffdc,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const metal = (color, roughness = 0.37, metalness = 0.76) =>
    new T.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      flatShading: true,
    });
  const graphite = metal(0x485261),
    edge = metal(0xdde7ea, 0.31),
    armor = metal(0xb7c5c6, 0.34),
    dark = metal(0x121b23, 0.43),
    brass = metal(0xa08054, 0.4);
  const hullMap = new T.TextureLoader().load(
    import.meta.env.BASE_URL + "assets/hull.webp",
  );
  hullMap.colorSpace = T.SRGBColorSpace;
  hullMap.wrapS = hullMap.wrapT = T.RepeatWrapping;
  hullMap.anisotropy = 4;
  for (const mat of [armor, edge, graphite]) {
    mat.map = hullMap;
    mat.bumpMap = hullMap;
    mat.bumpScale = 0.035;
    mat.metalness = 0.59;
  }
  const glass = new T.MeshPhysicalMaterial({
    color: 0x152e43,
    metalness: 0.63,
    roughness: 0.16,
    clearcoat: 1,
    flatShading: true,
  });
  const teal = new T.MeshStandardMaterial({
    color: 0xc2ffe8,
    emissive: 0x62ffd0,
    emissiveIntensity: 1.35,
  });
  const hot = new T.MeshBasicMaterial({ color: 0xf5bd75 });
  const mesh = (g, m, x = 0, y = 0, z = 0) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    root.add(o);
    return o;
  };
  function panelsUV(g) {
    const pos = g.attributes.position,
      uv = [];
    for (let i = 0; i < pos.count; i++)
      uv.push(pos.getX(i) * 0.24 + pos.getY(i) * 0.1, pos.getZ(i) * 0.22);
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    return g;
  }
  function hull(rows, mat) {
    const p = [],
      indices = [];
    for (const [z, w, bottom, top] of rows) {
      p.push(
        -w * 0.68,
        bottom,
        z,
        w * 0.68,
        bottom,
        z,
        w,
        (bottom + top) * 0.5,
        z,
        w * 0.58,
        top,
        z,
        -w * 0.58,
        top,
        z,
        -w,
        (bottom + top) * 0.5,
        z,
      );
    }
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < 6; j++) {
        const a = i * 6 + j,
          b = i * 6 + ((j + 1) % 6);
        indices.push(a, b, b + 6, a, b + 6, a + 6);
      }
    for (let j = 1; j < 5; j++) {
      indices.push(0, j + 1, j);
      const k = (rows.length - 1) * 6;
      indices.push(k, k + j, k + j + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    mesh(panelsUV(g), mat);
  }
  // Loft individual rigid plates around a recessed keel; all dimensions share one local frame.
  hull(
    [
      [-7, 0.08, 0.32, 0.52],
      [-4.5, 0.9, 0.03, 1.05],
      [-1.3, 1.58, -0.38, 1.55],
      [2.5, 1.83, -0.35, 1.3],
      [5, 1.17, 0.0, 0.98],
    ],
    graphite,
  );
  hull(
    [
      [-7.13, 0.025, 0.42, 0.46],
      [-4.15, 0.84, 0.59, 1.23],
      [-2.65, 0.9, 0.8, 1.37],
    ],
    edge,
  );
  hull(
    [
      [-3.9, 0.13, 1.03, 1.19],
      [-2.35, 0.86, 1.03, 1.8],
      [-0.65, 0.98, 1.14, 2.03],
      [0.15, 0.71, 1.24, 1.67],
    ],
    glass,
  );
  hull(
    [
      [0.02, 0.76, 1.18, 1.7],
      [0.82, 1.13, 1.1, 1.83],
      [2.75, 0.72, 1.05, 1.5],
      [4.62, 0.27, 0.87, 1.11],
    ],
    armor,
  );
  function plate(poly, top, thickness, mat, side = 1, tilt = 0) {
    const p = [],
      idx = [];
    const n = poly.length;
    for (const dy of [0, -thickness])
      for (const [x, z] of poly) p.push(x * side, top + dy + tilt * x, z);
    for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1, n, n + i + 1, n + i);
    for (let i = 0; i < n; i++) {
      let j = (i + 1) % n;
      idx.push(i, n + i, n + j, i, n + j, j);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    mat.side = T.DoubleSide;
    mesh(panelsUV(g), mat);
  }
  function rod(a, b, r, material, r2 = r) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b),
      dir = to.clone().sub(from);
    const o = mesh(
      new T.CylinderGeometry(r2, r, dir.length(), r > 0.25 ? 32 : 8),
      material,
    );
    o.position.copy(from.add(to).multiplyScalar(0.5));
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    return o;
  }
  for (const s of [-1, 1]) {
    plate(
      [
        [0.83, -3.3],
        [2.35, -1.3],
        [7.95, 4.2],
        [8.65, 5.75],
        [5.05, 4.55],
        [2.8, 4.92],
        [1.08, 2.44],
      ],
      0.61,
      0.62,
      graphite,
      s,
      -0.048,
    );
    plate(
      [
        [1.2, -2.62],
        [2.34, -1.12],
        [7.68, 4.23],
        [4.56, 2.87],
        [2.45, 2.75],
      ],
      0.68,
      0.17,
      armor,
      s,
      -0.048,
    );
    plate(
      [
        [2.6, 2.97],
        [4.55, 3.05],
        [7.55, 4.41],
        [8.39, 5.46],
        [5.18, 4.27],
        [3.14, 4.61],
      ],
      0.65,
      0.13,
      edge,
      s,
      -0.048,
    );
    plate(
      [
        [1.27, -1.72],
        [2.13, -1.05],
        [3.02, 1.98],
        [2.41, 2.67],
        [1.46, 1.86],
      ],
      0.94,
      0.26,
      edge,
      s,
    );
    plate(
      [
        [3.02, 1.3],
        [3.96, 2.04],
        [5.94, 3.56],
        [4.19, 2.88],
      ],
      0.65,
      0.12,
      brass,
      s,
      -0.046,
    );
    // Recessed flaps, wing ribs and inspection panels.
    for (let i = 0; i < 6; i++) {
      const x = 3.12 + i * 0.68;
      const z = 4.46 - 0.11 * i;
      plate(
        [
          [x, 3.3 + i * 0.14],
          [x + 0.61, 3.45 + i * 0.14],
          [x + 0.62, z + 0.39],
          [x, z + 0.34],
        ],
        0.68,
        0.17,
        i % 3 === 0 ? graphite : armor,
        s,
        -0.048,
      );
      rod(
        [s * x, 0.56 - 0.032 * i, 3.48 + i * 0.13],
        [s * (x + 0.08), 0.53 - 0.032 * i, z + 0.38],
        0.032,
        dark,
      );
      for (const delta of [0.08, 0.47]) {
        const px = x + delta;
        rod(
          [s * px, 0.66 - 0.048 * px, z + 0.14],
          [s * px, 0.7 - 0.048 * px, z + 0.14],
          0.032,
          brass,
        );
      }
    }
    for (let i = 0; i < 9; i++) {
      const x = 2.7 + i * 0.26;
      const z = 0.03 + i * 0.27;
      const slot = mesh(
        new T.BoxGeometry(0.15, 0.06, 0.47),
        dark,
        x * s,
        0.7 - x * 0.048,
        z,
      );
      slot.rotation.y = -s * 0.69;
    }
    rod([s * 2.83, 0.64, 1.1], [s * 6.86, 0.42, 4.12], 0.032, teal);
    rod([s * 0.52, 1.56, -2.36], [s * 0.57, 2.025, -0.67], 0.044, brass);
    rod([s * 0.57, 2.025, -0.67], [s * 0.67, 1.68, 0.18], 0.055, graphite);
    for (let i = 0; i < 5; i++) {
      const z = -3.55 + i * 0.43;
      rod(
        [s * (0.55 + i * 0.122), 0.54, z],
        [s * (0.55 + i * 0.122), 0.54, z + 0.3],
        0.048,
        edge,
      );
    }
    rod([s * 0.72, 1.27, -3.05], [s * 0.96, 1.56, -0.63], 0.075, edge);
    rod([s * 1.35, 0.49, -0.13], [s * 1.67, 0.52, 3.6], 0.63, dark, 0.84);
    rod([s * 1.67, 0.52, 3.62], [s * 1.7, 0.52, 4.36], 0.86, armor, 0.76);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      rod(
        [s * 1.6 + Math.cos(a) * 0.67, 0.52 + Math.sin(a) * 0.67, 2.85],
        [s * 1.7 + Math.cos(a) * 0.82, 0.52 + Math.sin(a) * 0.82, 4.28],
        0.09,
        edge,
      );
    }
    rod([s * 1.7, 0.52, 4.33], [s * 1.7, 0.52, 4.47], 0.69, graphite, 0.7);
    rod([s * 1.7, 0.52, 4.47], [s * 1.7, 0.52, 4.5], 0.53, dark);
    rod([s * 1.7, 0.52, 4.5], [s * 1.7, 0.52, 4.53], 0.36, teal);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      const fin = mesh(
        new T.BoxGeometry(0.145, 0.076, 0.52),
        i % 4 ? edge : brass,
        s * 1.7 + Math.sin(a) * 0.646,
        0.52 + Math.cos(a) * 0.646,
        4.43,
      );
      fin.rotation.z = -a;
      const vane = mesh(
        new T.BoxGeometry(0.034, 0.12, 0.038),
        teal,
        s * 1.7 + Math.sin(a) * 0.448,
        0.52 + Math.cos(a) * 0.448,
        4.52,
      );
      vane.rotation.z = -a;
    }
    for (let i = 0; i < 3; i++) {
      const hoop = mesh(
        new T.TorusGeometry(0.79 + i * 0.025, 0.034, 6, 40),
        i === 1 ? brass : graphite,
        s * 1.66,
        0.52,
        3.22 + i * 0.2,
      );
      hoop.rotation.y = s * 0.02;
    }
    const plume = new T.Sprite(exhaust);
    plume.position.set(s * 1.7, 0.52, 4.73);
    plume.scale.setScalar(2.45);
    root.add(plume);
    for (let i = 0; i < 8; i++) {
      const o = mesh(
        new T.BoxGeometry(0.78, 0.085, 0.12),
        dark,
        s * 1.34,
        1.25,
        1 + i * 0.24,
      );
      o.rotation.y = s * 0.28;
    }
    rod([s * 2.33, 0.87, 2.33], [s * 3.48, 2.74, 4.88], 0.37, graphite, 0.07);
    rod([s * 2.48, 1.1, 2.68], [s * 3.47, 2.72, 4.88], 0.12, armor, 0.055);
    for (let j = 0; j < 2; j++) {
      const fin = mesh(
        new T.BoxGeometry(0.095, 0.29, 1.17 - j * 0.24),
        j ? brass : edge,
        s * (3.04 + j * 0.16),
        1.96 + j * 0.31,
        3.88 + j * 0.29,
      );
      fin.rotation.z = -s * 0.45;
      fin.rotation.x = -0.36;
    }
    rod([s * 7.95, 0.28, 4.83], [s * 8.15, 0.28, 5.04], 0.075, hot);
    for (const z of [0.45, 3.3]) {
      gear.add(
        rod([s * 1.12, -0.05, z], [s * 1.68, -1.02, z + 0.43], 0.12, edge),
        mesh(
          new T.BoxGeometry(0.75, 0.14, 1.1),
          dark,
          s * 1.67,
          -1.04,
          z + 0.41,
        ),
      );
    }
  }
  batch(root);
  batch(gear);
  root.add(gear);
  return { ship: root, gear, exhaust };
}
