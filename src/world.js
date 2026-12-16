import * as T from "three";
import { reflections, riverShader } from "./reflections.js";
import { buildCity } from "./city.js";
import { batch } from "./ship.js";

const assets = import.meta.env.BASE_URL + "assets/";
const loader = new T.TextureLoader();
export const panorama = (id) => assets + id + ".webp";
const skyMaps = new Map();
function sky(site) {
  if (!skyMaps.has(site.id)) {
    const tex = loader.load(panorama(site.id));
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.MirroredRepeatWrapping;
    skyMaps.set(site.id, tex);
  }
  const m = new T.ShaderMaterial({
    defines: site.id === "vesper" ? { VESPER: 1 } : {},
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      space: { value: 0 },
      plate: { value: skyMaps.get(site.id) },
      shore: { value: site.id === "new-york" ? 0.73 : 0.25 },
      zenith: { value: new T.Color(site.sky) },
    },
    vertexShader: `varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D plate; uniform vec3 zenith; uniform float shore,space; varying vec3 dir;
    void main(){vec3 d=normalize(dir);float lon=atan(d.x,d.z);float u=.5+(lon+.66)/3.14159265;
    float v=shore+asin(d.y)/.66;vec3 c=texture2D(plate,vec2(u,clamp(v,.003,.997))).rgb;
    if(shore>.7){
      vec3 haze=mix(vec3(.055,.078,.19),vec3(.27,.088,.085),smoothstep(-.8,1.,d.x));
      c=mix(haze,zenith*.3,smoothstep(-.08,.32,d.y))*.88;
      c=mix(c,zenith,1.-smoothstep(-.16,.0,d.y));
    }else{
      c=mix(c,zenith*.28,1.-smoothstep(-.03,.15,v));
      c=mix(c,zenith,smoothstep(.94,1.55,v));
    }
    float layer=space+space*(1.-space)*d.y*.76;
    float limb=exp(-5.*abs(d.y+.3*space));
    vec3 air=zenith*.46+vec3(.11,.33,.68)*limb;
    #ifdef VESPER
      air=zenith*vec3(.82,.32,.13)+vec3(.94,.21,.045)*limb;
    #endif
    c=mix(c,air,smoothstep(.1,.77,layer));
    gl_FragColor=vec4(c,1.-smoothstep(.19,1.,layer));
    #include <colorspace_fragment>
    }`,
  });
  const o = new T.Mesh(new T.SphereGeometry(9500, 48, 20), m);
  o.renderOrder = -10;
  return o;
}
function padMarkings(code) {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d");
  g.translate(512, 512);
  for (let i = 0; i < 16; i++) {
    g.save();
    g.rotate((i * Math.PI) / 8);
    g.strokeStyle = "#263437";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -510);
    g.lineTo(0, -285);
    g.stroke();
    g.fillStyle = "#e2b16d";
    g.fillRect(-28, -481, 56, 6);
    g.fillStyle = "#a8b7ae";
    g.fillRect(-2, -425, 4, 22);
    g.restore();
  }
  for (const [r, line, w] of [
    [455, "#a4aaa0", 4],
    [449, "#7f8e87", 1],
    [291, "#d7c19a", 5],
    [282, "#c4cec4", 2],
  ]) {
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.strokeStyle = line;
    g.lineWidth = w;
    g.stroke();
  }
  for (const z of [-1, 1])
    for (const x of [-1, 1]) {
      g.save();
      g.scale(x, z);
      g.fillStyle = "#c2cec2";
      g.fillRect(108, 150, 56, 6);
      g.fillRect(158, 123, 6, 33);
      g.restore();
    }
  g.textAlign = "center";
  g.fillStyle = "#e1d2b7";
  g.font = "600 43px monospace";
  g.fillText(code + " / 07", 0, 373);
  g.rotate(Math.PI);
  g.font = "28px monospace";
  g.fillText("ARRIVALS", 0, 370);
  const markings = document.createElement("canvas");
  markings.width = markings.height = 1024;
  markings.getContext("2d").drawImage(c, 0, 0);
  g.resetTransform();
  g.fillStyle = "#414c4c";
  g.fillRect(0, 0, 1024, 1024);
  g.drawImage(markings, 0, 0);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  const paint = () => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++)
        g.drawImage(deckPhoto, x * 256, y * 256, 256, 256);
    g.drawImage(markings, 0, 0);
    t.needsUpdate = true;
  };
  if (deckPhoto.naturalWidth) paint();
  else deckPhoto.addEventListener("load", paint, { once: true });
  return t;
}
const deckPhoto = new Image();
deckPhoto.src = assets + "deck.webp";
let normal;
const surfaceMaps = new Map();
function materialMap(id) {
  if (!surfaceMaps.has(id)) {
    const map = loader.load(assets + id + ".webp");
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
    surfaceMaps.set(id, map);
  }
  return surfaceMaps.get(id);
}

