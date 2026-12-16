// Start only from a user gesture. All voices share one context and fade bus.
export function flightAudio(button) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  let ctx, gain, engine, turbine, air, wind, rumble, previous;
  let enabled = !!Audio,
    paused = false;
  try {
    enabled &&= localStorage.getItem("farshore-muted") !== "yes";
  } catch {}
  function sync() {
    button.disabled = !Audio;
    button.setAttribute("aria-pressed", String(enabled));
    button.title = !Audio
      ? "Audio unavailable"
      : enabled
        ? "Mute sound (M)"
        : "Enable sound (M)";
    if (!ctx) return;
    gain.gain.setTargetAtTime(
      enabled && !paused && !document.hidden ? 0.34 : 0,
      ctx.currentTime,
      0.02,
    );
  }
  function voice(hz, level, type = "sine") {
    const node = ctx.createOscillator(),
      volume = ctx.createGain();
    node.frequency.value = hz;
    node.type = type;
    volume.gain.value = level;
    node.connect(volume).connect(gain);
    node.start();
    return { node, volume };
  }
  function start() {
    if (!enabled || !Audio) return;
    try {
      if (!ctx) {
        ctx = new Audio();
        gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(ctx.destination);
        engine = voice(48, 0, "triangle");
        turbine = voice(143, 0);
        const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const source = ctx.createBufferSource();
        source.buffer = noise;
        source.loop = true;
        air = ctx.createBiquadFilter();
        air.type = "bandpass";
        air.Q.value = 0.72;
        wind = ctx.createGain();
        wind.gain.value = 0;
        source.connect(air).connect(wind).connect(gain);
        const bass = ctx.createBiquadFilter();
        bass.frequency.value = 145;
        rumble = ctx.createGain();
        rumble.gain.value = 0;
        source.connect(bass).connect(rumble).connect(gain);
        source.start();
        sync();
      }
      if (ctx.state !== "running") ctx.resume().catch(() => {});
    } catch {
      enabled = false;
      button.disabled = true;
      button.title = "Audio unavailable";
      button.setAttribute("aria-pressed", "false");
    }
  }
  function sweep(from, to, level, length) {
    const { node, volume } = voice(from, 0);
    const t = ctx.currentTime;
    node.frequency.exponentialRampToValueAtTime(to, t + length);
    volume.gain.linearRampToValueAtTime(level, t + 0.032);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + length);
    node.stop(t + length + 0.02);
  }
  sync();
  document.addEventListener("visibilitychange", sync);
  return {
    start,
    toggle() {
      enabled = !enabled;
      try {
        localStorage.setItem("farshore-muted", enabled ? "no" : "yes");
      } catch {}
      start();
      sync();
      if (enabled && ctx) sweep(330, 495, 0.14, 0.33);
    },
    pause(value) {
      paused = value;
      sync();
    },
    update(f, space) {
      if (!ctx || !enabled) return;
      if (f.phase !== previous) {
        if (f.phase === "launching") sweep(52, 325, 0.24, 1.9);
        if (f.phase === "space") sweep(280, 560, 0.09, 0.8);
        if (f.phase === "touchdown") sweep(135, 32, 0.51, 0.52);
        previous = f.phase;
      }
      const docked = f.phase === "docked" || f.phase === "touchdown";
      const speed = Math.min(1, f.speed / 95);
      const power = docked
        ? 0
        : Math.min(
            1,
            0.16 +
              0.42 * f.throttle +
              0.36 * speed +
              (0.22 * Math.abs(f.climb)) / 12,
          );
      const set = (param, value) =>
        param.setTargetAtTime(value, ctx.currentTime, 0.11);
      set(engine.node.frequency, 43 + power * 56 + space * 12);
      set(engine.volume.gain, 0.026 + power * 0.18);
      set(turbine.node.frequency, 131 + power * 185 + speed * 37);
      set(turbine.volume.gain, power * 0.042);
      set(rumble.gain, 0.1 + power * 1.65);
      set(air.frequency, 340 + speed * 1200);
      set(wind.gain, (0.025 + 0.37 * speed + 0.09 * power) * (1 - space));
    },
  };
}
