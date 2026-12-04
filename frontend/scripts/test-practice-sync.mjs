import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = new URL(process.env.BIJOUX_TEST_URL ?? "http://127.0.0.1:3000").origin;
const clip = (name) => fileURLToPath(new URL("../.." + "/backend/static/videos/" + name, import.meta.url));
const first = clip("Plie_Ex.mp4");
const second = clip("ronde_Ex.mp4");
const browser = await chromium.launch(process.env.BIJOUX_CHROME_PATH
  ? { executablePath: process.env.BIJOUX_CHROME_PATH } : { channel: "chrome" });
const video = ".practice-composite video";
const approximate = (actual, expected, tolerance = 0.06) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected}, got ${actual}`);

async function fillRange(page, label, start, end) {
  const editor = page.getByRole("group", { name: label + "のトリミング", exact: true });
  for (const [edge, value] of [["開始", start], ["終了", end]]) {
    const input = editor.getByLabel(edge + "（秒）", { exact: true });
    await input.fill(String(value));
    await input.press("Enter");
  }
  return editor;
}

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 900 }]) {
    const mobile = viewport.width < 500;
    const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play;
      window.syncStarts = [];
      HTMLMediaElement.prototype.play = function () {
        if (this.closest(".practice-composite")) {
          const clips = [...document.querySelectorAll(".practice-composite video")];
          window.syncStarts.push({ side: clips.indexOf(this), times: clips.map((clip) => clip.currentTime),
            seeking: clips.map((clip) => clip.seeking) });
        }
        return play.call(this);
      };
    });
    await page.goto(root + "/compare");
    await page.getByLabel("お手本動画", { exact: true }).setInputFiles(first);
    await page.getByLabel("自分の動画", { exact: true }).setInputFiles(second);
    await page.waitForFunction(() => [...document.querySelectorAll(".practice-composite video")]
      .filter((element) => element.readyState >= 1).length === 2);
    const actual = await page.locator(video).evaluateAll((items) => items.map((item) => item.duration));
    assert(Math.abs(actual[0] - actual[1]) > 0.1, "fixture videos must differ in length");
    const model = await fillRange(page, "お手本", 0.5, 3.5);
    const own = await fillRange(page, "自分", 0.75, 3.15);
    await page.locator(".trim-strip img").last().waitFor();
    const startHandle = model.locator('.trim-handle[data-edge="start"]');
    await startHandle.scrollIntoViewIfNeeded();
    const handle = await startHandle.boundingBox();
    assert(handle);
    if (mobile) {
      const session = await page.context().newCDPSession(page);
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: handle.x + 5, y: handle.y + 10 }] });
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: handle.x + 30, y: handle.y + 10 }] });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await session.detach();
    } else {
      await page.mouse.move(handle.x + 5, handle.y + 10);
      await page.mouse.down();
      await page.mouse.move(handle.x + 18, handle.y + 10, { steps: 4 });
      await page.mouse.up();
    }
    assert(Number(await model.getByLabel("開始（秒）", { exact: true }).inputValue()) > 0.5);
    await fillRange(page, "お手本", 0.5, 3.5);
    const preview = page.locator(".practice-previews video").first();
    for (const [edge, position] of [["開始", 0.65], ["終了", 3.35]]) {
      await preview.evaluate((clip, at) => { clip.currentTime = at; }, position);
      await page.waitForFunction((at) => {
        const clip = document.querySelector(".practice-previews video");
        return !clip.seeking && Math.abs(clip.currentTime - at) < 0.02;
      }, position);
      await model.getByRole("button", { name: `現在位置を${edge}にする` }).click();
      approximate(Number(await model.getByLabel(edge + "（秒）", { exact: true }).inputValue()), position, 0.015);
    }
    await fillRange(page, "お手本", 0.5, 3.5);
    await model.getByRole("button", { name: "この動画の編集を保存" }).click();
    await own.getByRole("button", { name: "この動画の編集を保存" }).click();
    const playing = () => page.waitForFunction(() => [...document.querySelectorAll(".practice-composite video")].every((clip) => !clip.paused));
    const paused = () => page.waitForFunction(() => [...document.querySelectorAll(".practice-composite video")].every((clip) => clip.paused && !clip.seeking));
    const times = () => page.locator(video).evaluateAll((clips) => clips.map((clip) => clip.currentTime));
    const rates = () => page.locator(video).evaluateAll((clips) => clips.map((clip) => clip.playbackRate));
    const play = page.getByRole("button", { name: "同期再生", exact: true });
    const pause = page.getByRole("button", { name: "一時停止", exact: true });
    const beginning = page.getByRole("button", { name: "最初に戻す", exact: true });
    await play.click();
    await playing();
    const firstCalls = await page.evaluate(() => window.syncStarts.slice(0, 2));
    assert.deepEqual(firstCalls.map(({ side }) => side), [0, 1]);
    for (const call of firstCalls) {
      assert.deepEqual(call.seeking, [false, false]);
      approximate(call.times[0], 0.5);
      approximate(call.times[1], 0.75);
    }
    await page.waitForFunction(() => document.querySelector(".practice-composite video").currentTime >= 0.9);
    await pause.click();
    await paused();
    const stopped = await times();
    await page.getByLabel("比較表示").selectOption("side");
    assert.equal(await page.locator(".practice-composite").getAttribute("data-layout"), "side");
    assert.deepEqual(await times(), stopped);
    await page.evaluate(() => { window.syncStarts.length = 0; });
    await play.click();
    await playing();
    const resumed = await page.evaluate(() => window.syncStarts[0]);
    approximate(resumed.times[0], stopped[0]);
    approximate(resumed.times[1], 0.75 + stopped[0] - 0.5);
    await pause.click();
    await beginning.click();
    await paused();
    const reset = await times();
    approximate(reset[0], 0.5);
    approximate(reset[1], 0.75);
    await page.getByLabel("比較モード").selectOption("normal");
    await play.click();
    await playing();
    assert.deepEqual(await rates(), [1, 1]);
    await page.getByLabel("比較表示").selectOption("overlay");
    await playing();
    await paused();
    const normalEnd = await times();
    approximate(normalEnd[0], 2.9);
    approximate(normalEnd[1], 3.15);
    await page.getByLabel("全体の再生速度").selectOption("0.5");
    await play.click();
    await playing();
    assert.deepEqual(await rates(), [0.5, 0.5]);
    await pause.click();
    await page.getByLabel("全体の再生速度").selectOption("1");

    await page.getByLabel("比較モード").selectOption("equal");
    const scrubber = page.getByRole("slider", { name: /お手本の再生位置/ });
    await scrubber.fill("1");
    await page.waitForFunction(() => {
      const clips = [...document.querySelectorAll(".practice-composite video")];
      return clips.every((clip) => !clip.seeking) && Math.abs(clips[0].currentTime - 1) < 0.03;
    });
    const middle = await times();
    approximate(middle[0], 1);
    approximate(middle[1], 1.15);

    await play.click();
    await playing();
    const equalRates = await rates();
    approximate(equalRates[0], 1, 0.001);
    approximate(equalRates[1], 0.8, 0.001);
    await paused();
    const end = await times();
    approximate(end[0], 3.5);
    approximate(end[1], 3.15);
    await page.getByLabel("基準動画").selectOption("own");
    await page.getByLabel("同期区間をループ").check();
    await play.click();
    await page.waitForFunction(() => {
      const driver = document.querySelector(".practice-composite video");
      return driver && driver.currentTime >= 3.25 && !driver.paused;
    });
    await page.waitForFunction(() => {
      const [driver, follower] = document.querySelectorAll(".practice-composite video");
      return driver && driver.currentTime < 0.9 && follower.currentTime < 1.7 && !driver.paused;
    });
    const reverseRates = await rates();
    approximate(reverseRates[0], 1.25, 0.001);
    approximate(reverseRates[1], 1, 0.001);
    await pause.click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await page.reload();
    await page.getByLabel("お手本動画", { exact: true }).setInputFiles(first);
    await page.getByLabel("自分の動画", { exact: true }).setInputFiles(second);
    await page.waitForFunction(() => [...document.querySelectorAll(".trim-editor input[type=number]")]
      .map((input) => Number(input.value)).join(",") === "0.5,3.5,0.75,3.15");
    assert.equal(await page.getByLabel("比較モード").inputValue(), "manual");
    await scrubber.fill("1");
    await page.getByRole("button", { name: "次へ 1/30秒" }).click();
    approximate(Number(await scrubber.inputValue()), 1 + 1 / 30, 0.008);
    approximate(await page.locator(video).nth(1).evaluate((item) => item.currentTime), 1.25 + 1 / 30);
    await page.getByRole("slider", { name: /自分の動画の透明度/ }).fill("25");
    assert.equal(await page.locator(video).nth(1).evaluate((item) => item.style.opacity), "0.25");
    await page.getByRole("checkbox", { name: "自分の動画を左右反転" }).check();
    assert.equal(await page.locator(video).nth(1).getAttribute("data-mirrored"), "true");
    const restored = page.getByRole("group", { name: "お手本のトリミング", exact: true });
    await restored.getByRole("button", { name: "編集をリセット" }).click();
    assert.equal(Number(await restored.getByLabel("開始（秒）", { exact: true }).inputValue()), 0);
    approximate(Number(await restored.getByLabel("終了（秒）", { exact: true }).inputValue()), actual[0], 0.01);
    assert.deepEqual(errors, []);
    console.log(`${viewport.width}px: real videos ${actual.map((time) => time.toFixed(2)).join("s vs ")}s; non-zero seek before play, pause and resume, start/end, 0.8× rate, both layouts, loop and restore passed`);
    await page.close();
  }
} finally { await browser.close(); }
