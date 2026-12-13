import { mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";

const baseUrl = process.env.VISUAL_BASE_URL ?? "http://127.0.0.1:8001";
const browserCandidates = [
  process.env.VISUAL_BROWSER_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter(Boolean);
const executablePath = browserCandidates[0];
if (!executablePath) throw new Error("No system browser executable was found.");

const outputDirectory = path.resolve("outputs", "venues-qa");
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "zh-CN",
  colorScheme: "light",
  reducedMotion: "reduce"
});
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));

async function assertNoOverflow(label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    throw new Error(
      `${label} has horizontal overflow: ${metrics.scrollWidth}px > ${metrics.clientWidth}px`
    );
  }
}

async function screenshot(name, width, height, fullPage = true) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(250);
  await assertNoOverflow(name);
  await page.screenshot({
    path: path.join(outputDirectory, `${name}.png`),
    fullPage
  });
}

let syncStatus;
for (let attempt = 0; attempt < 30; attempt += 1) {
  const response = await page.request.get(
    `${baseUrl}/api/v1/venues/sync-status`
  );
  syncStatus = await response.json();
  if (
    syncStatus.conference_count > 0 &&
    syncStatus.journal_count > 0 &&
    syncStatus.running_source_keys.length === 0
  ) {
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
if (!syncStatus?.conference_count || !syncStatus?.journal_count) {
  throw new Error("Automatic conference or journal initialization did not finish.");
}

const firstConference = (
  await (
    await page.request.get(
      `${baseUrl}/api/v1/venues/conferences?sort=deadline&order=asc&limit=1`
    )
  ).json()
).items[0];
const firstJournal = (
  await (
    await page.request.get(`${baseUrl}/api/v1/venues/journals?limit=1`)
  ).json()
).items[0];
const rankingJournal = (
  await (
    await page.request.get(
      `${baseUrl}/api/v1/venues/journals?ranking_system=doaj&limit=1`
    )
  ).json()
).items[0];
const project = await (
  await page.request.post(`${baseUrl}/api/v1/projects`, {
    data: {
      name: "Venue Sync QA Project",
      description: "Project association for automatic venue sync verification.",
      category: "Research methods",
      status: "active",
      color: "#5B67D8",
      progress: 10
    }
  })
).json();
await page.request.post(`${baseUrl}/api/v1/venues/watchlist`, {
  data: {
    entity_type: "conference",
    entity_id: firstConference.id,
    note: "Primary automatically synchronized venue",
    reminder_days: 14,
    project_id: project.id
  }
});

await page.goto(`${baseUrl}/venues`, { waitUntil: "networkidle" });
await page
  .getByRole("heading", { name: "学术会议与期刊", exact: true })
  .waitFor();
await page.getByText(firstConference.full_name, { exact: true }).first().waitFor();
await screenshot("venues-conferences-zh-light-1440", 1440, 900, false);
await screenshot("venues-conferences-zh-light-1920", 1920, 1080, false);
await page.getByLabel("举办年份").click();
await page.getByRole("option", { name: "2027", exact: true }).click();
await page.waitForFunction(
  () => document.querySelectorAll("[data-conference-card]").length > 0,
  undefined,
  { timeout: 10000 }
);
await screenshot("venues-conferences-year-filter-2027", 1440, 900, false);
await page.getByLabel("举办年份").click();
await page.getByRole("option", { name: "清除筛选" }).click();

const sidebar = page.locator("aside");
const expandedWidth = await sidebar.evaluate((element) =>
  element.getBoundingClientRect().width
);
if (Math.abs(expandedWidth - 248) > 1) {
  throw new Error(`Expanded sidebar width is ${expandedWidth}px, expected 248px.`);
}
await page.getByRole("button", { name: "收起侧边栏" }).click();
await page.waitForTimeout(250);
const collapsedWidth = await sidebar.evaluate((element) =>
  element.getBoundingClientRect().width
);
if (Math.abs(collapsedWidth - 68) > 1) {
  throw new Error(`Collapsed sidebar width is ${collapsedWidth}px, expected 68px.`);
}
const collapsedVenueLink = page.getByRole("link", {
  name: "学术会议与期刊",
  exact: true
});
await collapsedVenueLink.hover();
await page.getByRole("tooltip").waitFor({ state: "visible" });
await screenshot("venues-sidebar-collapsed-zh-light-1440", 1440, 900, false);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(250);
const persistedCollapsedWidth = await page.locator("aside").evaluate((element) =>
  element.getBoundingClientRect().width
);
if (Math.abs(persistedCollapsedWidth - 68) > 1) {
  throw new Error("Collapsed sidebar state did not persist after reload.");
}
await page.getByRole("button", { name: "展开侧边栏" }).click();

const manualShortName = `ORMS ${Date.now().toString().slice(-6)}`;
await page.getByRole("button", { name: "添加会议" }).click();
await page.getByLabel("会议全称").fill("Open Research Methods Symposium");
await page.getByLabel("会议简称").fill(manualShortName);
await page.getByLabel("缩写").fill("ORMS");
await page.getByLabel("主要领域").fill("Research methods");
await page.getByRole("button", { name: "保存" }).click();
await page
  .getByPlaceholder("搜索会议名称、简称或说明")
  .fill("ORMS");
await page.getByText(manualShortName, { exact: true }).first().waitFor();
await page.getByText("会议已保存", { exact: true }).waitFor();
const createdCard = page
  .getByText(manualShortName, { exact: true })
  .first()
  .locator(
    "xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' rounded-card ')][1]"
  );
await createdCard.getByRole("button", { name: "更多操作" }).click();
await page.getByRole("menuitem", { name: "删除" }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "删除" }).click();
await page.getByText("记录已归档", { exact: true }).waitFor();
await page.waitForFunction(
  () => document.querySelectorAll("[data-sonner-toast]").length === 0,
  undefined,
  { timeout: 6000 }
);

await page.getByRole("button", { name: "期刊", exact: true }).click();
await page.getByText(firstJournal.journal_name, { exact: true }).first().waitFor();
await screenshot("venues-journals-zh-light-1440", 1440, 900, false);
if (rankingJournal) {
  await page.getByLabel("评价体系").click();
  await page.getByRole("option", { name: "DOAJ", exact: true }).click();
  await page
    .getByText(rankingJournal.journal_name, { exact: true })
    .first()
    .waitFor();
  const rankingCard = page
    .getByText(rankingJournal.journal_name, { exact: true })
    .first()
    .locator("xpath=ancestor::div[@data-journal-card][1]");
  await rankingCard.getByRole("button", { name: "评价历史" }).click();
  await page
    .getByRole("heading", { name: "期刊评价历史", exact: true })
    .waitFor();
  await page
    .getByText(/来源：OpenAlex|Source: OpenAlex/)
    .first()
    .waitFor();
  await screenshot("journal-evaluation-history-zh-light-1440", 1440, 900, false);
  if (rankingJournal.issn) {
    await page
      .getByRole("button", { name: "用 Crossref 补充元数据" })
      .click();
    await page.getByText("Crossref 元数据已补充", { exact: true }).waitFor();
    await screenshot(
      "journal-evaluation-crossref-zh-light-1440",
      1440,
      900,
      false
    );
  }
  await page.keyboard.press("Escape");
}

await page.getByRole("button", { name: "截稿日历", exact: true }).click();
await page.getByText("2026年11月", { exact: true }).waitFor();
await screenshot("venues-deadlines-zh-light-1440", 1440, 900, false);

await page.getByRole("button", { name: "我的关注", exact: true }).click();
await page.getByText(firstConference.short_name, { exact: true }).waitFor();
await page.getByText("Primary automatically synchronized venue").waitFor();
await screenshot("venues-watchlist-zh-light-1440", 1440, 900, false);

await page.getByRole("button", { name: "同步中心" }).click();
await page.getByRole("heading", { name: "同步中心" }).waitFor();
await page.getByText("手动录入", { exact: true }).waitFor();
await page.getByText("CSV 导入", { exact: true }).waitFor();
await page.getByText("CCFDDL", { exact: true }).first().waitFor();
await page.getByText("OpenAlex", { exact: true }).first().waitFor();
await screenshot("venues-sources-zh-light-1440", 1440, 900, false);
await page.keyboard.press("Escape");

await page.goto(`${baseUrl}/projects/${project.id}`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "投稿目标", exact: true }).click();
await page.getByText(firstConference.short_name, { exact: true }).waitFor();
await screenshot("project-linked-venues-zh-light-1440", 1440, 900, false);

