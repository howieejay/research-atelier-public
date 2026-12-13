import { mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";

const baseUrl = process.env.VISUAL_BASE_URL ?? "http://127.0.0.1:8000";
const executablePath = [
  process.env.VISUAL_BROWSER_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter(Boolean)[0];
if (!executablePath) throw new Error("No system browser executable was found.");

const outputDirectory = path.resolve("outputs", "service-management");
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "zh-CN",
  reducedMotion: "reduce"
});
await context.addInitScript(() => localStorage.setItem("research-atelier-language", "zh-CN"));
const page = await context.newPage();
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

async function openUserMenu() {
  await page.locator("header.topbar").getByRole("button", { name: "打开用户菜单" }).click();
}

async function closeMenu() {
  await page.keyboard.press("Escape");
}

await page.route("**/api/v1/health", (route) =>
  route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({
      detail: "Backend temporarily unavailable",
      code: "BACKEND_OFFLINE"
    })
  })
);
await page.goto(baseUrl, { waitUntil: "networkidle" });
await openUserMenu();
await page.getByRole("menu").getByText("后端暂时不可用", { exact: true }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "backend-unavailable-zh.png"),
  fullPage: false
});
await closeMenu();

await page.unroute("**/api/v1/health");
await page.route("**/api/v1/health", (route) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      status: "degraded",
      database: "error",
      storage: "ok",
      version: "0.1.0",
      app_name: "Research Atelier"
    })
  })
);
await openUserMenu();
await page.getByRole("button", { name: "重新检查" }).click();
await page.getByRole("menu").getByText("数据库连接异常", { exact: true }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "database-error-zh.png"),
  fullPage: false
});
await closeMenu();

await page.unroute("**/api/v1/health");
await openUserMenu();
await page.getByRole("button", { name: "重新检查" }).click();
await page.getByRole("menu").getByText("服务正常", { exact: true }).waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "backend-healthy-zh.png"),
  fullPage: false
});
await closeMenu();
await page.locator(".sidebar footer").getByRole("button", { name: "打开用户菜单" }).click();
const sidebarMenu = page.getByRole("menu");
await sidebarMenu.getByRole("menuitem", { name: "新建项目" }).waitFor();
await sidebarMenu.getByRole("menuitem", { name: "新建任务" }).waitFor();
await sidebarMenu.getByText("服务正常", { exact: true }).waitFor();

const unexpectedErrors = errors.filter(
  (error) => !error.includes("503 (Service Unavailable)")
);
if (unexpectedErrors.length) {
  throw new Error(`Browser console errors:\n${unexpectedErrors.join("\n")}`);
}

await context.close();
await browser.close();
console.log(`Service status UI QA passed. Screenshots: ${outputDirectory}`);
