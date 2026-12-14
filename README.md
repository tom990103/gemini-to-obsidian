# Gemini to Obsidian

**简体中文** | [English](./README.en.md)

一套零 Cookie 折腾、免代理配置、无需 API Key 即可跑通的 **Gemini 网页版 → Obsidian** 一键总结与双文档同步工具。

### 插件作用
在 Gemini 网页版深入探讨一个复杂主题（动辄十几轮、上万字）后，想要把有价值的内容沉淀到 Obsidian，目前普遍存在几个痛点：
- **没有官方历史记录 API**：Google 未开放读取 Gemini 网页版历史对话的官方接口；靠逆向接口 + 手动抓 Cookie 不仅门槛高，Cookie 还容易过期失效。
- **手动复制既丢格式又易漏内容**：直接全选复制经常丢失代码块语言、公式和表格，且长对话顶部存在懒加载，很容易漏掉最初的第 1 轮提问。
- **原稿太长难复用、只存总结又难溯源**：整篇几万字原稿扔进笔记库平时懒得翻，只留 AI 总结又担心日后需要核对原始上下文和细节。

**浏览器扩展 + Obsidian 插件组合方案**
- **零 Cookie、零 API Key、免代理配置**：直接复用浏览器中已登录的 Gemini 会话和网络环境，通过本机 `127.0.0.1` 秒传给 Obsidian，不受字数限制。
- **直接调用当前完整上下文一键总结**：无需额外付费或申请 API Key，点击一个按钮即可让当前记着全部上下文的 Gemini 自动提炼要点，再自动滚顶拉全所有历史回合。
- **「要点笔记 + 原始对话」双轨沉淀 + 精准倒查**：既完整保留每一轮问答作为底稿，又自动生成结构化要点笔记，并把 `[Round N]` 转为可点击的 `[[原始对话#Round N|Round N]]` 双向链接——**日常复盘看要点，溯源核对一键跳回原话**。

### 核心特性
- **页面单按钮一步到位**：在 `gemini.google.com` 页面右下角点击 **✦ 总结并存入 OB**，自动插入并发送总结指令 → 等待 Gemini 生成完毕 → 自动滚顶拉全长对话历史（不遗漏第 1 轮）→ 经本机 `127.0.0.1` 推送到 Obsidian。
- **双文档精准回链**：自动保存 **《原始对话》**（完整保留所有回合与 `## Round N` 锚点，支持同主题增量追加）和 **《要点笔记》**（`[Round N]` 自动转为可点击的 `[[原始对话#Round N|Round N]]` 精准回链，更新时保留「## 我的摘录与批注」）。
- **多 OB 库自动发现与切换**：同时打开多个 Obsidian 库时插件自动顺延端口（`27125`、`27126`…），浏览器扩展自动扫描并列出所有在线库供一键切换。
- **自动联动当天日记（可选）**：自动读取 Obsidian 内置「日记」或「Periodic Notes」配置，在当天日记末尾追加带 Gemini 图标的单行直链，零路径配置；若未启用日记插件会自动提示并安全跳过。
- **中/英双语自适应**：Obsidian 插件与浏览器扩展均自动跟随系统语言切换中英文，总结提示词也会按当前对话语言自动匹配。
- **配合 OB 智能体 / 人工精读**：支持右键划词「摘录到要点笔记（自动附带 Round 回链）」、以及命令面板一键「复制整理提示词」交给 OB 智能体继续加工。

---

## 一、安装 Obsidian 插件（任选一种方式）

