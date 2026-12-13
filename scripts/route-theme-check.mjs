import assert from "node:assert/strict";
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

const routes = [
  "/",
  "/projects",
  "/tasks",
  "/calendar",
  "/planner",
  "/planner/daily",
  "/planner/weekly",
  "/planner/logs",
  "/planner/reports",
  "/planner/analytics",
  "/research-resources",
  "/research-tools",
  "/attachments",
  "/literature",
  "/venues",
  "/data-library",
  "/analysis-lab",
  "/python-lab",
  "/ai-lab",
  "/notes",
  "/knowledge-base",
  "/writing",
  "/ai-assistant",
  "/research-analytics",
  "/settings/general",
  "/settings/appearance",
  "/settings/storage",
  "/settings/python",
  "/settings/ide",
  "/settings/ai-models",
  "/settings/security",
  "/settings/backup",
  "/settings/logs",
  "/unknown-qa-route"
];

const expectedBreadcrumbs = {
  "/": [["工作空间", "首页"], ["Workspace", "Home"], null],
  "/projects": [["工作空间", "项目管理"], ["Workspace", "Projects"], "/"],
  "/planner": [["科研计划", "工作概览"], ["Research Planner", "Work Overview"], null],
  "/planner/weekly": [["科研计划", "每周工作"], ["Research Planner", "Weekly Work"], "/planner"],
  "/research-resources": [["科研资源", "资源概览"], ["Research Resources", "Resource Overview"], null],
  "/venues": [["科研资源", "学术会议与期刊"], ["Research Resources", "Academic Venues"], "/research-resources"],
  "/analysis-lab": [["科研工具", "数据分析"], ["Research Tools", "Analysis"], null],
  "/notes": [["个人中心", "随手记"], ["Personal", "Quick Notes"], null],
  "/research-analytics": [["个人中心", "统计看板"], ["Personal", "Analytics"], "/notes"],
  "/settings/general": [["设置", "通用"], ["Settings", "General"], null],
  "/settings/appearance": [["设置", "外观"], ["Settings", "Appearance"], "/settings/general"]
};

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "zh-CN",
  colorScheme: "light",
  reducedMotion: "reduce"
});
const page = await context.newPage();
const consoleErrors = [];
const expectedGroupLandings = {
  "nav.groups.workspace": "/",
  "nav.groups.planner": "/planner",
  "nav.groups.researchResources": "/research-resources",
  "nav.groups.researchTools": "/analysis-lab",
  "nav.groups.personal": "/notes"
};
const redirects = { "/research-tools": "/analysis-lab" };
const plannedRoutes = new Map([
  ["/literature", null],
  ["/data-library", "/settings/storage"],
  ["/analysis-lab", "/settings/storage"],
  ["/python-lab", "/settings/python"],
  ["/ai-lab", "/settings/ai-models"],
  ["/knowledge-base", null],
  ["/writing", null],
  ["/ai-assistant", "/settings/ai-models"]
]);

page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));

async function assertSidebarParentLinks() {
  const groups = await page.locator(".sidebar nav section").evaluateAll((sections) =>
    sections.map((section) => ({
      key: section.getAttribute("aria-labelledby"),
      label: section.querySelector("h2").textContent,
      children: [...section.querySelectorAll("a")].map((link) => link.getAttribute("href"))
    }))
  );
  assert.deepEqual(groups.map(({ key }) => key).sort(), Object.keys(expectedGroupLandings).sort());
  for (const { key, label, children } of groups) {
    assert(children.length > 0, `${key} has no sidebar destinations.`);
    const landing = expectedGroupLandings[key];
    assert(children.includes(landing), `${key} landing is outside its sidebar group.`);
    await page.goto(`${baseUrl}${landing}`);
    const nav = page.locator(".topbar nav");
    const groupLabel = nav.getByText(label, { exact: true });
    await groupLabel.waitFor();
    assert.equal(await nav.getByRole("link", { name: label, exact: true }).count(), 0);
    for (const child of children.filter((href) => href !== landing)) {
      await page.goto(`${baseUrl}${child}`);
      const parent = nav.getByRole("link", { name: label, exact: true });
      assert.equal(await parent.getAttribute("href"), landing, `${child} parent route`);
      await parent.press("Enter");
      await page.waitForURL(`${baseUrl}${landing}`);
      await parent.waitFor({ state: "hidden" });
      await groupLabel.waitFor();
      assert.equal(await nav.getByRole("link", { name: label, exact: true }).count(), 0);
    }
  }
}

