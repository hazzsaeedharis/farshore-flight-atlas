import "./style.css";
import { sites, bearing, range } from "./flight.js";
const $ = (id) => document.getElementById(id);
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
  if (available) viewer.select(site);
  else present(site, site);
}
destination.onchange = () => {
  choose(sites[destination.selectedIndex]);
  if (phase !== "docked") canvas.focus({ preventScroll: true });
};
function present(site, target) {
  currentSite = site;
  destination.value = target.id;
  const docked = phase === "docked";
  const display = docked || phase === "touchdown" ? site : target;
  $("name").textContent = display.name;
  $("kind").textContent = docked ? site.type : "Destination";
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
  const state = {
    docked: "Docked",
    launching: "Lifting off",
    flying: "In flight",
    atmosphere: f.climb < 0 ? "Reentry" : "Ascent",
    space: "Spaceflight",
    touchdown: "Touchdown",
  }[f.phase];
  const signature = [state, f.auto, local.code, f.target.code].join();
  if (signature !== lastState) {
    lastState = signature;
    phase = f.phase;
    present(local, f.target);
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
      : "Arrows to steer · W / S throttle · Space to brake";
    $("announce").textContent =
      state +
      " · " +
      local.port +
      " · Destination " +
      f.target.name +
      (f.auto ? " · Autopilot" : "");
  }
  const distance = range(f, f.target);
  const angle = Math.round((-bearing(f, f.target) * 180) / Math.PI);
  $("speed").textContent = Math.round(f.speed * 3.6);
  $("alt").textContent = Math.round(f.y);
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
  $("cue").textContent = f.auto
    ? "Autopilot · Steer to take over"
    : distance < 10
      ? f.speed >= 9
        ? "Brake to hover"
        : Math.abs(f.bank) > 0.23
          ? "Level wings"
          : "Hold ↓ to land"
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
  for (const id of ["camera", "assist", "hud", "touch", "course"])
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
  viewer = createViewer(canvas, telemetry, failure);
  available = true;
} catch (e) {
  console.error(e);
  failure();
}
function fly(auto) {
  if (!available) return;
  if (auto || phase === "docked") viewer.depart(auto);
  else viewer.throttle(0);
  canvas.focus({ preventScroll: true });
}
$("launch").onclick = () => fly(false);
$("assist").onclick = () => fly(true);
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