### 方式 1：手动下载压缩包安装（最简单，不依赖任何工具）
1. 打开本仓库的 [Releases 页面](https://github.com/tom990103/gemini-to-obsidian/releases)，下载最新版本的 **`gemini-to-obsidian-plugin.zip`**。
2. 解压下载的压缩包，你会得到一个名为 **`gemini-to-obsidian`** 的文件夹，确认里面包含以下 3 个文件：
   - `main.js`
   - `manifest.json`
   - `styles.css`
3. 打开你的 Obsidian 库所在目录，进入 `.obsidian/plugins/` 文件夹（若没有 `plugins` 文件夹请手动新建；`.obsidian` 为隐藏文件夹，Windows 需在文件资源管理器开启「显示隐藏的项目」，macOS 可按 `Cmd + Shift + .` 显示）。
4. 将整个 **`gemini-to-obsidian`** 文件夹复制进去，最终目录结构应为：
   ```text
   <你的 Obsidian 库路径>/
   └── .obsidian/
       └── plugins/
           └── gemini-to-obsidian/
               ├── main.js
               ├── manifest.json
               └── styles.css
   ```
5. 重启 Obsidian（或按 `Ctrl + P` 执行 **「重新加载应用」**），在 **设置 → 第三方插件** 中确保已关闭安全模式，找到 **Gemini to Obsidian** 并打开开关。
6. 观察 Obsidian 右下角状态栏，出现 **`Gemini :27125`**（若同时打开多个库会顺延显示 `Gemini :27126`）即表示安装并启动成功！

### 方式 2：通过 BRAT 插件一键安装（支持自动更新）
> 注：BRAT 默认仅可直接访问**公开（Public）仓库**；若仓库为私有状态，请先在 BRAT 设置中配置 GitHub Personal Access Token，或使用方式 1 手动安装。

1. 在 Obsidian **设置 → 第三方插件 → 社区插件市场** 中搜索安装并启用 **BRAT**（*Beta Reviewers Auto-update Tester*）。
2. 按 `Ctrl + P`（macOS 为 `Cmd + P`）打开命令面板，执行 **`BRAT: Add a beta plugin for testing`**（或在 BRAT 设置页点击 **Add Beta plugin**）。
3. 输入本仓库地址：
   ```text
   https://github.com/tom990103/gemini-to-obsidian
   ```
   点击 **Add Plugin** 等待自动下载安装完成。
4. 进入 **设置 → 第三方插件**，开启 **Gemini to Obsidian** 开关即可（状态栏出现 `Gemini :27125` 即就绪）。

### 方式 3：从源码构建并一键部署到指定库（开发者适用）
如果你克隆了本仓库源码，并希望快速编译部署到本机多个 Obsidian 库：
```powershell
cd obsidian-plugin
npm install
cd ..
node scripts/deploy-to-vault.mjs "<你的 Obsidian 库路径>"
```

### 如何升级插件？
- **BRAT 用户**：在 Obsidian 打开 **BRAT 设置 → Check for updates** 一键升级。
- **手动安装用户**：下载新版 `gemini-to-obsidian-plugin.zip`，解压覆盖 `<库路径>/.obsidian/plugins/gemini-to-obsidian/` 下的 `main.js`、`manifest.json`、`styles.css` 三个文件，然后在 Obsidian 按 `Ctrl + P` 执行 **「重新加载应用」**（或重启 Obsidian）即可生效。
- **浏览器扩展升级**：用新版解压文件替换原扩展目录后，在 `chrome://extensions/` 点击扩展卡片上的 **↻ 刷新**，并按 `F5` 刷新已打开的 Gemini 页面。

---

## 二、安装浏览器扩展

### Chrome / Edge（推荐：一次加载，重启后永久保留）
1. 从 [Releases 页面](https://github.com/tom990103/gemini-to-obsidian/releases) 下载 **`gemini-to-obsidian-chrome-edge.zip`** 并解压到一个固定目录（解压后不要删除该文件夹；如果你是从源码构建，目录在 `dist/extension-chrome-edge`）。
2. 在浏览器地址栏打开 `chrome://extensions/`（Edge 打开 `edge://extensions/`），打开 **「开发者模式」**。
3. 点击 **「加载解压缩的扩展」**，选中刚刚解压得到的文件夹。
4. 建议将扩展固定到工具栏；点开扩展图标即可在顶部 **「目标 Obsidian 库」** 下拉菜单中选择要写入的库。

### Firefox（永久安装与临时测试）
> 说明：Firefox **正式版**由 Mozilla 强制校验扩展数字签名；通过 `about:debugging` 加载的临时扩展在重启浏览器后会自动卸载。如需**永久保留（重启不掉）**，请按下方方案 A 完成免费自用签名：

- **方案 A：正式版 Firefox 永久安装（推荐 · 免费自用签名，1–5 分钟完成）**
  1. 从 [Releases 页面](https://github.com/tom990103/gemini-to-obsidian/releases) 下载 **`gemini-to-obsidian-firefox.xpi`**。
  2. 登录 Mozilla 开发者中心：[addons.mozilla.org/developers/addon/submit/distribution](https://addons.mozilla.org/developers/addon/submit/distribution)，选择 **「On your own / 仅自己分发（不公开上架）」**，上传 `gemini-to-obsidian-firefox.xpi`。
  3. 通常 1–5 分钟自动完成签名，下载签名后的 `.xpi` 文件，直接拖进 Firefox 窗口确认安装即可**永久生效，重启不会丢失**。
  4. *（开发者命令行方式：也可在 [AMO API Key 页面](https://addons.mozilla.org/developers/addon/api/key/) 获取凭据后，运行 `node scripts/sign-firefox.mjs` 一键自动签名。）*
- **方案 B：Firefox Developer Edition / ESR 永久安装**
  1. 在地址栏输入 `about:config`，搜索 `xpinstall.signatures.required` 并双击改为 `false`。
  2. 打开 `about:addons` → 点击右上角齿轮 → **「从文件安装附加组件…」** → 选择 `gemini-to-obsidian-firefox.xpi` 即可永久生效。
- **方案 C：临时体验（重启会卸载）**
  1. 下载并解压 `gemini-to-obsidian-firefox.zip`（或源码目录 `dist/extension-firefox`）。
  2. 地址栏输入 `about:debugging#/runtime/this-firefox` → **「临时载入附加组件…」** → 选中 `manifest.json`。

---

## 三、快速使用

1. 确保目标 Obsidian 库已打开，且右下角状态栏显示 `Gemini :27125`。
2. 在浏览器打开任意一个 `https://gemini.google.com/app/...` 聊天页面。
3. 点击页面右下角悬浮按钮 **✦ 总结并存入 OB**，插件会自动完成：
   - 填入并发送总结指令 → 等待 Gemini 生成要点总结
   - 自动滚动到顶部加载全部早期对话回合（防止长对话漏掉第 1 轮）
   - 将 **《原始对话》** 与 **《要点笔记》** 写入所选 Obsidian 库并建立精确回链
4. 如果只想保存原始对话（跳过自动总结，留给 OB 内智能体后续整理），可点浏览器工具栏扩展图标，点击底部的 **「跳过总结，仅保存原始对话」**。

### 常用插件设置说明（Obsidian 设置 → Gemini to Obsidian）
- **折叠原始对话中的 Gemini 回答**：
  - **开启**：原始对话文档中每一轮的 Gemini 回答会以折叠 Callout 收起，适合多轮长对话快速定位问题与浏览目录。
  - **关闭（默认）**：直接展开完整正文，方便连续通读、划词右键摘录或交给 OB 内智能体直接阅读。
- **导入后自动追加到当天日记**：
  - 开启后无需手动配置路径，插件会自动读取当前库 Obsidian 内置 **「日记」** 或 **Periodic Notes** 插件的存放目录、日期格式与模板。
  - 每次导入后会在当天日记中自动写入一行带 Gemini 图标的直链（如 `✦ **Gemini会话智能提取**：[[笔记名]]`），点击标题直接跳转；若当天日记尚未创建，会优先套用你的日记模板后再写入。
  - 如果当前库尚未启用「日记」或「Periodic Notes」插件，插件会在设置页及导入时给出提示并安全跳过，不会在库根目录乱建文件。
- **日记插入位置标题 / 标记（可选）**：
  - 留空时默认追加到日记末尾；如果日记很长，可在日记模板里建好专属小节（例如 `## Gemini资源导入`），并在插件设置中填入 **`Gemini资源导入`**（也支持填 `## Gemini资源导入` 或 `#Gemini资源导入`）。
  - 插件会自动定位到该标题/标记下方、下一条分隔线 `---` 之前插入（首次写入会自动替换模板里空的 `- ` 占位行；若当天日记尚无此小节，则在文末自动创建该小节后插入）。
