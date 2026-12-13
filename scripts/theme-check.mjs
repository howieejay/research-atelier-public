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

const outputDirectory = path.resolve("outputs", "theme-qa");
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

async function assertTextContrast(label) {
  const ratios = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const read = (name) =>
      root
        .getPropertyValue(name)
        .trim()
        .split(/\s+/)
        .map(Number);
    const luminance = ([r, g, b]) => {
      const channel = (value) => {
        const normalized = value / 255;
        return normalized <= 0.03928
          ? normalized / 12.92
          : ((normalized + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const ratio = (foreground, background) => {
      const lighter = Math.max(luminance(foreground), luminance(background));
      const darker = Math.min(luminance(foreground), luminance(background));
      return (lighter + 0.05) / (darker + 0.05);
    };
    const surface = read("--surface");
    return {
      primary: ratio(read("--ink"), surface),
      secondary: ratio(read("--secondary"), surface)
    };
  });
  if (ratios.primary < 4.5 || ratios.secondary < 4.5) {
    throw new Error(
      `${label} contrast too low: primary=${ratios.primary.toFixed(2)}, secondary=${ratios.secondary.toFixed(2)}`
    );
  }
}

const today = new Date();
const pad = (value) => String(value).padStart(2, "0");
const localDate = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(
  today.getDate()
)}`;

const projectResponse = await page.request.post(`${baseUrl}/api/v1/projects`, {
  data: {
    name: "Interdisciplinary Research Project",
    description: "Theme validation with representative research data.",
    category: "Interdisciplinary Research",
    status: "active",
    start_date: localDate,
    deadline: localDate,
    color: "#5B67D8",
    progress: 58
  }
});
if (!projectResponse.ok()) throw new Error(await projectResponse.text());
const project = await projectResponse.json();

const taskResponse = await page.request.post(`${baseUrl}/api/v1/tasks`, {
  data: {
    title: "Validate dark-mode task and chart states",
    description: "Confirm semantic colors and persisted task state.",
    project_id: project.id,
    status: "completed",
    priority: "high",
    start_date: localDate,
    due_date: localDate,
    tags: ["theme", "validation"]
  }
});
if (!taskResponse.ok()) throw new Error(await taskResponse.text());

await page.goto(baseUrl, { waitUntil: "networkidle" });
if ((await page.locator("html").getAttribute("data-theme")) !== "light") {
  throw new Error("Expected the first visit to start in light mode.");
}
await assertTextContrast("Light theme");
await page.getByText("科研活跃度", { exact: true }).click();
await page.locator("canvas").waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "dashboard-light.png"),
  fullPage: true
});

await page.getByRole("button", { name: "切换到深色模式" }).click();
await page.locator('html[data-theme="dark"]').waitFor();
await assertTextContrast("Dark theme");
await page.screenshot({
  path: path.join(outputDirectory, "dashboard-dark.png"),
  fullPage: true
});
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({
  path: path.join(outputDirectory, "dashboard-dark-mobile.png"),
  fullPage: true
});
await page.setViewportSize({ width: 1440, height: 900 });

await page.getByRole("button", { name: "切换到浅色模式" }).click();
await page.locator('html[data-theme="light"]').waitFor();
await page.getByRole("button", { name: "切换到深色模式" }).click();
await page.locator('html[data-theme="dark"]').waitFor();

const savedTheme = await page.request.get(`${baseUrl}/api/v1/settings`);
if (!savedTheme.ok() || (await savedTheme.json())["appearance.theme"] !== "dark") {
  throw new Error("Dark theme was not persisted to user settings.");
}
const storageState = await context.storageState();
const restartedContext = await browser.newContext({
  storageState,
  viewport: { width: 1440, height: 900 },
  locale: "zh-CN",
  colorScheme: "light",
  reducedMotion: "reduce"
});
const restartedPage = await restartedContext.newPage();
await restartedPage.goto(baseUrl, { waitUntil: "networkidle" });
await restartedPage.locator('html[data-theme="dark"]').waitFor();
await restartedContext.close();

await page.getByRole("button", { name: "主题", exact: true }).click();
await page.getByRole("menuitem", { name: "浅色模式" }).waitFor();
await page.getByRole("menuitem", { name: "深色模式" }).waitFor();
await page.getByRole("menuitem", { name: "跟随系统" }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "theme-menu-zh-dark.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.reload({ waitUntil: "networkidle" });
await page.locator('html[data-theme="dark"]').waitFor();

await page.goto(`${baseUrl}/projects`, { waitUntil: "networkidle" });
await page.screenshot({
  path: path.join(outputDirectory, "projects-dark.png"),
  fullPage: true
});
await page.goto(`${baseUrl}/settings/appearance`, { waitUntil: "networkidle" });
await page.screenshot({
  path: path.join(outputDirectory, "settings-appearance-dark.png"),
  fullPage: true
});
await page.goto(`${baseUrl}/tasks`, { waitUntil: "networkidle" });
await page.screenshot({
  path: path.join(outputDirectory, "tasks-dark.png"),
  fullPage: true
});
await page.goto(`${baseUrl}/calendar`, { waitUntil: "networkidle" });
await page.screenshot({
  path: path.join(outputDirectory, "calendar-dark.png"),
  fullPage: true
});
await page.goto(`${baseUrl}/literature`, { waitUntil: "networkidle" });
await page.screenshot({
  path: path.join(outputDirectory, "planned-module-dark.png"),
  fullPage: true
});

await page.goto(`${baseUrl}/projects?new=1`, { waitUntil: "networkidle" });
await page.getByRole("dialog").waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "project-dialog-dark.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.keyboard.press("Control+k");
await page.getByRole("dialog").waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "global-search-dark.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await page.getByRole("heading", { name: "Projects" }).waitFor();
await page.getByRole("button", { name: "Theme", exact: true }).click();
await page.getByRole("menuitem", { name: "Light Mode" }).waitFor();
await page.getByRole("menuitem", { name: "Dark Mode" }).waitFor();
await page.getByRole("menuitem", { name: "System" }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "theme-menu-en-dark.png"),
  fullPage: false
});
await page.getByRole("menuitem", { name: "System" }).click();
await page.emulateMedia({ colorScheme: "light" });
await page.locator('html[data-theme="light"]').waitFor();
await page.emulateMedia({ colorScheme: "dark" });
await page.locator('html[data-theme="dark"]').waitFor();

await page.getByRole("button", { name: "Theme", exact: true }).click();
await page.getByRole("menuitem", { name: "Light Mode" }).click();
await page.locator('html[data-theme="light"]').waitFor();

await page.getByRole("button", { name: "Switch language" }).click();
await page.getByRole("menuitem", { name: "简体中文" }).click();
await page.getByRole("heading", { name: "项目管理" }).waitFor();

if (errors.length) {
  throw new Error(`Browser console errors:\n${errors.join("\n")}`);
}

await context.close();
await browser.close();
console.log(`Theme QA completed. Screenshots: ${outputDirectory}`);
