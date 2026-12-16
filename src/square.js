import * as T from "three";
import { street } from "./terrain.js";

// Eight in-world posters, with one texture upload for the whole district.
function posters() {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext("2d");
  g.textAlign = "center";
  function title(text, y, size, color, font = "Arial") {
    g.font = "900 " + size + "px " + font;
    g.fillStyle = color;
    g.fillText(text, 256, y, 466);
  }
  for (const [i, a, b] of [
    [0, "#140731", "#ff124e"],
    [1, "#001843", "#2ef5ff"],
    [2, "#120924", "#ff5e19"],
    [3, "#230948", "#ce2aff"],
    [4, "#ec1846", "#ffb433"],
    [5, "#5bebff", "#2928d9"],
    [6, "#02182d", "#00b198"],
    [7, "#ffb314", "#ff7821"],
  ]) {
    g.save();
    g.translate((i % 4) * 512, Math.floor(i / 4) * 512);
    g.beginPath();
    g.rect(0, 0, 512, 512);
    g.clip();
    const bg = g.createLinearGradient(0, 0, 360, 512);
    bg.addColorStop(0, a);
    bg.addColorStop(1, b);
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 512);
    g.lineWidth = 5;
    g.strokeStyle = "#fff9";
    if (i === 0) {
      g.fillStyle = "#ffae55";
      g.beginPath();
      g.arc(256, 345, 175, 0, 7);
      g.fill();
      title("NYC", 294, 241, "#fff");
      for (let j = 0; j < 57; j++) {
        const h =
          65 + Math.sin(j * 73) * 40 + (j === 22 ? 115 : j === 39 ? 76 : 0);
        g.fillStyle = "#170e32";
        g.fillRect(j * 9, 512 - h, 10, h);
        g.fillRect(j * 9 + 4, 512 - h - 15, 2, 16);
      }
      title("M A N H A T T A N", 485, 28, "#fff");
    } else if (i === 1 || i === 3) {
      for (let j = 0; j < 24; j++) {
        g.beginPath();
        g.ellipse(255, 255, 90 + j * 10, 215 - j * 2, j * 0.13, 0, 7);
        g.stroke();
      }
      title(i === 1 ? "ORBIT" : "V E S P E R", 296, 102, "white");
    } else if (i === 2) {
      g.fillStyle = "#150c24";
      g.fillRect(17, 17, 478, 478);
      for (let j = 0; j < 25; j++)
        for (const n of [24, 488]) {
          g.fillStyle = "#ffe291";
          g.fillRect(n, 22 + j * 19, 6, 6);
          g.fillRect(22 + j * 19, n, 6, 6);
        }
      title("★   ★   ★", 146, 46, "#ffe191");
      title("BROADWAY", 295, 125, "#fff3cd", "Georgia");
      title("T O N I G H T", 397, 48, "#ff6057");
    } else if (i === 4) {
      title("42", 391, 420, "white");
      title("W E S T   •   N Y", 473, 38, "#430f30");
    } else if (i === 5) {
      for (let j = 0; j < 40; j++) {
        g.beginPath();
        g.moveTo(-2, 200 + j * 10);
        g.bezierCurveTo(180, 580, 314, -260 + j * 33, 520, 120 + j * 10);
        g.stroke();
      }
      title("AURELIA", 142, 99, "#fff");
    } else if (i === 6) {
      for (let j = 0; j < 50; j++) {
        g.fillStyle = "#34fff4";
        g.fillRect(
          j * 11,
          350,
          6,
          -Math.sin(j * 0.5) * Math.cos(j * 0.082) * 145,
        );
      }
      title("LIVE", 184, 187, "#fff");
      title("R A D I O   •   1 0 1", 473, 37, "#fff");
    } else {
      g.rotate(-0.11);
      title("JAZZ", 350, 245, "#180e23", "Georgia");
      title("N E W   Y O R K", 422, 44, "#180e23");
    }
    for (let j = 1; j < 512; j += 4) {
      g.fillStyle = "#10082032";
      g.fillRect(0, j, 512, 1);
    }
    g.strokeStyle = "#130c20";
    g.lineWidth = 16;
    g.strokeRect(0, 0, 512, 512);
    g.restore();
  }
  const map = new T.CanvasTexture(c);
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function timesSquare(root, glow) {
  const district = new T.Group();
  district.position.y = street;
  root.add(district);
  const positions = [],
    uv = [],
    indices = [],
    artwork = [];
  function sign(x, z, X, Z, base, h, i) {
    const n = positions.length / 3,
      u = (i % 4) / 4,
      v = 1 - Math.floor(i / 4) / 2;
    artwork.push(i);
    positions.push(x, base, z, X, base, Z, X, base + h, Z, x, base + h, z);
    uv.push(u, v - 0.5, u + 0.25, v - 0.5, u + 0.25, v, u, v);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  // 42nd Street, then north up Seventh Avenue. Endpoints follow facade edges.
  sign(-57, -1493, -15, -1493, 6, 21, 2);
  sign(-56, -1493, -15, -1493, 32, 40, 0);
  sign(-55, -1493, -15, -1493, 72, 29, 1);
  sign(-14.6, -1494, -14.6, -1513, 6, 35, 4);
  sign(-14.6, -1494, -14.6, -1513, 41, 43, 3);
  sign(17, -1495, 49, -1495, 6, 44, 5);
  sign(49, -1495, 74, -1495, 6, 44, 7);
  sign(24, -1499, 52, -1499, 51, 48, 3);
  sign(15.6, -1522, 16.6, -1496, 6, 40, 0);
  sign(16, -1552, 61, -1552, 6, 33, 1);
  for (const [x, z, X, Z, h, i] of [
    [-15, -1256, -15, -1298, 25, 6],
    [-15, -1298, -15, -1341, 39, 5],
    [-15, -1343, -16, -1366, 42, 3],
    [-15, -1366, -15, -1398, 12, 2],
    [-15, -1404, -14, -1425, 15, 7],
    [-18, -1426, -18, -1443, 27, 0],
    [14, -1335, 14, -1290, 25, 4],
    [14, -1366, 14, -1335, 24, 7],
    [13.5, -1397, 13.5, -1373, 41, 1],
    [14, -1443, 14, -1427, 32, 4],
    [15, -1463, 18, -1443, 34, 6],
    [-15, -1555, -17, -1606, 40, 5],
    [14, -1610, 14, -1553, 36, 3],
    [13, -1633, 13, -1610, 42, 7],
    [-15, -1618, -14, -1656, 30, 4],
    [-14, -1656, -14, -1696, 31, 2],
    [-95, -1466, -156, -1466, 24, 6],
    [-156, -1511, -113, -1518, 23, 4],
    [-182, -1466, -230, -1466, 42, 1],
    [-308, -1494, -254, -1494, 35, 7],
    [-441, -1493, -412, -1493, 31, 3],
    [-414, -1466, -474, -1466, 46, 2],
    [-554, -1494, -523, -1494, 51, 0],
    [-494, -1465, -527, -1465, 49, 5],
  ])
    sign(x, z, X, Z, 5, h, i);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const map = posters();
  district.add(
    new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ map, toneMapped: false, side: T.DoubleSide }),
    ),
  );
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 96;
  const g = c.getContext("2d");
  g.fillStyle = "#090d23";
  g.fillRect(0, 0, 1024, 96);
  g.font = "bold 80px Arial";
  g.fillStyle = "#ffdb6b";
  g.fillText("★  TIMES SQUARE  •  NEW YORK ", 0, 78, 1010);
  const tape = new T.CanvasTexture(c);
  tape.wrapS = T.RepeatWrapping;
  tape.colorSpace = T.SRGBColorSpace;
  const ticker = new T.Mesh(
    new T.PlaneGeometry(43, 5),
    new T.MeshBasicMaterial({ map: tape, toneMapped: false }),
  );
  ticker.position.set(-36, 29.5, -1492.9);
  district.add(ticker);
  const spill = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: glow,
      opacity: 0.58,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    indices.length / 6,
  );
  const m = new T.Object3D();
  m.rotation.x = -Math.PI / 2;
  for (let i = 0; i < spill.count; i++) {
    const [x, , z, X, , Z] = positions.slice(i * 12, i * 12 + 6);
    m.position.set((x + X) / 2, 0.23, (z + Z) / 2);
    m.scale.set(39, Math.hypot(X - x, Z - z) * 1.6, 1);
    m.rotation.z = Math.atan2(X - x, Z - z);
    m.updateMatrix();
    spill.setMatrixAt(i, m.matrix);
    const art = artwork[i];
    spill.setColorAt(
      i,
      new T.Color(
        [
          0xff1656, 0x087dff, 0xfb7026, 0xaf13ff, 0xef2459, 0x1464ff, 0x00d4be,
          0xe27512,
        ][art],
      ),
    );
  }
  district.add(spill);
  return {
    update(x, z, t, opacity) {
      district.visible = opacity > 0.5 && Math.hypot(x + 260, z + 1480) < 1850;
      tape.offset.x = (t * 0.105) % 1;
    },
    dispose() {
      map.dispose();
      tape.dispose();
      spill.dispose();
    },
  };
}
