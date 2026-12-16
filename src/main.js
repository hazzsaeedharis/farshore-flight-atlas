import "./style.css";
import { flightAudio } from "./audio.js";
import {
  sites,
  sights,
  bearing,
  planetAhead,
  range,
  approachRadius,
} from "./flight.js";
const $ = (id) => document.getElementById(id);
const sound = flightAudio($("sound"));
const guide = $("guide"),
  picker = $("picker"),
  canvas = $("view");
const flightKeys = {
  ArrowUp: "down",
  ArrowDown: "up",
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
function fullscreen(value) {
  document.body.classList.toggle("immersive", value);
  $("full").title = value ? "Exit fullscreen" : "Fullscreen";
  $("full").setAttribute("aria-label", $("full").title);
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
    canvas.focus({ preventScroll: true });
  }
};
document.addEventListener("fullscreenchange", () =>
  fullscreen(!!document.fullscreenElement),
);
let viewer,
  phase,
  fallback = false;
const touch = matchMedia("(any-pointer: coarse)").matches;
const action = $("action");
function text(id, message) {
  if ($(id).textContent !== message) $(id).textContent = message;
}
function telemetry(f, local) {
  phase = f.phase;
  const docked = phase === "docked",
    guided = f.tour || f.auto;
  const orbit = phase === "space" || phase === "atmosphere";
  const height = Math.max(0, Math.round(f.y - (orbit ? 0 : f.ground)));
  const speed = Math.round(
    3.6 * Math.hypot(f.speed * Math.cos(f.pitch) + f.trimZ, f.trimX, f.climb),
  );
  text(
    "instruments",
    docked
      ? ""
      : speed +
          " km/h  ·  " +
          height +
          (orbit ? " m altitude" : " m above surface"),
  );
  const city = local.id === "new-york" && !orbit;
  const spot = city && f.surface !== "Pad" ? f.area || local.port : local.port;
  const surface =
    spot === "42nd Street" && f.surface === "Street" ? "Roadway" : f.surface;
  const target = f.target;
  const flying = phase === "flying";
  const distance = range(f, target);
  const angle = Math.round((-bearing(f, target) * 180) / Math.PI);
  const route =
    distance < 20
      ? "Approaching"
      : Math.abs(angle) < 5
        ? "Ahead"
        : Math.abs(angle) + "° " + (angle > 0 ? "right" : "left");
  const holding =
    phase === "atmosphere" &&
    Math.abs(f.climb) < 0.2 &&
    !f.transit &&
    !f.entering;
  const place =
    phase === "space" || (orbit && f.transit) ? target.name : local.name;
  $("sights").hidden = !city || fallback;
  text("name", place);
  const state = {
    launching: "Taking off",
    touchdown: "Touchdown",
    space: "In orbit",
    atmosphere: holding
      ? "High atmosphere"
      : f.climb > 0 || f.transit
        ? "Ascent"
        : "Approach",
    docked: f.surface === "Pad" ? local.port : "Landed",
    flying: guided
      ? f.tour
        ? "World tour"
        : "Autopilot"
      : f.landing
        ? "Landing"
        : f.speed < 3
          ? "Hover"
          : "Free flight",
  };
  text("region", state[phase]);
  let detail = spot + (surface ? " · " + surface : "");
  if (f.underBridge) detail = "Under Brooklyn Bridge · East River";
  else if (holding) {
    const ahead = planetAhead(f);
    detail = ahead
      ? ahead.name +
        " ahead · " +
        (touch ? "Drag up to travel" : "Hold W to travel")
      : "Aim at a planet and fly forward";
  } else if (phase === "atmosphere")
    detail = f.transit
      ? "Leaving " + local.name + " · To " + target.name
      : f.climb > 0
        ? "Leaving " + local.name
        : "Descending to " + local.name;
  else if (orbit)
    detail =
      route +
      " · " +
      Math.round(distance) +
      " m" +
      (distance <= approachRadius ? " · Descend" : "");
  else if (f.viewpoint) detail = "Flying to " + f.viewpoint.name;
  else if (docked && f.surface === "Pad") detail = "Ready for takeoff";
  else if (f.auto)
    detail = (city ? spot + " · " : "") + "Flying to " + target.name;
  else if (f.tour)
    detail =
      f.z > local.z - 120
        ? "Hudson River → 42nd Street"
        : spot === "Times Square"
          ? "Times Square · Broadway"
          : spot === "42nd Street"
            ? "42nd Street · Midtown Manhattan"
            : spot;
  text("detail", detail);
  const canLand = flying && !guided && (f.speed < 6 || f.landing) && f.surface;
  action.hidden = !(canLand || (docked && !guided));
  text("action", docked ? "Take off" : f.landing ? "Cancel" : "Land here");
  $("touch").hidden = guided || docked || phase === "touchdown";
  $("worlds").disabled = phase === "touchdown";
  let hint = "";
  if (guided)
    hint = orbit
      ? touch
        ? "Tap to take over"
        : "Steer to take over"
      : touch
        ? "Tap to fly"
        : "Press W or drag to fly";
  else if (phase === "space" && f.transit && f.speed < 20)
    hint = touch ? "Drag up to continue" : "W to continue · P for autopilot";
  else if (docked) hint = "Drag to look around";
  else if (f.blocked)
    hint = f.underBridge
      ? "Turn away from the pier"
      : "Climb to clear the obstacle";
  else if (f.arrived?.name === "Brooklyn Bridge")
    hint = touch
      ? "Drag up to fly under the bridge"
      : "Hold W to fly under the bridge";
  else if (f.underBridge)
    hint = touch
      ? "Drag forward to clear the span"
      : "Fly forward to clear the span";
  else if (!f.surface && f.speed < 6 && flying)
    hint = "Find a clear landing spot";
  else if (!f.landing && flying && f.speed < 3)
    hint = touch ? "Drag up to fly" : "W to fly · ↓ climb · ↑ descend";
  text("hint", hint);
  text("announce", place + " · " + $("region").textContent);
}
function show(dialog) {
  viewer?.pause(true);
  dialog.showModal();
}
for (const modal of [picker, guide]) {
  modal.onclose = () => viewer?.pause(false);
  modal.querySelector("button").onclick = () => modal.close();
  modal.onclick = (e) => {
    if (e.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      modal.close();
  };
}
$("help").onclick = () => show(guide);
$("worlds").onclick = () => show(picker);
$("sound").onclick = () => sound.toggle();
$("tour").onclick = () => {
  guide.close();
  sound.start();
  viewer.restart();
};
action.onclick = () => {
  sound.start();
  viewer.toggle();
  canvas.focus({ preventScroll: true });
};
function scenic(site) {
  text("name", site.name);
  text("region", "Scenic view");
  text("detail", "Interactive flight unavailable");
  text("instruments", "");
  document.querySelector(".still").style.backgroundImage =
    'url("' + import.meta.env.BASE_URL + "assets/" + site.id + '.webp")';
}
function failure() {
  fallback = true;
  $("sights").hidden = true;
  for (const id of ["view", "sound", "action", "touch", "help", "hint"])
    $(id).hidden = true;
  $("worlds").disabled = false;
  if (guide.open) guide.close();
  text(
    "route",
    "Choose a scenic preview. Flight requires WebGL 2 and the city map.",
  );
  scenic(sites[1]);
}
for (const site of [sites[1], sites[2], sites[0]]) {
  const button = document.createElement("button");
  button.setAttribute("aria-label", "Fly to " + site.name);
  const photo = new Image();
  photo.alt = "";
  photo.src = import.meta.env.BASE_URL + "assets/" + site.id + ".webp";
  button.innerHTML =
    "<small>" + site.type + "</small><strong>" + site.name + "</strong>";
  button.prepend(photo);
  button.onclick = () => {
    picker.close();
    if (fallback) return scenic(site);
    sound.start();
    viewer.go(site);
    canvas.focus({ preventScroll: true });
  };
  $("cards").append(button);
}
for (const sight of sights) {
  const button = document.createElement("button");
  button.textContent = sight.name;
  button.onclick = () => {
    picker.close();
    sound.start();
    viewer.go(sites[1], sight);
    canvas.focus({ preventScroll: true });
  };
  $("sights").append(button);
}
$("worlds").disabled = $("tour").disabled = true;
try {
  const { createViewer } = await import("./viewer.js");
  viewer = await createViewer(canvas, telemetry, failure, sound);
  $("worlds").disabled = $("tour").disabled = false;
  if (guide.open) viewer.pause(true);
} catch (e) {
  console.error(e);
  failure();
}
window.addEventListener("keydown", (e) => {
  if (
    guide.open ||
    picker.open ||
    !viewer ||
    fallback ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return;
  if (e.code === "Escape" && !document.fullscreenElement) {
    fullscreen(false);
    return;
  }
  if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
  if (e.key === "?") {
    show(guide);
    return;
  }
  if (e.code === "KeyM") {
    if (!e.repeat) $("sound").click();
    return;
  }
  if (e.code === "KeyL" && !action.hidden && phase === "flying") {
    if (!e.repeat) action.click();
    return;
  }
  if (e.code === "KeyP") {
    if (!e.repeat) {
      sound.start();
      viewer.autopilot();
    }
    return;
  }
  const dir = flightKeys[e.code];
  if (!dir || phase === "touchdown") return;
  e.preventDefault();
  if (e.repeat) return;
  sound.start();
  if (e.target instanceof HTMLButtonElement)
    canvas.focus({ preventScroll: true });
  if (
    phase === "docked" &&
    (e.code === "Space" || dir === "faster" || dir === "up")
  )
    viewer.toggle();
  else viewer.manual();
  viewer.keys.add(dir);
});
window.addEventListener("keyup", (e) =>
  viewer?.keys.delete(flightKeys[e.code]),
);
window.addEventListener("blur", () => viewer?.keys.clear());
for (const button of $("touch").querySelectorAll("button")) {
  button.onpointerdown = (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    sound.start();
    viewer.keys.add(button.dataset.dir);
  };
  button.onlostpointercapture = () => viewer?.keys.delete(button.dataset.dir);
}
