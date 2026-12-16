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
      reducedMotion: width === 3440 ? "reduce" : "no-preference",
    });
    const errors = [];
    // Sample the game output immediately before the speakers, even in headless mode.
    if (width === 1440)
      await p.addInitScript(() => {
        const connect = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function (target, ...args) {
          if (target === this.context.destination) {
            const meter = this.context.createAnalyser();
            connect.call(this, meter);
            const samples = new Float32Array(meter.fftSize);
            window.outputLevel = () => {
              meter.getFloatTimeDomainData(samples);
              return Math.max(...samples.map(Math.abs));
            };
          }
          return connect.call(this, target, ...args);
        };
      });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
    });
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const button = (name) => p.getByRole("button", { name, exact: true });
    const region = (name) =>
      p.waitForFunction(
        (name) => document.querySelector("#region").textContent === name,
        name,
        { timeout: 85000 },
      );
    const text = (id) => p.locator("#" + id).textContent();
    const choose = async (name) => {
      await button("Worlds").click();
      await p.waitForFunction(() =>
        [...document.querySelectorAll("#cards img")].every(
          (i) => i.naturalWidth > 0,
        ),
      );
      await button("Fly to " + name).click();
    };
    try {
      await p.goto(url);
      await region(width === 3440 ? "Hudson Terminal" : "World tour");
      assert.equal(await text("name"), "New York");
      assert.equal(await button("Brake").count(), 0);
      await button("Fullscreen").click();
      const bounds = await p.locator("#view").boundingBox();
      assert.equal(bounds.width, width);
      assert.ok(Math.abs(bounds.height - height) < 2);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      const sound = button("Sound");
      if (width === 1440) {
        assert.equal(await sound.getAttribute("aria-pressed"), "true");
        await p.waitForFunction(() =>
          document
            .querySelector("#detail")
            .textContent.startsWith("42nd Street"),
        );
        await p.keyboard.down("w");
        await region("Free flight");
        await p.waitForFunction(() => window.outputLevel?.() > 0.005);
        await p.keyboard.press("m");
        await p.waitForFunction(() => window.outputLevel() < 0.0001);
        assert.equal(await sound.getAttribute("aria-pressed"), "false");
        await sound.click();
        await p.waitForFunction(() => window.outputLevel() > 0.005);
        await p.waitForTimeout(10600);
        await p.keyboard.up("w");
        await region("Hover");
        await button("Controls").click();
        await p.waitForFunction(() => window.outputLevel() < 0.0001);
        await button("Close controls").click();
        await p.waitForFunction(() => window.outputLevel() > 0.005);
        await p.keyboard.press("l");
        await region("Landing");
        await button("Cancel").click();
        await region("Hover");
        await button("Land here").click();
        await region("Landed");
        assert.match(await text("detail"), /42nd Street · Roadway/);
        await button("Take off").click();
        await region("Hover");
        assert.match(await text("instruments"), /0 km\/h +· +14 m/);
        console.log(
          "PASS flyover, takeover, audio, pause, release to hover, street landing and relaunch",
        );
        await choose("Vesper");
        await region("In orbit");
        assert.equal(await text("name"), "Vesper");
        await p.keyboard.down("ArrowUp");
        await p.waitForTimeout(2100);
        await p.keyboard.up("ArrowUp");
        assert.equal(await text("region"), "In orbit");
        assert.equal(await button("Central Park").count(), 0);
        await choose("Aurelia");
        assert.equal(await text("name"), "Aurelia");
        await region("Caldera Station");
        await button("Take off").click();
        await region("Hover");
        await p.keyboard.down("ArrowDown");
        await p.waitForFunction(() => {
          const [speed, height] = document
            .querySelector("#instruments")
            .textContent.split("·")
            .map((v) => parseInt(v, 10));
          return speed > 25 && height > 18;
        });
        await p.keyboard.up("ArrowDown");
        await p.keyboard.down("ArrowUp");
        await region("Caldera Station");
        await p.keyboard.up("ArrowUp");
        console.log(
          "PASS interplanetary flight, rerouting and manual touchdown",
        );
      } else if (touch) {
        await button("Worlds").tap();
        for (const name of [
          "Statue of Liberty",
          "Brooklyn Bridge",
          "Central Park",
        ]) {
          const target = button(name);
          await target.scrollIntoViewIfNeeded();
          const rect = await target.boundingBox();
          assert.ok(
            rect.x >= 0 &&
              rect.x + rect.width <= width &&
              rect.y >= 0 &&
              rect.y + rect.height <= height,
          );
        }
        await button("Close worlds").tap();
        await p.touchscreen.tap(width * 0.5, height * 0.48);
        await region("Hover");
        const climb = await button("Climb").boundingBox();
        const descend = await button("Descend").boundingBox();
        const land = await button("Land here").boundingBox();
        assert.ok(
          climb.y + climb.height < descend.y &&
            descend.y + descend.height <= land.y,
        );
        await p.mouse.move(climb.x + 10, climb.y + 15);
        const initial = await text("instruments");
        await p.mouse.down();
        await p.waitForFunction(
          (before) =>
            document.querySelector("#instruments").textContent !== before,
          initial,
        );
        await p.mouse.up();
        await button("Land here").tap();
        await region("Landed");
        await button("Take off").tap();
        await region("Hover");
        await p.mouse.move(width * 0.5, height * 0.6);
        await p.mouse.down();
        await p.mouse.move(width * 0.5, height * 0.2);
        await region("Free flight");
        await p.mouse.up();
        await region("Hover");
      } else {
        if (width === 3440) {
          await button("Controls").click();
          await button("Restart world tour").click();
          await region("World tour");
        }
        await p.keyboard.down("w");
        await region("Free flight");
        await p.keyboard.up("w");
        await region("Hover");
        await p.setViewportSize({ width: 1280, height: 720 });
        await p.waitForFunction(
          () => document.getElementById("view").width === 1280,
        );
      }
      await button("Exit fullscreen").click();
      await button("Fullscreen").waitFor();
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        width + " × " + height,
        touch ? "touch steering and landing" : "flight controls and fullscreen",
      );
    } catch (error) {
      console.log(errors, await p.locator("footer").innerText());
      throw error;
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
    () => document.querySelector("#region").textContent === "Scenic view",
  );
  await p.getByRole("button", { name: "Worlds" }).click();
  await p.getByRole("button", { name: "Fly to Vesper" }).click();
  assert.equal(await p.locator("h1").textContent(), "Vesper");
  assert.match(await p.locator("#detail").textContent(), /unavailable/);
  assert.ok(await p.locator("#action").isHidden());
  await p.close();
  console.log("PASS scenic fallback");
} finally {
  await browser.close();
}
