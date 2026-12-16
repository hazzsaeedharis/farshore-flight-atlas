import * as T from "three";
import { street, bridgePoint, bridgeAngle, deckHeight } from "./terrain.js";
import { masonry } from "./landmarks.js";

function bridge(material) {
  const { box, add, mesh } = masonry(material);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    axis = new T.Vector3(1, 0, 0),
    rotation = new T.Quaternion();
  function beam(x, y, z, X, Y, Z, w, color, depth = w) {
    a.set(x, y, z);
    b.set(X, Y, Z).sub(a);
    const length = b.length();
    a.addScaledVector(b, 0.5);
    rotation.setFromUnitVectors(axis, b.normalize());
    add(
      new T.BoxGeometry(length + 0.05, w, depth)
        .applyQuaternion(rotation)
        .translate(a.x, a.y, a.z),
      color,
    );
  }
  const lamp = 0xffe6af,
    stone = 0xddaa77;
  for (const s of [-1, 1]) {
    const x = 243 * s;
    // The two lancet openings share a central pier.
    box(x, 17, 0, 18, 42, 42, 0x896e65);
    box(x, 5, 0, 20, 2, 44, 0xb39176);
    for (let i = 8; i < 36; i += 2) box(x, i, 0, 18.15, 0.17, 42.15, 0x594848);
    for (const side of [-1, 1]) {
      box(x, 6.5, side * 21.4, 15, 0.43, 0.65, 0xffb358);
      box(x + side * 9.25, 6.5, 0, 0.65, 0.43, 38, 0xffbd66);
    }
    box(x, 36, 0, 19, 1, 43, stone);
    for (const z of [-18, 0, 18]) {
      box(x, 56, z, 14, 39, 5.4, stone);
      for (const h of [41, 53, 60, 74]) box(x, h, z, 15, 0.55, 6, 0xffd697);
      for (const sign of [-1, 1]) {
        box(x + sign * 7.1, 56, z, 0.3, 32, 2.7, 0xa37e60);
        box(x + sign * 7.3, 55, z, 0.32, 30, 0.4, lamp);
      }
    }
    for (const z of [-9, 9]) {
      const arch = new T.Shape();
      arch.moveTo(-6.5, 58);
      arch.lineTo(-6.5, 75);
      arch.lineTo(6.5, 75);
      arch.lineTo(6.5, 58);
      arch.quadraticCurveTo(6.2, 65, 0, 71);
      arch.quadraticCurveTo(-6.2, 65, -6.5, 58);
      add(
        new T.ExtrudeGeometry(arch, { depth: 13.9, bevelEnabled: false })
          .rotateY(Math.PI / 2)
          .translate(x - 6.95, 0, z),
        0xe2b27a,
      );
      for (const sign of [-1, 1])
        for (const face of [-1, 1]) {
          const X = x + face * 7.05;
          for (let i = 0; i < 8; i++) {
            const point = (t) => [
              X,
              58 + 14 * t - t * t,
              z + sign * (6.35 - 6.35 * t * t),
            ];
            beam(...point(i / 8), ...point((i + 1) / 8), 0.64, lamp);
          }
        }
    }
    box(x, 75, 0, 15, 4, 42, 0xd19a62);
    box(x, 77, 0, 16, 1.3, 43, lamp);
    for (const z of [-17, -5, 5, 17]) {
      box(x, 78.5, z, 12, 2, 6, stone);
      box(x, 80, z, 1.1, 1, 1.1, 0xff4340);
    }
    for (const [u, v] of [
      [0, 243],
      [243, 570],
    ]) {
      const h = deckHeight(u),
        H = deckHeight(v);
      beam(s * u, h - 2, 0, s * v, H - 2, 0, 4, 0x464967, 30);
      for (const z of [-15, -2, 2, 15])
        beam(s * u, h + 0.5, z, s * v, H + 0.5, z, 1, 0xaf907b, 0.42);
      for (const z of [-10, -6, 6, 10])
        beam(s * u, h + 0.08, z, s * v, H + 0.08, z, 0.07, 0xe0c894, 0.17);
    }
    for (let i = 300; i < 570; i += 54) {
      const h = deckHeight(i);
      box(s * i, h / 2 - 3, 0, 6, h + 3, 23, 0x997c67);
    }
    const cable = (u) =>
      u <= 243
        ? 47 + 31 * (u / 243) ** 2
        : deckHeight(u) + 2 + 35 * ((570 - u) / 327) ** 2;
    for (const z of [-14.6, 14.6]) {
      for (let i = 0; i < 570; i += 9) {
        const j = Math.min(i + 9, 570);
        beam(s * i, cable(i), z, s * j, cable(j), z, 0.63, 0xecc19a);
        beam(s * i, deckHeight(i), z, s * i, cable(i), z, 0.23, 0xa99f96);
        box(s * i, cable(i) + 0.5, z, 1.18, 0.92, 1.18, lamp);
        if (i % 27 === 0)
          box(s * i, deckHeight(i) + 1.4, z, 1.2, 0.9, 1.2, lamp);
      }
      for (let d = -171; d <= 171; d += 19)
        if (d) beam(x, 76, z, x + d, deckHeight(x + d), z, 0.31, 0xe8c5a0);
    }
  }
  // Steel floor beams, bracing and amber service lamps visible from the river.
  for (const z of [-14, -7, 0, 7, 14])
    box(0, 36.64, z, 486, 0.72, 0.64, 0x292a39);
  for (let i = -228; i <= 228; i += 12) {
    box(i, 36.4, 0, 0.8, 0.78, 30, 0x353544);
    for (const s of [-1, 1]) {
      beam(i, 36.3, s * 14, i + 12, 36.3, 0, 0.28, 0x60534f);
      box(i, 37.9, s * 15.05, 0.72, 2.1, 0.38, 0x9a7051);
      if (i % 24 === 0) {
        box(i, 36.1, s * 14, 1.3, 0.46, 0.88, 0xffcb74);
        box(i, 38.2, s * 15.25, 1.3, 0.78, 0.28, 0xffdf98);
      }
    }
  }
  const span = mesh();
  span.rotation.y = bridgeAngle;
  const [x, z] = bridgePoint(0, 0);
  span.position.set(x, street, z);
  return span;
}

