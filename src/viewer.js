import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { spacecraft } from "./ship.js";
import { world, sharedGlow } from "./world.js";
import { loadCity } from "./city.js";
import { cameraFraction, district, bridgePass, girderY } from "./terrain.js";
import { orbitalSky } from "./orbit.js";
import {
  parked,
  sites,
  flyover,
  travel,
  takeControl,
  launch,
  land,
  step,
  nearest,
  range,
  vacuum,
} from "./flight.js";

export async function createViewer(canvas, onData, onFailure, sound) {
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
  const city = await loadCity();
  const f = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? parked(sites[1])
      : flyover(),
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
    low = 0,
    cameraPitch = 0,
    aimOffset = 0,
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
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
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
    terrain = world(site, city);
    terrain.root.position.set(site.x, 0, site.z);
    scene.add(terrain.root);
    scene.fog = new T.FogExp2(
      site.sky,
      site.id === "new-york" ? 0.00047 : 0.0019,
    );
  }
  function begin() {
    departure.setFromVector3(camAim.subVectors(camera.position, ship.position));
    controls.enabled = false;
    heading = f.yaw;
  }
  function toggle() {
    if (f.phase === "touchdown") return;
    if (f.phase === "docked") {
      begin();
      takeControl(f);
      launch(f);
    } else if (f.auto || f.tour) takeControl(f);
    else land(f);
    onData(f, site);
  }
  function go(next, sight) {
    if (f.phase === "touchdown") return;
    if (
      f.phase === "docked" &&
      (sight || !(next === site && f.surface === "Pad"))
    )
      begin();
    travel(f, next, sight);
    onData(f, site);
  }
  const up = new T.Vector3(0, 1, 0);
  const offset = new T.Vector3();
  let cameraReach = 1;
  function clearCamera(dt) {
    if (site.id !== "new-york" || f.y > 550) {
      cameraReach = 1;
      return;
    }
    const passage = bridgePass(f.x, f.z - site.z, f.y);
    const cap = passage
      ? girderY - 2 + Math.max(0, Math.abs(passage.v) - 110)
      : Infinity;
    if (camera.position.y > cap) {
      camera.position.y = cap;
      camera.lookAt(f.phase === "docked" ? controls.target : camAim);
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
    camera.position.y = Math.min(camera.position.y, cap);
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
    const sight = f.arrived || f.viewpoint;
    const narrow = sight?.portraitYaw
      ? (sight.portraitYaw - sight.yaw) *
        (1 - T.MathUtils.smoothstep(camera.aspect, 0.6, 1.3))
      : 0;
    const delta = f.yaw + narrow - heading;
    heading +=
      Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-5 * dt));
    const scale = Math.max(1, 1.18 / camera.aspect);
    // Keep room for the destination on narrow, portrait screens.
    const side = T.MathUtils.smoothstep(camera.aspect, 0.55, 1.8);
    const approach =
      1 - T.MathUtils.smoothstep(Math.max(f.speed, f.y - f.ground), 4, 45);
    const pass = site === sites[1] && bridgePass(f.x, f.z - site.z, f.y);
    low = T.MathUtils.damp(
      low,
      site === sites[1] && f.surface === "Water"
        ? 1 - T.MathUtils.smoothstep(f.y, 1, 39)
        : 0,
      5,
      dt,
    );
    const crossing = pass
      ? 1 - T.MathUtils.smoothstep(Math.abs(pass.v), 105, 160)
      : 0;
    const hover =
      !f.auto &&
      !f.tour &&
      !f.arrived &&
      !lifting &&
      !landing &&
      !space &&
      f.throttle < 0.05 &&
      Math.abs(f.climb) < 10;
    overhead = T.MathUtils.damp(
      overhead,
      hover ? (1 - crossing) * (1 - T.MathUtils.smoothstep(f.speed, 2, 20)) : 0,
      4,
      dt,
    );
    chase.setFromVector3(
      camAim.set(
        1 + 9 * side * space,
        10 + approach * 8 + (9 + 8 * (1 - side)) * space,
        35 + 6 * space,
      ),
    );
    cameraPitch = T.MathUtils.damp(cameraPitch, f.pitch, f.auto ? 2.45 : 7, dt);
    // Pitch the chase camera toward the distant globe, even while the craft noses down.
    const distant = T.MathUtils.smoothstep(range(f, f.target), 2200, 5900);
    const correction = f.transit
      ? distant * space * (0.2 - cameraPitch * 0.23)
      : 0;
    aimOffset = T.MathUtils.damp(aimOffset, correction, 3, dt);
    chase.phi = T.MathUtils.lerp(
      chase.phi + cameraPitch * (0.65 - space * 0.43) + aimOffset,
      0.48,
      overhead,
    );
    chase.radius += overhead * 9;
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
    camera.position.y = Math.max(
      f.ground + 2,
      T.MathUtils.lerp(
        camera.position.y,
        ship.position.y + 7.5 + 3 * (scale - 1),
        Math.max(crossing, low) * (1 - blend),
      ),
    );
    camAim
      .set(
        -4 * side * space,
        3.2 + cameraPitch * 3 * (1 - blend) - (10 + 9 * (1 - side)) * space,
        -8 * (1 - blend) - 9 * space,
      )
      .applyAxisAngle(up, heading)
      .add(ship.position);
    // Frame the ground marker and the ship together even in landscape.
    camAim.lerp(ship.position, overhead * 0.94);
    camAim.addScaledVector(
      up,
      -overhead * Math.min(22, Math.max(0, f.y - f.ground)) * 0.36,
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
    if (drag && (f.auto || f.landing || f.phase === "docked")) stopDrag();
    step(
      f,
      trimKeys.size ? new Set([...keys, ...trimKeys]) : keys,
      dt,
      terrain.barriers,
    );
    const local = f.local,
      space = vacuum(f);
    if (local !== site) {
      surface(local);
      renderer.compileAsync(terrain.root, camera, scene);
    }
    if (before === "docked" && f.phase === "launching") begin();
    ship.position.set(f.x, f.y + 1.14, f.z);
    ship.rotation.set(f.pitch, f.yaw, -f.bank, "YXZ");
    const height = f.y - f.ground;
    reticle.visible =
      f.phase === "flying" &&
      !f.auto &&
      !f.arrived &&
      height < 450 &&
      !f.tour &&
      f.speed < 15 &&
      !!f.surface;
    reticle.position.set(f.x, f.ground + 0.26, f.z);
    reticle.material.opacity =
      0.86 * (1 - T.MathUtils.smoothstep(f.speed, 9, 45));
    contact.visible = height < 29 && !!f.surface;
    contact.material.opacity =
      0.7 * (1 - T.MathUtils.smoothstep(height, 1, 29));
    contact.position.set(f.x, f.ground + 0.22, f.z);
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
    } else follow(dt, T.MathUtils.smoothstep(f.y, 320, 910));
    sun.position.set(f.x - 25, f.y + 38, f.z + 25);
    sun.target.position.copy(ship.position);
    sun.color.copy(light.setHex(site.light)).lerp(sunlight, space);
    sun.intensity = T.MathUtils.lerp(
      site.id === "new-york" ? 1.65 : 3.45,
      2.6,
      space,
    );
    const neon =
      site.id === "new-york"
        ? 1 -
          T.MathUtils.smoothstep(
            Math.hypot(f.x, f.z - site.z + 1480, f.y * 2),
            50,
            270,
          )
        : 0;
    rim.color.setHex(0x8dbbff).lerp(light.setHex(0xff3f99), neon);
    rim.intensity = T.MathUtils.lerp(
      site.id === "new-york" ? 1.65 + neon * 3 : 2.4,
      2.4,
      space,
    );
    scene.environmentIntensity = 0.82 - 0.42 * space;
    renderer.clear();
    // Give the orbital textures a head start while the local sky is opaque.
    if (!orbit && (f.y > 245 || (f.auto && local !== f.target))) {
      orbit = orbitalSky();
      renderer.compileAsync(orbit.scene, camera);
    }
    const transition = T.MathUtils.smoothstep(f.y, 425, 850);
    if (transition > 0) {
      orbit.wind.value = time * 0.00055;
      orbit.stars.position.copy(camera.position);
      renderer.render(orbit.scene, camera);
      renderer.clearDepth();
    }
    terrain.root.visible = transition < 1;
    if (
      terrain.root.visible ||
      (local.id === "new-york" && f.auto && local === f.target)
    ) {
      terrain.horizon.position.copy(camera.position).sub(terrain.root.position);
      terrain.update(time, transition, f.x - site.x, f.z - site.z, f.y);
    }
    terrain.mirror?.update(renderer, scene, camera, f, time);
    renderer.render(scene, camera);
    if (now - lastData > 80 || before !== f.phase) {
      if (local.id === "new-york")
        f.area = district(city, f.x - local.x, f.z - local.z);
      sound.update(f, space);
      onData(f, local);
      lastData = now;
    }
  }
  let drag;
  const trimKeys = new Set();
  canvas.addEventListener("pointerdown", (e) => {
    sound.start();
    if (f.phase === "docked") {
      f.tour = false;
      onData(f, site);
      return;
    }
    if (f.phase === "touchdown" || drag) return;
    const slow = !f.auto && !f.tour && f.speed < 3;
    takeControl(f);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, slow };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== drag?.id) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    trimKeys.clear();
    if (drag.slow && Math.hypot(dx, dy) < 53) trimKeys.add("brake");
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
  controls.enabled = f.phase === "docked";
  ship.position.set(f.x, f.y + 1.14, f.z);
  onData(f, site);
  id = requestAnimationFrame(frame);
  return {
    keys,
    toggle,
    go,
    manual() {
      takeControl(f);
    },
    restart() {
      Object.assign(f, flyover());
      keys.clear();
      heading = overhead = low = cameraPitch = aimOffset = 0;
      controls.enabled = false;
      surface(f.local);
      onData(f, f.local);
    },
    autopilot() {
      if (f.auto || f.tour) takeControl(f);
      else go(f.target);
    },
    pause(value) {
      sound.pause(value);
      paused = value;
      idle();
    },
  };
}
