import { mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";

const baseUrl = process.env.VISUAL_BASE_URL ?? "http://127.0.0.1:8000";
const browserCandidates = [
  process.env.VISUAL_BROWSER_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter(Boolean);
const executablePath = browserCandidates[0];
if (!executablePath) throw new Error("No system browser executable was found.");

const outputDirectory = path.resolve("outputs", "dashboard-v2");
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1744, height: 864 },
  locale: "zh-CN",
  colorScheme: "light",
  reducedMotion: "reduce"
});
await context.addInitScript(() => localStorage.setItem("research-atelier-language", "zh-CN"));
const page = await context.newPage();
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

async function assertLayout(label, minimumGridWidth, minimumDeadlinesWidth) {
  const metrics = await page.evaluate(() => {
    const today = document.querySelector("[data-dashboard-today]");
    const deadlines = document.querySelector("[data-dashboard-deadlines]");
    const shortcuts = document.querySelector("[data-dashboard-shortcuts]");
    const stats = document.querySelector("[data-dashboard-stats]");
    const grid = today?.parentElement;
    const searchTriggers = [
      ...document.querySelectorAll("[data-global-search-trigger]")
    ].filter((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== "none";
    });
    const searchTrigger = searchTriggers[0];
    const searchIcon = searchTrigger?.querySelector("[data-search-icon]");
    const activity = document.querySelector("[data-dashboard-activity]");
    const calendar = document.querySelector("[data-dashboard-calendar]");
    const heatmap = document.querySelector("[data-dashboard-heatmap]");
    const planner = document.querySelector("[data-dashboard-planner]");
    if (!today || !deadlines || !shortcuts || !stats || !grid || !searchTrigger || !searchIcon) {
      throw new Error("Dashboard layout anchors are missing.");
    }
    const todayRect = today.getBoundingClientRect();
    const deadlinesRect = deadlines.getBoundingClientRect();
    const gridRect = grid.getBoundingClientRect();
    const searchRect = searchTrigger.getBoundingClientRect();
    const iconRect = searchIcon.getBoundingClientRect();
    const activityRect = activity?.getBoundingClientRect();
    const calendarRect = calendar?.getBoundingClientRect();
    const weekdays = [...document.querySelectorAll("[data-calendar-weekday]")].map(
      (element) => element.getBoundingClientRect()
    );
    const firstWeekDays = [
      ...document.querySelectorAll("[data-calendar-day]")
    ]
      .slice(0, 7)
      .map((element) => element.getBoundingClientRect());
    return {
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
      gridWidth: gridRect.width,
      deadlinesWidth: deadlinesRect.width,
      todayWidth: todayRect.width,
      todayTop: todayRect.top,
      todayRight: todayRect.right,
      deadlinesTop: deadlinesRect.top,
      deadlinesLeft: deadlinesRect.left,
      todayBottom: todayRect.bottom,
      deadlinesBottom: deadlinesRect.bottom,
      shortcutsTop: shortcuts.getBoundingClientRect().top,
      statsTop: stats.getBoundingClientRect().top,
      globalSearchCount: searchTriggers.length,
      searchIconOffset: Math.abs((iconRect.left + iconRect.right - searchRect.left - searchRect.right) / 2),
      searchHasShortcut: searchTrigger.getAttribute("aria-keyshortcuts") === "Control+K",
      activityTop: activityRect?.top,
      activityBottom: activityRect?.bottom,
      calendarTop: calendarRect?.top,
      calendarBottom: calendarRect?.bottom,
      heatmapTop: heatmap?.getBoundingClientRect().top,
      heatmapBottom: heatmap?.getBoundingClientRect().bottom,
      plannerTop: planner?.getBoundingClientRect().top,
      plannerBottom: planner?.getBoundingClientRect().bottom,
      weekdayCenters: weekdays.slice(0, 7).map((rect) => rect.left + rect.width / 2),
      dayCenters: firstWeekDays.map((rect) => rect.left + rect.width / 2),
      dayWidths: firstWeekDays.map((rect) => rect.width)
    };
  });
  if (metrics.documentWidth > metrics.viewportWidth + 1) {
    throw new Error(`${label} has horizontal overflow.`);
  }
  if (metrics.gridWidth < minimumGridWidth) {
    throw new Error(
      `${label} grid is too narrow: ${metrics.gridWidth.toFixed(0)}px.`
    );
  }
  if (metrics.deadlinesWidth < minimumDeadlinesWidth) {
    throw new Error(`${label} deadline panel is too narrow: ${metrics.deadlinesWidth.toFixed(0)}px.`);
  }
  if (metrics.todayWidth > metrics.gridWidth * 0.7) {
    throw new Error(`${label} reserves too much of the row for today's tasks.`);
  }
  if (Math.abs(metrics.todayTop - metrics.deadlinesTop) > 1 || metrics.todayRight >= metrics.deadlinesLeft) {
    throw new Error(`${label} does not place today's work beside upcoming deadlines.`);
  }
  if (Math.abs(metrics.todayBottom - metrics.deadlinesBottom) > 1) {
    throw new Error(`${label} has uneven bottom edges in the daily work row.`);
  }
  if (Math.max(metrics.todayBottom, metrics.deadlinesBottom) >= metrics.shortcutsTop || metrics.shortcutsTop >= metrics.statsTop) {
    throw new Error(`${label} does not prioritize today's tasks and deadlines above shortcuts and statistics.`);
  }
  if (metrics.globalSearchCount !== 1) {
    throw new Error(`${label} exposes ${metrics.globalSearchCount} global search entries.`);
  }
  if (metrics.searchIconOffset > 1 || !metrics.searchHasShortcut) {
    throw new Error(`${label} global search is missing its centered icon or keyboard shortcut.`);
  }
  for (const [first, second] of [["activity", "calendar"], ["heatmap", "planner"]]) {
    for (const edge of ["Top", "Bottom"]) {
      const a = metrics[`${first}${edge}`];
      const b = metrics[`${second}${edge}`];
      if (a === undefined || b === undefined || Math.abs(a - b) > 1) {
        throw new Error(`${label} ${first} and ${second} cards have uneven ${edge.toLowerCase()} edges.`);
      }
    }
  }
  const maxDayWidthDelta =
    Math.max(...metrics.dayWidths) - Math.min(...metrics.dayWidths);
  if (maxDayWidthDelta > 1) {
    throw new Error(`${label} calendar day widths are not evenly distributed.`);
  }
  const maxCenterDelta = metrics.weekdayCenters.reduce(
    (maximum, center, index) =>
      Math.max(maximum, Math.abs(center - metrics.dayCenters[index])),
    0
  );
  if (maxCenterDelta > 1) {
    throw new Error(`${label} weekday labels and day columns are misaligned.`);
  }
}

