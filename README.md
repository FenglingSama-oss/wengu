# 温故 · 四科版

> **最近更新 · 2027-01-02 · 用 GPT 编辑知识框架**
>
> 保留数学、物理、化学和生物的 90 章目录。现在可以直接让 GPT 增删章节、修改知识点和撤销改动。
>
> 已部署旧版的用户需先升级一次服务。之后通过对话修改框架无需重新部署。
>
> [查看完整更新日志和升级步骤](CHANGELOG.md)

温故帮助高中生决定下次复习什么。它按知识点和解题方法安排间隔，覆盖数学、物理、化学和生物。

例如，学生独立列出了方程，但在提示后才选对参照点。温故可以分别记录这两个步骤，让需要提示的步骤更早回到复习队列。之后，GPT 可以换一个情境出题，检验学生能否独立运用同一方法。

## 从哪里看起

- [知识框架](服务/worker/learning/curricula.mjs) 整理四科教材内容。[框架查询](服务/worker/learning/framework.mjs) 提供检索，浏览目录不会生成学习记录。
- [学习引擎](服务/worker/learning/engine.js) 处理作答证据、间隔和休眠。[复习服务](服务/worker/review/service.js) 提供候选和抽查，供模型自主命题。
- [学习页面](服务/worker/learning/page.js) 显示学习档案和知识网络。[服务入口](服务/worker/index.js) 连接页面、工具与数据库。
- [同步](同步) 和 [本地镜像](服务/local/mirror.mjs) 提供可选的 Windows 单向备份。

## 用 GPT 编辑知识框架

内置数学、物理、化学、生物共 90 章。想从空目录开始，可以用[自定义框架版](https://github.com/FenglingSama-oss/wengu/tree/framework-free)。

首次使用需要自行部署温故并将自己的 MCP 服务连接到 GPT。已部署旧版的用户请先备份原库，按顺序补齐尚未应用的迁移（包括 [0003](服务/drizzle/0003_framework_versions.sql)），更新服务一次，确认 GPT 能看到 `edit_framework`。之后用对话修改框架即可，无需再次部署。

试着对 GPT 说“在温故数学的数列一章，加一个重点叫由前 n 项和求通项时核对首项”。 接着可以说“把刚加的重点改名”“把它移到另一章”“从框架中删除这个重点”或“撤销上次框架修改”。也可以修改前置知识和跨章联系。

修改按账号和学科保存，刷新档案页即可查看。新增条目不会自动记为学过，删除条目保留已有作答和复习安排。版本历史可恢复，删除后的旧版本仍保存在自己的数据库中。请只填写通用知识，避免写入身份信息、密钥、聊天和原题。

GPT 编辑前用 `study_framework` 查询该科当前版本，可用关键词和 `forEdit=true` 核对原名。提交时用 `edit_framework` 传 `subject`、`expectedRevision` 和 `changes`，支持 `preview=true` 预览。收到冲突先重查。用 `history=true` 查询历史，恢复时用 `restoreRevision` 代替 `changes`，0 表示该科初始目录。恢复会影响整科，其他科目不变。

## 预览和验证

下载并解压后，双击「示例档案.html」即可离线查看虚构的物理学习记录。演示页只读，日期固定。

开发者可用 Node.js 24 和 PowerShell 7 在仓库根目录运行隔离测试。

~~~powershell
pwsh -NoProfile -File ./验证/复验.ps1 -Core
~~~

完整测试需要 Playwright 和 Chromium、Chrome 或 Edge。安装后去掉 -Core 即可运行。测试使用模拟数据和临时目录。

## 独立部署

这是源码快照，不包含已部署的服务、定时任务、学习库或设备配对。请在独立环境中设置项目和身份验证。

1. 在部署副本中替换 [托管配置](服务/.openai/hosting.json) 的 project_id。按文件编号依次向新的 D1 数据库应用 [迁移](服务/drizzle)，绑定为 DB。
2. 在服务目录执行 npm run build 和 npm run validate。托管环境需要支持 MCP 和可信身份注入。必须由受信网关清除外部传入的 oai-authenticated-user-id 并注入已验证身份。
3. 桌面同步默认未配置。如需启用，须在自己的部署中设置同步地址、独立设备密钥和 PONY_DESKTOP_BINDING。请勿提交个人配置、密钥、日志或导出的学习档案。