export function harbor(root, city, material, glow) {
  const { box, add, mesh } = masonry(material);
  const star = new T.Shape();
  for (let i = 1; i < city.fort.length; i += 2) {
    const x = city.fort[i],
      z = city.fort[i + 1];
    if (i === 1) star.moveTo(x, -z);
    else star.lineTo(x, -z);
    box(x, 8.35, z, 0.88, 0.7, 0.88, 0xffd88f);
  }
  add(
    new T.ExtrudeGeometry(star, { depth: 8, bevelEnabled: false }).rotateX(
      -Math.PI / 2,
    ),
    0x99775f,
  );
  add(
    new T.ShapeGeometry(star).rotateX(-Math.PI / 2).translate(0, 8.1, 0),
    0x36554a,
  );
  for (const [y, w] of [
    [9, 28],
    [16, 23],
    [30, 19],
    [34, 19],
    [36, 19],
  ]) {
    box(8845, y, -824, w, 0.65, w, 0xb09273);
  }
  for (const side of [-1, 1])
    for (let i = -6; i <= 6; i += 2) {
      box(8845 + i, 32, -824 + side * 9.1, 1, 2.4, 0.4, 0x443b39);
      box(8845 + side * 9.1, 32, -824 + i, 0.4, 2.4, 1, 0x443b39);
    }
  const fort = mesh();
  fort.position.y = street;
  // Mint's indexed mesh is stored as signed centimetres, with the pedestal at zero.
  const data = city.liberty,
    n = new Uint16Array(data, 0, 1)[0];
  const geometry = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(new Int16Array(data, 2, n * 3), 3);
  geometry.setAttribute("position", pos);
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(data, 2 + n * 6), 1));
  geometry.scale(0.01, 0.01, 0.01);
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal,
    colors = [],
    tint = new T.Color();
  for (let i = 0; i < n; i++) {
    const h = pos.getY(i);
    const shade =
      0.1 +
      0.82 *
        Math.max(
          0,
          -0.64 * normal.getX(i) +
            0.57 * normal.getZ(i) -
            0.62 * normal.getY(i),
        ) +
      0.17 * Math.abs(normal.getX(i));
    tint
      .setHex(h > 80 ? 0xffbe41 : h > 29 ? 0x81d8b7 : 0xffce98)
      .multiplyScalar(h > 80 ? 1.7 : shade);
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const statue = new T.Mesh(geometry, material);
  statue.position.set(8845, street + 8, -824);
  statue.rotation.y = 2.85;
  const light = new T.SpriteMaterial({
    map: glow,
    color: 0xffa43d,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const torch = new T.Sprite(light);
  torch.position.set(-5.6, 83, 7.7);
  torch.scale.setScalar(17);
  statue.add(torch);
  const span = bridge(material);
  for (const item of [span, statue, torch, fort]) item.layers.enable(1);
  root.add(fort, statue, span);
  return light;
}

// One tree geometry, shaded from the base to the leaf tips, repeated in cullable groves.
function treeShape() {
  const parts = [
    new T.CylinderGeometry(0.022, 0.035, 0.56, 5)
      .toNonIndexed()
      .translate(0, 0.28, 0),
    new T.IcosahedronGeometry(0.34, 0).scale(1, 1.14, 1).translate(0, 0.67, 0),
    new T.IcosahedronGeometry(0.23, 0).translate(-0.15, 0.54, 0.07),
    new T.IcosahedronGeometry(0.22, 0).translate(0.15, 0.55, -0.08),
  ];
  const v = [],
    colors = [];
  for (const g of parts) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        l = 0.06 + 0.68 * y ** 2 + 0.23 * g.attributes.normal.getY(i);
      v.push(p.getX(i), y, p.getZ(i));
      if (g === parts[0]) colors.push(0.29, 0.067, 0.048);
      else
        colors.push(
          Math.max(0.04, l) * (0.6 + y * 0.42),
          Math.max(0.06, l),
          Math.max(0.12, l),
        );
    }
    g.dispose();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return geo;
}

export function centralPark(root, rand, city, material) {
  const c = document.createElement("canvas");
  c.width = 4096;
  c.height = 1024;
  const g = c.getContext("2d");
  g.scale(c.width / 3980, c.height / 802);
  g.translate(5440, 2036);
  g.fillStyle = "#224635";
  g.fillRect(-5440, -2036, 3980, 802);
  for (let i = 0; i < 22000; i++) {
    g.fillStyle = i % 2 ? "#1e2c2829" : "#5f89471f";
    g.fillRect(
      -5440 + rand() * 3980,
      -2036 + rand() * 802,
      rand() * 19,
      rand() * 11,
    );
  }
  const lamps = masonry(material);
  g.strokeStyle = "#ac8863";
  g.lineWidth = 4;
  for (const [x, z, a, b] of [
    [-3310, -1610, 169, 128],
    [-2030, -1500, 161, 125],
    [-4635, -1540, 154, 134],
  ]) {
    g.beginPath();
    g.ellipse(x, z, a - 5, b - 5, 0, 0, 2 * Math.PI);
    g.stroke();
    for (let i = 0; i < 22; i++) {
      const t = (2 * Math.PI * i) / 22;
      lamps.box(
        x + (a - 5) * Math.cos(t),
        2,
        z + (b - 5) * Math.sin(t),
        1.2,
        1.4,
        1.2,
        0xffd697,
      );
    }
  }
  for (const p of city.lakes) {
    g.beginPath();
    let distance = 0;
    for (let i = 1; i < p.length; i += 2) {
      const x = p[i],
        z = p[i + 1];
      g.lineTo(x, z);
      if (i > 1) distance += Math.hypot(x - p[i - 2], z - p[i - 1]);
      if (distance > 32) {
        lamps.box(x, 1.45, z, 0.2, 2.9, 0.2, 0x453e47);
        lamps.box(x, 3, z, 1.12, 1.34, 1.12, 0xffde9d);
        distance = 0;
      }
    }
    g.closePath();
    g.lineWidth = 8;
    g.stroke();
  }
  const light = lamps.mesh();
  light.layers.enable(1);
  light.position.y = street;
  root.add(light);
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const park = new T.Mesh(
    new T.PlaneGeometry(3980, 802)
      .rotateX(-Math.PI / 2)
      .translate(-3450, street + 0.115, -1635),
    new T.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  root.add(park);
  const geometry = treeShape(),
    pose = new T.Object3D(),
    tint = new T.Color();
  const palette = [
    0x418256, 0x397057, 0x699258, 0x436d4a, 0x375d50, 0x739055, 0x3e8069,
    0x996c3c,
  ];
  const trees = city.trees;
  const groups = new Map();
  for (let i = 0; i < trees.length; i += 3) {
    const x = trees[i],
      z = trees[i + 1],
      h = trees[i + 2];
    const sector = Math.floor(x / 500);
    if (!groups.has(sector)) groups.set(sector, []);
    groups.get(sector).push(i);
    g.fillStyle = "#04191fba";
    g.beginPath();
    g.ellipse(
      x + h * 0.11,
      z - h * 0.11,
      h * 0.52,
      h * 0.39,
      -0.6,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  for (const group of groups.values()) {
    const grove = new T.InstancedMesh(geometry, material, group.length);
    group.forEach((i, j) => {
      const h = trees[i + 2];
      pose.position.set(trees[i], street, trees[i + 1]);
      pose.rotation.y = rand() * Math.PI * 2;
      pose.scale.set(h * (0.8 + rand() * 0.45), h, h * (0.8 + rand() * 0.45));
      pose.updateMatrix();
      grove.setMatrixAt(j, pose.matrix);
      grove.setColorAt(
        j,
        tint.setHex(palette[Math.floor(rand() * palette.length)]),
      );
    });
    grove.computeBoundingSphere();
    park.add(grove);
  }
  return park;
}
