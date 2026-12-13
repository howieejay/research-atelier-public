import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";

const baseURL = process.env.VISUAL_BASE_URL;
assert(baseURL, "Set VISUAL_BASE_URL to an isolated QA server");
const folder = path.resolve("outputs", "workspace-workflows-qa");
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.VISUAL_BROWSER_PATH ??
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true
});
const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

async function api(url, options = {}) {
  const response = await page.request.fetch("/api/v1" + url, options);
  assert(response.ok(), response.status() + " " + await response.text());
  return response.status() === 204 ? null : response.json();
}

async function screenshot(name, fullPage = true) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "Page overflow: " + name);
  await page.screenshot({ path: path.join(folder, name + ".png"), fullPage });
}

const today = new Date();
const day = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
try {
  const one = await api("/tasks", { method: "POST", data: { title: "QA Reorder Alpha", due_date: day } });
  const two = await api("/tasks", { method: "POST", data: { title: "QA Reorder Beta", due_date: day } });
  await api("/tasks", { method: "POST", data: { title: "QA Auto Start", start_date: day, start_time: "00:00" } });
  await page.goto("/tasks");
  await page.getByText("QA Reorder Alpha", { exact: true }).waitFor();
  const source = page.getByText("QA Reorder Alpha", { exact: true }).locator("xpath=ancestor::article[1]");
  const sourceCard = (await source.count()) ? source : page.getByText("QA Reorder Alpha", { exact: true }).locator("xpath=ancestor::div[@draggable='true'][1]");
  const target = page.getByText("QA Reorder Beta", { exact: true }).locator("xpath=ancestor::div[@draggable='true'][1]");
  const orderResponse = page.waitForResponse((response) => response.url().endsWith("/tasks/" + one.id + "/order"));
  await sourceCard.dragTo(target, { targetPosition: { x: 35, y: 4 } });
  assert((await orderResponse).ok(), "Drag failed");
  await page.reload();
  await page.getByText("QA Reorder Alpha", { exact: true }).waitFor();
  const order = (await api("/tasks")).items.map((item) => item.id);
  assert(order.indexOf(one.id) < order.indexOf(two.id));
  await page.getByRole("region", { name: "进行中" }).getByText("QA Auto Start", { exact: true }).waitFor({ timeout: 38000 });
  await screenshot("tasks-desktop");
  await page.getByRole("button", { name: "切换到列表视图" }).click();
  const listHandle = page.getByRole("button", { name: "调整 QA Reorder Beta 的顺序" });
  const targetRow = page.getByRole("row").filter({ hasText: "QA Reorder Alpha" });
  const listOrderResponse = page.waitForResponse((response) => response.url().endsWith("/tasks/" + two.id + "/order"));
  await listHandle.dragTo(targetRow, { targetPosition: { x: 60, y: 3 } });
  assert((await listOrderResponse).ok(), "List drag failed");
  await page.waitForFunction(() => {
    const titles = Array.from(document.querySelectorAll("tbody tr")).map((row) => row.textContent);
    return titles.findIndex((title) => title.includes("QA Reorder Beta")) <
      titles.findIndex((title) => title.includes("QA Reorder Alpha"));
  });
  await listHandle.focus();
  await listHandle.press("Enter");
  await page.getByRole("button", { name: "下移", exact: true }).click();
  await page.waitForFunction(() => {
    const titles = Array.from(document.querySelectorAll("tbody tr")).map((row) => row.textContent);
    return titles.findIndex((title) => title.includes("QA Reorder Alpha")) <
      titles.findIndex((title) => title.includes("QA Reorder Beta"));
  });

  const draft = await api("/work/reports/daily/generate", { method: "POST", data: { date: day } });
  await page.goto("/planner/reports");
  await page.getByRole("button", { name: new RegExp(draft.title) }).click();
  await page.getByRole("button", { name: "删除草稿" }).click();
  const deleteReport = page.waitForResponse((response) =>
    response.url().endsWith("/work/reports/" + draft.id) && response.request().method() === "DELETE");
  await page.getByRole("alertdialog").getByRole("button", { name: "删除", exact: true }).click();
  assert.equal((await deleteReport).status(), 204);
  await page.getByText(draft.title, { exact: true }).waitFor({ state: "hidden" });

  await page.goto("/");
  await page.getByRole("button", { name: "新建随手记" }).click();
  await page.getByRole("textbox", { name: "内容" }).fill("QA idea for an independent control");
  await page.getByRole("textbox", { name: "研究领域" }).fill("Optics QA");
  await screenshot("quick-note-dialog-desktop");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByRole("dialog", { name: "新建随手记" }).waitFor({ state: "hidden" });
  await page.goto("/notes");
  await page.getByText("QA idea for an independent control").waitFor();
  await page.reload();
  await page.getByText("Optics QA", { exact: true }).waitFor();
  await page.goto("/planner/analytics");
  await page.getByRole("group", { name: "研究热力图" }).getByRole("button", { pressed: true }).waitFor();
  const activeDay = page.getByRole("group", { name: "研究热力图" }).getByRole("button", { pressed: true });
  assert.match(await activeDay.getAttribute("aria-label"), /1 条研究活动/);
  await activeDay.press("ArrowLeft");
  const shifted = page.getByRole("group", { name: "研究热力图" }).getByRole("button", { pressed: true });
  assert.match(await shifted.getAttribute("aria-label"), /0 条研究活动/);
  await screenshot("analytics-desktop-light");

  await api("/venues/conferences", { method: "POST", data: {
    full_name: "QA Conference", short_name: "QA Conference", official_website: "https://example.org/conference",
    primary_field: "Physics", research_fields: ["Optics QA"]
  } });
  const journal = await api("/venues/journals", { method: "POST", data: {
    journal_name: "QA Journal", official_website: "https://example.org/journal",
    primary_field: "Physics", research_fields: ["Optics QA"]
  } });
  await api("/venues/journals/" + journal.id + "/evaluations", { method: "POST", data: { ranking_system: "cas", ranking_category: "1区" } });
  await page.goto("/venues");
  await page.getByRole("link", { name: "访问官网" }).first().waitFor();
  const placeholder = page.getByRole("combobox", { name: "研究领域", exact: true });
  assert.equal(await placeholder.innerText(), "请选择领域");
  const placeholderColor = await placeholder.evaluate((element) => getComputedStyle(element).color);
  assert.match(placeholderColor, /109,\s*113,\s*122/);
  await placeholder.click();
  await page.getByText("Optics QA", { exact: true }).click();
  await page.getByText("QA Conference", { exact: true }).first().waitFor();
  await screenshot("venues-conference-desktop");
  await page.getByRole("button", { name: "期刊", exact: true }).click();
  await page.getByRole("combobox", { name: "评价体系" }).click();
  await page.getByRole("option", { name: /中科院/ }).click();
  await page.getByRole("combobox", { name: "评价等级" }).click();
  assert.deepEqual(await page.getByRole("option").allTextContents(), ["清除筛选", "一区", "二区", "三区", "四区"]);
  await screenshot("venues-cas-picker-desktop", false);
  await page.getByRole("option", { name: "一区", exact: true }).click();
  await page.getByRole("link", { name: "访问官网" }).first().waitFor();

  await page.getByRole("button", { name: "同步中心", exact: true }).click();
  const enabled = page.getByRole("switch", { checked: true }).first();
  await enabled.waitFor();
  const thumb = enabled.locator("span");
  assert.equal(await thumb.evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(255, 255, 255)");
  await screenshot("sync-center-desktop");

  await api("/attachments/upload", { method: "POST", multipart: {
    file: { name: "QA attachment.txt", mimeType: "text/plain", buffer: Buffer.from("QA file") }
  } });
  await page.goto("/attachments");
  const attachmentCategory = page.getByRole("combobox").filter({ hasText: "请选择分类" });
  await attachmentCategory.waitFor();
  assert.match(await attachmentCategory.evaluate((element) => getComputedStyle(element).color), /109,\s*113,\s*122/);
  await page.goto("/tasks?new=1");
  const chooseAttachment = page.getByRole("button", { name: "从已有附件中选择" });
  await chooseAttachment.waitFor();
  await chooseAttachment.evaluate((button) => button.scrollIntoView({ block: "center" }));
  await chooseAttachment.click();
  const attachmentPicker = page.getByRole("dialog", { name: "选择已有科研附件" });
  await attachmentPicker.getByText("QA attachment", { exact: false }).waitFor();
  assert.equal(await page.getByText("暂无附件，这不是必填项。", { exact: true }).count(), 0);
  assert.equal(await page.getByText("可以现在上传、关联已有附件，也可以先跳过，稍后在详情中补充。", { exact: true }).count(), 0);
  await screenshot("attachments-picker-desktop");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/notes");
  await page.getByText("QA idea for an independent control").waitFor();
  await screenshot("notes-mobile-light");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => localStorage.setItem("research-atelier-theme", "dark"));
  await page.goto("/research-analytics");
  await page.getByRole("group", { name: "研究热力图" }).waitFor();
  await screenshot("heatmap-mobile-dark");
  assert.deepEqual(errors, []);
  console.log("Workspace workflows passed. Screenshots: " + folder);
} catch (error) {
  console.error(errors);
  await page.screenshot({ path: path.join(folder, "failed.png") });
  throw error;
} finally {
  await browser.close();
}
