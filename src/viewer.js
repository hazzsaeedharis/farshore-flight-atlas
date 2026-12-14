import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { spacecraft } from "./ship.js";
import { world, sharedGlow } from "./world.js";
import { orbitalSky } from "./orbit.js";
import {
  parked,
  launch,
  recover,
  step,
  enterOrbit,
  approach,
} from "./flight.js";

export function createViewer(canvas, site, onPhase, onData, onFailure) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 1, 0.4, 3400);
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.05);
  scene.environment = env.texture;
  room.dispose();
  pmrem.dispose();
  let stopped = false;
  new HDRLoader().load(
    import.meta.env.BASE_URL + "assets/studio.hdr",
    (hdr) => {
      if (stopped) {
        hdr.dispose();
        return;
      }
      hdr.mapping = T.EquirectangularReflectionMapping;
      scene.environment = hdr;
      scene.environmentIntensity = 0.9;
    },
    undefined,
    () => {},
  );
  const sun = new T.DirectionalLight(0xffecc4, 3.8);
  sun.position.set(-25, 38, -15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -18,
    right: 18,
    top: 18,
    bottom: -18,
    near: 1,
    far: 90,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.045;
  sun.shadow.bias = -0.0002;
  scene.add(sun, sun.target, new T.HemisphereLight(0xdff4fd, 0x829790, 2.1));
  const rim = new T.DirectionalLight(0xa6e9ff, 1.9);
  rim.position.set(9, 8, 4);
  scene.add(rim);
  const { ship, gear, exhaust } = spacecraft(sharedGlow);
  scene.add(ship);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.085;
  controls.minPolarAngle = 0.46;
  controls.maxPolarAngle = Math.PI * 0.493;
  controls.minDistance = 11;
  controls.maxDistance = 43;
  const f = parked(),
    keys = new Set(),
    camAim = new T.Vector3(),
    dockOffset = new T.Vector3(),
    departure = new T.Spherical(),
    chase = new T.Spherical();
  let terrain = null,
    paused = false,
    heading = 0,
    previous = 0,
    time = 0,
    lastData = -1,
    id = 0,
    ratio = 0;

  const stage = canvas.parentElement;
  function fit() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    const gl = renderer.getContext();
    ratio = window.devicePixelRatio || 1;
    const density = Math.min(
      ratio,
      2,
      Math.sqrt(6000000 / (w * h)),
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) / Math.max(w, h),
    );
    renderer.setDrawingBufferSize(w, h, density);
    const reserve =
      Number.parseFloat(
        getComputedStyle(stage).getPropertyValue("--sidebar"),
      ) || 0;
    const inset = Math.min(reserve, w * 0.4);
    camera.setViewOffset(w - inset, h, -inset, 0, w, h);
    dockOffset
      .set(11.9, 3.3, -15.1)
      .multiplyScalar(Math.max(1, 1.56 / camera.aspect));
    if (f.phase === "docked") home();
  }
  function home() {
    controls.target.set(0, 1.9, 0);
    camera.position.copy(dockOffset).add(controls.target);
    controls.maxDistance = Math.max(43, camera.position.length() * 1.25);
    controls.update();
  }
  let orbit = null;
  function select(next) {
    site = next;
    if (orbit) orbit.root.visible = false;
    const old = terrain;
    terrain = world(next);
    scene.add(terrain.root);
    if (old) {
      scene.remove(old.root);
      old.dispose();
    }
    scene.background = new T.Color(next.sky);
    scene.fog = new T.FogExp2(next.sky, 0.0019);
    sun.color.setHex(next.light);
    Object.assign(f, parked());
    ship.position.set(0, 1.14, 0);
    ship.rotation.set(0, 0, 0);
    keys.clear();
    controls.enabled = true;
    home();
    onPhase("docked");
    onData(0, 0, 0);
  }
  function setPhase(phase) {
    controls.enabled = phase === "docked";
    if (phase === "returning") keys.clear();
    if (controls.enabled) home();
    onPhase(phase);
  }
  function depart() {
    if (f.phase !== "docked") return;
    launch(f);
    heading = 0;
    departure.setFromVector3(camAim.subVectors(camera.position, ship.position));
    setPhase(f.phase);
  }
  function land() {
    if (f.phase !== "flying") return;
    recover(f);
    setPhase(f.phase);
  }
  function transfer() {
    if (f.phase === "flying") {
      if (!orbit) {
        orbit = orbitalSky();
        scene.add(orbit.root);
      }
      enterOrbit(f);
      orbit.select(site);
      orbit.root.visible = true;
      terrain.root.visible = false;
      scene.background = new T.Color(0x040913);
      scene.fog = null;
    } else if (f.phase === "orbit") {
      approach(f);
      orbit.root.visible = false;
      terrain.root.visible = true;
      scene.background = new T.Color(site.sky);
      scene.fog = new T.FogExp2(site.sky, 0.0019);
    } else return;
    keys.clear();
    heading = 0;
    setPhase(f.phase);
  }
  // Swing around the hull on takeoff and touchdown, keeping the ship in frame.
  function follow(dt) {
    heading = T.MathUtils.damp(heading, f.yaw, 5, dt);
    const launch = f.phase === "launching";
    const blend = launch
      ? 1 - T.MathUtils.smoothstep(f.progress, 0, 0.95)
      : f.phase === "returning"
        ? T.MathUtils.smoothstep(f.progress, 0.64, 1)
        : 0;
    chase.setFromVector3(camAim.set(3, 6, 22)).radius *= Math.max(
      1,
      1.52 / camera.aspect,
    );
    chase.theta += heading;
    if (blend) {
      if (!launch)
        departure.setFromVector3(
          camAim.copy(dockOffset).addScaledVector(up, 0.76),
        );
      const angle = departure.theta - chase.theta;
      chase.theta += Math.atan2(Math.sin(angle), Math.cos(angle)) * blend;
      chase.phi = T.MathUtils.lerp(chase.phi, departure.phi, blend);
      chase.radius = T.MathUtils.lerp(chase.radius, departure.radius, blend);
    }
    camera.position.setFromSpherical(chase).add(ship.position);
    camAim
      .set(0, 0.76, -3 * (1 - blend))
      .applyAxisAngle(up, heading)
      .add(ship.position);
    camera.lookAt(camAim);
  }
  function frame(now) {
    if (stopped) return;
    id = requestAnimationFrame(frame);
    if (ratio !== devicePixelRatio) fit();
    const dt = Math.min(0.08, previous ? (now - previous) / 1000 : 0);
    previous = now;
    time += dt;
    const before = f.phase;
    step(f, keys, dt);
    if (f.phase === "flying" || f.phase === "returning") {
      for (const b of terrain.barriers) {
        const dist = Math.hypot(f.x - b.x, f.z - b.z);
        if (dist < b.r + 25) {
          const weight = 1 - T.MathUtils.smoothstep(dist, b.r + 6, b.r + 25);
          f.y = Math.max(f.y, (b.top + 10) * weight);
        }
      }
    }
    ship.position.set(f.x, f.y + 1.14, f.z);
    gear.position.y = T.MathUtils.smoothstep(f.y, 0.2, 6) * 1.2;
    gear.visible = gear.position.y < 1.2;
    exhaust.opacity = Math.min(1, f.speed / 50 + 0.1);
    const pitch =
      (Number(keys.has("up")) - Number(keys.has("down"))) *
      0.12 *
      (f.phase === "flying" || f.phase === "orbit" ? 1 : 0);
    ship.rotation.order = "YXZ";
    ship.rotation.y = f.yaw;
    ship.rotation.z = -f.bank;
    ship.rotation.x = T.MathUtils.damp(ship.rotation.x, pitch, 3.8, dt);
    if (before !== f.phase) setPhase(f.phase);
    if (f.phase === "docked") controls.update();
    else follow(dt);
    sun.position.set(f.x - 25, f.y + 38, f.z - 15);
    sun.target.position.copy(ship.position);
    terrain.horizon.position.copy(camera.position);
    if (f.phase === "orbit") orbit.update(camera, dt);
    else terrain.update(time);
    renderer.render(scene, camera);
    if (now - lastData > 140) {
      onData(
        Math.round(f.speed * 3.6),
        Math.round(f.y),
        Math.round(Math.hypot(f.x, f.z)),
      );
      lastData = now;
    }
  }
  const up = new T.Vector3(0, 1, 0);
  function idle() {
    cancelAnimationFrame(id);
    previous = 0;
    keys.clear();
    if (!document.hidden && !stopped && !paused)
      id = requestAnimationFrame(frame);
  }
  function lost(e) {
    e.preventDefault();
    stopped = true;
    cancelAnimationFrame(id);
    keys.clear();
    onFailure();
  }
  canvas.addEventListener("webglcontextlost", lost);
  document.addEventListener("visibilitychange", idle);
  const observer = new ResizeObserver(fit);
  observer.observe(stage);
  fit();
  select(site);
  id = requestAnimationFrame(frame);
  return {
    select,
    depart,
    land,
    keys,
    transfer,
    pause(value) {
      paused = value;
      idle();
    },
    throttle(value) {
      f.throttle = Math.max(0, Math.min(1, value));
    },
    resetView() {
      if (f.phase === "docked") home();
    },
  };
}
