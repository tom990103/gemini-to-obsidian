# Gemini to Obsidian

一套零 Cookie 折腾、免代理配置、无需 API Key 即可跑通的 **Gemini 网页版 → Obsidian** 一键总结与双文档同步工具。

### 核心特性
- **页面单按钮一步到位**：在 `gemini.google.com` 页面右下角点击 **✦ 总结并存入 OB**，自动插入并发送总结指令 → 等待 Gemini 生成完毕 → 自动滚顶拉全长对话历史（不遗漏 Round 1）→ 经本机 `127.0.0.1` 推送到 Obsidian。
- **双文档精准回链**：自动保存 **《原始对话》**（完整保留所有回合与 `## Round N` 锚点，支持同主题增量追加）和 **《要点笔记》**（`[Round N]` 自动转成可点击的 `[[原始对话#Round N|Round N]]` 精准回链，更新时自动保留「## 我的摘录与批注」）。
- **多 OB 库自动发现与切换**：同时打开多个 Obsidian 库时插件自动顺延端口（`27125`、`27126`…），浏览器扩展自动扫描并列出所有在线库供一键切换。
- **配合 OB 内智能体 / 人工精读**：支持右键划词「摘录到要点笔记（自动附带 Round 回链）」、以及一键「复制整理提示词」交给 OB 智能体继续加工。

---

## 一、如何安装 Obsidian 插件到任意 OB 库（独立安装步骤）

你不需要单独拆分仓库，只需要下面 **3 个编译产物文件** 即可安装到任意 Obsidian 库：
`main.js`、`manifest.json`、`styles.css`

### 方式 1：手动复制安装（最通用，不依赖命令行）
1. 先运行打包脚本生成独立发布包（或直接从 GitHub Releases 下载 `gemini-to-obsidian-plugin.zip`）：
   ```powershell
   node scripts/package-release.mjs
   ```
2. 找到独立插件目录：`release/obsidian-plugin/gemini-to-obsidian/`（里面有 `main.js`、`manifest.json`、`styles.css` 三个文件）。
3. 将整个 `gemini-to-obsidian` 文件夹复制到任意目标 Obsidian 库的插件目录：
   ```text
   <你的 Obsidian 库路径>\.obsidian\plugins\gemini-to-obsidian\
   ```
4. 打开该 Obsidian 库 → **设置 → 第三方插件** → 刷新插件列表 → 开启 **Gemini to Obsidian** 开关。
5. 右下角状态栏显示 **`Gemini :27125`**（若已打开另一个库，会顺延显示 `Gemini :27126`）即安装成功！

### 方式 2：命令行一键部署到指定库（适合本机多库快速同步）
```powershell
node scripts/deploy-to-vault.mjs "<你的 Obsidian 库路径>"
```

---

## 二、安装浏览器扩展

### Chrome / Edge（推荐：一次加载，重启后永久保留）
1. 地址栏打开 `chrome://extensions/`（Edge 打开 `edge://extensions/`），开启 **「开发者模式」**。
2. 点击 **「加载解压缩的扩展」**，选择目录：
   `dist/extension-chrome-edge`（或解压 GitHub Releases 中的 `gemini-to-obsidian-chrome-edge.zip`）。
3. 点击浏览器工具栏扩展图标，在顶部 **「目标 Obsidian 库」** 下拉菜单中即可看到本机所有已打开的 OB 库并自由切换。

### Firefox
1. 地址栏打开 `about:debugging#/runtime/this-firefox` → 点击 **「临时载入附加组件…」**。
2. 选择 `dist/extension-firefox/manifest.json`（Firefox 普通版重启后临时扩展会卸载，日常使用更推荐 Chrome / Edge）。

---

## 三、如何发布到 GitHub（支持其他用户直接安装 / BRAT 安装）

本仓库已按开源标准准备好 `.gitignore`、MIT `LICENSE`、`obsidian-plugin/versions.json` 和一键打包脚本，不含任何个人隐私或密钥，调顺后可直接开源发布：

1. **打包发布资产**：
   ```powershell
   node scripts/package-release.mjs
   ```
   会在 `release/` 下生成全套可直接上传到 GitHub Release 的文件：
   - `main.js`、`manifest.json`、`styles.css`（这三个直接传到 Release 根目录，别人就能用 Obsidian 的 **BRAT 插件** 填你的 GitHub 仓库地址一键安装并自动更新！）
   - `gemini-to-obsidian-plugin.zip`（OB 插件手动解压包）
   - `gemini-to-obsidian-chrome-edge.zip`（Chrome / Edge 扩展包）
   - `gemini-to-obsidian-firefox.zip`（Firefox 扩展包）
2. **推送到 GitHub 并创建 Release**：
   - 在仓库根目录执行 `git init` → `git add .` → `git commit -m "feat: initial release v0.1.0"` → 推送到你的 GitHub 仓库。
   - 在 GitHub 仓库页面点 **Releases → Draft a new release**，Tag 填 `0.1.0`（需与 `manifest.json` 里的 `version` 一致，不能带 `v` 前缀，以便兼容 BRAT），把 `release/` 里的 6 个文件拖进去发布即可。
