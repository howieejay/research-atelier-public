import { mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";

const baseUrl = process.env.VISUAL_BASE_URL;
const fixture = process.env.VISUAL_TEST_DATABASE;
if (!baseUrl || !fixture) throw new Error("An isolated test URL and database path are required.");
const info = await (await fetch(`${baseUrl}/api/v1/settings/path-info`)).json();
if (path.resolve(info.database_path) !== path.resolve(fixture)) throw new Error("Test database mismatch.");
const browserCandidates = [
  process.env.VISUAL_BROWSER_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter(Boolean);
const executablePath = browserCandidates[0];
if (!executablePath) throw new Error("No system browser executable was found.");

const outputDirectory = path.resolve("outputs", "task-delete-qa");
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

const locale = await page.request.put(`${baseUrl}/api/v1/settings/appearance.language`, { data: { value: "zh-CN" } });
if (!locale.ok()) throw new Error(await locale.text());

const today = new Date();
const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
const projectResponse = await page.request.post(`${baseUrl}/api/v1/projects`, {
  data: {
    name: "任务删除验收项目",
    description: "Task lifecycle browser verification.",
    category: "验收",
    status: "active",
    start_date: localDate,
    deadline: localDate,
    color: "#5B67D8",
    progress: 0
  }
});
if (!projectResponse.ok()) throw new Error(await projectResponse.text());
const project = await projectResponse.json();

const createTask = async (title) => {
  const response = await page.request.post(`${baseUrl}/api/v1/tasks`, {
    data: {
      title,
      description: "Verify archive, trash, restore, and permanent deletion.",
      project_id: project.id,
      status: "todo",
      priority: "medium",
      start_date: localDate,
      due_date: localDate,
      tags: ["lifecycle"]
    }
  });
  if (!response.ok()) throw new Error(await response.text());
  return response.json();
};

const firstTask = await createTask("删除验收任务");
await page.goto(`${baseUrl}/tasks`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "切换到列表视图" }).click();
await page.getByText(firstTask.title, { exact: true }).waitFor();

await page
  .getByRole("button", { name: `管理任务 ${firstTask.title}` })
  .click();
await page.getByRole("menuitem", { name: "归档任务" }).click();
await page
  .getByRole("alertdialog")
  .getByRole("button", { name: "归档任务" })
  .click();
await page.getByText("任务已归档", { exact: true }).waitFor();
await page.getByRole("button", { name: "已归档" }).click();
await page.getByText(firstTask.title, { exact: true }).waitFor();
await page
  .getByRole("button", { name: `管理任务 ${firstTask.title}` })
  .click();
await page.getByRole("menuitem", { name: "取消归档" }).click();
await page.getByText("归档任务已恢复", { exact: true }).waitFor();
await page.getByRole("button", { name: "活动任务" }).click();
await page.getByText(firstTask.title, { exact: true }).waitFor();

await page
  .getByRole("button", { name: `管理任务 ${firstTask.title}` })
  .click();
await page.getByRole("menuitem", { name: "删除任务" }).click();
await page.getByRole("alertdialog").waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "task-delete-confirm-light.png"),
  fullPage: false
});
await page
  .getByRole("alertdialog")
  .getByRole("button", { name: "删除任务" })
  .click();
await page.getByText("任务已移至回收站", { exact: true }).waitFor();
const main = page.getByRole("main");
const trash = page.getByRole("dialog", { name: "回收站", exact: true });
const openTrash = () => main.getByRole("button", { name: "回收站", exact: true }).click();
await openTrash();
await trash.getByText(firstTask.title, { exact: true }).waitFor();
await page.screenshot({ path: path.join(outputDirectory, "task-trash-light.png") });
await trash.getByRole("button", { name: "恢复", exact: true }).click();
await trash.getByText("回收站为空", { exact: true }).waitFor();
await page.getByText("记录已恢复", { exact: true }).waitFor();
await page.keyboard.press("Escape");
await trash.waitFor({ state: "hidden" });
await page.getByText(firstTask.title, { exact: true }).waitFor();

await page.getByRole("button", { name: `管理任务 ${firstTask.title}` }).click();
await page.getByRole("menuitem", { name: "删除任务" }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "删除任务" }).click();
await openTrash();
await trash.getByRole("button", { name: "彻底删除", exact: true }).click();
await page.getByRole("alertdialog").waitFor();
await page.screenshot({ path: path.join(outputDirectory, "task-purge-confirm-light.png") });
await page.getByRole("alertdialog").getByRole("button", { name: "彻底删除" }).click();
await trash.getByText("回收站为空", { exact: true }).waitFor();
await page.screenshot({ path: path.join(outputDirectory, "task-trash-empty-light.png") });

const searchTask = await createTask("命令面板删除验收");
await page.goto(`${baseUrl}/tasks`, { waitUntil: "networkidle" });
await page.keyboard.press("Control+k");
const commandInput = page
  .getByRole("dialog")
  .locator('input[type="search"]')
  .last();
await commandInput.fill("命令面板删除验收");
await page
  .getByRole("option", { name: /命令面板删除验收/ })
  .first()
  .waitFor();
await page.getByRole("button", { name: "删除任务" }).click();
await page.getByRole("alertdialog").waitFor();
await page
  .getByRole("alertdialog")
  .getByRole("button", { name: "删除任务" })
  .click();
await page.getByText("任务已移至回收站", { exact: true }).waitFor();

await page.getByRole("button", { name: "切换语言" }).click();
await page.getByRole("menuitem", { name: "English" }).click();
await main.getByRole("button", { name: "Trash", exact: true }).click();
await page.getByText("命令面板删除验收", { exact: true }).waitFor();
await page.getByRole("button", { name: "Empty Trash" }).click();
await page.getByRole("alertdialog").waitFor();
await page.screenshot({
  path: path.join(outputDirectory, "task-empty-trash-confirm-en.png"),
  fullPage: false
});
await page
  .getByRole("alertdialog")
  .getByRole("button", { name: "Empty Trash" })
  .click();
await page.getByText(/Permanently deleted 1 records/).waitFor();
await page.getByText("Trash is empty", { exact: true }).waitFor();
await page.keyboard.press("Escape");
await page.getByRole("button", { name: "Active" }).click();
await page.getByRole("button", { name: "Archived" }).waitFor();

if (errors.length) {
  throw new Error(`Browser console errors:\n${errors.join("\n")}`);
}

const persisted = await page.request.get(`${baseUrl}/api/v1/tasks?scope=trash`);
if (!persisted.ok()) throw new Error(await persisted.text());
const trashPayload = await persisted.json();
if (trashPayload.total !== 0) {
  throw new Error("Empty Trash did not permanently remove all trashed tasks.");
}
if (trashPayload.items.some((task) => task.id === searchTask.id)) {
  throw new Error("A task remained after Empty Trash.");
}

await context.close();
await browser.close();
console.log(`Task deletion QA completed. Screenshots: ${outputDirectory}`);