await page.goto(`${baseUrl}/venues`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "切换到深色模式" }).click();
await page.locator('html[data-theme="dark"]').waitFor();
await screenshot("venues-conferences-zh-dark-1440", 1440, 900, false);

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await page
  .getByRole("heading", { name: "Academic Venues", exact: true })
  .waitFor();
await page
  .getByText(firstConference.full_name, { exact: true })
  .first()
  .waitFor();
await page.waitForFunction(
  () => document.querySelectorAll("[data-sonner-toast]").length === 0,
  undefined,
  { timeout: 6000 }
);
await screenshot("venues-conferences-en-dark-1440", 1440, 900, false);
await page.setViewportSize({ width: 1280, height: 720 });
await assertNoOverflow("venues-en-dark-1280");
await screenshot("venues-conferences-en-dark-1280", 1280, 720, false);

await page.getByRole("button", { name: "Switch language" }).click();
await page.getByRole("menuitem", { name: "简体中文" }).click();
await page.getByRole("button", { name: "切换到浅色模式" }).click();
await page.locator('html[data-theme="light"]').waitFor();

if (consoleErrors.length) {
  throw new Error(`Browser console errors:\n${consoleErrors.join("\n")}`);
}

await context.close();
await browser.close();
console.log(`Venues QA completed. Screenshots: ${outputDirectory}`);
