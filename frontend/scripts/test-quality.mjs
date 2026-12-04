import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const base = new URL(process.env.BIJOUX_TEST_URL ?? "http://127.0.0.1:3000").origin;
const api = new URL(process.env.BIJOUX_TEST_API ?? "http://localhost:8000").origin;
const browser = await chromium.launch({
  ...(process.env.BIJOUX_CHROME_PATH ? { executablePath: process.env.BIJOUX_CHROME_PATH } : { channel: "chrome" }),
});
const pages = readdirSync(new URL("../app", import.meta.url), { recursive: true })
  .filter((name) => /(^|[\\/])page\.tsx$/.test(name) && !name.includes("["))
  .map((name) => "/" + name.replaceAll("\\", "/").replace(/\/?page\.tsx$/, ""));
pages.push(...["36044424", "36434768", "25596964", "22374636"].map((id) => "/science/" + id));

async function fixture(context) {
  let attempts = 0;
  await context.route(api + "/pas", (route) => {
    attempts++;
    return route.fulfill({ status: attempts === 1 ? 503 : 200,
      headers: { "Access-Control-Allow-Origin": base }, json: attempts === 1 ? {} : [{
        id: 1, french: "Plié", japanese: "プリエ", french_meaning: "曲げる",
        meaning: "膝を曲げる", movement: "浅く曲げて戻す", caution: "無理に外へ開かない",
        used_scene: "バーレッスン", sample_video_url: null,
      }] });
  });
  await context.route(api + "/quiz", (route) => route.fulfill({
    headers: { "Access-Control-Allow-Origin": base },
    json: [{ id: 1, question: "プリエの意味は？", choices: ["膝を曲げる", "足を伸ばす"] }],
  }));
}