async function assertRouteState(route, mode, language) {
  await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
  const destination = redirects[route] ?? route;
  assert.equal(new URL(page.url()).pathname, destination);
  const expected = expectedBreadcrumbs[destination];
  if (expected) {
    const breadcrumb = page.locator(".topbar nav");
    const current = breadcrumb.locator("[aria-current='page']");
    const labels = await breadcrumb.locator("li").evaluateAll((items) =>
      items.map((item) => item.querySelector("[title]")?.getAttribute("title"))
    );
    const [chinese, english, parentLink] = expected;
    const expectedLabels = language === "zh-CN" ? chinese : english;
    const links = await breadcrumb.getByRole("link").evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("href"))
    );
    if (labels.join("/") !== expectedLabels.join("/") ||
        links.join("/") !== (parentLink ?? "") ||
        await current.count() !== 1 ||
        await current.textContent() !== expectedLabels[1]) {
      throw new Error(`${route} has an incorrect breadcrumb: ${JSON.stringify({ labels, links })}.`);
    }
  }
  const headings = await page.evaluate(() => {
    const breadcrumb = document.querySelector(".topbar nav [aria-current='page']");
    return [...document.querySelectorAll("main h1")].map((heading) => ({
      text: heading.textContent?.trim(),
      currentPage: breadcrumb?.textContent?.trim(),
      visuallyHidden: heading.getBoundingClientRect().height <= 1
    }));
  });
  if (headings.length !== 1 || headings.some(({ text, currentPage, visuallyHidden }) => (text === currentPage) !== visuallyHidden)) {
    throw new Error(`${route} has an inconsistent page heading: ${JSON.stringify(headings)}.`);
  }
  if (["/", "/planner/analytics", "/research-analytics"].includes(destination)) {
    const layout = await page.locator("[data-heatmap-layout]").evaluate((element) => {
      const card = element.parentElement;
      const style = getComputedStyle(card);
      const contentWidth = card.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return {
        unusedWidth: contentWidth - element.getBoundingClientRect().width,
        weekdays: [...element.querySelector("[data-heatmap-weekdays]").children].map((row) => row.innerText.trim()),
        days: element.querySelectorAll("[data-day-index]").length
      };
    });
    assert(Math.abs(layout.unusedWidth) <= 1, `${route} heatmap does not fill its card.`);
    assert(layout.weekdays.every(Boolean) && new Set(layout.weekdays).size === 7, `${route} heatmap needs seven weekday labels.`);
    assert.equal(layout.days, 84);
  }
  if (destination === "/") {
    const sectionHeadings = await page.locator("[data-dashboard-planner] h3, [data-dashboard-activity] h3").evaluateAll(
      (items) => items.map((item) => getComputedStyle(item).fontSize)
    );
    assert.deepEqual(sectionHeadings, ["14px", "14px", "14px", "14px"]);
  }
  if (destination === "/planner") {
    const card = page.locator("[data-planner-upcoming]");
    const textSizes = await card.locator("h2, p, time").evaluateAll(
      (items) => items.map((item) => parseFloat(getComputedStyle(item).fontSize))
    );
    assert(textSizes.length >= 2 && textSizes.every((size) => size >= 14), "Upcoming deadlines must use readable text.");
    const alignment = await card.evaluate((element) => {
      const focus = element.parentElement.querySelector("[data-planner-focus]");
      const upcoming = element.getBoundingClientRect();
      const focused = focus.getBoundingClientRect();
      return {
        sideBySide: upcoming.left > focused.left,
        topDifference: Math.abs(upcoming.top - focused.top),
        bottomDifference: Math.abs(upcoming.bottom - focused.bottom),
        widthDifference: Math.abs(upcoming.width - focused.width)
      };
    });
    if (alignment.sideBySide) {
      assert(alignment.topDifference < 1 && alignment.bottomDifference < 1 && alignment.widthDifference < 1, "Planner focus and deadline cards must align.");
    }
  }
  if (destination === "/notes") {
    const main = page.getByRole("main");
    const search = main.getByRole("searchbox");
    const create = main.getByRole("button", { name: language === "zh-CN" ? "新建随手记" : "New quick note", exact: true });
    const [inputBounds, buttonBounds] = await Promise.all([search.boundingBox(), create.boundingBox()]);
    assert(inputBounds && buttonBounds, "Quick Notes toolbar controls must be visible.");
    assert(Math.abs(inputBounds.y - buttonBounds.y) < 1 && Math.abs(inputBounds.height - buttonBounds.height) < 1 && inputBounds.x + inputBounds.width < buttonBounds.x,
      "Quick Notes search and create action must align.");
  }
  if (plannedRoutes.has(destination)) {
    const main = page.getByRole("main");
    const status = main.getByRole("heading", { level: 2 });
    const expectedAction = plannedRoutes.get(destination);
    assert.equal(await main.getByRole("link").count(), expectedAction ? 1 : 0);
    assert.equal(await main.locator("aside, p, ol").count(), 0, `${route} shows redundant planned-module copy.`);
    const layout = await status.evaluate((heading) => {
      const statusRow = heading.parentElement;
      const card = statusRow.parentElement;
      const link = card.querySelector("a");
      const linkRect = link?.getBoundingClientRect();
      const statusRect = statusRow.getBoundingClientRect();
      return {
        availableWidth: card.parentElement.clientWidth,
        cardWidth: card.clientWidth,
        text: heading.textContent,
        fontSize: parseFloat(getComputedStyle(heading).fontSize),
        target: link?.getAttribute("href"),
        actionHeight: linkRect?.height,
        aligned: linkRect?.left >= statusRect.right && linkRect.top < statusRect.bottom,
        stacked: linkRect?.top >= statusRect.bottom,
        overflows: card.scrollWidth > card.clientWidth
      };
    });
    assert(layout.text.includes(language === "zh-CN" ? "暂未开放" : "unavailable"));
    assert(layout.fontSize >= 16 && !layout.overflows, `${route} planned status does not fit the card.`);
    if (layout.availableWidth >= 900) {
      assert(layout.cardWidth < layout.availableWidth, `${route} planned status fills the whole desktop viewport.`);
    }
    if (expectedAction) {
      assert.equal(layout.target, expectedAction);
      assert(layout.actionHeight >= 44, `${route} settings action is too short.`);
      assert(layout.availableWidth >= 576 ? layout.aligned : layout.stacked, `${route} action ignores the available width.`);
    }
  }
  const metrics = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    lang: document.documentElement.lang,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    text: document.body.innerText,
    brightPanels:
      document.documentElement.dataset.theme === "dark"
        ? [...document.querySelectorAll("main *")]
            .filter((element) => {
              const style = getComputedStyle(element);
              const rect = element.getBoundingClientRect();
              return (
                style.display !== "none" &&
                style.visibility !== "hidden" &&
                rect.width * rect.height > 5000 &&
                style.backgroundColor === "rgb(255, 255, 255)"
              );
            })
            .length
        : 0
  }));

  if (metrics.theme !== mode) {
    throw new Error(`${route} rendered ${metrics.theme}, expected ${mode}.`);
  }
  if (metrics.lang !== language) {
    throw new Error(`${route} rendered lang=${metrics.lang}, expected ${language}.`);
  }
  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    throw new Error(
      `${route} has horizontal overflow: ${metrics.scrollWidth}px > ${metrics.clientWidth}px.`
    );
  }
  if (metrics.brightPanels > 0) {
    throw new Error(`${route} has ${metrics.brightPanels} bright panel(s) in dark mode.`);
  }
  if (/(?:common|dashboard|projects|tasks|settings):[a-zA-Z0-9_.]+/.test(metrics.text)) {
    throw new Error(`${route} exposed an untranslated resource key.`);
  }
}

