import "./style.css";
import { sites } from "./flight.js";
const $ = (id) => document.getElementById(id);
const guide = $("guide"),
  destination = $("destination"),
  canvas = $("view"),
  flightKeys = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    w: "up",
    s: "down",
    a: "left",
    d: "right",
  };
let selected = sites[0],
  viewer = null,
  phase = "docked",
  available = false;
const cards = sites.map((site) => {
  destination.add(new Option(site.name, site.id));
  const button = document.createElement("button");
  button.className = "card";
  button.setAttribute("aria-label", "Travel to " + site.name);
  button.innerHTML =
    '<img alt="" src="' +
    import.meta.env.BASE_URL +
    "assets/" +
    site.id +
    '.webp"><span class="site-code">' +
    site.code +
    '</span><span class="info"><span><span class="type">' +
    site.type +
    '</span><span class="label">' +
    site.name +
    '</span></span><span class="target" aria-hidden="true">↗</span></span>';
  button.onclick = () => choose(site);
  $("cards").append(button);
  return button;
});
destination.onchange = () => choose(sites[destination.selectedIndex]);
function showPhase(value) {
  phase = value;
  const docked = value === "docked",
    flying = value === "flying" || value === "orbit";
  document.body.classList.toggle("flying", !docked);
  $("launch").disabled = !available || (!docked && !flying);
  $("action-label").textContent = !available
    ? "Scenic view"
    : {
        docked: "Launch craft",
        launching: "Lifting off",
        flying: "Land at station",
        returning: "Landing…",
        orbit: "Approach station",
      }[value];
  $("state").textContent = !available
    ? "Scenic view"
    : {
        docked: "Docked",
        launching: "Departure",
        flying: "In flight",
        returning: "Approach",
        orbit: "Orbital flight",
      }[value];
  $("hud").hidden = docked;
  $("touch").hidden = !flying;
  $("orbit").hidden = value !== "flying";
  $("alt-label").textContent =
    value === "orbit" ? "Local height" : "Height above pad";
  $("range-label").textContent =
    value === "orbit" ? "Transfer range" : "Pad range";
  $("sector").textContent =
    selected.sector + (value === "orbit" ? " / Orbit" : "");
  $("camera").hidden = !available || !docked;
  $("hint").textContent = !available
    ? "Scenic preview"
    : docked
      ? "Drag to orbit · Scroll to zoom"
      : flying
        ? "Arrows to steer · W A S D supported"
        : value === "launching"
          ? "Lifting off"
          : "Guided approach";
  if (docked) $("throttle").value = "40";
  $("announce").textContent = selected.port + " · " + $("state").textContent;
}
function choose(site) {
  selected = site;
  destination.value = site.id;
  for (const [id, value] of Object.entries({
    name: site.name,
    kind: site.type,
    port: site.port,
    sector: site.sector,
    description:
      site.description +
      (canvas.hidden ? " Interactive flight requires WebGL 2." : ""),
  }))
    $(id).textContent = value;
  document.querySelector(".still").style.backgroundImage =
    'url("' + import.meta.env.BASE_URL + "assets/" + site.id + '.webp")';
  cards.forEach((card, i) => {
    const active = sites[i] === site;
    card.setAttribute("aria-pressed", String(active));
    card.querySelector(".target").textContent = active ? "✓" : "↗";
  });
  if (viewer && available) viewer.select(site);
  else showPhase("docked");
}
function failure() {
  available = false;
  canvas.hidden = true;
  choose(selected);
}
function telemetry(v, h, d) {
  $("speed").textContent = v;
  $("alt").textContent = h;
  $("range").textContent = d;
}
choose(selected);
$("action-label").textContent = "Loading craft";
try {
  const { createViewer } = await import("./viewer.js");
  available = true;
  viewer = createViewer(canvas, selected, showPhase, telemetry, failure);
  showPhase("docked");
} catch (e) {
  console.error(e);
  failure();
}
$("launch").onclick = () => {
  if (!available) return;
  if (phase === "docked") viewer.depart();
  else if (phase === "orbit") viewer.transfer();
  else viewer.land();
  canvas.focus({ preventScroll: true });
};
$("orbit").onclick = () => {
  viewer?.transfer();
  canvas.focus({ preventScroll: true });
};
$("camera").onclick = () => viewer?.resetView();
$("throttle").oninput = (e) => viewer?.throttle(+e.target.value / 100);
$("help").onclick = () => {
  guide.showModal();
  viewer?.pause(true);
};
guide.onclose = () => viewer?.pause(false);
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
    if (phase === "flying" || phase === "orbit")
      canvas.focus({ preventScroll: true });
  }
};
document.addEventListener("fullscreenchange", () =>
  fullscreen(!!document.fullscreenElement),
);
window.addEventListener("keydown", (e) => {
  if (guide.open) return;
  if (e.key === "Escape" && !document.fullscreenElement) {
    fullscreen(false);
    return;
  }
  const dir = flightKeys[e.key];
  if (
    !dir ||
    (phase !== "flying" && phase !== "orbit") ||
    e.target === destination ||
    (e.target === $("throttle") && e.key.startsWith("Arrow")) ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return;
  e.preventDefault();
  viewer?.keys.add(dir);
});
window.addEventListener("keyup", (e) => viewer?.keys.delete(flightKeys[e.key]));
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
