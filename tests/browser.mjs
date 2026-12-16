import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
const url = process.argv[2] || "http://127.0.0.1:4183/";
const engine = process.env.BROWSER === "webkit" ? webkit : chromium;
console.log("Testing", process.env.BROWSER_PATH || engine.name(), url);
const browser = await engine.launch(
  process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {},
);
try {
  for (const [width, height, touch] of [
    [1440, 900, false],
    [390, 844, true],
    [568, 320, true],
    [3440, 1440, false],
    [6016, 2360, false],
  ]) {
    const viewport = { width, height };
    const p = await browser.newPage({
      viewport,
      screen: viewport,
      hasTouch: touch,
      deviceScaleFactor: 1,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
    });
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const button = (name) => p.getByRole("button", { name, exact: true });
    const dest = p.getByRole("combobox", { name: "Destination" });
    const state = (value) =>
      p.waitForFunction(
        (value) => document.getElementById("state").textContent === value,
        value,
        { timeout: 85000 },
      );
    const text = (id) => p.locator("#" + id).textContent();
    try {
      await p.goto(url);
      await button("Take off").waitFor();
      await button("Set course for Vesper").click();
      assert.equal(await dest.inputValue(), "vesper");
      assert.equal(await text("name"), "Aurelia");
      await button("Fullscreen").click();
      const box = await p.locator(".exhibit").boundingBox();
      assert.equal(box.width, width);
      assert.ok(Math.abs(box.y + box.height - height) <= 1);
      assert.ok(
        (await p.locator("#view").boundingBox()).height > height * 0.55,
      );
      if (width === 1440) {
        await dest.selectOption("new-york");
        await button("Autopilot").click();
        await state("Ascent");
        await state("Spaceflight");
        await button("Controls").click();
        const before = await text("range");
        await p.waitForTimeout(330);
        assert.equal(await text("range"), before);
        await button("Close controls").click();
        await p.keyboard.down("ArrowRight");
        await button("Autopilot").waitFor();
        await p.keyboard.up("ArrowRight");
        await dest.selectOption("vesper");
        assert.equal(await text("state"), "Spaceflight");
        assert.ok(+(await text("range")) > 1000);
        await button("Autopilot").click();
        await state("Reentry");
        await state("Touchdown");
        await state("Docked");
        assert.equal(await text("port"), "Ashfall Outpost");
        assert.equal(await text("speed"), "0");
        assert.equal(await text("alt"), "0");
        console.log(
          "PASS manual takeover, in-space reroute, reentry and touchdown",
        );
      } else if (touch) {
        await dest.selectOption("aurelia");
        await button("Take off").click();
        await p.locator("#launch").waitFor();
        const hud = await p.locator("#hud").boundingBox(),
          pad = await p.locator("#touch").boundingBox();
        assert.ok(pad.y + pad.height <= hud.y || hud.x + hud.width <= pad.x);
        await p.locator("#launch").click();
        await state("In flight");
        const hold = async (n) => {
          const b = await button(n).boundingBox();
          await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          await p.mouse.down();
        };
        await hold("Climb");
        await p.waitForFunction(
          () => +document.getElementById("alt").textContent > 16,
        );
        await p.mouse.up();
        await hold("Descend");
        await state("Touchdown");
        await p.mouse.up();
        await state("Docked");
        assert.equal(await text("name"), "Aurelia");
      } else {
        await button("Take off").click();
        await state("In flight");
        await p.keyboard.down("w");
        await p.keyboard.down("ArrowUp");
        await p.waitForFunction(
          () => +document.getElementById("alt").textContent > 25,
        );
        await p.keyboard.up("w");
        await p.keyboard.up("ArrowUp");
        assert.ok(+(await text("speed")) > 25);
        await p.keyboard.down("Space");
        await p.waitForFunction(
          () => +document.getElementById("speed").textContent < 4,
        );
        await p.keyboard.up("Space");
        await p.setViewportSize({ width: 1280, height: 720 });
        await p.waitForFunction(
          () => document.getElementById("view").width === 1280,
        );
      }
      await button("Exit fullscreen").click();
      await button("Fullscreen").waitFor();
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        width + " × " + height,
        touch
          ? "touch takeoff, hover and manual landing"
          : "flight controls and fullscreen",
      );
    } finally {
      await p.close();
    }
  }
  const p = await browser.newPage();
  await p.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      return t === "webgl2" ? null : get.call(this, t, ...a);
    };
  });
  await p.goto(url);
  await p.waitForFunction(
    () => document.querySelector("#state").textContent === "Scenic view",
  );
  await p.getByRole("button", { name: "Set course for Vesper" }).click();
  assert.equal(await p.locator("h1").textContent(), "Vesper");
  assert.match(await p.locator("#description").textContent(), /WebGL 2/);
  assert.ok(await p.locator("#launch").isDisabled());
  await p.close();
  console.log("PASS scenic fallback");
} finally {
  await browser.close();
}