async function setMode(target) {
  const current = await page.locator("html").getAttribute("data-theme");
  if (current === target) return;
  const label =
    target === "dark"
      ? documentLanguage === "zh-CN"
        ? "切换到深色模式"
        : "Switch to Dark Mode"
      : documentLanguage === "zh-CN"
        ? "切换到浅色模式"
        : "Switch to Light Mode";
  await page.getByRole("button", { name: label }).click();
  await page.locator(`html[data-theme="${target}"]`).waitFor();
}

let documentLanguage = "zh-CN";
await page.goto(baseUrl, { waitUntil: "networkidle" });
if (await page.locator("html").getAttribute("lang") === "en-US") {
  await page.getByRole("button", { name: "Switch language" }).click();
  await page.getByRole("menuitem", { name: "简体中文" }).click();
  await page.locator('html[lang="zh-CN"]').waitFor();
}

await assertSidebarParentLinks();

for (const mode of ["light", "dark"]) {
  await setMode(mode);
  for (const route of routes) {
    await assertRouteState(route, mode, "zh-CN");
  }
}

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
documentLanguage = "en-US";
await page.locator('html[lang="en-US"]').waitFor();

for (const mode of ["light", "dark"]) {
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await setMode(mode);
  for (const route of routes) {
    await assertRouteState(route, mode, "en-US");
  }
}

