import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
const url = process.argv[2] || "http://127.0.0.1:4183/";
const engine = process.env.BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(
  process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {},
);
try {
  for (const [width, height, touch] of [
    [1440, 900, false],
    [390, 844, true],
    [568, 320, true],
    [3440, 1440, false],
  ]) {
    const viewport = { width, height };
    const p = await browser.newPage({
      viewport,
      screen: viewport,
      hasTouch: touch,
      deviceScaleFactor: 1,
    });
    const errors = [];
    const maps = new Set();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
      if (r.ok()) maps.add(new URL(r.url()).pathname.split("/").pop());
    });
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const button = (n) => p.getByRole("button", { name: n, exact: true });
    const destination = p.getByRole("combobox", { name: "Landing site" });
    try {
      await p.goto(url);
      await button("Launch craft").waitFor();
      const names =
        width === 1440 ? ["Aurelia", "New York", "Vesper"] : ["Aurelia"];
      for (const name of names) {
        await button("Travel to " + name).click();
        assert.equal(await p.locator("h1").textContent(), name);
        assert.equal(
          await destination.locator("option:checked").textContent(),
          name,
        );
        assert.equal(
          await button("Travel to " + name).getAttribute("aria-pressed"),
          "true",
        );
        await button("Controls").click();
        await p.getByRole("dialog").waitFor();
        await button("Close controls").click();
        await button("Fullscreen").click();
        const ext = await p.locator(".exhibit").boundingBox();
        assert.equal(ext.width, width);
        assert.ok(Math.abs(ext.height + ext.y - height) <= 1);
        assert.ok(
          (await p.locator("#view").boundingBox()).height >= height * 0.6,
        );
        await button("Launch craft").click();
        await button("Land at station").waitFor();
        const before = Number(await p.locator("#alt").textContent());
        if (touch) {
          const box = await button("Climb").boundingBox();
          assert.ok(box && box.width > 0);
          const hud = await p.locator("#hud").boundingBox();
          const pad = await p.locator("#touch").boundingBox();
          assert.ok(pad.y + pad.height <= hud.y || hud.x + hud.width <= pad.x);
          await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await p.mouse.down();
        } else {
          await p.keyboard.down("ArrowUp");
          await p.keyboard.down("ArrowRight");
        }
        await p.waitForFunction(
          (h) => Number(document.querySelector("#alt").textContent) > h + 3,
          before,
        );
        if (touch) await p.mouse.up();
        else {
          await p.keyboard.up("ArrowUp");
          await p.keyboard.up("ArrowRight");
        }
        await button("Enter orbit").click();
        await button("Approach station").waitFor();
        assert.equal(await p.locator("#state").textContent(), "Orbital flight");
        await p.waitForFunction(
          () =>
            document.querySelector("#alt").textContent === "38" &&
            Number(document.querySelector("#range").textContent) > 5,
        );
        if (width === 1440 && name === "Aurelia") {
          await button("Controls").click();
          const range = await p.locator("#range").textContent();
          await p.waitForTimeout(400);
          assert.equal(await p.locator("#range").textContent(), range);
          await button("Close controls").click();
          await p.waitForFunction(
            (d) => document.querySelector("#range").textContent !== d,
            range,
          );
        }
        if (width === 568) {
          await destination.selectOption("new-york");
          assert.equal(await p.locator("#state").textContent(), "Docked");
          assert.equal(
            await p.locator("#port").textContent(),
            "Hudson Terminal",
          );
          await button("Launch craft").click();
          await button("Enter orbit").click();
        }
        await button("Approach station").click();
        await button("Land at station").click();
        await button("Launch craft").waitFor({ timeout: 30000 });
        assert.equal(await p.locator("#state").textContent(), "Docked");
        await destination.selectOption(
          name === "Vesper" ? "aurelia" : "vesper",
        );
        assert.equal(
          await p.locator("h1").textContent(),
          name === "Vesper" ? "Aurelia" : "Vesper",
        );
        await button("Exit fullscreen").click();
        assert.equal(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
      }
      if (width === 1440) {
        for (const map of [
          "planet.webp",
          "aurelia-orbit.webp",
          "vesper-orbit.webp",
        ])
          assert.ok(maps.has(map), map);
      }
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        width + " × " + height,
        names.join(", "),
        "launch, steer, land and fullscreen",
      );
    } finally {
      await p.close();
    }
  }
  const p = await browser.newPage();
  await p.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      return t === "webgl2" ? null : orig.call(this, t, ...a);
    };
  });
  await p.goto(url);
  await p.waitForFunction(
    () => document.querySelector("#state").textContent === "Scenic view",
  );
  await p.getByRole("button", { name: "Travel to Vesper" }).click();
  assert.equal(await p.locator("h1").textContent(), "Vesper");
  assert.match(await p.locator("#description").textContent(), /WebGL 2/);
  assert.ok(await p.locator("#launch").isDisabled());
  await p.close();
  console.log("PASS scenic fallback");
} finally {
  await browser.close();
}
