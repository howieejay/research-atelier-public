import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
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

const outputDirectory = path.resolve("outputs", "planner-qa");
await mkdir(outputDirectory, { recursive: true });

const today = new Date();
const dateKey = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, "0"),
  String(today.getDate()).padStart(2, "0")
].join("-");
const monday = new Date(today);
monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
const weekStart = [
  monday.getFullYear(),
  String(monday.getMonth() + 1).padStart(2, "0"),
  String(monday.getDate()).padStart(2, "0")
].join("-");

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "zh-CN",
  colorScheme: "light",
  reducedMotion: "reduce",
  acceptDownloads: true
});
const page = await context.newPage();
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

async function api(pathname, options) {
  const response = await context.request.fetch(`${baseUrl}${pathname}`, options);
  if (!response.ok()) {
    throw new Error(`${pathname} failed: ${response.status()} ${await response.text()}`);
  }
  return response.json();
}

async function assertNoPageOverflow(label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    throw new Error(
      `${label} has page overflow: ${metrics.scrollWidth}px > ${metrics.clientWidth}px`
    );
  }
}

async function screenshot(name, width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(250);
  await assertNoPageOverflow(name);
  await page.screenshot({
    path: path.join(outputDirectory, `${name}.png`),
    fullPage: true
  });
}

const project = await api("/api/v1/projects", {
  method: "POST",
  data: {
    name: "跨学科科研工作流",
    description: "验证科研计划、真实工作记录、报告与附件证据链。",
    category: "Interdisciplinary research",
    status: "active",
    start_date: weekStart,
    deadline: dateKey,
    color: "#5B67D8",
    progress: 35
  }
});

const plannedTask = await api("/api/v1/tasks", {
  method: "POST",
  data: {
    title: "核对实验输入与预处理结果",
    description: "验证数据结构和可复现分析步骤。",
    project_id: project.id,
    status: "in_progress",
    priority: "high",
    start_date: dateKey,
    due_date: dateKey,
    start_time: "09:30",
    end_time: "11:00",
    planned_minutes: 90,
    tags: ["validation", "reproducibility"]
  }
});

await api("/api/v1/work/weekly-goals", {
  method: "POST",
  data: {
    title: "完成第一轮可复现分析",
    description: "把输入校验、分析运行与结果记录串成完整工作流。",
    project_id: project.id,
    week_start: weekStart,
    due_date: dateKey,
    priority: "high",
    status: "in_progress",
    task_ids: [plannedTask.id]
  }
});

const workLog = await api("/api/v1/work/logs", {
  method: "POST",
  data: {
    title: "输入校验与预处理记录",
    log_date: dateKey,
    content: "检查字段类型、缺失值和预处理输出，并记录可复现步骤。",
    work_type: "data_processing",
    project_id: project.id,
    duration_minutes: 75,
    achievements: "完成输入校验脚本，并在小型验证数据上得到一致结果。",
    problems: "一个数值字段存在混合空值编码。",
    solutions: "在预处理阶段统一空值表示。",
    unfinished_items: "在完整数据上重新运行。",
    next_plan: "明天运行完整验证并检查输出。",
    task_ids: [plannedTask.id],
    tags: ["validation"]
  }
});

await api("/api/v1/attachments/upload", {
  method: "POST",
  multipart: {
    file: {
      name: "validation-results.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("metric,value\nvalid_rows,120\nnulls,0\n", "utf8")
    },
    category: "processed_data",
    stage: "in_progress",
    project_id: project.id,
    resource_type: "work_log",
    resource_id: workLog.id
  }
});

await page.goto(`${baseUrl}/planner`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "工作概览", exact: true }).waitFor();
await screenshot("planner-overview-1440-light-zh", 1440, 900);

await page.goto(`${baseUrl}/planner/daily`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "每日工作", exact: true }).waitFor();
await page.getByText("核对实验输入与预处理结果", { exact: true }).waitFor();
await page.getByRole("button", { name: "添加任务", exact: true }).first().click();
const taskDialog = page.getByRole("dialog", { name: "创建任务", exact: true });
await taskDialog.getByLabel("任务名称").fill("稍后安排的任务");
const unscheduledResponse = page.waitForResponse((response) =>
  response.url().endsWith("/api/v1/tasks") && response.request().method() === "POST"
);
await taskDialog.getByRole("button", { name: "创建任务", exact: true }).click();
const unscheduled = await unscheduledResponse;
assert(unscheduled.ok());
const savedUnscheduled = await unscheduled.json();
assert.equal(savedUnscheduled.start_time, null);
assert.equal(savedUnscheduled.end_time, null);
await taskDialog.waitFor({ state: "hidden" });