export const sharedGlow = new T.CanvasTexture(
  (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d"),
      v = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    v.addColorStop(0, "rgba(255,255,255,1)");
    v.addColorStop(0.24, "rgba(255,255,255,.55)");
    v.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
    return c;
  })(),
);
export function world(site, city) {
  const root = new T.Group(),
    solid = new T.Group(),
    barriers = [];
  root.add(solid);
  const horizon = sky(site);
  root.add(horizon);
  let seed = site.code.charCodeAt(0) * 934;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const mat = (color, roughness = 0.7, metalness = 0.1) =>
    new T.MeshStandardMaterial({ color, roughness, metalness });
  const black = mat(0x17232b),
    steel = mat(0x6a7774, 0.43, 0.65),
    white = mat(0xced4bd, 0.48, 0.42),
    gold = mat(0xcb9250),
    rock = mat(site.id === "vesper" ? 0x835240 : 0x7d8b72);
  rock.map = materialMap(site.id === "vesper" ? "basalt" : "limestone");
  rock.color.set(0xc0babc);
  const light = new T.MeshBasicMaterial({ color: 0xffcd81, toneMapped: false }),
    beacon = new T.MeshBasicMaterial({ color: 0xb8ffe1, toneMapped: false });
  const grid = (g, m, x, y, z) => {
    const a = new T.Mesh(g, m);
    a.position.set(x, y, z);
    solid.add(a);
    return a;
  };
  const box = (x, y, z, w, h, d, m) =>
    grid(new T.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (x, y, z, rt, rb, h, m, n = 24) =>
    grid(new T.CylinderGeometry(rt, rb, h, n), m, x, y, z);
  const sea = site.id !== "vesper";
  const mirror = site.id === "new-york" ? reflections() : null;
  const base = new T.Mesh(
    new T.PlaneGeometry(12800, 12800),
    new T.ShaderMaterial({
      transparent: true,
      uniforms: {
        ...mirror?.uniforms,
        space: horizon.material.uniforms.space,
        plate: horizon.material.uniforms.plate,
        shore: horizon.material.uniforms.shore,
        color: { value: new T.Color(site.ground) },
        fogTint: { value: new T.Color(site.sky) },
        water: { value: sea ? 1 : 0 },
        time: { value: 0 },
      },
      vertexShader:
        "varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}",
      fragmentShader: `varying vec3 p;uniform vec3 color,fogTint;uniform float water,time,shore,space;uniform sampler2D plate;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    ${mirror ? riverShader : ""}
    void main(){float dist=length(cameraPosition-p);vec3 v=normalize(cameraPosition-p);
    float n=noise(p.xz*vec2(.32,1.3)+time*vec2(.15,.55)*water);
    float fine=noise(p.xz*vec2(1.2,4.)-time*.41*water);
    vec3 c=color*(.55+.45*n+.35*fine);
    if(water>.5){
      ${
        mirror
          ? "c=river(p,v,dist,n,fine);"
          : `
      float ripple=(n-.5)*.11+(fine-.5)*.06;
      float u=.5+(atan(-v.x,-v.z)+.66)/3.14159265;
      float elevation=clamp(.21+v.y*1.45+ripple,.21,.95);
      vec3 reflection=texture2D(plate,vec2(u+ripple*.07,elevation)).rgb;
        float depth=noise(p.xz*.004+noise(p.xz*.017)*.32);
        c=mix(c*vec3(.38,.48,.75),vec3(.115,.62,.48),smoothstep(.22,.74,depth));
        c+=vec3(.44,.67,.59)*smoothstep(.71,.81,depth)*(.4+n*.4);
      c=mix(c,reflection,.12+.53*pow(1.-abs(v.y),3.));
      c+=vec3(.24,.32,.30)*smoothstep(.043,.079,ripple)*(1.-smoothstep(90.,300.,dist));`
      }
    }else{
      float rock=noise(p.xz*.008+noise(p.xz*.033)*.28);
      float seam=abs(rock-.47+.022*(n-.5));
      float fissure=(1.-smoothstep(.0,.015,seam))*smoothstep(.52,.75,noise(p.xz*.003));
      c*=.25+rock*rock+noise(p.xz*.067)*.55+fine*.3;
      c+=vec3(1.,.112,.008)*fissure*(.67+.27*sin(time*.8+p.x*.03));

    }
    c=mix(c,fogTint,.42*smoothstep(150.,920.,dist));
    c=mix(c,fogTint*.72,smoothstep(1150.,3200.,dist));

    gl_FragColor=vec4(c,(1.-smoothstep(2400.,5400.,dist))*(1.-smoothstep(.06,.68,space)));
    #include <colorspace_fragment>
    }`,
    }),
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = -site.height;
  base.renderOrder = -6;
  root.add(base);

  // The deck, landing feet and flight altitude share y = 0 at touchdown.
  cyl(0, -2.05, 0, 12.95, 9.3, 3.8, black, 32);
  cyl(0, -0.55, 0, 13.12, 12.5, 0.85, steel, 48);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      x = Math.cos(a),
      z = Math.sin(a);
    const arm = box(x * 11.4, -1.47, z * 11.4, 2.1, 1.27, 2.55, black);
    arm.rotation.y = -a;
    const lamp = box(
      x * 12.39,
      0.14,
      z * 12.39,
      0.22,
      0.11,
      1.08,
      i % 3 ? beacon : light,
    );
    lamp.rotation.y = -a;
    if (i % 3 === 0) {
      cyl(x * 8, -site.height / 2, z * 8, 1.05, 1.4, site.height, steel, 10);
      cyl(x * 8, -3.6, z * 8, 1.85, 1.75, 1, black, 12);
    }
  }
  const topMap = padMarkings(site.code);
  if (!normal) {
    normal = loader.load(assets + "apron-normal.webp");
    normal.wrapS = normal.wrapT = T.RepeatWrapping;
    normal.repeat.set(3, 3);
  }
  const top = new T.Mesh(
    new T.CircleGeometry(12.96, 64),
    new T.MeshStandardMaterial({
      map: topMap,
      normalMap: normal,
      normalScale: new T.Vector2(0.27, 0.27),
      roughness: 0.65,
      metalness: 0.32,
    }),
  );
  top.receiveShadow = true;
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.015;
  root.add(top);
  box(-16, -0.6, 2, 11, 1.1, 3.3, steel);
  for (let i = 0; i < 7; i++)
    for (const dz of [-1, 1]) {
      box(-12.4 - i * 1.48, 0.35, 2 + dz * 1.5, 0.15, 1.05, 0.15, black);
      box(-12.4 - i * 1.48, 0.97, 2 + dz * 1.5, 1.52, 0.13, 0.14, gold);
    }
  box(-24, -0.85, 2, 8, 1.6, 10, black);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const x = 12.8 * Math.sin(a),
      z = 12.8 * Math.cos(a);
    box(x, 0.13, z, 0.16, 0.28, 0.16, steel);
    cyl(x, 0.3, z, 0.065, 0.09, 0.1, beacon, 8);
    const vent = box(x, -0.62, z, 2.4, 0.62, 0.47, steel);
    vent.rotation.y = a;
    for (let k = -2; k <= 2; k++) {
      const grate = box(
        x + 0.39 * k * Math.cos(a) + 0.21 * Math.sin(a),
        -0.65,
        z - 0.39 * k * Math.sin(a) + 0.21 * Math.cos(a),
        0.25,
        0.4,
        0.12,
        black,
      );
      grate.rotation.y = a;
    }
  }
  for (const z of [-2.4, 6.4]) {
    cyl(-21, 1.14, z, 0.085, 0.14, 2.4, steel);
    box(-21, 2.29, z, 0.9, 0.09, 0.18, light);
  }
  if (site.id === "new-york") {
    box(-24, 1.6, 2, 7, 3.7, 8, steel);
    box(-24, 3.8, 2, 7.3, 0.55, 8.4, black);
    for (let i = 0; i < 8; i++) {
      box(
        -20.45,
        2,
        -0.8 + i * 0.8,
        0.12,
        1.3,
        0.72,
        i % 3 === 0 ? beacon : black,
      );
      box(-20.4, 1.26, -0.8 + i * 0.8, 0.15, 0.08, 0.8, gold);
    }
    box(-24, 4.35, 3.8, 2, 0.75, 2, steel);
    cyl(-25, 7, 2, 0.08, 0.14, 6, gold);
  } else if (site.id === "aurelia") {
    cyl(-24, 1.6, 2, 3.5, 4.2, 3.1, white);
    cyl(-24, 2.76, 2, 3.63, 3.7, 0.48, black);
    const dome = grid(
      new T.SphereGeometry(3.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      white,
      -24,
      3.06,
      2,
    );
    dome.scale.y = 0.64;
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10;
      const window = box(
        -24 + 3.74 * Math.cos(a),
        2.43,
        2 + 3.74 * Math.sin(a),
        0.15,
        0.66,
        0.92,
        i % 5 === 0 ? beacon : black,
      );
      window.rotation.y = -a;
      cyl(
        -24 + 3.94 * Math.cos(a),
        0.86,
        2 + 3.94 * Math.sin(a),
        0.06,
        0.16,
        2.1,
        steel,
        8,
      );
    }
    for (const y of [0.35, 1.82, 3.14]) {
      const rail = grid(
        new T.TorusGeometry(4.28 - y * 0.225, 0.071, 7, 48),
        gold,
        -24,
        y,
        2,
      );
      rail.rotation.x = Math.PI / 2;
    }
    cyl(-24, 5.56, 2, 0.62, 0.86, 0.55, gold);
    cyl(-24, 6.63, 2, 0.06, 0.1, 2.1, steel);
  } else {
    for (let i = 0; i < 3; i++) {
      cyl(-24, -0.2, 4 - i * 2.7, 1.56, 1.8, 3, steel);
      cyl(-24, 1.55, 4 - i * 2.7, 1.2, 1.5, 0.6, gold);
    }
    box(-24, 3.8, 2, 0.34, 7, 0.34, steel);
    box(-24, 7.3, 2, 2.6, 0.24, 0.42, light);
  }
  const tree = mat(0x37786b),
    trunk = mat(0x685a43),
    basalt = mat(0x493d43);
  basalt.map = materialMap("basalt");
  basalt.color.set(0xbb9f9b);
  let skyline;
  if (site.id === "new-york") {
    barriers.city = city;
    skyline = buildCity(root, rand, city, sharedGlow, base.material);
  } else
    for (let i = 0; i < 65; i++) {
      const a = rand() * Math.PI * 2,
        d = 85 + rand() * 580,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d;
      const h = 12 + rand() ** 1.7 * 57,
        r = 6 + rand() * 15;
      const rockColor = site.id === "vesper" && i % 3 === 0 ? basalt : rock;
      const N = 10,
        radii = Array.from({ length: N }, () => 0.65 + 0.55 * rand());
      const pts = [],
        uv = [],
        ix = [];
      for (let j = 0; j < 6; j++) {
        const rise = [-0.13, 0.12, 0.43, 0.69, 0.86, 1][j],
          spread = [1.2, 1.01, 0.76, 0.82, 0.64, 0.56][j];
        for (let k = 0; k <= N; k++) {
          const a = (2 * Math.PI * k) / N,
            R = r * radii[k % N] * spread;
          pts.push(
            R * Math.cos(a) + r * 0.14 * Math.sin(j),
            h * rise + (j > 0 ? Math.sin((k * 2 * Math.PI) / N) * h * 0.05 : 0),
            R * Math.sin(a),
          );
          uv.push((k / N) * 3, rise * 2);
          if (j && k) {
            const n = j * (N + 1) + k;
            ix.push(n - N - 2, n - 1, n, n - N - 2, n, n - N - 1);
          }
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setIndex(ix);
      g.computeVertexNormals();
      rockColor.side = T.DoubleSide;
      if (Math.abs(x) < r + 18) continue;
      grid(g, rockColor, x, -site.height, z);
      cyl(x, -site.height + h - 0.15, z, r * 0.45, r * 0.5, 0.8, rockColor, 9);
      barriers.push({
        x,
        z,
        r,
        top: h - site.height + (site.id === "aurelia" ? 11 : 0.25),
      });
      if (site.id === "aurelia") {
        cyl(x, -site.height + h + 0.19, z, r * 0.62, r * 0.64, 0.7, tree, 8);
        for (let j = 0; j < 3; j++) {
          const tx = x + (rand() - 0.5) * r * 0.6,
            tz = z + (rand() - 0.5) * r * 0.6;
          cyl(tx, -site.height + h + 2.6, tz, 0.32, 0.54, 4.8, trunk, 7);
          const crown = grid(
            new T.IcosahedronGeometry(2.9 + rand() * 2, 1),
            tree,
            tx,
            -site.height + h + 5.25,
            tz,
          );
          crown.scale.y = 0.68;
        }
      }
    }
  for (let i = -10; i <= 10; i++) {
    if (!i || (site.id === "new-york" && i < -2)) continue;
    const z = Math.sign(i) * 18 + i * 11;
    for (const x of [-14, 14]) {
      barriers.push({ x, z, w: 1, d: 1, top: 2.11 - site.height });
      cyl(x, -site.height + 0.9, z, 0.32, 0.58, 1.8, steel, 8);
      cyl(
        x,
        1.92 - site.height,
        z,
        0.27,
        0.25,
        0.38,
        i > 0 ? beacon : light,
        8,
      );
    }
  }
  batch(solid);
  const surfaces = new Set(solid.children.map((o) => o.material));
  surfaces.add(top.material);
  for (const m of surfaces) m.transparent = true;
  const glowMat = new T.SpriteMaterial({
    map: sharedGlow,
    color: 0xffbd69,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  for (let i = 0; i < 8; i++) {
    const s = new T.Sprite(glowMat);
    const a = (Math.PI * i) / 4;
    s.position.set(Math.cos(a) * 12.48, 0.22, Math.sin(a) * 12.48);
    s.scale.setScalar(0.85);
    root.add(s);
  }
  return {
    root,
    horizon,
    barriers,
    mirror,
    update(t, space, x, z, y) {
      base.position.set(x, -site.height, z);
      base.material.uniforms.time.value = t;
      horizon.material.uniforms.space.value = space;
      const visibility = 1 - T.MathUtils.smoothstep(space, 0.06, 0.68);
      for (const m of surfaces) m.opacity = visibility;
      glowMat.opacity = 0.75 * visibility;
      skyline?.update(x, z, visibility, t, y);
    },
    dispose() {
      const geo = new Set(),
        mats = new Set();
      root.traverse((o) => {
        if (o.isMesh) {
          geo.add(o.geometry);
          mats.add(o.material);
        }
      });
      geo.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      glowMat.dispose();
      topMap.dispose();
      mirror?.dispose();
      skyline?.dispose();
    },
  };
}
