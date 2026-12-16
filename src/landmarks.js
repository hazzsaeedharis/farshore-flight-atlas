import * as T from "three";
import { street } from "./terrain.js";

// Replace the three windowed antenna boxes from the map with illuminated crowns.
export function crown([height, x, z], material) {
  const empire = height === 443 && x === 686 && z === -1971;
  const chrysler = height === 319 && x === -43 && z === -2572;
  const trade = height === 541 && x === 5251 && z === -1858;
  if (!empire && !chrysler && !trade) return;
  const positions = [],
    colors = [],
    tint = new T.Color();
  function add(g, color) {
    const p = g.attributes.position;
    tint.setHex(color);
    for (let i = 0; i < g.index.count; i++) {
      const n = g.index.getX(i);
      positions.push(p.getX(n), p.getY(n), p.getZ(n));
      const shade = 0.8 + 0.2 * g.attributes.normal.getX(n);
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    g.dispose();
  }
  function box(x, y, z, w, h, d, c) {
    add(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
  }
  function mast(from, r, color) {
    const h = height - from;
    add(
      new T.CylinderGeometry(0.42, r, h, 12).translate(0, from + h / 2, 0),
      color,
    );
    for (let i = 1; i < 5; i++) {
      const radius = r * (1 - i / 5) + 0.6;
      add(
        new T.CylinderGeometry(radius, radius, 0.85, 12).translate(
          0,
          from + (h * i) / 5,
          0,
        ),
        0xe2edff,
      );
    }
    add(new T.SphereGeometry(1.3, 10, 6).translate(0, height, 0), 0xff3435);
  }
  if (empire) {
    for (const [w, d, low, top, color] of [
      [22, 57, 263, 320, 0xba864e],
      [16, 41, 320, 356, 0xffd681],
      [12, 30, 356, 381, 0xfff3c9],
    ]) {
      box(0, top - 0.9, 0, w + 1, 1.8, d + 1, color);
      for (const s of [-1, 1]) {
        for (let i = -2; i <= 2; i++)
          box(
            i * w * 0.22,
            (top + low) / 2,
            s * (d / 2 + 0.5),
            1.25,
            top - low,
            1.2,
            color,
          );
        for (let i = -4; i <= 4; i++)
          box(
            s * (w / 2 + 0.6),
            (top + low) / 2,
            i * d * 0.11,
            1.4,
            top - low,
            1.25,
            color,
          );
      }
    }
    add(
      new T.CylinderGeometry(2.4, 6, 13, 16).translate(0, 387.5, 0),
      0xffedc4,
    );
    mast(394, 2.1, 0xffd28a);
  } else if (chrysler) {
    // Concentric steel arches and radial triangular windows on all four faces.
    for (let j = 0; j < 7; j++) {
      const r = 16 - j * 1.72,
        base = 236 + j * 9;
      for (let side = 0; side < 4; side++) {
        const angle = (side * Math.PI) / 2;
        for (const [width, depth, color] of [
          [2, 0.15, 0x597ca6],
          [0.48, 0.5, 0xebfcff],
        ]) {
          const arc = new T.TorusGeometry(r, width, 6, 36, Math.PI);
          add(
            arc
              .translate(0, base, r + depth + (width < 1 ? 1.57 : 0))
              .rotateY(angle),
            color,
          );
        }
        for (let k = 1; k < 10; k++) {
          const a = (Math.PI * k) / 10;
          const pane = new T.ConeGeometry(r * 0.074, r * 0.31, 3);
          add(
            pane
              .rotateZ(a - Math.PI / 2)
              .translate(
                r * 0.8 * Math.cos(a),
                base + r * 0.8 * Math.sin(a),
                r + 0.4,
              )
              .rotateY(angle),
            0xe6fcff,
          );
        }
      }
    }
    add(new T.CylinderGeometry(0.8, 5.9, 8, 12).translate(0, 294, 0), 0xc9f2ff);
    mast(298, 0.9, 0xe6ffff);
  } else {
    for (const [r, low, high] of [
      [29.6, 62, 190],
      [27.6, 190, 308],
      [25.1, 308, 411],
      [21.5, 411, 417],
    ]) {
      for (const s of [-1, 1])
        for (const t of [-1, 1])
          box(s * r, (high + low) / 2, t * r, 1.15, high - low, 1.15, 0x8ac9ff);
      for (let y = low + 1; y < high; y += 4)
        box(0, y, 0, r * 2, 0.55, r * 2, 0x275a98);
    }
    box(0, 416, 0, 44, 2, 44, 0xd2faff);
    for (let i = 0; i < 4; i++)
      add(
        new T.CylinderGeometry(14, 14, 1.1, 20).translate(0, 420 + i * 4, 0),
        0x6daaff,
      );
    mast(435, 2, 0x66cbff);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const result = new T.Mesh(geo, material);
  result.position.set(
    empire ? 685 : chrysler ? -46 : 5253,
    street,
    empire ? -1974.5 : chrysler ? -2575 : -1860,
  );
  return result;
}

// A flat canopy keeps the whole park available for landings.
export function centralPark(root, rand) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 512;
  const g = c.getContext("2d");
  g.scale(2048 / 3980, 512 / 802);
  g.fillStyle = "#153531";
  g.fillRect(0, 0, 3980, 802);
  function oval(x, z, w, d, color) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, z, w, d, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 11500; i++) {
    const x = rand() * 3980,
      z = rand() * 802,
      r = 5 + rand() * 13;
    oval(x + 3, z + 7, r, r, "#071f28");
    oval(x, z, r, r, ["#21513d", "#193d37", "#294c39", "#183e3b"][i % 4]);
  }
  // The long axis runs from 110th to 59th Street.
  for (const [x, z, w, d] of [
    [2140, 393, 175, 131],
    [3310, 280, 206, 113],
    [785, 320, 128, 95],
  ]) {
    oval(x, z, w, d, "#2c573b");
    oval(x, z, w - 8, d - 8, "#28503a");
  }
  for (const z of [178, 602]) {
    g.strokeStyle = "#b3976c";
    g.lineWidth = 4;
    g.beginPath();
    for (let x = 0; x < 3980; x += 8) {
      const path = z + Math.sin(x * 0.012) * 52 + Math.sin(x * 0.026) * 24;
      g.lineTo(x, path);
      if (x % 48 === 0) {
        g.fillStyle = "#ffe7a4";
        g.fillRect(x, path - 4, 6, 8);
      }
    }
    g.stroke();
  }
  for (const [x, z, w, d] of [
    [1390, 378, 350, 291],
    [2640, 359, 165, 87],
    [2700, 290, 105, 82],
    [161, 651, 128, 83],
    [3875, 635, 100, 60],
  ]) {
    oval(x, z, w, d, "#9f9471");
    oval(x, z, w - 6, d - 6, "#112441");
    for (let j = 0; j < 620; j++) {
      const a = rand() * Math.PI * 2,
        r = rand() ** 0.5;
      g.fillStyle = "#599bd43a";
      g.fillRect(
        x + Math.sin(a) * (w - 15) * r,
        z + Math.cos(a) * (d - 15) * r,
        9,
        2,
      );
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const park = new T.Mesh(
    new T.PlaneGeometry(3980, 802),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
  park.rotation.x = -Math.PI / 2;
  park.position.set(-3450, street + 0.115, -1635);
  root.add(park);
  return park;
}
