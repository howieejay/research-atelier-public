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

const outputDirectory = path.resolve("outputs", "final-production");
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "zh-CN",
  colorScheme: "light",
  reducedMotion: "reduce"
});
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "你好，科研人！" }).waitFor();

const capture = async (name) => {
  await page.screenshot({
    path: path.join(outputDirectory, name),
    fullPage: true
  });
};

await capture("dashboard-light-zh.png");
await page.getByRole("button", { name: "切换到深色模式" }).click();
await page.locator('html[data-theme="dark"]').waitFor();
await capture("dashboard-dark-zh.png");

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await page.getByRole("heading", { name: "Hello, Researcher!" }).waitFor();
await page
  .locator("[data-sonner-toast]")
  .waitFor({ state: "hidden", timeout: 6000 });
await capture("dashboard-dark-en.png");

await page.getByRole("button", { name: "Switch to Light Mode" }).click();
await page.locator('html[data-theme="light"]').waitFor();
await capture("dashboard-light-en.png");

await page.getByRole("button", { name: "Switch language" }).click();
await page.getByRole("menuitem", { name: "简体中文" }).click();
await page.getByRole("heading", { name: "你好，科研人！" }).waitFor();
await page
  .locator("[data-sonner-toast]")
  .waitFor({ state: "hidden", timeout: 6000 });

await context.close();
await browser.close();
console.log(`Final production screenshots: ${outputDirectory}`);
