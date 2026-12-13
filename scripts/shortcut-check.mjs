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

const outputDirectory = path.resolve("outputs", "shortcut-qa");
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

async function assertShortcutAndFocus(languageLabel) {
  const shortcut = page.getByLabel("Ctrl + K").first();
  await shortcut.waitFor();
  const text = (await shortcut.textContent()) ?? "";
  if (!text.includes("Ctrl") || !text.includes("K") || text.includes("⌘")) {
    throw new Error(`Unexpected shortcut label in ${languageLabel}: ${text}`);
  }

  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const focused = await page.evaluate(() => {
    const active = document.activeElement;
    return (
      active instanceof HTMLInputElement &&
      active.getAttribute("aria-label") ===
        document.querySelector('[role="dialog"] input')?.getAttribute("aria-label")
    );
  });
  if (!focused) {
    throw new Error(`Ctrl+K did not focus the search input in ${languageLabel}.`);
  }
}

await page.goto(baseUrl, { waitUntil: "networkidle" });
if ((await page.locator("html").getAttribute("lang")) === "en-US") {
  await page.getByRole("button", { name: "Switch language" }).click();
  await page.getByRole("menuitem", { name: "简体中文" }).click();
}
await page.getByRole("heading", { name: "你好，科研人！" }).waitFor();
const routeBefore = page.url();
await page.locator("header.topbar").screenshot({
  path: path.join(outputDirectory, "shortcut-hint-zh.png")
});
await assertShortcutAndFocus("Chinese");
await page.screenshot({
  path: path.join(outputDirectory, "global-search-shortcut-zh.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await page.getByRole("heading", { name: "Hello, Researcher!" }).waitFor();
if (page.url() !== routeBefore) throw new Error("Ctrl+K test changed the route.");
await page.locator("header.topbar").screenshot({
  path: path.join(outputDirectory, "shortcut-hint-en.png")
});
await assertShortcutAndFocus("English");
await page.screenshot({
  path: path.join(outputDirectory, "global-search-shortcut-en.png"),
  fullPage: false
});
await page.keyboard.press("Escape");

await page.getByRole("button", { name: "Switch language" }).click();
await page.getByRole("menuitem", { name: "简体中文" }).click();
await page.getByRole("heading", { name: "你好，科研人！" }).waitFor();

if (errors.length) {
  throw new Error(`Browser console errors:\n${errors.join("\n")}`);
}

await context.close();
await browser.close();
console.log("Ctrl+K shortcut and bilingual shortcut hint verified.");
