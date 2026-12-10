# Gemini to Obsidian

[简体中文](./README.md) | **English**

A zero-cookie, zero-API-key, proxy-free workflow to summarize and archive **Gemini Web (`gemini.google.com`)** conversations into **Obsidian** as linked dual notes.

### Key Features
- **One-Click Summarize & Sync**: Click the floating **✦ 总结并存入 OB** button on any `gemini.google.com` chat page. The extension automatically sends a structured summary prompt, waits for Gemini to finish, scrolls to the top to load all lazy-loaded earlier turns (including Round 1), and pushes everything directly to Obsidian over `127.0.0.1`.
- **Dual-Note Architecture with Exact Backlinks**:
  - **Raw Archive Note**: Preserves every user/assistant turn with `## Round N` headings and supports incremental appending when a conversation grows.
  - **Summary Note**: Automatically converts every `[Round N]` citation into clickable Obsidian wikilinks (`[[Archive Note#Round N|Round N]]`) while preserving your manual notes section (`## 我的摘录与批注`) across re-syncs.
- **Multi-Vault Auto-Discovery**: Open multiple Obsidian vaults simultaneously—each plugin instance automatically claims the next available port (`27125`, `27126`, ...), and the browser extension discovers all online vaults in a dropdown selector.
- **Auto Daily Note Linking (Optional)**: Automatically reads Obsidian's built-in **Daily Notes** or **Periodic Notes** settings and appends a clean single-line Gemini-badged link to today's daily note (safely skips with a notice if no daily note plugin is enabled).
- **In-Obsidian Curation**: Right-click any selected text in an archive note to excerpt it into the linked summary note with an automatic `Round N` backlink, or copy a ready-to-use prompt for your Obsidian AI agent.

---

## 1. Install the Obsidian Plugin (Choose One Method)

### Option 1: Manual Installation via Release Zip (Easiest)
1. Go to the [Releases page](https://github.com/tom990103/gemini-to-obsidian/releases) and download **`gemini-to-obsidian-plugin.zip`** from the latest release.
2. Unzip the archive to get the **`gemini-to-obsidian`** folder, containing 3 files:
   - `main.js`
   - `manifest.json`
   - `styles.css`
3. Open your Obsidian vault folder and navigate to `.obsidian/plugins/` (create `plugins` if it does not exist; `.obsidian` is a hidden folder—enable **Show hidden files** on Windows or press `Cmd + Shift + .` on macOS).
4. Copy the entire **`gemini-to-obsidian`** folder into `.obsidian/plugins/`. The final structure should look like:
   ```text
   <Your Obsidian Vault>/
   └── .obsidian/
       └── plugins/
           └── gemini-to-obsidian/
               ├── main.js
               ├── manifest.json
               └── styles.css
   ```
5. Restart Obsidian (or click the reload icon under **Settings → Community plugins**), disable Restricted Mode if needed, and enable **Gemini to Obsidian**.
6. Verify that **`Gemini :27125`** appears in Obsidian's bottom-right status bar (or `:27126` if another vault is already open).

### Option 2: Install via BRAT (One-Click + Auto Updates)
1. Install and enable **BRAT** (*Beta Reviewers Auto-update Tester*) from Obsidian's Community Plugins browser.
2. Open the Command Palette (`Ctrl + P` / `Cmd + P`) and run **`BRAT: Add a beta plugin for testing`** (or click **Add Beta plugin** in BRAT settings).
3. Enter this repository URL:
   ```text
   https://github.com/tom990103/gemini-to-obsidian
   ```
   Click **Add Plugin** and wait for BRAT to download it.
4. Go to **Settings → Community plugins** and enable **Gemini to Obsidian**.

### Option 3: Build & Deploy from Source (Developers)
```powershell
cd obsidian-plugin
npm install
cd ..
node scripts/deploy-to-vault.mjs "<Path to Your Obsidian Vault>"
```

---

## 2. Install the Browser Extension

### Chrome / Edge (Recommended: Persists Across Restarts)
1. Download **`gemini-to-obsidian-chrome-edge.zip`** from [Releases](https://github.com/tom990103/gemini-to-obsidian/releases) and unzip it to a permanent folder (if building from source, use `dist/extension-chrome-edge`).
2. Open `chrome://extensions/` (or `edge://extensions/`) and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder.
4. Pin the extension to your toolbar; click the extension icon to choose your target vault from the auto-discovered **Obsidian Vault** dropdown.

### Firefox
1. Download **`gemini-to-obsidian-firefox.zip`** from [Releases](https://github.com/tom990103/gemini-to-obsidian/releases) and unzip it (or use `dist/extension-firefox` from source).
2. Open `about:debugging#/runtime/this-firefox` and click **Load Temporary Add-on…**.
3. Select the `manifest.json` inside the unzipped folder. *(Note: Temporary add-ons in standard Firefox are removed on browser restart; Chrome or Edge is recommended for daily use.)*

---

## 3. Quick Usage

1. Make sure your target Obsidian vault is open with `Gemini :27125` visible in the status bar.
2. Open any conversation on `https://gemini.google.com/app/...`.
3. Click the floating button at the bottom-right corner (**✦ 总结并存入 OB**). It will automatically:
   - Insert and send the summary prompt, then wait for Gemini to finish generating
   - Scroll to the top of the conversation to ensure Round 1 and all earlier turns are loaded
   - Save both the full **Archive Note** and the linked **Summary Note** into your selected Obsidian vault
4. To archive the raw conversation without auto-summarizing (e.g., to process it later with an Obsidian AI agent), open the toolbar popup and click **跳过总结，仅保存原始对话**.

### Recommended Plugin Settings (Obsidian Settings → Gemini to Obsidian)
- **Collapse Gemini Answers in Archive Notes (`折叠原始对话中的 Gemini 回答`)**:
  - **Enabled**: Wraps each assistant response inside a collapsible callout block so long multi-turn conversations stay compact and easy to scan.
  - **Disabled (default)**: Renders full responses inline for effortless continuous reading, highlighting/excerpting, or direct consumption by Obsidian AI agents.
- **Auto-Append to Today's Daily Note (`导入后自动追加到当天日记`)**:
  - Automatically detects your vault's built-in **Daily Notes** or **Periodic Notes** folder, date format, and template—zero manual path configuration required.
  - Appends a clean single-line entry with a Gemini icon (e.g., `✦ **Gemini会话智能提取**：[[Note Name]]`) to the end of today's daily note (creating the note from your configured template if it does not exist yet).
  - If neither **Daily Notes** nor **Periodic Notes** is enabled in the current vault, the plugin displays a clear reminder and safely skips daily-note writing without creating stray files in your vault root.

---

## License

[MIT](./LICENSE)
