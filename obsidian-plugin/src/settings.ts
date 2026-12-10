import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type GeminiToObsidianPlugin from "./main";
import { OpenAfterImportMode } from "./types";
import { resolveTodayDailyNotePath } from "./daily-note";

export class GeminiToObsidianSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: GeminiToObsidianPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Gemini to Obsidian 设置" });

    const statusEl = containerEl.createDiv({ cls: "gto-status-banner" });
    this.renderStatusBanner(statusEl);

    new Setting(containerEl)
      .setName("启用本机接收服务")
      .setDesc("仅监听本机 127.0.0.1，用于接收浏览器扩展推送的 Gemini 对话。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.serverEnabled)
          .onChange(async (value) => {
            this.plugin.settings.serverEnabled = value;
            await this.plugin.saveSettings();
            await this.plugin.restartServer();
            this.renderStatusBanner(statusEl);
          })
      );

    new Setting(containerEl)
      .setName("起始监听端口")
      .setDesc(
        "默认 27125。若同时打开多个 Obsidian 库，后打开的库会自动顺延监听 27126、27127…，浏览器扩展会自动识别所有已打开的库。"
      )
      .addText((text) =>
        text
          .setPlaceholder("27125")
          .setValue(String(this.plugin.settings.port))
          .onChange(async (value) => {
            const parsed = Number(value.trim());
            if (Number.isInteger(parsed) && parsed >= 1024 && parsed <= 65535) {
              this.plugin.settings.port = parsed;
              await this.plugin.saveSettings();
            }
          })
      )
      .addButton((btn) =>
        btn.setButtonText("重启服务").onClick(async () => {
          await this.plugin.restartServer();
          this.renderStatusBanner(statusEl);
          const activePort = this.plugin.getActivePort();
          new Notice(
            activePort
              ? `接收服务已运行在 127.0.0.1:${activePort}`
              : "接收服务未运行，请检查端口占用。"
          );
        })
      );

    new Setting(containerEl)
      .setName("访问令牌（可选）")
      .setDesc("留空则不校验；若填写，请在浏览器扩展设置中填入相同令牌。")
      .addText((text) =>
        text
          .setPlaceholder("留空表示不启用")
          .setValue(this.plugin.settings.authToken)
          .onChange(async (value) => {
            this.plugin.settings.authToken = value.trim();
            await this.plugin.saveSettings();
            await this.plugin.restartServer();
          })
      );

    containerEl.createEl("h3", { text: "文档归档路径" });

    new Setting(containerEl)
      .setName("原始对话存放目录")
      .setDesc("保留 Gemini 完整多轮问答记录的目录，便于精确倒查。")
      .addText((text) =>
        text
          .setPlaceholder("Gemini/原始对话")
          .setValue(this.plugin.settings.archiveFolder)
          .onChange(async (value) => {
            this.plugin.settings.archiveFolder = value.trim() || "Gemini/原始对话";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("要点笔记存放目录")
      .setDesc("存放提炼后的要点笔记（自动附带 [[原始对话#Round X]] 精确回链）。")
      .addText((text) =>
        text
          .setPlaceholder("Gemini/笔记")
          .setValue(this.plugin.settings.summaryFolder)
          .onChange(async (value) => {
            this.plugin.settings.summaryFolder = value.trim() || "Gemini/笔记";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("无总结时自动生成空白要点框架")
      .setDesc(
        "若未在 Gemini 中运行总结指令直接导入，仍创建一个已关联原始对话的要点笔记框架，方便交给 OB 智能体后续加工。"
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.createSkeletonWhenNoSummary)
          .onChange(async (value) => {
            this.plugin.settings.createSkeletonWhenNoSummary = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("折叠原始对话中的 Gemini 回答")
      .setDesc("开启后每轮回答用折叠 Callout 包裹；关闭则直接以正文展示（更适合智能体直接阅读和划词摘录）。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.collapseAssistantCallout)
          .onChange(async (value) => {
            this.plugin.settings.collapseAssistantCallout = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("导入完成后自动打开")
      .setDesc("控制收到浏览器推送后，Obsidian 自动跳转到哪份文档。")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("summary", "打开要点笔记（推荐）")
          .addOption("archive", "打开原始对话")
          .addOption("none", "不自动跳转")
          .setValue(this.plugin.settings.openAfterImport)
          .onChange(async (value) => {
            this.plugin.settings.openAfterImport = value as OpenAfterImportMode;
            await this.plugin.saveSettings();
          })
      );

    containerEl.createEl("h3", { text: "日记联动（可选）" });

    const { path: detectedDailyPath, config: dailyConfig } =
      resolveTodayDailyNotePath(this.app);

    const dailyDesc = dailyConfig.enabled && detectedDailyPath
      ? `自动读取 Obsidian 自带「日记」（或 Periodic Notes）配置，在当天日记末尾追加粗体标题与笔记链接。当前识别的今日日记：${detectedDailyPath}`
      : "自动读取 Obsidian 自带「日记」（或 Periodic Notes）配置，在当天日记末尾追加粗体标题与笔记链接。";

    const warnEl = containerEl.createDiv({ cls: "gto-warn-banner" });
    const updateDailyWarning = () => {
      const shouldShow =
        !dailyConfig.enabled && this.plugin.settings.appendToDailyNote;
      warnEl.toggleClass("gto-hidden", !shouldShow);
      warnEl.setText(
        "⚠️ 当前库尚未启用 Obsidian「日记」或「Periodic Notes」插件。请先在「设置 → 核心插件」中开启「日记」并设置存放目录，否则导入时会自动跳过写入日记（不会在根目录乱建文件）。"
      );
    };

    new Setting(containerEl)
      .setName("导入后自动追加到当天日记")
      .setDesc(dailyDesc)
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.appendToDailyNote)
          .onChange(async (value) => {
            this.plugin.settings.appendToDailyNote = value;
            await this.plugin.saveSettings();
            updateDailyWarning();
            if (value && !dailyConfig.enabled) {
              new Notice(
                "⚠️ 当前库未启用 Obsidian「日记」插件，请先在「设置 → 核心插件 → 日记」中开启后再使用此功能。",
                6000
              );
            }
          })
      );

    // Move warning banner right below the toggle setting for clean layout
    containerEl.appendChild(warnEl);
    updateDailyWarning();
  }

  private renderStatusBanner(el: HTMLElement): void {
    el.empty();
    const activePort = this.plugin.getActivePort();
    const running = activePort !== null;
    el.toggleClass("is-running", running);
    el.toggleClass("is-stopped", !running);
    el.setText(
      running
        ? `● 本机接收服务运行中：http://127.0.0.1:${activePort}（库：${this.app.vault.getName()}）`
        : "○ 本机接收服务未启动"
    );
  }
}