async function capture(name, width, height, minimumGridWidth, minimumDeadlinesWidth) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(250);
  await assertLayout(name, minimumGridWidth, minimumDeadlinesWidth);
  await page.screenshot({
    path: path.join(outputDirectory, `${name}.png`),
    fullPage: true
  });
}

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "你好，科研人！" }).waitFor();
if ((await page.locator("html").getAttribute("data-theme")) !== "light") {
  await page.getByRole("button", { name: "切换到浅色模式" }).click();
  await page.locator('html[data-theme="light"]').waitFor();
}

await capture("dashboard-1744-light-zh", 1744, 864, 1400, 290);
await capture("dashboard-1440-light-zh", 1440, 900, 1100, 270);
await capture("dashboard-1280-light-zh", 1280, 720, 950, 260);
await capture("dashboard-1920-light-zh", 1920, 1080, 1500, 290);

await page.getByRole("button", { name: "切换到深色模式" }).click();
await page.locator('html[data-theme="dark"]').waitFor();
await capture("dashboard-1744-dark-zh", 1744, 864, 1400, 290);
await capture("dashboard-1440-dark-zh", 1440, 900, 1100, 280);
await capture("dashboard-1280-dark-zh", 1280, 720, 950, 280);

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await page.getByRole("heading", { name: "Hello, Researcher!" }).waitFor();
await page.locator("[data-sonner-toast]").waitFor({ state: "hidden", timeout: 6000 });
await capture("dashboard-1744-dark-en", 1744, 864, 1400, 290);

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(200);
const mobileMetrics = await page.evaluate(() => {
  const sections = ["today", "deadlines", "shortcuts", "stats"].map((section) =>
    document.querySelector(`[data-dashboard-${section}]`).getBoundingClientRect()
  );
  return {
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
    ordered: sections.slice(1).every((section, index) => sections[index].bottom < section.top)
  };
});
if (mobileMetrics.documentWidth > mobileMetrics.viewportWidth + 1) {
  throw new Error("Dashboard mobile layout has horizontal overflow.");
}
if (!mobileMetrics.ordered) {
  throw new Error("Dashboard mobile must show today's tasks, deadlines, shortcuts, and statistics in that order.");
}
await page.screenshot({
  path: path.join(outputDirectory, "dashboard-390-dark-en.png"),
  fullPage: true
});

await page.getByRole("button", { name: "Switch language" }).click();
await page.getByRole("menuitem", { name: "简体中文" }).click();
await page.getByRole("button", { name: "切换到浅色模式" }).click();
await page.locator('html[data-theme="light"]').waitFor();

if (errors.length) {
  throw new Error(`Browser console errors:\n${errors.join("\n")}`);
}

await context.close();
await browser.close();
console.log(`Dashboard 2.0 QA completed. Screenshots: ${outputDirectory}`);
