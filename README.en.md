# Gemini to Obsidian

[简体中文](./README.md) | **English**

A zero-cookie, zero-API-key, proxy-free workflow to summarize and archive **Gemini Web (`gemini.google.com`)** conversations into **Obsidian** as linked dual notes.

### What This Plugin Does
When you have a deep multi-turn conversation on Gemini Web (often 10+ rounds and thousands of words) and want to save it into Obsidian, existing approaches fall short:
- **No Official Chat History API**: Google does not provide a public API to fetch Gemini Web conversation history. Cookie scraping and reverse-engineered RPC calls break frequently and require constant cookie maintenance.
- **Manual Copy-Paste Loses Structure & Early Turns**: Copying directly breaks code fences, math formulas, and tables—and because Gemini lazy-loads older turns, it is easy to miss Round 1 in long threads.
- **Raw Logs Alone Are Hard to Reuse; Summaries Alone Lose Context**: Dumping a massive transcript into Obsidian makes review tedious, while saving only a summary makes it hard to verify original details later.

**Browser Extension + Obsidian Plugin Architecture**
- **Zero Cookies, Zero API Keys, Zero Proxy Headaches**: Reuses your already-logged-in Gemini browser tab and sends structured Markdown straight to Obsidian over local `127.0.0.1` with no length limits.
- **Free One-Click Summary Using Live Context**: Uses the current Gemini session (which already holds the entire thread in memory) to generate structured takeaways, then automatically scrolls up to capture every turn from Round 1.
- **Dual-Note Workflow with Exact Backlinks**: Keeps both a clean **Summary Note** for daily reuse and a complete **Archive Note** for reference, turning every `[Round N]` citation into a clickable `[[Archive#Round N|Round N]]` wikilink.

### Key Features
- **One-Click Summarize & Sync**: Click the floating **✦ Save to OB** button on any `gemini.google.com` chat page. The extension automatically sends a structured summary prompt, waits for Gemini to finish, scrolls to the top to load all lazy-loaded earlier turns (including Round 1), and pushes everything directly to Obsidian over `127.0.0.1`.
- **Dual-Note Architecture with Exact Backlinks**:
  - **Raw Archive Note**: Preserves every user/assistant turn with `## Round N` headings and supports incremental appending when a conversation grows.
  - **Summary Note**: Automatically converts every `[Round N]` citation into clickable Obsidian wikilinks (`[[Archive Note#Round N|Round N]]`) while preserving your manual notes section across re-syncs.
- **Multi-Vault Auto-Discovery**: Open multiple Obsidian vaults simultaneously—each plugin instance automatically claims the next available port (`27125`, `27126`, ...), and the browser extension discovers all online vaults in a dropdown selector.
- **Auto Daily Note Linking (Optional)**: Automatically reads Obsidian's built-in **Daily Notes** or **Periodic Notes** settings and appends a clean single-line Gemini-badged link to today's daily note (safely skips with a notice if no daily note plugin is enabled).
- **Automatic Bilingual UI (English / Chinese)**: Both the Obsidian plugin and browser extension follow your system/Obsidian language automatically, and the summary prompt matches the language of each Gemini thread.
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
5. Restart Obsidian (or run **`Reload app without saving`** from `Ctrl + P` / `Cmd + P`), disable Restricted Mode if needed under **Settings → Community plugins**, and enable **Gemini to Obsidian**.
6. Verify that **`Gemini :27125`** appears in Obsidian's bottom-right status bar (or `:27126` if another vault is already open).

### Option 2: Install via BRAT (One-Click + Auto Updates)
> Note: BRAT can directly install from **public** GitHub repositories. If a repository is private, either configure a GitHub Personal Access Token in BRAT settings or use Option 1 (Manual Installation).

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

### How to Upgrade
- **Via BRAT**: Open **BRAT Settings → Check for updates** inside Obsidian.
- **Manual Install**: Download the new `gemini-to-obsidian-plugin.zip`, overwrite `main.js`, `manifest.json`, and `styles.css` inside `<Vault>/.obsidian/plugins/gemini-to-obsidian/`, then run **`Reload app without saving`** (`Ctrl + P` / `Cmd + P`) or restart Obsidian.
- **Browser Extension**: Replace the unpacked extension folder with the new zip contents, click **↻ Reload** on `chrome://extensions/`, and refresh any open Gemini tabs (`F5`).

