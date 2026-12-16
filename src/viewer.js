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
  assist,
  step,
  nearest,
  range,
  vacuum,
} from "./flight.js";

export function createViewer(canvas, onData, onFailure) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 1, 0.4, 22000);
  renderer.autoClear = false;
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
      env.dispose();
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
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.0002;
  scene.add(sun, sun.target, new T.HemisphereLight(0xc6dcff, 0x172438, 1.4));
  const rim = new T.DirectionalLight(0x8dbbff, 2.4);
  rim.position.set(65, 15, -80);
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
  let terrain,
    site,
    orbit,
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
    controls.target.set(f.x, 1.9, f.z);
    camera.position.copy(dockOffset).add(controls.target);
    controls.maxDistance = Math.max(43, dockOffset.length() * 1.25);
    controls.update();
  }

  function surface(local) {
    if (site === local) return;
    site = local;
    if (terrain) {
      scene.remove(terrain.root);
      terrain.dispose();
    }
    terrain = world(site);
    terrain.root.position.set(site.x, 0, site.z);
    scene.add(terrain.root);
    scene.fog = new T.FogExp2(site.sky, 0.0019);
  }
  function depart(automatic = false) {
    if (f.phase === "docked") {
      departure.setFromVector3(
        camAim.subVectors(camera.position, ship.position),
      );
      controls.enabled = false;
      heading = 0;
      launch(f);
      orbit ??= orbitalSky();
    }
    if (automatic) assist(f);
    onData(f, site);
  }
  const up = new T.Vector3(0, 1, 0);
  function follow(dt) {
    const lifting = f.phase === "launching",
      landing = f.phase === "touchdown";
    const blend = lifting
      ? 1 - T.MathUtils.smoothstep(f.progress, 0, 0.96)
      : landing
        ? T.MathUtils.smoothstep(f.progress, 0, 1)
        : 0;
    const delta = f.yaw - heading;
    heading +=
      Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-5 * dt));
    const scale = Math.max(1, 1.52 / camera.aspect);
    const approach = 1 - T.MathUtils.smoothstep(Math.max(f.speed, f.y), 4, 45);
    chase.setFromVector3(camAim.set(2, 7 + approach * 9, 25));
    chase.phi += f.pitch * 0.65;
    chase.radius *= scale;
    chase.theta += heading;
    if (blend) {
      if (landing)
        departure.setFromVector3(
          camAim.copy(dockOffset).addScaledVector(up, 0.76),
        );
      const angle = departure.theta - chase.theta;
      chase.theta += Math.atan2(Math.sin(angle), Math.cos(angle)) * blend;
      chase.phi = T.MathUtils.lerp(chase.phi, departure.phi, blend);
      chase.radius = T.MathUtils.lerp(chase.radius, departure.radius, blend);
    }
    camera.position.setFromSpherical(chase).add(ship.position);
    camera.position.y = Math.max(2, camera.position.y);
    camAim
      .set(0, 0.76 + f.pitch * 3 * (1 - blend), -4 * (1 - blend))
      .applyAxisAngle(up, heading)
      .add(ship.position);
    camera.lookAt(camAim);
    camera.rotateZ(-f.bank * 0.25);
    camera.fov = 42 + 11 * Math.min(1, f.speed / 260);
    camera.updateProjectionMatrix();
  }
  const light = new T.Color(),
    sunlight = new T.Color(0xffe4bd);
  function frame(now) {
    if (stopped) return;
    id = requestAnimationFrame(frame);
    if (ratio !== devicePixelRatio) fit();
    const dt = Math.min(0.08, previous ? (now - previous) / 1000 : 0);
    previous = now;
    time += dt;
    const before = f.phase;
    step(f, keys, dt, terrain.barriers);
    const local = nearest(f),
      space = vacuum(f, local);
    if (local !== site && range(f, local) < 1400) surface(local);
    ship.position.set(f.x, f.y + 1.14, f.z);
    ship.rotation.set(f.pitch, f.yaw, -f.bank, "YXZ");
    gear.position.y = T.MathUtils.smoothstep(f.y, 0.2, 9) * 1.2;
    gear.visible = gear.position.y < 1.2;
    exhaust.opacity = Math.min(1, f.speed / 86 + 0.14);
    if (f.phase === "docked") {
      if (before !== "docked") {
        controls.enabled = true;
        keys.clear();
        home();
      }
      controls.update();
    } else follow(dt);
    sun.position.set(f.x - 25, f.y + 38, f.z + 25);
    sun.target.position.copy(ship.position);
    sun.color.copy(light.setHex(site.light)).lerp(sunlight, space);
    sun.intensity = 3.45 - space * 0.85;
    scene.environmentIntensity = 0.82 - 0.42 * space;
    renderer.clear();
    if (space > 0) {
      orbit.stars.position.copy(camera.position);
      renderer.render(orbit.scene, camera);
      renderer.clearDepth();
    }
    terrain.root.visible = space < 1;
    if (terrain.root.visible) {
      terrain.horizon.position.copy(camera.position).sub(terrain.root.position);
      terrain.update(time, space);
    }
    renderer.render(scene, camera);
    if (now - lastData > 80 || before !== f.phase) {
      onData(f, local);
      lastData = now;
    }
  }
  function idle() {
    cancelAnimationFrame(id);
    previous = 0;
    if (paused || document.hidden || stopped) keys.clear();
    else id = requestAnimationFrame(frame);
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
  surface(nearest(f));
  ship.position.set(f.x, 1.14, f.z);
  onData(f, site);
  id = requestAnimationFrame(frame);
  return {
    depart,
    keys,
    select(next) {
      f.target = next;
      onData(f, nearest(f));
    },
    pause(value) {
      paused = value;
      idle();
    },
    throttle(value) {
      f.auto = false;
      f.throttle = Math.max(0, Math.min(1, value));
    },
    resetView() {
      if (f.phase === "docked") home();
    },
  };
}