await page.getByRole("button", { name: "添加任务", exact: true }).first().click();
await taskDialog.getByLabel("任务名称").fill("整理阶段性结果图表");
for (const [id, label, hour, minute] of [
  ["task-start-time", "开始时间", "14", "00"],
  ["task-end-time", "结束时间", "15", "30"]
]) {
  await taskDialog.locator(`#${id}`).press("Enter");
  const time = page.getByRole("dialog", { name: label, exact: true });
  await time.getByRole("spinbutton", { name: "小时" }).fill(hour);
  await time.getByRole("spinbutton", { name: "分钟" }).fill(minute);
  await time.getByRole("button", { name: "确认", exact: true }).click();
}
await taskDialog.getByLabel("预计耗时（分钟）").fill("90");
await taskDialog.locator('input[type="file"]').first().setInputFiles({
  name: "figure-notes.txt",
  mimeType: "text/plain",
  buffer: Buffer.from("Draft figure notes and source checks.", "utf8")
});
await taskDialog.getByRole("button", { name: "创建任务", exact: true }).click();
await page.getByText("整理阶段性结果图表", { exact: true }).waitFor();
await page.locator("[data-sonner-toast]").waitFor({ state: "hidden", timeout: 6000 }).catch(() => {});
await screenshot("planner-daily-1440-light-zh", 1440, 900);

await page.getByRole("button", { name: "记录工作", exact: true }).first().click();
const logDialog = page.getByRole("dialog");
await logDialog.getByLabel("日志标题").fill("图表结果复核");
await logDialog
  .getByLabel("工作内容", { exact: true })
  .fill("核对图表输入与标注，记录仍需补充的对照实验。");
await logDialog
  .getByLabel("阶段性成果")
  .fill("确认当前图表使用的数据版本与预处理记录一致。");
await logDialog.getByLabel("实际时长（分钟）").fill("40");
await logDialog.getByRole("button", { name: "创建", exact: true }).click();
await page.getByText("图表结果复核", { exact: true }).waitFor();

await page.goto(`${baseUrl}/planner/weekly`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "每周工作", exact: true }).waitFor();
await page.getByText("完成第一轮可复现分析", { exact: true }).waitFor();
await screenshot("planner-weekly-1440-light-zh", 1440, 900);

await page.goto(`${baseUrl}/planner/logs`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "科研工作日志", exact: true }).waitFor();
await page.getByText("输入校验与预处理记录", { exact: true }).waitFor();
await screenshot("planner-work-log-1280-light-zh", 1280, 720);

await page.goto(`${baseUrl}/planner/reports`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "日报与周报", exact: true }).waitFor();
await page.getByRole("button", { name: "生成日报", exact: true }).first().click();
const generateDialog = page.getByRole("dialog");
await generateDialog.getByRole("button", { name: "创建", exact: true }).click();
await page.locator("#report-body").waitFor();
await page.locator("[data-sonner-toast]").waitFor({ state: "hidden", timeout: 6000 }).catch(() => {});
await screenshot("planner-report-detail-1440-light-zh", 1440, 900);

const pdfRequestPromise = page.waitForRequest(
  (request) => request.url().includes("/export?format=pdf")
);
await page.getByRole("button", { name: "导出 PDF", exact: true }).click();
const pdfRequest = await pdfRequestPromise;
const pdfResponse = await context.request.get(pdfRequest.url());
if (!pdfResponse.ok()) {
  throw new Error(`PDF export failed: ${pdfResponse.status()}`);
}
await writeFile(
  path.join(outputDirectory, "planner-report-export.pdf"),
  await pdfResponse.body()
);

await page.getByRole("button", { name: "确认报告", exact: true }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "确认报告", exact: true }).click();
await page.getByRole("dialog").waitFor({ state: "hidden" });

await page.goto(`${baseUrl}/attachments`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "科研附件", exact: true }).waitFor();
await page.getByText("validation-results.csv", { exact: true }).waitFor();
await screenshot("attachments-1440-light-zh", 1440, 900);
await page.getByText("validation-results.csv", { exact: true }).click();
await page.getByRole("heading", { name: "附件详情", exact: true }).waitFor();
await screenshot("attachment-detail-1440-light-zh", 1440, 900);
await page.getByRole("button", { name: "关闭弹窗" }).click();

await page.goto(`${baseUrl}/planner/analytics`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "工作统计", exact: true }).waitFor();
await screenshot("planner-analytics-1440-light-zh", 1440, 900);
await screenshot("planner-analytics-1280-light-zh", 1280, 720);
await screenshot("planner-analytics-1920-light-zh", 1920, 1080);

await page.goto(`${baseUrl}/planner`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "切换到深色模式" }).click();
await page.locator('html[data-theme="dark"]').waitFor();
await screenshot("planner-overview-1440-dark-zh", 1440, 900);
await page.goto(`${baseUrl}/attachments`, { waitUntil: "networkidle" });
await screenshot("attachments-1440-dark-zh", 1440, 900);

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await page.getByRole("heading", { name: "Research Attachments", exact: true }).waitFor();
await page.locator("[data-sonner-toast]").waitFor({ state: "hidden", timeout: 6000 }).catch(() => {});
await screenshot("attachments-1440-dark-en", 1440, 900);

await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
await page.locator("[data-dashboard-planner]").waitFor();
await screenshot("dashboard-planner-1440-dark-en", 1440, 900);

if (errors.length) {
  throw new Error(`Browser console errors:\n${errors.join("\n")}`);
}

await context.close();
await browser.close();
console.log(`Planner QA passed. Screenshots: ${outputDirectory}`);
