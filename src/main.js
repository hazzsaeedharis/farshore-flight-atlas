import "./style.css";
import { flightAudio } from "./audio.js";
import { sites, bearing, range } from "./flight.js";
const $ = (id) => document.getElementById(id);
const sound = flightAudio($("sound"));
const guide = $("guide"),
  destination = $("destination"),
  canvas = $("view");
const flightKeys = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "faster",
  KeyS: "slower",
  KeyA: "left",
  KeyD: "right",
  KeyQ: "yawLeft",
  KeyE: "yawRight",
  ShiftLeft: "boost",
  ShiftRight: "boost",
  Space: "brake",
};
let viewer,
  phase = "docked",
  available = false,
  currentSite = sites[0],
  lastState = "";
const cards = sites.map((site) => {
  destination.add(new Option(site.name, site.id));
  const button = document.createElement("button");
  button.className = "card";
  button.setAttribute("aria-label", "Set course for " + site.name);
  button.innerHTML = `<img alt="" src="${import.meta.env.BASE_URL}assets/${site.id}.webp"><span class="site-code">${site.code}</span>
 <span class="info"><span><span class="type">${site.type}</span><span class="label">${site.name}</span></span><span class="target" aria-hidden="true">↗</span></span>`;
  button.onclick = () => choose(site);
  $("cards").append(button);
  return button;
});
function choose(site) {
  if (available) {
    viewer.select(site);
    canvas.focus({ preventScroll: true });
  } else present(site, site);
}
destination.onchange = () => {
  choose(sites[destination.selectedIndex]);
};
function present(site, target) {
  currentSite = site;
  destination.value = target.id;
  const docked = phase === "docked";
  const nearGround =
    docked ||
    phase === "touchdown" ||
    phase === "flying" ||
    phase === "launching";
  const display = nearGround ? site : target;
  $("name").textContent = display.name;
  $("kind").textContent = docked
    ? site.type
    : nearGround
      ? "Local flight"
      : "Destination";
  $("port").textContent = display.port;
  $("description").textContent =
    site.description +
    (canvas.hidden ? " Interactive flight requires WebGL 2." : "");
  $("sector").textContent = phase === "space" ? "Deep space" : site.sector;
  $("route").textContent = site.code + " → " + target.code;
  document.querySelector(".still").style.backgroundImage =
    'url("' + import.meta.env.BASE_URL + "assets/" + site.id + '.webp")';
  cards.forEach((card, i) => {
    const active = sites[i] === target;
    card.setAttribute("aria-pressed", String(active));
    card.querySelector(".target").textContent = active ? "✓" : "↗";
  });
}
function telemetry(f, local) {
  const docked = f.phase === "docked",
    settling = f.phase === "touchdown";
  const away = f.surface !== "Pad";
  const state = {
    docked: away ? "Landed" : "Docked",
    launching: "Lifting off",
    flying: f.landing ? "Landing" : "In flight",
    atmosphere: f.climb < 0 ? "Reentry" : "Ascent",
    space: "Spaceflight",
    touchdown: "Touchdown",
  }[f.phase];
  const signature = [
    state,
    f.auto,
    local.code,
    f.target.code,
    f.surface,
  ].join();
  if (signature !== lastState) {
    lastState = signature;
    phase = f.phase;
    present(local, f.target);
    if ((docked || settling) && away) {
      $("port").textContent = f.surface;
      $("description").textContent =
        "Take off into a hover here, or use autopilot to fly to " +
        f.target.port +
        ".";
    }
    if (f.phase === "flying" && !f.auto)
      $("port").textContent = f.surface || "No landing clearance";
    $("land").hidden = f.phase !== "flying" || f.auto;
    $("land").disabled = !f.surface;
    $("land").textContent = f.landing ? "Cancel" : "Land here";
    $("land").setAttribute("aria-pressed", String(f.landing));
    document.body.classList.toggle("flying", !docked);
    $("launch").disabled = settling;
    $("state").textContent = state;
    $("action-label").textContent = docked
      ? "Take off"
      : settling
        ? "Touchdown"
        : "Brake";
    $("assist").hidden = settling;
    $("assist").textContent = f.auto ? "Fly manually" : "Autopilot";
    $("assist").setAttribute("aria-pressed", String(f.auto));
    $("camera").hidden = !docked;
    $("hud").hidden = docked;
    $("course").hidden = docked || settling;
    $("touch").hidden = docked || settling;
    $("hint").textContent = docked
      ? "Drag to orbit · Scroll to zoom"
      : "Arrows to steer · W / S throttle · Space to brake · L to land";
    $("announce").textContent =
      state +
      " · " +
      (docked && away ? f.surface : local.port) +
      " · Destination " +
      f.target.name +
      (f.auto ? " · Autopilot" : "");
  }
  const distance = range(f, f.target);
  const angle = Math.round((-bearing(f, f.target) * 180) / Math.PI);
  $("speed").textContent = Math.round(
    Math.hypot(f.speed + f.trimZ, f.trimX) * 3.6,
  );
  const low =
    f.phase === "flying" || f.phase === "launching" || settling || docked;
  const clearance = Math.max(0, f.y - f.ground);
  $("alt-label").textContent = low ? "Height" : "Altitude";
  $("alt").textContent = Math.round(low ? clearance : f.y);
  $("climb").textContent = Math.round(f.climb);
  $("range").textContent = Math.round(distance);
  $("throttle").value = Math.round(f.throttle * 100);
  $("pointer").style.transform = "rotate(" + angle + "deg)";
  $("course-name").textContent = f.target.code + " · " + f.target.port;
  $("turn").textContent =
    distance < 10
      ? "Over pad"
      : Math.abs(angle) < 4
        ? "On course"
        : Math.abs(angle) + "° " + (angle > 0 ? "R" : "L");
  const landingCue = f.landing
    ? (f.speed > 2 ? "Braking" : "Landing") + " · " + f.surface
    : !f.surface
      ? "Move clear to land"
      : f.speed < 9
        ? f.surface + " · Hold ↓ to land"
        : f.surface + " · Brake to hover";
  if (low && !docked && !settling) {
    $("hint").textContent =
      f.speed < 3 && !f.auto && !f.landing
        ? "Hold Space + WASD or drag to move · L to land"
        : "Arrows to steer · W / S throttle · Space to brake · L to land";
  }
  $("cue").textContent = f.auto
    ? "Autopilot · Steer to take over"
    : f.blocked
      ? "Obstacle · Turn or climb ↑"
      : f.phase === "flying" &&
          (f.landing ||
            f.speed < 9 ||
            (local.id === "new-york" && f.z < local.z - 45) ||
            distance < 10)
        ? landingCue
        : Math.abs(angle) > 14
          ? "Turn " + (angle > 0 ? "right" : "left") + " toward the pad"
          : distance < f.speed / 3.5 + 4
            ? "Brake to hover"
            : distance < 140 && f.speed > 42
              ? "Reduce throttle · S"
              : distance < 1200 && f.y > distance * 0.35
                ? "Pitch down ↓ to approach"
                : f.throttle < 0.05
                  ? "Throttle up to move"
                  : distance > 1700 && f.y < 380
                    ? "Climb ↑ to 380 m for space"
                    : "Follow the arrow";
}
function failure() {
  available = false;
  canvas.hidden = true;
  phase = "docked";
  document.body.classList.remove("flying");
  for (const id of [
    "camera",
    "assist",
    "hud",
    "touch",
    "course",
    "land",
    "sound",
  ])
    $(id).hidden = true;
  $("launch").disabled = true;
  $("action-label").textContent = $("state").textContent = "Scenic view";
  $("hint").textContent = "Scenic preview";
  $("dest-title").textContent = "Landing sites";
  $("route").hidden = true;
  present(currentSite, currentSite);
}
present(currentSite, sites[1]);
try {
  const { createViewer } = await import("./viewer.js");
  viewer = createViewer(canvas, telemetry, failure, sound);
  available = true;
} catch (e) {
  console.error(e);
  failure();
}
function fly(auto) {
  if (!available) return;
  sound.start();
  if (auto || phase === "docked") viewer.depart(auto);
  else viewer.throttle(0);
  canvas.focus({ preventScroll: true });
}
$("launch").onclick = () => fly(false);
$("assist").onclick = () => fly(true);
$("sound").onclick = () => {
  sound.toggle();
  canvas.focus({ preventScroll: true });
};
$("land").onclick = () => {
  viewer?.land();
  canvas.focus({ preventScroll: true });
};
$("camera").onclick = () => viewer?.resetView();
$("throttle").oninput = (e) => viewer?.throttle(+e.target.value / 100);
$("throttle").onpointerup = () => canvas.focus({ preventScroll: true });
$("help").onclick = () => {
  guide.showModal();
  viewer?.pause(true);
};
guide.onclose = () => {
  viewer?.pause(false);
  if (available && phase !== "docked") canvas.focus({ preventScroll: true });
};
$("close").onclick = () => guide.close();
guide.addEventListener("click", (e) => {
  if (e.target === guide) {
    const r = guide.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      guide.close();
  }
});
function fullscreen(value) {
  document.body.classList.toggle("immersive", value);
  $("full").innerHTML =
    '<span aria-hidden="true">⛶</span> ' +
    (value ? "Exit fullscreen" : "Fullscreen");
  $("full").setAttribute("aria-pressed", String(value));
}
$("full").onclick = async () => {
  if (document.body.classList.contains("immersive")) {
    if (document.fullscreenElement)
      await document.exitFullscreen().catch(() => {});
    fullscreen(false);
  } else {
    fullscreen(true);
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {}
    if (phase !== "docked") canvas.focus({ preventScroll: true });
  }
};
document.addEventListener("fullscreenchange", () =>
  fullscreen(!!document.fullscreenElement),
);
window.addEventListener("keydown", (e) => {
  if (guide.open || !available || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === "Escape" && !document.fullscreenElement) {
    fullscreen(false);
    return;
  }
  if (
    e.target === destination ||
    (e.target === $("throttle") && e.key.startsWith("Arrow")) ||
    (e.code === "Space" && e.target instanceof HTMLButtonElement)
  )
    return;
  if (e.code === "KeyM" || (e.code === "KeyL" && !$("land").hidden)) {
    if (!e.repeat) $(e.code === "KeyM" ? "sound" : "land").click();
    return;
  }
  if (e.code === "KeyP" || (e.code === "Space" && phase === "docked")) {
    e.preventDefault();
    if (!e.repeat) fly(e.code === "KeyP");
    return;
  }
  const dir = flightKeys[e.code];
  if (!dir || phase === "docked" || phase === "touchdown") return;
  e.preventDefault();
  if (!e.repeat) viewer.keys.add(dir);
});
window.addEventListener("keyup", (e) =>
  viewer?.keys.delete(flightKeys[e.code]),
);
window.addEventListener("blur", () => viewer?.keys.clear());
for (const button of $("touch").querySelectorAll("button")) {
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    viewer?.keys.add(button.dataset.dir);
  });
  button.addEventListener("lostpointercapture", () =>
    viewer?.keys.delete(button.dataset.dir),
  );
}
