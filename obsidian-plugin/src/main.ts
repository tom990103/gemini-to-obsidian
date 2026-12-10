import { Editor, MarkdownView, Notice, Plugin } from "obsidian";
import {
  DEFAULT_SETTINGS,
  GeminiToObsidianSettings,
  ImportPayload,
} from "./types";
import { LocalReceiverServer } from "./server";
import { ConversationImporter } from "./importer";
import { GeminiToObsidianSettingTab } from "./settings";
import {
  copyAgentOrganizePrompt,
  ensureSummaryNoteForArchive,
  excerptSelectionToSummary,
} from "./excerpt";

export default class GeminiToObsidianPlugin extends Plugin {
  settings: GeminiToObsidianSettings = { ...DEFAULT_SETTINGS };
  private receiver: LocalReceiverServer | null = null;
  private importer!: ConversationImporter;
  private statusBarEl: HTMLElement | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.importer = new ConversationImporter(this.app, () => this.settings);

    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass("gto-status-bar");
    this.statusBarEl.onClickEvent(() => {
      const activePort = this.getActivePort();
      new Notice(
        activePort
          ? `Gemini 接收服务运行中：http://127.0.0.1:${activePort}（库：${this.app.vault.getName()}）`
          : "Gemini 接收服务未启动，可在插件设置中开启。"
      );
    });

    this.addSettingTab(new GeminiToObsidianSettingTab(this.app, this));

    // Command 1: Excerpt selected text to linked summary note with Round anchor
    this.addCommand({
      id: "excerpt-selection-to-summary",
      name: "摘录选中内容到要点笔记（自动附带 Round 回链）",
      editorCallback: async (editor: Editor, view: MarkdownView) => {
        await excerptSelectionToSummary(this.app, editor, view, this.settings);
      },
    });

    // Command 2: Open or create linked summary note for current archive
    this.addCommand({
      id: "open-or-create-summary-note",
      name: "打开或生成当前对话的要点笔记",
      checkCallback: (checking: boolean) => {
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile) return false;
        if (!checking) {
          void (async () => {
            const summary = await ensureSummaryNoteForArchive(
              this.app,
              activeFile,
              this.settings
            );
            await this.app.workspace.getLeaf(false).openFile(summary);
          })();
        }
        return true;
      },
    });

    // Command 3: Copy ready-to-use prompt for Obsidian AI agents (Claudian, etc.)
    this.addCommand({
      id: "copy-agent-organize-prompt",
      name: "复制整理提示词（交给 OB 智能体提炼当前对话）",
      checkCallback: (checking: boolean) => {
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile) return false;
        if (!checking) {
          void copyAgentOrganizePrompt(this.app, activeFile, this.settings);
        }
        return true;
      },
    });

    // Command 4: Restart local receiver server
    this.addCommand({
      id: "restart-receiver-server",
      name: "重启 Gemini 本机接收服务",
      callback: async () => {
        await this.restartServer();
        const activePort = this.getActivePort();
        new Notice(
          activePort
            ? `已重启 Gemini 接收服务：127.0.0.1:${activePort}`
            : "Gemini 接收服务未启动。"
        );
      },
    });

    // Editor right-click context menu for fast excerpting
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor, view) => {
        if (!(view instanceof MarkdownView) || !editor.getSelection().trim()) {
          return;
        }
        menu.addItem((item) => {
          item
            .setTitle("摘录到 Gemini 要点笔记（带 Round 回链）")
            .setIcon("quote-glyph")
            .onClick(async () => {
              await excerptSelectionToSummary(
                this.app,
                editor,
                view,
                this.settings
              );
            });
        });
      })
    );

    await this.restartServer();
  }

  async onunload(): Promise<void> {
    if (this.receiver) {
      await this.receiver.stop();
      this.receiver = null;
    }
  }

  isServerRunning(): boolean {
    return this.receiver?.isRunning() ?? false;
  }

  getActivePort(): number | null {
    return this.receiver?.getPort() ?? null;
  }

  async restartServer(): Promise<void> {
    if (this.receiver) {
      await this.receiver.stop();
      this.receiver = null;
    }

    if (!this.settings.serverEnabled) {
      this.updateStatusBar();
      return;
    }

    const receiver = new LocalReceiverServer({
      port: this.settings.port,
      authToken: this.settings.authToken,
      vaultName: this.app.vault.getName(),
      pluginVersion: this.manifest.version,
      onImport: async (payload: ImportPayload) => {
        const result = await this.importer.importConversation(payload);
        const actionText = result.isIncrementalUpdate
          ? `增量更新完成（新增 ${result.addedRounds} 轮，共 ${result.totalRounds} 轮）`
          : `已导入 Gemini 对话（共 ${result.totalRounds} 轮）`;
        const summaryHint = result.summaryUpdated ? "，已生成/更新要点笔记" : "";
        new Notice(`✅ ${actionText}${summaryHint}`, 5000);
        return result;
      },
      onError: (err: Error) => {
        console.error("[Gemini to Obsidian] Server error:", err);
      },
    });

    try {
      await receiver.start();
      this.receiver = receiver;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[Gemini to Obsidian] Failed to start server:", err);
      new Notice(
        `Gemini 接收服务启动失败（端口 ${this.settings.port}）：${msg}`,
        7000
      );
    }

    this.updateStatusBar();
  }

  private updateStatusBar(): void {
    if (!this.statusBarEl) return;
    const activePort = this.getActivePort();
    if (activePort) {
      this.statusBarEl.setText(`Gemini :${activePort}`);
      this.statusBarEl.setAttr(
        "title",
        `Gemini to Obsidian 运行中（库：${this.app.vault.getName()}，端口 ${activePort}）`
      );
    } else {
      this.statusBarEl.setText("Gemini: 已停止");
      this.statusBarEl.setAttr("title", "Gemini to Obsidian 接收服务未启动");
    }
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
