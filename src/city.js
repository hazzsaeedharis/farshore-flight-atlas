import * as T from "three";
import { block, cityBlocks, waterfront } from "./terrain.js";

// One repeat spans a whole block, including half the road on each side.
function streetMap() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 1024;
  const g = tile.getContext("2d");
  g.fillStyle = "#252932";
  g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = "#777878";
  g.fillRect(136, 136, 752, 752);
  g.fillStyle = "#52575c";
  g.fillRect(141, 141, 742, 742);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = "#d6a35c";
    g.fillRect(168, 2, 688, 3);
    g.fillStyle = "#adb0aa";
    for (let x = 198; x < 840; x += 68) {
      g.fillRect(x, 64, 32, 3);
      g.fillRect(x, 119, 55, 2);
    }
    for (let y = 10; y < 122; y += 15) {
      g.fillRect(120, y, 36, 8);
      g.fillRect(868, y, 36, 8);
    }
    g.fillRect(162, 6, 4, 113);
    g.fillStyle = "#343c46";
    for (let x = 143; x < 884; x += 44) g.fillRect(x, 139, 1, 62);
    g.translate(1024, 0);
    g.rotate(Math.PI / 2);
  }
  // Worn asphalt, different from the smooth glass above the street.
  let grain = 251;
  for (let i = 0; i < 46000; i++) {
    grain = Math.imul(grain, 16807) >>> 0;
    g.fillStyle = i % 2 ? "#0c10191a" : "#d6d3bf0f";
    g.fillRect(grain % 1024, (grain >>> 11) % 1024, 2, 2);
  }
  const map = new T.CanvasTexture(tile);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(waterfront.w / block, waterfront.d / block);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function windows(rand, style) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 512;
  const g = tile.getContext("2d");
  g.fillStyle = ["#344558", "#785547", "#2a343b"][style];
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const lit = rand() * 0.54;
    g.fillStyle = "#171e28";
    g.fillRect(0, y, 512, 3);
    for (let x = 0; x < 512; x += 32) {
      const w = [29, 20, 26][style],
        h = [26, 23, 20][style];
      const a = x + (32 - w) / 2;
      const on = rand() < lit;
      g.fillStyle = (
        on
          ? ["#ffda95", "#ffc584", "#c4e6f4", "#efab60"]
          : ["#243244", "#1e2939", "#263d54", "#192434"]
      )[Math.floor(rand() * 4)];
      g.fillRect(a, y + 4, w, h);
      g.fillStyle = on ? "#52352c91" : "#12192366";
      g.fillRect(a, y + 4, w, 3 + rand() * 9);
      g.fillRect(x + 15, y + 4, 2, h);
      g.fillStyle = "#9fbee12c";
      g.fillRect(a, y + 5, 2, h - 1);
    }
  }
  const map = new T.CanvasTexture(tile);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.65,
    roughness: style === 1 ? 0.71 : 0.34,
    metalness: style === 1 ? 0.12 : 0.56,
  });
}

