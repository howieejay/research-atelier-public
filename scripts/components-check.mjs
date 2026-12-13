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

const outputDirectory = path.resolve("outputs", "components-qa");
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "zh-CN",
  colorScheme: "light",
  reducedMotion: "reduce"
});
const page = await context.newPage();
const errors = [];

page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

async function noHorizontalOverflow(label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    throw new Error(`${label} has horizontal overflow.`);
  }
}

async function visibleNativeSelectCount() {
  return page.evaluate(
    () =>
      [...document.querySelectorAll("select")].filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return (
          rect.width > 20 &&
          rect.height > 20 &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      }).length
  );
}

await page.goto(baseUrl, { waitUntil: "networkidle" });
if ((await page.locator("html").getAttribute("lang")) === "en-US") {
  await page.getByRole("button", { name: "Switch language" }).click();
  await page.getByRole("menuitem", { name: "简体中文" }).click();
}
if ((await page.locator("html").getAttribute("data-theme")) !== "light") {
  await page.getByRole("button", { name: "切换到浅色模式" }).click();
  await page.locator('html[data-theme="light"]').waitFor();
}
await page.goto(`${baseUrl}/projects?new=1`, { waitUntil: "networkidle" });
await page.getByRole("dialog").waitFor();
if ((await visibleNativeSelectCount()) !== 0) {
  throw new Error("Native select remained in the project form.");
}
await page.getByLabel("项目名称").fill("组件验收项目");
await page.screenshot({
  path: path.join(outputDirectory, "project-dialog-light.png"),
  fullPage: false
});

await page.getByLabel("状态", { exact: true }).click();
await page.getByRole("option", { name: "进行中" }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "select-menu-light.png"),
  fullPage: false
});
await page.getByRole("option", { name: "进行中" }).click();

await page.getByLabel("开始日期").click();
await page.getByText("今天", { exact: true }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "date-picker-light.png"),
  fullPage: false
});
await page.keyboard.press("Escape");
await noHorizontalOverflow("Project form");

await page.getByLabel("项目名称").fill("");
await page.getByRole("button", { name: "创建项目", exact: true }).click();
await page.getByText("请输入项目名称", { exact: true }).waitFor();
if ((await page.getByLabel("项目名称").getAttribute("aria-invalid")) !== "true") {
  throw new Error("Invalid project name did not expose aria-invalid.");
}
await page.keyboard.press("Escape");

if ((await page.locator("html").getAttribute("data-theme")) !== "dark") {
  await page.getByRole("button", { name: "切换到深色模式" }).click();
}
await page.locator('html[data-theme="dark"]').waitFor();
await page.goto(`${baseUrl}/tasks?new=1`, { waitUntil: "networkidle" });
await page.getByRole("dialog").waitFor();
if ((await visibleNativeSelectCount()) !== 0) {
  throw new Error("Native select remained in the task form.");
}
await page.getByLabel("任务名称").fill("组件验收任务");

await page.getByLabel("所属项目").click();
const optionSearch = page.getByLabel("搜索选项");
await page.screenshot({
  path: path.join(outputDirectory, "combobox-dark.png"),
  fullPage: false
});
await optionSearch.fill("通用");
await optionSearch.press("Enter");
await page.getByLabel("所属项目").getByText("通用科研项目", { exact: true }).waitFor();
await page.getByLabel("优先级", { exact: true }).click();
await page.getByRole("option", { name: "高" }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "select-menu-dark.png"),
  fullPage: false
});
await page.getByRole("option", { name: "高" }).click();
await page.getByLabel("标签").fill("组件验收");
await page.getByLabel("标签").press("Enter");
await page.getByRole("button", { name: "移除标签 组件验收" }).waitFor();
await page.getByLabel("截止日期").click();
await page.getByText("今天", { exact: true }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "date-picker-dark.png"),
  fullPage: false
});
await page.keyboard.press("Escape");
await page.screenshot({
  path: path.join(outputDirectory, "task-dialog-dark.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.keyboard.press("Control+k");
await page.getByRole("dialog").waitFor();
await page.getByText("快捷操作", { exact: true }).waitFor();
const commandInput = page.getByRole("combobox", {
  name: /搜索项目、任务、文献、数据、笔记/
});
const commandIcon = page.getByRole("dialog").locator("svg.lucide-search").first();
const inputBox = await commandInput.boundingBox();
const iconBox = await commandIcon.boundingBox();
const paddingLeft = await commandInput.evaluate(
  (element) => Number.parseFloat(getComputedStyle(element).paddingLeft)
);
if (!inputBox || !iconBox || paddingLeft < 38 || iconBox.x + iconBox.width > inputBox.x + paddingLeft - 2) {
  throw new Error("Command palette search icon overlaps the text gutter.");
}
await commandInput.fill("明确");
await page.getByRole("option", { name: /明确研究问题与假设/ }).waitFor();
await commandInput.fill("");
await page.screenshot({
  path: path.join(outputDirectory, "command-palette-dark-zh.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await page.getByRole("heading", { name: "Task Board" }).waitFor();
await page
  .locator("[data-sonner-toast]")
  .waitFor({ state: "hidden", timeout: 6000 });
await page.keyboard.press("Control+k");
await page.getByText("Quick actions", { exact: true }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "command-palette-dark-en.png"),
  fullPage: false
});
await page.keyboard.press("Enter");
await page.getByRole("dialog").waitFor();
if (!page.url().includes("/projects?new=1")) {
  throw new Error("Command palette Enter did not execute the active action.");
}
await page.keyboard.press("Escape");

if ((await page.locator("html").getAttribute("data-theme")) !== "light") {
  await page.getByRole("button", { name: "Switch to Light Mode" }).click();
}
await page.locator('html[data-theme="light"]').waitFor();
await page.getByRole("button", { name: "Switch language" }).click();
await page.getByRole("menuitem", { name: "简体中文" }).click();

await page.goto(`${baseUrl}/settings/storage`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "添加位置" }).first().click();
await page.getByRole("dialog").waitFor();
await page.getByLabel("显示名称").fill("组件验收存储");
await page.getByLabel("存储类型").click();
await page.getByRole("option", { name: "文献" }).click();
const defaultStorageSwitch = page.getByRole("switch", {
  name: "设为该类型的默认位置"
});
await defaultStorageSwitch.click();
if ((await defaultStorageSwitch.getAttribute("aria-checked")) !== "true") {
  throw new Error("Settings switch did not expose its checked state.");
}
await page.screenshot({
  path: path.join(outputDirectory, "settings-storage-dialog-light.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.goto(`${baseUrl}/settings/python`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "添加解释器" }).first().click();
await page.getByRole("dialog").waitFor();
await page.getByLabel("环境类型").click();
await page.getByRole("option", { name: "venv" }).click();
await page.screenshot({
  path: path.join(outputDirectory, "settings-python-dialog-light.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${baseUrl}/projects?new=1`, { waitUntil: "networkidle" });
await page.getByRole("dialog").waitFor();
await noHorizontalOverflow("Project form mobile");
await page.screenshot({
  path: path.join(outputDirectory, "project-dialog-mobile-light.png"),
  fullPage: false
});
await page.keyboard.press("Escape");
await page.setViewportSize({ width: 1440, height: 900 });

if (errors.length) {
  throw new Error(`Browser console errors:\n${errors.join("\n")}`);
}

await context.close();
await browser.close();
console.log(`Component QA completed. Screenshots: ${outputDirectory}`);
