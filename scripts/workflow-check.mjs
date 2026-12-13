import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { preview } from "vite";
import { chromium } from "playwright-core";

const output = path.resolve(process.env.WORKFLOW_QA_OUTPUT ?? "outputs/workspace-polish-qa");
await mkdir(output, { recursive: true });
const dir = await mkdtemp(path.join(output, "fixture-"));
const database = path.join(dir, "fixture.db");
const base = "http://127.0.0.1:18742";
const backend = spawn(path.resolve(".venv/Scripts/python.exe"), ["backend/run.py", "--port", "18741"], {
  windowsHide: true,
  env: { ...process.env, RESEARCH_ATELIER_DATABASE_URL: "sqlite:///" + database.replaceAll("\\", "/"),
    RESEARCH_ATELIER_BACKUP_DIRECTORY: dir + "/backups", RESEARCH_ATELIER_ATTACHMENT_DIRECTORY: dir + "/files",
    RESEARCH_ATELIER_LOG_DIRECTORY: dir, RESEARCH_ATELIER_VENUE_CACHE_DIRECTORY: dir + "/cache",
    RESEARCH_ATELIER_VENUE_SYNC_ENABLED: "false" }
});
let server, browser;
try {
  server = await preview({ build: { outDir: process.env.VISUAL_BUILD_DIR ?? "outputs/workspace-polish-final" },
    preview: { host: "127.0.0.1", port: 18742, strictPort: true, proxy: { "/api": "http://127.0.0.1:18741" } } });
  let info;
  for (let i = 0; i < 60; i++) {
    if (backend.exitCode !== null) throw Error("Isolated backend exited");
    try { info = await (await fetch("http://127.0.0.1:18741/api/v1/settings/path-info")).json(); break; } catch { await delay(500); }
  }
  assert.equal(path.resolve(info.database_path), database);
  assert.equal(path.resolve((await (await fetch(base + "/api/v1/settings/path-info")).json()).database_path), database);
  browser = await chromium.launch({ executablePath: process.env.VISUAL_BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: "zh-CN", reducedMotion: "reduce" });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const post = async (route, data) => {
    const response = await page.request.post(base + "/api/v1/" + route, { data });
    assert.ok(response.ok(), await response.text());
    return response.json();
  };
  const dateKey = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  const day = new Date();
  const today = dateKey(day);
  const tomorrow = dateKey(new Date(day.getFullYear(), day.getMonth(), day.getDate()+1));
  const deadline = new Date(day.getFullYear() + 1, 3, 9);
  const project = await post("projects", {
    name: "光纤传感实验", color: "#A8CBAF", start_date: today, deadline: dateKey(deadline),
    description: "整理标定数据，核对本轮实验的采样窗口。"
  });
  const task = await post("tasks", { title: "复核采样窗口", start_date: today, due_date: today, start_time: "09:00", project_id: project.id });
  await post("work/logs", { title: "显微镜观察记录", content: "记录对照组和实验组的变化。", log_date: today, project_id: project.id });
  const archivedLog = await post("work/logs", { title: "已归档的实验记录", content: "历史观察。", log_date: today });
  assert.ok((await page.request.delete(base + "/api/v1/work/logs/" + archivedLog.id)).ok());
  for (const title of ["整理实验参数", "预处理观测数据", "核对实验编号"]) {
    await post("tasks", { title, project_id: project.id });
  }
  const futureTask = await post("tasks", { title: "下周整理实验笔记", due_date: dateKey(new Date(day.getFullYear(), day.getMonth(), day.getDate()+7)) });
  await post("venues/conferences", { short_name: "Optics QA", full_name: "Optics QA Conference", official_website: "https://example.org/optics", paper_deadline: dateKey(new Date(day.getFullYear(), day.getMonth(), day.getDate()-1)) });
  const goto = route => page.goto(base + route, { waitUntil: "networkidle" });
  const button = (name, parent = page) => parent.getByRole("button", { name, exact: true });
  const capture = name => page.screenshot({ path: path.join(output, name + ".png") });
  const checkTableHeadings = async () => {
    const headings = page.getByRole("columnheader");
    await headings.first().waitFor();
    assert.ok(await headings.evaluateAll(cells => cells.every(cell =>
      getComputedStyle(cell).fontSize === "15px" && getComputedStyle(cell).fontWeight === "600"
    )));
  };
  const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Viewport overflow at " + page.url());
  await goto("/");
  await page.getByRole("timer").waitFor();
  const stats = page.getByRole("dialog", { name: "专注统计" });
  await button("专注统计").click();
  await stats.getByText("这段时间还没有已完成的专注。", { exact: true }).waitFor();
  assert.equal(await stats.locator("canvas").count(), 0);
  await capture("pomodoro-stats-empty");
  await page.keyboard.press("Escape");
  await button("开始").click();
  await page.getByRole("combobox", { name: "选择任务" }).click();
  await page.getByRole("option", { name: new RegExp(futureTask.title) }).click();
  await page.locator("[data-pomodoro]").getByText(futureTask.title, { exact: true }).waitFor();
  await page.getByText("正在专注", { exact: true }).waitFor();
  await capture("pomodoro-focusing");
  await button("重置计时").click();
  await page.getByRole("combobox", { name: "选择任务" }).getByText(futureTask.title).waitFor();
  const duration = page.getByRole("spinbutton", { name: "本轮时长（分钟）" });
  await duration.fill("2");
  await duration.press("Enter");
  assert.equal(await page.getByRole("timer").innerText(), "02:00");
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.getByRole("timer").innerText(), "02:00");
  await page.getByRole("combobox", { name: "选择任务" }).getByText(futureTask.title).waitFor();
  await button("自定义事项").click();
  await page.getByRole("textbox", { name: "输入专注事项" }).fill("整理文献批注");
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.getByRole("textbox", { name: "输入专注事项" }).inputValue(), "整理文献批注");
  const projectCard = page.locator("[data-project-progress]");
  const timerCard = page.locator("[data-pomodoro]");
  const pendingPages = projectCard.getByRole("navigation", { name: /待办分页/ });
  await pendingPages.getByText("1 / 4").waitFor();
  const pendingTitles = [task.title, "整理实验参数", "预处理观测数据", "核对实验编号"];
  const displayedTask = () => projectCard.getByText(new RegExp("^(" + pendingTitles.join("|") + ")$"));
  const firstPending = await displayedTask().innerText();
  await pendingPages.getByRole("button", { name: /下一页/ }).click();
  await pendingPages.getByText("2 / 4").waitFor();
  await projectCard.getByText(firstPending, { exact: true }).waitFor({ state: "hidden" });
  assert.equal(await displayedTask().count(), 1);
  assert.equal(new URL(page.url()).pathname, "/");
  await capture("project-page-2");
  await pendingPages.getByRole("button", { name: /上一页/ }).click();
  await projectCard.getByText(firstPending, { exact: true }).waitFor();
  const projectBounds = await projectCard.boundingBox();
  const timerBounds = await timerCard.boundingBox();
  const modeBounds = await timerCard.getByRole("group").first().boundingBox();
  const subjectBounds = await page.getByRole("textbox", { name: "输入专注事项" }).locator("../..").boundingBox();
  const countdownBounds = await page.getByRole("timer").locator("../..").boundingBox();
  assert.ok(Math.abs(subjectBounds.y - modeBounds.y - modeBounds.height - 12) <= 1);
  assert.ok(Math.abs(countdownBounds.y - subjectBounds.y - subjectBounds.height - 12) <= 1);
  assert.equal(projectBounds.y, timerBounds.y);
  assert.equal(projectBounds.height, timerBounds.height);
  assert.equal(await projectCard.getByRole("progressbar").count(), 0);
  assert.equal(await timerCard.getByText(/本组/).count(), 0);
  const hoverColors = [];
  for (const label of ["专注统计", "番茄时钟设置", "重置计时", "跳到下一轮"]) {
    const control = button(label, timerCard);
    const bounds = await control.boundingBox();
    assert.ok(bounds && bounds.width >= 36 && bounds.height >= 36, label);
    await control.hover();
    const tooltip = page.getByRole("tooltip", { name: label, exact: true });
    await tooltip.waitFor();
    hoverColors.push(await control.evaluate(el => getComputedStyle(el).backgroundColor));
    await page.mouse.move(600, 110, { steps: 8 });
    await tooltip.waitFor({ state: "hidden" });
  }
  assert.ok(hoverColors.every(color => color === hoverColors[0] && color !== "rgba(0, 0, 0, 0)"), hoverColors.join(", "));
  await capture("home-custom-focus");
  await capture("home-desktop");
  await button("开始").click();
  await page.waitForFunction(() => document.querySelector('[role=timer]').textContent !== "02:00");
  await button("暂停").click();
  const paused = await page.getByRole("timer").innerText();
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.getByRole("timer").innerText(), paused);
  await button("休息").click();
  assert.equal(await page.getByRole("timer").innerText(), "05:00");
  await page.getByText("把目光移开屏幕，看看远处。").waitFor();
  await capture("pomodoro-short-break");
  await button("长休息").click();
  await page.getByText("离开座位走一走，伸展一下肩背。").waitFor();
  await capture("pomodoro-long-break");
  await button("休息").click();
  await page.context().grantPermissions(["notifications"]);
  await page.evaluate(() => {
    const original = window.Notification;
    window.Notification = new Proxy(original, {
      construct(target, args) {
        document.documentElement.dataset.pomodoroNotification = args[1].body;
        return Reflect.construct(target, args);
      }
    });
  });
  await button("番茄时钟设置").click();
  await capture("timer-settings");
  const settings = page.getByRole("dialog", { name: "番茄时钟设置" });
  const footerButtonsAlign = async (names, dialog) => {
    const bounds = await Promise.all(names.map((name) => button(name, dialog).boundingBox()));
    assert.ok(bounds.every((rect) => Math.abs(rect.y - bounds[0].y) <= 1));
  };
  await footerButtonsAlign(["恢复默认设置", "取消", "保存"], settings);
  await settings.locator("#timer-focus").fill("12");
  await button("恢复默认设置", settings).click();
  assert.equal(await settings.locator("#timer-focus").inputValue(), "25");
  await settings.locator("#timer-focus").fill("1");
  await settings.locator("#timer-break").fill("2");
  await settings.locator("#timer-longBreak").fill("3");
  await settings.locator("#timer-interval").fill("1");
  await settings.getByRole("switch", { name: "自动开始下一轮" }).click();
  await settings.getByRole("switch", { name: "桌面通知" }).click();
  assert.equal(await settings.getByRole("switch", { name: "桌面通知" }).getAttribute("aria-checked"), "true");
  await button("保存", settings).click();
  await button("专注").click();
  assert.equal(await page.getByRole("timer").innerText(), "01:00");
  await page.clock.install();
  await button("开始").click();
  await page.getByRole("link", { name: "每日工作", exact: true }).click();
  await page.clock.fastForward(61_000);
  await page.getByText("专注结束 · 整理文献批注", { exact: true }).waitFor();
  assert.equal(await page.locator("html").getAttribute("data-pomodoro-notification"), "专注结束 · 整理文献批注");
  await page.getByRole("link", { name: "首页", exact: true }).click();
  await page.getByText("今日专注 1 轮").waitFor();
  await button("专注统计").click();
  await stats.getByRole("heading", { name: "每日专注时长（分钟）" }).waitFor();
  const totalFocus = stats.getByText("专注总时长", { exact: true }).locator("..").locator("dd");
  assert.match(await totalFocus.innerText(), /^1\s*分钟$/);
  assert.equal(await stats.getByText("完成轮次", { exact: true }).locator("..").locator("dd").innerText(), "1");
  await stats.getByText("整理文献批注", { exact: true }).waitFor();
  await stats.locator("canvas").first().waitFor();
  await button("近 30 天", stats).click();
  await stats.getByText("整理文献批注", { exact: true }).waitFor();
  await capture("pomodoro-stats");
  await page.keyboard.press("Escape");
  await page.reload({ waitUntil: "networkidle" });
  await button("专注统计").click();
  await stats.getByText("整理文献批注", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await button("长休息").getAttribute("aria-pressed"), "true");
  await button("暂停").click();
  await button("跳到下一轮").click();
  assert.equal(await page.getByRole("timer").innerText(), "01:00");
  await button("重置计时").click();
  await goto("/planner/daily");
  await button("后一天").click();
  await button("回到今天").click();
  await button("顺延任务").first().click();
  const dialog = page.getByRole("dialog").last();
  const rescheduleField = dialog.locator("#reschedule-date");
  const nextDayShortcut = button("后一天", dialog);
  assert.ok(Math.abs((await nextDayShortcut.boundingBox()).y - (await rescheduleField.boundingBox()).y) <= 1);
  const fullDate = new Intl.DateTimeFormat("zh-CN", { dateStyle: "long" });
  const dayAfterTomorrow = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 2);
  await rescheduleField.click();
  assert.ok(await button(fullDate.format(day)).isDisabled());
  await button(fullDate.format(dayAfterTomorrow)).click();
  assert.match(await rescheduleField.innerText(), new RegExp(fullDate.format(dayAfterTomorrow)));
  await nextDayShortcut.click();
  assert.match(await rescheduleField.innerText(), new RegExp(fullDate.format(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1))));
  await capture("reschedule");
  await button("顺延任务", dialog).click();
  await page.waitForFunction(() => !document.querySelector('[role=dialog]'));
  assert.equal((await (await page.request.get(base + "/api/v1/tasks/" + task.id)).json()).due_date, tomorrow);
  await button("后一天").click();
  await button("删除").first().click();
  await page.getByRole("alertdialog").getByRole("button").last().click();
  await button("回收站", page.getByRole("main")).click();
  const trash = page.getByRole("dialog", { name: "回收站", exact: true });
  const purge = page.getByRole("alertdialog");
  assert.equal(new URL(page.url()).pathname, "/planner/daily");
  await trash.getByText(task.title, { exact: true }).waitFor();
  assert.equal(await trash.getByText("已归档", { exact: true }).count(), 0);
  await button("彻底删除", trash).click();
  await button("取消", purge).click();
  await trash.getByText(task.title, { exact: true }).waitFor();
  await capture("trash-populated");
  await button("恢复", trash).click();
  await page.getByText("回收站为空", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await goto("/planner/weekly");
  await button("已归档", page.getByRole("main")).click();
  await page.getByRole("dialog", { name: "已归档" }).getByText("没有已归档的记录").waitFor();
  await page.keyboard.press("Escape");
  await button("回收站", page.getByRole("main")).click();
  await trash.getByText("回收站为空").waitFor();
  const trashFilterRow = trash.getByText("0 条记录", { exact: true }).locator("..");
  assert.ok(await trashFilterRow.evaluate(row => getComputedStyle(row).borderBottomWidth === "0px" && getComputedStyle(row).marginBottom === "8px"));
  await capture("trash-dialog");
  await page.keyboard.press("Escape");
  await page.request.delete(base + "/api/v1/notes/" + (await post("notes", { title: "用于单条清除", content: "Test", note_date: today })).id);
  await page.request.post(base + "/api/v1/tasks/" + futureTask.id + "/trash");
  await goto("/projects");
  await button("回收站", page.locator("aside")).click();
  const noteRow = trash.getByRole("listitem").filter({ hasText: "用于单条清除" });
  await button("彻底删除", noteRow).click();
  await button("彻底删除", purge).click();
  await noteRow.waitFor({ state: "hidden" });
  await button("清空回收站", trash).click();
  await button("清空回收站", purge).click();
  await trash.getByText("回收站为空").waitFor();
  await page.keyboard.press("Escape");
  await goto("/trash");
  await trash.getByText("回收站为空").waitFor();
  assert.equal(new URL(page.url()).pathname, "/");
  await page.keyboard.press("Escape");
  await goto("/planner/logs");
  const log = page.getByRole("heading", { name: "显微镜观察记录" });
  assert.equal(await log.evaluate(el => getComputedStyle(el).fontSize), "16px");
  assert.equal(await page.getByText("记录对照组和实验组的变化。").evaluate(el => getComputedStyle(el).fontSize), "16px");
  await capture("work-logs");
  const fromDate = page.getByRole("button", { name: /^开始日期/ });
  const toDate = page.getByRole("button", { name: /^结束日期/ });
  await fromDate.getByText("开始日期").click();
  assert.equal(await fromDate.getAttribute("aria-expanded"), "true");
  await capture("work-log-date-filter");
  await button(fullDate.format(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1))).click();
  assert.equal(new URL(page.url()).searchParams.get("date_from"), tomorrow);
  await log.waitFor({ state: "hidden" });
  await fromDate.press("Enter");
  await button("今天").click();
  assert.equal(new URL(page.url()).searchParams.get("date_from"), today);
  await toDate.locator("svg").click();
  assert.equal(await toDate.getAttribute("aria-expanded"), "true");
  await button("今天").click();
  assert.equal(new URL(page.url()).searchParams.get("date_to"), today);
  await page.reload({ waitUntil: "networkidle" });
  await log.waitFor();
  assert.equal(new URL(page.url()).searchParams.get("date_from"), today);
  assert.equal(new URL(page.url()).searchParams.get("date_to"), today);
  for (const date of [fromDate, toDate]) {
    await date.press("Space");
    await button("清除").click();
  }
  assert.equal(new URL(page.url()).search, "");
  await button("新建工作日志").click();
  const logForm = page.getByRole("dialog", { name: "新建工作日志" });
  const emptyFields = logForm.locator("#work-log-form input[placeholder], #work-log-form textarea[placeholder]");
  assert.equal(await emptyFields.count(), 9);
  assert.deepEqual(await emptyFields.evaluateAll(fields => fields.map(field => field.value)), Array(9).fill(""));
  assert.equal(await logForm.getByRole("alert").count(), 0);
  await capture("work-log-examples");
  await button("创建", logForm).click();
  await logForm.getByText("请输入日志标题").waitFor();
  await page.keyboard.press("Escape");
  await button("已归档 1").click();
  await page.getByRole("heading", { name: "已归档的实验记录" }).waitFor();
  assert.equal(await log.count(), 0);
  assert.equal(await page.getByRole("dialog").count(), 0);
  await capture("work-logs-archived");
  await goto("/projects");
  const track = page.getByRole("progressbar").first();
  await track.hover();
  const progressGroup = track.locator("..");
  assert.ok((await track.boundingBox()).width >= (await progressGroup.boundingBox()).width * 0.7);
  await capture("project-grid");
  assert.ok(await track.evaluate(el => el.clientWidth > 0 && getComputedStyle(el).backgroundColor !== "rgba(0, 0, 0, 0)"));
  await button("列表", page.getByRole("main")).click();
  await checkTableHeadings();
  const projectListTrack = page.getByRole("table").getByRole("progressbar").first();
  assert.ok((await projectListTrack.boundingBox()).width > 100);
  await capture("project-list");
  await page.setViewportSize({ width: 320, height: 844 });
  await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth).catch(async (error) => {
    await capture("project-list-320-overflow");
    console.error(await page.locator("main").evaluate(main => [...main.querySelectorAll("*")]
      .filter(el => el.getBoundingClientRect().right > innerWidth && !el.closest("table"))
      .slice(0, 12).map(el => ({ tag: el.tagName, width: el.clientWidth, className: el.getAttribute("class") }))));
    throw error;
  });
  assert.ok(await page.getByRole("table").locator("..").evaluate(el => el.scrollWidth > el.clientWidth));
  assert.ok((await projectListTrack.boundingBox()).width >= 96);
  await capture("project-list-320");
  await page.setViewportSize({ width: 1440, height: 960 });
  await button("网格", page.getByRole("main")).click();
  await button("新建项目").click();
  for (const id of ["project-start", "project-deadline"]) {
    await page.locator("#" + id).click();
    const footer = button("今天").last();
    const lastDay = page.locator("button[aria-pressed][aria-label]").last();
    assert.ok((await footer.boundingBox()).y > (await lastDay.boundingBox()).y);
    await footer.click();
  }
  await page.keyboard.press("Escape");
  await goto("/projects/" + project.id);
  assert.equal(await page.getByRole("button", { name: "归档项目" }).innerText(), "归档");
  assert.equal(await page.getByRole("button", { name: "删除项目" }).innerText(), "删除");
  const detailTrack = page.getByRole("progressbar", { name: "进度", exact: true });
  assert.ok((await detailTrack.boundingBox()).width > 100);
  const overviewPanel = page.getByRole("heading", { name: "项目概览", exact: true }).locator("../..");
  const detailPanel = page.getByRole("heading", { name: "项目详情", exact: true }).locator("..");
  const [leftPanel, rightPanel] = await Promise.all([overviewPanel.boundingBox(), detailPanel.boundingBox()]);
  assert.equal(leftPanel.y, rightPanel.y);
  assert.equal(leftPanel.height, rightPanel.height);
  await overviewPanel.getByText(fullDate.format(deadline), { exact: true }).waitFor();
  await detailPanel.getByText(new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric" }).format(day), { exact: true }).waitFor();
  await capture("project-detail");
  await goto("/venues");
  await page.getByRole("button", {name:/已过期/}).first().click();
  assert.equal(await dialog.getByRole("link", {name:/Optics QA/}).first().getAttribute("href"), "https://example.org/optics");
  await page.keyboard.press("Escape");
  await goto("/tasks");
  await button("新建任务").click();
  await page.locator("#task-project").click();
  const option = page.getByRole("option", { name: /光纤传感实验/ });
  assert.ok(await option.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 14));
  await capture("project-picker");
  await option.click();
  await page.keyboard.press("Escape");
  await page.request.patch(base + "/api/v1/tasks/" + task.id, { data: { status: "completed", actual_minutes: 85 } });
  await goto("/calendar");
  await page.getByText(task.title, { exact:true }).first().waitFor();
  await goto("/tasks");
  const completedLane = page.getByRole("region", { name: "已完成", exact: true });
  await completedLane.getByText(task.title, { exact: true }).waitFor();
  await completedLane.getByText("已归档", { exact: true }).waitFor();
  await completedLane.getByText("总耗时 1 小时 25 分钟", { exact: true }).waitFor();
  const boardCompletion = completedLane.getByText(/^完成于/);
  const completionRecord = await (await page.request.get(base + "/api/v1/tasks/" + task.id)).json();
  assert.equal(await boardCompletion.getAttribute("datetime"), completionRecord.completed_at);
  await capture("completed-task-board");
  await button("切换到列表视图").click();
  const completedRow = page.getByRole("row").filter({ hasText: task.title });
  await completedRow.getByText("总耗时 1 小时 25 分钟", { exact: true }).waitFor();
  await page.request.patch(base + "/api/v1/tasks/" + task.id, { data: { actual_minutes: 25 } });
  await page.reload({ waitUntil: "networkidle" });
  await completedRow.getByText("总耗时 25 分钟", { exact: true }).waitFor();
  await button("切换到看板视图").click();
  await button("管理任务 " + task.title, completedLane).click();
  await page.getByRole("menuitem", { name: "取消归档" }).click();
  await completedLane.getByText("已归档", { exact: true }).waitFor({ state: "hidden" });
  await completedLane.getByText(task.title, { exact: true }).waitFor();
  const taskState = await (await page.request.get(base + "/api/v1/tasks/" + task.id)).json();
  assert.equal(taskState.status, "completed");
  assert.equal(taskState.archived_at, null);
  assert.equal(taskState.completed_at, completionRecord.completed_at);
  assert.equal(taskState.actual_minutes, 25);
  await post("tasks/" + task.id + "/archive", {});
  await button("已归档", page.getByRole("main")).click();
  await page.getByText(task.title, { exact: true }).waitFor();
  await button("删除全部归档任务").click();
  await button("移入回收站", purge).click();
  await page.getByText("已将 1 项归档任务移入回收站").waitFor();
  const noteId = (await post("notes", { title: "分类外的随手记", content: "Test", note_date: today })).id;
  const deletedProject = await post("projects", { name: "待恢复的项目" });
  const deletedLog = await post("work/logs", { title: "待恢复的工作日志", log_date: today });
  assert.ok((await page.request.delete(base + "/api/v1/notes/" + noteId)).ok());
  assert.ok((await page.request.post(base + "/api/v1/trash/projects/" + deletedProject.id)).ok());
  assert.ok((await page.request.post(base + "/api/v1/trash/work-logs/" + deletedLog.id)).ok());
  await button("回收站", page.getByRole("main")).click();
  await trash.getByText("待恢复的工作日志", { exact: true }).waitFor();
  const rowHeight = await trash.getByRole("listitem").first().evaluate(el => el.getBoundingClientRect().height);
  assert.ok(rowHeight < 65, `Trash row is too tall: ${rowHeight}`);
  await trash.getByText("4 条记录", { exact: true }).waitFor();
  await capture("trash-mixed");
  const filter = trash.getByRole("combobox", { name: "按分类筛选回收站" });
  await filter.click();
  await page.getByRole("option", { name: "今日任务" }).click();
  await trash.getByText(task.title, { exact: true }).waitFor();
  assert.equal(await trash.getByText("分类外的随手记").count(), 0);
  await capture("trash-categorized");
  await button("一键恢复", trash).click();
  await button("一键恢复", purge).click();
  await trash.getByText("回收站为空").waitFor();
  await page.keyboard.press("Escape");
  await page.getByText(task.title, { exact: true }).waitFor();
  await button("回收站", page.getByRole("main")).click();
  await trash.getByText("分类外的随手记").waitFor();
  await button("一键恢复", trash).click();
  await button("一键恢复", purge).click();
  await trash.getByText("回收站为空").waitFor();
  await page.keyboard.press("Escape");

  for (const width of [390, 320]) {
    await page.setViewportSize({width, height: 844});
    for (const route of ["/", "/tasks", "/planner/daily", "/planner/weekly", "/projects/" + project.id, "/calendar", "/venues"]) {
      await goto(route);
      await fits();
      if (route === "/planner/weekly") {
        const weeklyLog = page.getByRole("heading", { name: "显微镜观察记录" });
        await weeklyLog.scrollIntoViewIfNeeded();
        assert.equal(await weeklyLog.evaluate(el => getComputedStyle(el).fontSize), "16px");
        await capture("weekly-work-logs-" + width);
      }
      if (route === "/planner/daily") {
        await page.getByRole("button", { name: "记录工作", exact: true }).click();
        const mobileLogForm = page.getByRole("dialog", { name: "新建工作日志" });
        assert.ok(await mobileLogForm.evaluate(el => el.scrollWidth <= el.clientWidth));
        await capture("work-log-examples-" + width);
        await page.keyboard.press("Escape");
        await button("回收站", page.getByRole("main")).click();
        await trash.getByText("回收站为空").waitFor();
        assert.ok(await trash.evaluate((element) => element.scrollWidth <= element.clientWidth));
        await capture("trash-" + width);
        await page.keyboard.press("Escape");
      }
      if (route === "/") {
        await page.getByRole("timer").evaluate((element) => element.scrollIntoView({ block: "center" }));
        const statsButtonBounds = await button("专注统计").boundingBox();
        const gearBounds = await button("番茄时钟设置").boundingBox();
        assert.ok(Math.abs(statsButtonBounds.y - gearBounds.y) <= 1);
        const titleBounds = await page.getByRole("heading", { name: "番茄时钟" }).boundingBox();
        assert.ok(statsButtonBounds.x - (titleBounds.x + titleBounds.width) <= 8);
        await capture("timer-" + width);
        await button("番茄时钟设置").click();
        await footerButtonsAlign(["恢复默认设置", "取消", "保存"], settings);
        assert.ok(await settings.evaluate(el => el.scrollWidth <= el.clientWidth));
        await capture("timer-settings-" + width);
        await page.keyboard.press("Escape");
        await button("专注统计").click();
        await stats.getByText("整理文献批注", { exact: true }).waitFor();
        assert.ok(await stats.evaluate(el => el.scrollWidth <= el.clientWidth));
        await capture("pomodoro-stats-" + width);
        await page.keyboard.press("Escape");
      }
    }
  }
  await goto("/");
  await button("切换语言").click();
  await page.getByRole("menuitem", { name: "English" }).click();
  await button("Pomodoro settings").click();
  const englishSettings = page.getByRole("dialog", { name: "Pomodoro settings" });
  await footerButtonsAlign(["Restore defaults", "Cancel", "Save"], englishSettings);
  assert.ok(await englishSettings.evaluate(el => el.scrollWidth <= el.clientWidth));
  await capture("timer-settings-en-320");
  await page.keyboard.press("Escape");
  const midnightPage = await browser.newPage();
  const beforeMidnight = new Date(day);
  beforeMidnight.setHours(23, 59, 57, 0);
  await midnightPage.clock.install({ time: beforeMidnight });
  await midnightPage.goto(base + "/planner/daily", { waitUntil: "networkidle" });
  const rollover = midnightPage.waitForRequest(req => req.url().includes("/work/daily?date=" + tomorrow));
  await midnightPage.clock.fastForward(4000);
  await rollover;
  await midnightPage.close();
  assert.deepEqual(errors, []);
  await button("Switch language").click();
  await page.getByRole("menuitem", { name: "简体中文" }).click();
  await page.locator('html[lang="zh-CN"]').waitFor();
  await page.setViewportSize({ width: 1440, height: 960 });
  const otherProject = await post("projects", { name: "另一个实验项目" });
  await goto("/");
  const projectPages = projectCard.getByRole("navigation", { name: "项目进展分页" });
  await projectPages.getByText(/^1 \/ [2-5]$/).waitFor();
  assert.equal(await projectCard.locator("article").count(), 1);
  await projectCard.getByText(otherProject.name, { exact: true }).waitFor();
  await projectPages.getByRole("button", { name: /下一页/ }).click();
  await projectCard.getByText(otherProject.name, { exact: true }).waitFor({ state: "hidden" });
  await projectPages.getByRole("button", { name: /上一页/ }).click();
  await projectCard.getByText(otherProject.name, { exact: true }).waitFor();

  const finishResponse = await page.request.patch(base + "/api/v1/projects/" + otherProject.id, { data: { status: "completed" } });
  assert.ok(finishResponse.ok());
  assert.equal((await finishResponse.json()).archive_previous_status, "completed");
  await goto("/projects?status=completed");
  const completedProject = page.getByRole("link", { name: "打开项目 " + otherProject.name });
  await completedProject.getByText("已完成", { exact: true }).waitFor();
  await completedProject.getByText("已归档", { exact: true }).waitFor();
  await completedProject.click();
  await page.getByRole("heading", { name: otherProject.name }).waitFor();
  await capture("completed-project");
  await button("取消归档").click();
  await button("取消归档", page.getByRole("dialog", { name: "取消归档项目" })).click();
  await button("归档项目").waitFor();
  const projectState = await (await page.request.get(base + "/api/v1/projects/" + otherProject.id)).json();
  assert.equal(projectState.status, "completed");
  assert.equal(projectState.archived_at, null);
  await page.getByText("已完成", { exact: true }).waitFor();
  assert.equal(await page.getByText("已归档", { exact: true }).count(), 0);
  const checkToday = async (scope = page) => {
    const controls = scope.locator("[data-date-navigation]");
    const arrowsAndReset = controls.getByRole("button");
    await button("今天", controls).waitFor();
    assert.equal(await arrowsAndReset.count(), 3);
    assert.equal(await button("今天", controls).evaluate(el => getComputedStyle(el).borderTopColor), "rgba(0, 0, 0, 0)");
    await arrowsAndReset.last().click();
    await button("回到今天", controls).click();
    await button("今天", controls).waitFor();
  };
  await goto("/");
  await checkToday(page.locator("[data-dashboard-calendar]"));
  await goto("/calendar");
  await checkToday();
  await button("周", page.getByRole("main")).click();
  await checkToday();
  await button("日", page.getByRole("main")).click();
  await checkToday();
  await capture("calendar-controls");
  await goto("/tasks");
  await button("切换到日历视图").click();
  await checkToday();
  const monthCalendar = page.getByRole("region", { name: "日历", exact: true });
  const completedPreview = monthCalendar.getByText(task.title, { exact: true }).first();
  await completedPreview.waitFor();
  assert.equal(await completedPreview.evaluate(el => getComputedStyle(el).fontSize), "14px");
  assert.equal(await completedPreview.locator("..").evaluate(el => getComputedStyle(el).opacity), "1");
  await capture("task-board-calendar");
  await page.setViewportSize({ width: 320, height: 844 });
  await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth);
  assert.ok(await monthCalendar.evaluate(el => el.scrollWidth > el.clientWidth));
  assert.equal(await completedPreview.evaluate(el => getComputedStyle(el).fontSize), "14px");
  await page.setViewportSize({ width: 1440, height: 960 });
  await button("切换到看板视图").click();
  await goto("/planner/daily");
  await checkToday();
  await goto("/planner/weekly");
  await button("本周", page.locator("[data-date-navigation]")).waitFor();
  const weeklyLogs = page.getByRole("heading", { name: "本周工作记录" }).locator("..");
  const weeklyLog = weeklyLogs.getByRole("heading", { name: "显微镜观察记录" });
  assert.equal(await weeklyLog.evaluate(el => getComputedStyle(el).fontSize), "16px");
  assert.equal(await weeklyLogs.locator("time").first().evaluate(el => getComputedStyle(el).fontSize), "14px");
  await weeklyLogs.scrollIntoViewIfNeeded();
  await capture("weekly-work-logs");
  await goto("/venues");
  await button("截稿日历").click();
  await checkToday();
  await goto("/ai-assistant");
  assert.deepEqual(await page.locator(".topbar nav li").allTextContents(), ["AI 助手"]);

  await page.evaluate(() => {
    const key = "research-atelier.pomodoro";
    const saved = JSON.parse(localStorage.getItem(key));
    const samples = [
      [1, 55, "梳理分析结果"],
      [3, 25, "整理参考资料"],
      [5, 40, "核对实验数据"],
      [21, 35, "复核上周进展"]
    ];
    for (const [offset, minutes, title] of samples) {
      const ended = new Date();
      ended.setDate(ended.getDate() - offset);
      ended.setHours(14, 0, 0, 0);
      saved.state.history.push({ title, minutes, startedAt: +ended - minutes * 60_000, endedAt: +ended });
    }
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await goto("/");
  await button("专注统计").click();
  await stats.getByText("核对实验数据", { exact: true }).waitFor();
  assert.equal(await stats.getByText("复核上周进展", { exact: true }).count(), 0);
  assert.match(await totalFocus.innerText(), /^121\s*分钟$/);
  await capture("pomodoro-trend-7");
  await button("近 30 天", stats).click();
  await stats.getByText("复核上周进展", { exact: true }).waitFor();
  assert.match(await totalFocus.innerText(), /^156\s*分钟$/);
  await capture("pomodoro-trend-30");
  await page.keyboard.press("Escape");
  const progressUpdate = await page.request.patch(base + "/api/v1/projects/" + otherProject.id, { data: { progress: 60 } });
  assert.ok(progressUpdate.ok());
  await goto("/");
  const homeProgress = page.locator("[data-project-progress]").getByRole("progressbar");
  await homeProgress.waitFor();
  assert.ok((await homeProgress.boundingBox()).width > 100);

  const uploaded = await page.request.post(base + "/api/v1/attachments/upload", {
    multipart: { file: { name: "table-qa.txt", mimeType: "text/plain", buffer: Buffer.from("Isolated table sample") } }
  });
  assert.ok(uploaded.ok(), await uploaded.text());
  for (const route of ["/attachments", "/planner/analytics", "/settings/logs", "/tasks"]) {
    await goto(route);
    if (route === "/tasks") await button("切换到列表视图").click();
    await checkTableHeadings();
  }
  await button("切换到看板视图").click();
  await page.setViewportSize({ width: 320, height: 844 });
  await goto("/planner/logs");
  await fits();
  await fromDate.getByText("开始日期").click();
  const dateGrid = page.getByRole("dialog").filter({ has: button("今天") });
  const dateBounds = await dateGrid.boundingBox();
  assert.ok(dateBounds.x >= 0 && dateBounds.x + dateBounds.width <= 320);
  await capture("work-log-date-filter-320");
  await button("今天", dateGrid).click();
  await toDate.getByText("结束日期").click();
  await button("今天").click();
  assert.ok(await fromDate.locator("span").first().evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.ok(await toDate.locator("span").first().evaluate(el => el.scrollWidth <= el.clientWidth));
  await capture("work-log-dates-selected-320");
  assert.deepEqual(errors, []);

  if (process.argv.includes("--routes")) {
    const suite = spawn(process.execPath, ["scripts/route-theme-check.mjs"], {
      env: { ...process.env, VISUAL_BASE_URL: base }, windowsHide: true, stdio: "inherit"
    });
    assert.equal((await once(suite, "exit"))[0], 0);
  }
  if (process.argv.includes("--tasks")) {
    const suite = spawn(process.execPath, ["scripts/task-delete-check.mjs"], {
      env: { ...process.env, VISUAL_BASE_URL: base, VISUAL_TEST_DATABASE: database }, windowsHide: true, stdio: "inherit"
    });
    assert.equal((await once(suite, "exit"))[0], 0);
  }
  console.log("Workflow browser checks passed");
} finally {
  await browser?.close();
  await server?.close();
  backend.kill();
}
