import { mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";

const baseUrl = process.env.VISUAL_BASE_URL ?? "http://127.0.0.1:5173";
const browserCandidates = [
  process.env.VISUAL_BROWSER_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter(Boolean);

const executablePath = browserCandidates[0];
if (!executablePath) throw new Error("No system browser executable was found.");

const outputDirectory = path.resolve("outputs", "visual-qa-generic");
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: "light",
  reducedMotion: "reduce",
  locale: "zh-CN"
});
const page = await context.newPage();
const consoleErrors = [];

page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));

async function assertNoHorizontalOverflow(label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    throw new Error(
      `${label} has horizontal page overflow: ${metrics.scrollWidth}px > ${metrics.clientWidth}px`
    );
  }
}

async function screenshot(name, width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(250);
  await assertNoHorizontalOverflow(name);
  await page.screenshot({
    path: path.join(outputDirectory, `${name}.png`),
    fullPage: true
  });
}

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "你好，科研人！" }).waitFor();
await page.getByText("通用科研项目", { exact: true }).first().waitFor();
await screenshot("dashboard-zh-empty-1440", 1440, 900);
await screenshot("dashboard-zh-empty-1280", 1280, 720);
await screenshot("dashboard-zh-empty-1920", 1920, 1080);
await screenshot("dashboard-zh-empty-768", 768, 900);
await screenshot("dashboard-zh-empty-390", 390, 844);
await page.getByRole("button", { name: "打开导航" }).click();
await page.getByRole("complementary", { name: "打开导航" }).waitFor();
await screenshot("mobile-navigation-zh-390", 390, 844);
await page.getByRole("button", { name: "关闭导航" }).last().click();

await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${baseUrl}/projects?new=1`, { waitUntil: "networkidle" });
await page.getByLabel("项目名称").fill("跨学科科研项目");
await page
  .getByLabel("项目描述")
  .fill("整理研究假设、数据范围和可复现的分析步骤。");
await page.getByLabel("分类").fill("跨学科研究");
await page.getByLabel("状态", { exact: true }).click();
await page.getByRole("option", { name: "进行中" }).click();
await page.getByLabel("进度").fill("42");
await page.getByRole("button", { name: "创建项目", exact: true }).click();
await page
  .getByRole("heading", { name: "跨学科科研项目" })
  .waitFor();
await screenshot("projects-zh-grid-1440", 1440, 900);

await page
  .getByRole("link", { name: "打开项目 跨学科科研项目" })
  .click();
await page
  .getByRole("heading", { name: "跨学科科研项目", level: 1 })
  .waitFor();
await screenshot("project-detail-zh-1440", 1440, 900);

await page.goto(`${baseUrl}/tasks?new=1&due=today`, { waitUntil: "networkidle" });
await page.getByLabel("任务名称").fill("明确研究问题与分析方案");
await page
  .getByLabel("任务描述")
  .fill("记录研究假设、预期证据和验证步骤。");
await page.getByLabel("所属项目").click();
await page.getByRole("option", { name: "跨学科科研项目" }).click();
await page.getByLabel("优先级", { exact: true }).click();
await page.getByRole("option", { name: "高" }).click();
await page.getByRole("button", { name: "创建任务", exact: true }).click();
await page.getByText("明确研究问题与分析方案", { exact: true }).first().waitFor();
await screenshot("tasks-zh-kanban-1440", 1440, 900);

await page.getByRole("button", { name: "切换到列表视图" }).click();
await page.getByRole("table").waitFor();
await screenshot("tasks-zh-list-1440", 1440, 900);

await page.getByRole("button", { name: "切换到日历视图" }).click();
await page.getByRole("button", { name: /为 .* 新建任务/ }).first().waitFor();
await screenshot("tasks-zh-calendar-1440", 1440, 900);

await page.goto(`${baseUrl}/calendar`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "科研日历" }).waitFor();
await screenshot("calendar-zh-1440", 1440, 900);

await page.goto(`${baseUrl}/projects`, { waitUntil: "networkidle" });
const projectSearch = page.getByLabel(/搜索项目|Search projects/);
await projectSearch.fill("跨学科");
const routeBeforeLanguage = page.url();
await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await page.getByRole("heading", { name: "Projects" }).waitFor();
if (page.url() !== routeBeforeLanguage) throw new Error("Language switch changed the route.");
if ((await projectSearch.inputValue()) !== "跨学科") {
  throw new Error("Language switch lost the project search input.");
}
await screenshot("projects-en-1440", 1440, 900);

await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Hello, Researcher!" }).waitFor();
await screenshot("dashboard-en-1440", 1440, 900);
const storedLanguage = await page.evaluate(() =>
  window.localStorage.getItem("research-atelier-language")
);
if (storedLanguage !== "en-US") throw new Error("Language preference was not persisted.");
await page.goto(`${baseUrl}/settings/storage`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Storage" }).waitFor();
await screenshot("settings-storage-en-1440", 1440, 900);
await page.goto(`${baseUrl}/literature`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Literature" }).waitFor();
await screenshot("literature-en-1440", 1440, 900);
await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
await page.reload({ waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Hello, Researcher!" }).waitFor();

await page.getByRole("button", { name: "Switch language" }).click();
await page.getByRole("menuitem", { name: "简体中文" }).click();
await page.getByRole("heading", { name: "你好，科研人！" }).waitFor();

await page.keyboard.press("Control+k");
await page.getByRole("combobox", { name: /搜索项目、任务、文献/ }).fill("跨学科");
await page
  .getByRole("dialog")
  .getByText("跨学科科研项目", { exact: true })
  .waitFor();
await screenshot("global-search-zh-1440", 1440, 900);
await page.keyboard.press("Escape");

await page.goto(`${baseUrl}/settings/storage`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "存储" }).waitFor();
await screenshot("settings-storage-zh-1440", 1440, 900);

await page.goto(`${baseUrl}/settings/general`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "通用" }).waitFor();
await page.getByText("演示数据", { exact: true }).waitFor();
const demoBefore = await page.request.get(`${baseUrl}/api/v1/demo-data`);
const demoBeforePayload = await demoBefore.json();
if (!demoBeforePayload.demo_project_count) {
  throw new Error("Expected generic demo data before clearing it.");
}
await page.getByRole("button", { name: "清空演示数据" }).click();
await page
  .getByRole("alertdialog")
  .getByRole("button", { name: "清空演示数据" })
  .click();
await page.getByText("演示数据已归档", { exact: true }).waitFor();
const demoCleared = await (
  await page.request.get(`${baseUrl}/api/v1/demo-data`)
).json();
if (demoCleared.demo_project_count || demoCleared.demo_task_count) {
  throw new Error("Demo clearing left active demo records behind.");
}
await page.getByRole("button", { name: "创建演示数据" }).click();
await page.getByText("通用演示数据已创建", { exact: true }).waitFor();
const demoRecreated = await (
  await page.request.get(`${baseUrl}/api/v1/demo-data`)
).json();
if (!demoRecreated.demo_project_count || !demoRecreated.demo_task_count) {
  throw new Error("Demo data could not be recreated from Settings.");
}
await screenshot("settings-general-zh-1440", 1440, 900);

if (consoleErrors.length > 0) {
  throw new Error(`Browser console errors:\n${consoleErrors.join("\n")}`);
}

await context.close();
await browser.close();
console.log(`Visual QA completed. Screenshots: ${outputDirectory}`);