export function buildCity(box, rand, barriers, black, steel, light) {
  const { w, d, top, z } = waterfront;
  const streets = new T.MeshStandardMaterial({
    map: streetMap(),
    roughness: 0.7,
  });
  const styles = [0, 1, 2].map((i) => windows(rand, i));
  const roofs = new T.MeshStandardMaterial({
    color: 0x48515a,
    metalness: 0.35,
  });
  const rim = new T.MeshStandardMaterial({ color: 0x88939c });
  const red = new T.MeshBasicMaterial({ color: 0xff5436, toneMapped: false });
  box(0, top - 2.5, z, w, 4.9, d, black);
  box(0, top - 0.05, z, w, 0.1, d, streets);
  for (let i = -16; i <= 16; i++) {
    box(i * 20, top - 2, -49.9, 1, 4, 1, steel);
    box(i * 20, top - 0.5, -49.3, 0.84, 0.15, 0.15, light);
  }
  const towers = cityBlocks();
  barriers.push(...towers);
  for (const b of towers) {
    const { x, z, w, d } = b;
    const h = b.top - top;
    const style = Math.floor(rand() * 3);
    const tower = box(x, top + h / 2 - 0.2, z, w, h - 0.4, d, styles[style]);
    // Keep floor heights constant across short offices and tall towers.
    const uv = tower.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setY(i, (uv.getY(i) * Math.round(h / 3.5)) / 16);
    // Setbacks and darker bases give neighbouring towers distinct silhouettes.
    if (h > 62) {
      const lower = Math.floor(h * (0.23 + rand() * 0.32));
      const podium = box(
        x,
        top + lower / 2,
        z,
        w + 1.8,
        lower,
        d + 1.8,
        styles[(style + 1) % 3],
      );
      const puv = podium.geometry.attributes.uv;
      for (let i = 0; i < puv.count; i++)
        puv.setY(i, (puv.getY(i) * Math.round(lower / 3.5)) / 16);
      box(x, top + lower, z, w + 2.1, 0.33, d + 2.1, rim);
    }
    box(x, b.top - 0.25, z, w + 0.32, 0.5, d + 0.32, roofs);
    box(x, top + 0.38, z, w + 0.45, 0.76, d + 0.45, black);
    box(x, top + 4.4, z, w + 0.6, 0.43, d + 0.6, steel);
    if (style === 0) {
      for (let y = top + 18; y < b.top - 2; y += 18)
        box(x, y, z, w + 0.44, 0.34, d + 0.44, steel);
    }
    for (const sign of [-1, 1]) {
      box(x + sign * (w / 2 - 0.3), b.top + 0.08, z, 0.4, 0.16, d, rim);
      box(x, b.top + 0.08, z + sign * (d / 2 - 0.3), w, 0.16, 0.4, rim);
      box(
        x + sign * (w / 2 - 0.5),
        b.top + 0.33,
        z + d / 2 - 0.5,
        0.36,
        0.5,
        0.36,
        red,
      );
      box(x + sign * (w / 2 - 0.5), b.top + 0.15, z - 5, 0.38, 0.3, 5, light);
      const lip = h > 62 ? 0.9 : 0;
      for (const end of [-1, 1]) {
        box(
          x + sign * (w / 2 - 0.18),
          top + h / 2,
          z + end * (d / 2 - 0.18),
          0.88,
          h - 0.4,
          0.88,
          steel,
        );
        box(
          x + sign * (w / 2 + 0.24 + lip),
          top + 1.6,
          z + end * d * 0.23,
          0.24,
          3.2,
          d * 0.31,
          black,
        );
        box(
          x + sign * (w / 2 + 0.42 + lip),
          top + 3,
          z + end * d * 0.23,
          0.14,
          0.12,
          d * 0.31,
          light,
        );
      }
      // Illuminated shop fronts face the cross streets.
      for (let j = -2; j <= 2; j++) {
        const front = z + sign * (d / 2 + 0.12 + lip);
        box(x + j * 5.7, top + 1.8, front, 5.48, 3.6, 0.24, black);
        const pane = box(
          x + j * 5.7,
          top + 1.85,
          front + sign * 0.15,
          5.1,
          2.95,
          0.1,
          styles[(style + 1) % 3],
        );
        const glass = pane.geometry.attributes.uv;
        const row = Math.floor(rand() * 16);
        for (let i = 0; i < glass.count; i++)
          glass.setXY(
            i,
            (glass.getX(i) * 3 + 6 + j * 2) / 16,
            (row + glass.getY(i)) / 16,
          );
        box(
          x + j * 5.7,
          top + 3.45,
          front + sign * 0.32,
          5.3,
          0.16,
          0.6,
          light,
        );
      }
      box(
        x,
        top + 4,
        z + sign * (d / 2 + 0.1 + lip),
        w * 0.66,
        0.14,
        0.12,
        light,
      );
    }
    if ((h + Math.floor(x / block)) % 3 !== 0) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++)
          box(x - 8 + i * 4, b.top + 0.04, z + side * 7, 3.85, 0.08, 6, black);
        box(x + side * 11, b.top + 0.08, z, 0.4, 0.16, 21, rim);
      }
      continue;
    }
    for (const side of [-1, 1]) {
      box(x + side * 9, b.top + 0.025, z, 0.18, 0.05, 18, rim);
      box(x, b.top + 0.025, z + side * 9, 18, 0.05, 0.18, rim);
      box(x + side * 3, b.top + 0.025, z, 0.85, 0.05, 9, rim);
    }
    box(x, b.top + 0.025, z, 5.2, 0.05, 0.85, rim);
  }
  return () => {
    streets.map.dispose();
    for (const style of styles) style.map.dispose();
  };
}
