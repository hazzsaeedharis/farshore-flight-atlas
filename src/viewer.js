import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { spacecraft } from "./ship.js";
import { world, sharedGlow } from "./world.js";
import { cameraFraction } from "./terrain.js";
import { orbitalSky } from "./orbit.js";
import {
  parked,
  launch,
  land,
  assist,
  step,
  nearest,
  range,
  vacuum,
} from "./flight.js";

export function createViewer(canvas, onData, onFailure, sound) {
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
  // The reticle sits on the surface, so it stays put through a vertical descent.
  const reticle = new T.Mesh(
    new T.RingGeometry(7.7, 7.93, 80),
    new T.MeshBasicMaterial({
      color: 0xbfffac,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  reticle.rotation.x = -Math.PI / 2;
  reticle.renderOrder = 3;
  const contact = new T.Mesh(
    new T.PlaneGeometry(33, 21),
    new T.MeshBasicMaterial({
      color: 0x030916,
      map: sharedGlow,
      transparent: true,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.renderOrder = 2;
  scene.add(reticle, contact);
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
    overhead = 0,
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
    controls.target.set(f.x, f.y + 1.9, f.z);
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
      heading = f.yaw;
      launch(f);
      orbit ??= orbitalSky();
    }
    if (automatic) assist(f);
    onData(f, nearest(f));
  }
  const up = new T.Vector3(0, 1, 0);
  const offset = new T.Vector3();
  let cameraReach = 1;
  function clearCamera(dt) {
    if (site.id !== "new-york" || f.y > 145) {
      cameraReach = 1;
      return;
    }
    offset.subVectors(camera.position, ship.position);
    const hit = cameraFraction(
      f.x - site.x,
      ship.position.y,
      f.z - site.z,
      offset.x,
      offset.y,
      offset.z,
      terrain.barriers,
    );
    // Retract on contact, ease back out when a corner clears.
    cameraReach = Math.min(hit, T.MathUtils.damp(cameraReach, 1, 6, dt));
    if (cameraReach > 0.999) return;
    const length = offset.length();
    offset.x *= cameraReach;
    offset.z *= cameraReach;
    offset.y = Math.sqrt(
      Math.max(0, length * length - offset.x ** 2 - offset.z ** 2),
    );
    camera.position.copy(ship.position).add(offset);
    camera.lookAt(f.phase === "docked" ? controls.target : camAim);
  }
  function follow(dt, space) {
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
    // Keep room for the destination on narrow, portrait screens.
    const side = T.MathUtils.smoothstep(camera.aspect, 0.55, 1.8);
    const approach =
      1 - T.MathUtils.smoothstep(Math.max(f.speed, f.y - f.ground), 4, 45);
    const hover =
      !f.auto && !lifting && !landing && !space && f.throttle < 0.05;
    overhead = T.MathUtils.damp(
      overhead,
      hover ? 1 - T.MathUtils.smoothstep(f.speed, 2, 20) : 0,
      4,
      dt,
    );
    chase.setFromVector3(
      camAim.set(
        1 + 9 * side * space,
        7 + approach * 9 + (9 + 8 * (1 - side)) * space,
        25 + 9 * space,
      ),
    );
    chase.phi = T.MathUtils.lerp(chase.phi + f.pitch * 0.65, 0.34, overhead);
    chase.radius += overhead * 13;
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
    camera.position.y = Math.max(f.ground + 2, camera.position.y);
    camAim
      .set(
        -4 * side * space,
        0.76 + f.pitch * 3 * (1 - blend) - (5 + 13 * (1 - side)) * space,
        -4 * (1 - blend) - 9 * space,
      )
      .applyAxisAngle(up, heading)
      .add(ship.position);
    // Frame the ground marker and the ship together even in landscape.
    camAim.lerp(ship.position, overhead * 0.94);
    camAim.addScaledVector(
      up,
      -overhead * Math.min(36, Math.max(0, f.y - f.ground)) * 0.5,
    );
    camera.lookAt(camAim);
    clearCamera(dt);
    camera.rotateZ(-f.bank * 0.25);
    camera.fov = 42 + 11 * Math.min(1, f.speed / 260) + 10 * (1 - side) * space;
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
    if (drag && (keys.size || f.auto || f.landing || f.phase !== "flying"))
      stopDrag();
    step(f, trimKeys.size ? trimKeys : keys, dt, terrain.barriers);
    const local = nearest(f),
      space = vacuum(f, local);
    if (local !== site && range(f, local) < 1400) surface(local);
    ship.position.set(f.x, f.y + 1.14, f.z);
    ship.rotation.set(f.pitch, f.yaw, -f.bank, "YXZ");
    const height = f.y - f.ground;
    reticle.visible =
      f.phase === "flying" &&
      !f.auto &&
      height < 150 &&
      f.speed < 45 &&
      !!f.surface;
    reticle.position.set(f.x, f.ground + 0.135, f.z);
    reticle.material.opacity =
      0.86 * (1 - T.MathUtils.smoothstep(f.speed, 9, 45));
    contact.visible = height < 29 && !!f.surface;
    contact.material.opacity =
      0.7 * (1 - T.MathUtils.smoothstep(height, 1, 29));
    contact.position.set(f.x, f.ground + 0.11, f.z);
    contact.rotation.z = f.yaw;
    gear.position.y = T.MathUtils.smoothstep(height, 0.2, 9) * 1.2;
    gear.visible = gear.position.y < 1.2;
    exhaust.opacity = Math.min(1, f.speed / 86 + 0.14);
    if (f.phase === "docked") {
      if (before !== "docked") {
        controls.enabled = true;
        keys.clear();
        home();
      }
      controls.update();
      clearCamera(dt);
    } else follow(dt, space);
    sun.position.set(f.x - 25, f.y + 38, f.z + 25);
    sun.target.position.copy(ship.position);
    sun.color.copy(light.setHex(site.light)).lerp(sunlight, space);
    sun.intensity = T.MathUtils.lerp(
      site.id === "new-york" ? 1.65 : 3.45,
      2.6,
      space,
    );
    rim.intensity = T.MathUtils.lerp(
      site.id === "new-york" ? 1.35 : 2.4,
      2.4,
      space,
    );
    scene.environmentIntensity = 0.82 - 0.42 * space;
    renderer.clear();
    if (space > 0) {
      orbit.wind.value = time * 0.00055;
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
      sound.update(f, space);
      onData(f, local);
      lastData = now;
    }
  }
  let drag;
  const trimKeys = new Set();
  canvas.addEventListener("pointerdown", (e) => {
    if (
      f.phase !== "flying" ||
      f.speed >= 3 ||
      f.auto ||
      f.throttle > 0.05 ||
      drag
    )
      return;
    drag = e;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== drag?.pointerId) return;
    const dx = e.clientX - drag.clientX,
      dy = e.clientY - drag.clientY;
    trimKeys.clear();
    trimKeys.add("brake");
    if (Math.abs(dx) > 12) trimKeys.add(dx > 0 ? "right" : "left");
    if (Math.abs(dy) > 12) trimKeys.add(dy > 0 ? "slower" : "faster");
  });
  function stopDrag() {
    drag = null;
    trimKeys.clear();
  }
  canvas.addEventListener("lostpointercapture", stopDrag);
  window.addEventListener("blur", stopDrag);
  function idle() {
    stopDrag();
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
    sound.pause(true);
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
    land() {
      stopDrag();
      land(f);
      onData(f, site);
    },
    select(next) {
      f.target = next;
      onData(f, nearest(f));
    },
    pause(value) {
      sound.pause(value);
      paused = value;
      idle();
    },
    throttle(value) {
      stopDrag();
      f.landing = f.auto = false;
      f.throttle = Math.max(0, Math.min(1, value));
    },
    resetView() {
      if (f.phase === "docked") home();
    },
  };
}