await page.goto(baseUrl, { waitUntil: "networkidle" });
await setMode("light");
await page.getByRole("button", { name: "Switch language" }).click();
await page.getByRole("menuitem", { name: "简体中文" }).click();
documentLanguage = "zh-CN";
await page.locator('html[lang="zh-CN"]').waitFor();

await page.route("**/api/v1/work/reports?**", (route) =>
  route.fulfill({ json: { items: [], total: 0 } })
);
await page.goto(`${baseUrl}/planner/reports`);
await page.getByText("还没有报告", { exact: true }).waitFor();
for (const [filter, action] of [
  ["周报", "生成周报"],
  ["日报", "生成日报"],
  ["全部报告", "生成日报"]
]) {
  await page.getByRole("button", { name: filter, exact: true }).click();
  const generate = page.getByRole("main").getByRole("button", { name: action, exact: true });
  assert.equal(await generate.count(), 1);
  await generate.click();
  const dialog = page.getByRole("dialog", { name: action });
  await dialog.waitFor();
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
}
await page.unroute("**/api/v1/work/reports?**");

for (const [width, height] of [
  [1280, 720],
  [1920, 1080]
]) {
  await page.setViewportSize({ width, height });
  for (const route of routes) {
    await assertRouteState(route, "light", "zh-CN");
  }
}

if (consoleErrors.length) {
  throw new Error(`Browser console errors:\n${consoleErrors.join("\n")}`);
}

const touchContext = await browser.newContext({
  viewport: { width: 320, height: 750 },
  locale: "en-US",
  colorScheme: "dark",
  hasTouch: true,
  isMobile: true,
  reducedMotion: "reduce"
});
await touchContext.addInitScript(() => {
  localStorage.setItem("research-atelier-language", "en-US");
  localStorage.setItem("research-atelier-theme", "dark");
});
const touchPage = await touchContext.newPage();
await touchPage.goto(`${baseUrl}/analysis-lab`, { waitUntil: "networkidle" });
await touchPage.getByRole("heading", { name: "Data analysis is unavailable" }).waitFor();
const touchWidth = await touchPage.evaluate(() => ({
  viewport: document.documentElement.clientWidth,
  scroll: document.documentElement.scrollWidth
}));
assert.deepEqual(touchWidth, { viewport: 320, scroll: 320 });
await touchContext.close();

await context.close();
await browser.close();
console.log(
  `Route/theme QA passed for ${routes.length} routes in four language-theme combinations plus 1280 and 1920 widths and a 320px touch viewport.`
);
