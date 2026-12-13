# Research Atelier 科研工作台

[English](README.en.md)

[填写反馈问卷](https://v.wjx.cn/vm/t1nQkEd.aspx)，分享你的使用体验、遇到的问题或功能建议。

Research Atelier 是一款本地优先的科研工作台，面向不同学科的研究人员。你可以用它管理科研项目和任务、安排每日与每周工作、记录实验进展、生成工作报告，以及整理笔记和附件。

目前支持在 Windows 上运行，通过浏览器访问。科研记录保存在本地 SQLite 数据库中，附件单独存放在本地文件目录。

## 已实现的功能

- **项目与任务**。项目支持网格、列表、详情和归档。任务支持看板、列表和日历，可设置计划时间、优先级和截止日期，记录实际完成时间与耗时。删除的记录可在回收站恢复。
- **科研计划**。首页集中显示今日任务、近期截止和项目进度。每日工作支持任务顺延，每周目标可关联任务。日历、活动热力图和工作统计可按时间回看记录。首页番茄钟支持绑定任务、调整时长和查看专注统计。
- **日志与报告**。工作日志可记录成果、问题、解决方案及下一步计划。日报和周报根据已有日志生成草稿，支持编辑、确认和版本历史，可导出 Markdown、DOCX 和 PDF。PDF 导出需要本机安装 Edge 或 Chrome。
- **速记与附件**。速记可保存文字、录音和附件。科研附件支持关联项目、任务、周目标、日志、报告和笔记，提供搜索、版本记录和 SHA-256 校验。
- **学术渠道**。通过 CCFDDL 同步会议与截稿时间，从 OpenAlex 初始化期刊元数据，可按 ISSN 使用 Crossref 补充信息。支持关注列表、多年度期刊评价、CSV 导入，以及从已核实的截稿时间创建任务。特刊信息支持记录和管理，出版商自动同步目前待配置。
- **设置与导航**。支持简体中文和英文、浅色和深色主题、跟随系统外观、Ctrl+K 全局搜索、数据库备份与恢复，以及本地存储和开发环境配置。

文献管理、数据管理、Python 分析、AI 协作和写作等模块仍在规划中。

## 在 Windows 上运行

准备 Python 3.11 或更新版本、Node.js 24（最低 22）和 pnpm 11.25.0。安装 Node.js 后，可用 `npm.cmd install --global pnpm@11.25.0` 安装项目指定的 pnpm 版本。环境要求和完整命令见 [开发文档](DEVELOPMENT.md)。

在项目目录打开 PowerShell，首次安装依赖：

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
pnpm install
~~~

构建前端并启动工作台：

~~~powershell
pnpm build
.\.venv\Scripts\python.exe backend\run.py
~~~

启动后访问 [本地科研工作台](http://127.0.0.1:8000/)。首次进入空白工作区会生成样例项目和任务，可在「设置 → 通用」里管理样例数据。

开发时，分别在两个 PowerShell 窗口运行后端和前端，再打开 [前端开发地址](http://127.0.0.1:5173/)：

~~~powershell
.\.venv\Scripts\python.exe backend\run.py --reload
~~~

~~~powershell
pnpm dev
~~~

如果希望 Windows 登录后自动启动，或需要查看服务状态、重启和停止命令，见 [本地服务管理](docs/local-service-management.md)。

## 项目资料

- [更新记录](CHANGELOG.md)
- [系统架构](ARCHITECTURE.md)
- [开发与测试](DEVELOPMENT.md)

本项目代码采用 [MIT 许可证](LICENSE)。IEEE 期刊目录可按需从本地导入，公开仓库提供[导入说明](docs/ACADEMIC-VENUES.md#ieee-journal-title-metadata)。