try {
  for (const viewport of [{ width: 360, height: 800 }, { width: 1440, height: 900 }]) {
    const context = await browser.newContext({ viewport, timezoneId: "Asia/Tokyo" });
    await fixture(context);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    const links = new Set();
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(base);
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), "本文へ移動");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "main-content");
    await page.getByRole("button", { name: "今はスキップ" }).click();
    await page.reload();
    await page.getByRole("button", { name: "利用目的を変更" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "今はスキップ" }).count(), 0);
    await page.getByRole("button", { name: "利用目的を変更" }).click();
    await page.getByRole("button", { name: "科学論文・健康情報の閲覧" }).click();
    await page.getByRole("heading", { name: "運動と休息の研究" }).waitFor();
    assert(await page.evaluate(() => document.querySelector(".science-section").compareDocumentPosition(
      document.querySelector(".weekly-goal")) & Node.DOCUMENT_POSITION_FOLLOWING));
    await page.reload();
    await page.getByRole("heading", { name: "運動と休息の研究" }).waitFor();
    await page.getByRole("button", { name: "利用目的を変更" }).click();
    await page.getByRole("button", { name: "研究・仕事中の運動休憩" }).click();
    assert.equal(await page.getByRole("link", { name: "休憩メニューを選ぶ" }).getAttribute("href"), "/pause#pause-menu");
    await page.getByRole("textbox", { name: "今週の目標" }).fill("テスト用の練習目標");
    await page.getByRole("button", { name: "目標を保存" }).click();
    await page.getByText("この端末に保存しました。", { exact: true }).waitFor();
    await page.reload();
    assert.equal(await page.getByRole("textbox", { name: "今週の目標" }).inputValue(), "テスト用の練習目標");

    await page.goto(base + "/learn");
    await page.getByRole("alert").getByRole("button", { name: "再読み込み" }).click();
    await page.getByRole("searchbox").fill("plie");
    const entry = page.locator("article").filter({ has: page.getByRole("heading", { name: "Plié", exact: true }) });
    await entry.waitFor();
    assert.equal(await page.locator(".dictionary img, .dictionary video").count(), 0);
    await entry.getByRole("button", { name: "お気に入り", exact: true }).click();
    await page.getByRole("checkbox", { name: "お気に入りのみ" }).check();
    await page.getByLabel("カテゴリー").selectOption("基本動作");
    await page.getByLabel("難易度").selectOption("入門");
    await page.getByLabel("アルファベット順").selectOption("desc");
    await entry.getByText("用語の詳細", { exact: true }).click();
    const journalLink = await entry.getByRole("link", { name: "日記に用語を使う" }).getAttribute("href");
    await entry.getByRole("link", { name: "この用語のクイズ" }).click();
    await page.getByRole("heading", { name: /Plié（プリエ）/ }).waitFor();
    await page.getByText("膝を曲げる動作。", { exact: true }).click();
    await page.getByRole("button", { name: "回答する" }).click();
    await page.getByText("正解です！", { exact: true }).waitFor();
    await page.goto(base + journalLink);
    await page.getByRole("button", { name: "日記に「プリエ」を挿入" }).click();
    assert.equal(await page.getByRole("textbox", { name: "レッスン日記の内容" }).inputValue(), "Plié（プリエ）");
    await page.goto(base + "/learn");
    await page.getByRole("checkbox", { name: "お気に入りのみ" }).check();
    await entry.waitFor();
    await entry.getByRole("button", { name: "お気に入り", exact: true }).click();
    await page.getByRole("checkbox", { name: "お気に入りのみ" }).uncheck();
    await page.getByRole("searchbox").fill("未知の用語");
    await page.getByText("この検索に一致するパはありません。").waitFor();

    await page.goto(base + "/compare");
    await page.getByRole("button", { name: "保存済みの分析を開く" }).click();
    await page.getByRole("heading", { name: "関節角度" }).waitFor();
    const clip = fileURLToPath(new URL("../../backend/static/videos/Plie_Ex.mp4", import.meta.url));
    await page.getByLabel("お手本動画", { exact: true }).setInputFiles(clip);
    await page.getByLabel("自分の動画", { exact: true }).setInputFiles(clip);
    const position = page.getByRole("slider", { name: /お手本の再生位置/ });
    await page.waitForFunction(() => {
      const scrubber = document.querySelector(".practice-control-set input[type=range]");
      return scrubber && !scrubber.matches(":disabled") && Number(scrubber.max) >= 3;
    });
    await position.fill("3");
    assert.equal(Number(await position.inputValue()), 3);

    await page.goto(base + "/logs#new-log");
    await page.getByRole("textbox", { name: "レッスン日記の内容" }).fill("テスト用の練習日記");
    await page.getByRole("button", { name: "記録する", exact: true }).click();
    await page.getByText("テスト用の練習日記", { exact: true }).waitFor();
    await page.goto(base + "/growth/calendar");
    await page.getByText("テスト用の練習日記", { exact: true }).waitFor();

    await page.goto(base + "/pause");
    await page.clock.install({ time: new Date("2026-12-04T12:00:00+09:00") });
    const reminder = page.locator('section[aria-labelledby="pause-settings"]');
    await reminder.getByLabel("通知間隔").selectOption("30");
    await reminder.getByLabel("開始時刻").fill("00:00");
    await reminder.getByLabel("終了時刻").fill("23:59");
    for (const weekday of await reminder.getByRole("checkbox").all()) await weekday.check();
    await reminder.getByRole("button", { name: "タイマーを開始" }).click();
    await reminder.getByRole("timer").waitFor();
    const reminderTime = () => page.evaluate(() => JSON.parse(localStorage.getItem("bijoux-pause-v1") ?? "{}").reminder?.at);
    const initialReminder = await reminderTime();
    await reminder.getByRole("button", { name: "15分延期" }).click();
    assert.equal((await reminderTime()) - initialReminder, 15 * 60 * 1000);
    await reminder.getByRole("button", { name: "一時停止" }).click();
    await reminder.getByText("一時停止中", { exact: true }).waitFor();
    await page.getByRole("button", { name: "運動を始める", exact: true }).click();
    await page.getByRole("timer", { name: "残り時間" }).waitFor();
    await page.getByRole("button", { name: "中止する" }).click();
    await page.getByRole("button", { name: "運動を始める", exact: true }).waitFor();
    await page.getByRole("button", { name: "運動を始める", exact: true }).click();
    await page.clock.fastForward(61_000);
    await page.getByRole("button", { name: "運動を記録する" }).click();
    await page.getByText("運動をこのブラウザーに記録しました。", { exact: true }).waitFor();

    for (const path of pages) {
      const response = await page.goto(base + path);
      if (path === "/admin") {
        await page.getByText("403", { exact: true }).waitFor();
        continue;
      }
      assert.equal(response.status(), 200, path);
      await page.locator("h1").first().waitFor({ state: "attached" });
      const dimensions = await page.evaluate(() => ({
        width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
      }));
      assert(dimensions.scroll <= dimensions.width + 1, `${path}: horizontal overflow at ${viewport.width}px`);
      for (const href of await page.locator("a[href]").evaluateAll((anchors) => anchors.map((a) => a.href))) {
        const url = new URL(href);
        if (url.origin === base) links.add(url.pathname + url.search);
      }
    }
    for (const path of links) assert((await context.request.get(base + path)).ok(), path);
    assert.equal((await context.request.get(base + "/science/not-a-paper")).status(), 404);
    assert.equal((await context.request.get(base + "/admin/export?kind=usage")).status(), 403);
    assert.deepEqual(errors, []);
    console.log(`${viewport.width}px: ${pages.length} pages, ${links.size} internal URLs, onboarding, dictionary, video comparison, timer and local records passed`);
    await context.close();
  }
} finally { await browser.close(); }