---

## 2. Install the Browser Extension

### Chrome / Edge (Recommended: Persists Across Restarts)
1. Download **`gemini-to-obsidian-chrome-edge.zip`** from [Releases](https://github.com/tom990103/gemini-to-obsidian/releases) and unzip it to a permanent folder (if building from source, use `dist/extension-chrome-edge`).
2. Open `chrome://extensions/` (or `edge://extensions/`) and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder.
4. Pin the extension to your toolbar; click the extension icon to choose your target vault from the auto-discovered **Target Obsidian Vault** dropdown.

### Firefox (Permanent Install & Temporary Testing)
> Note: Standard **Firefox Release** requires cryptographic signing for permanent extensions (`about:debugging` temporary add-ons are cleared on restart). Use Option A below to permanently install on Standard Firefox:

- **Option A: Standard Firefox Permanent Install (Recommended — Free Self-Signing in 1–5 min)**
  1. Download **`gemini-to-obsidian-firefox.xpi`** from [Releases](https://github.com/tom990103/gemini-to-obsidian/releases).
  2. Sign in to [addons.mozilla.org/developers/addon/submit/distribution](https://addons.mozilla.org/developers/addon/submit/distribution), choose **"On your own"** (unlisted self-distribution), and upload `gemini-to-obsidian-firefox.xpi`.
  3. Download the signed `.xpi` once automated signing completes (usually 1–5 minutes) and drag it into Firefox to install permanently.
  4. *(CLI option: get API keys from [AMO API Keys](https://addons.mozilla.org/developers/addon/api/key/) and run `node scripts/sign-firefox.mjs`.)*
- **Option B: Firefox Developer Edition / ESR Permanent Install**
  1. Open `about:config`, set `xpinstall.signatures.required` to `false`.
  2. Open `about:addons` → gear icon → **Install Add-on From File…** → select `gemini-to-obsidian-firefox.xpi`.
- **Option C: Temporary Load (Removed on Restart)**
  1. Download and unzip `gemini-to-obsidian-firefox.zip` (or use `dist/extension-firefox`).
  2. Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `manifest.json`.

---

## 3. Quick Usage

1. Make sure your target Obsidian vault is open with `Gemini :27125` visible in the status bar.
2. Open any conversation on `https://gemini.google.com/app/...`.
3. Click the floating button at the bottom-right corner (**✦ Save to OB**). It will automatically:
   - Insert and send the summary prompt, then wait for Gemini to finish generating
   - Scroll to the top of the conversation to ensure Round 1 and all earlier turns are loaded
   - Save both the full **Archive Note** and the linked **Summary Note** into your selected Obsidian vault
4. To archive the raw conversation without auto-summarizing (e.g., to process it later with an Obsidian AI agent), open the toolbar popup and click **Skip summary, save raw archive only**.

### Recommended Plugin Settings (Obsidian Settings → Gemini to Obsidian)
- **Collapse Gemini answers in archive notes**:
  - **Enabled**: Wraps each assistant response inside a collapsible callout block so long multi-turn conversations stay compact and easy to scan.
  - **Disabled (default)**: Renders full responses inline for effortless continuous reading, highlighting/excerpting, or direct consumption by Obsidian AI agents.
- **Auto-append link to today's daily note**:
  - Automatically detects your vault's built-in **Daily Notes** or **Periodic Notes** folder, date format, and template—zero manual path configuration required.
  - Inserts a clean single-line entry with a Gemini icon (e.g., `✦ **Gemini Smart Extract**: [[Note Name]]`) into today's daily note (creating the note from your configured template if it does not exist yet).
  - If neither **Daily Notes** nor **Periodic Notes** is enabled in the current vault, the plugin displays a clear reminder and safely skips daily-note writing without creating stray files in your vault root.
- **Daily note section heading / marker (optional)**:
  - Leave blank to append at the end of the daily note, or enter a heading/tag from your daily template (e.g. `Gemini Imports`, `## Gemini Imports`, or `#GeminiImports`).
  - The plugin inserts entries neatly underneath that heading right before the next section or `---` divider (automatically replacing a lone empty `- ` template placeholder, or creating the section if it does not exist yet).

---

## License

[MIT](./LICENSE)
