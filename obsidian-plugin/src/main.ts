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
import { getStrings, resolveLocale } from "./i18n";

export default class GeminiToObsidianPlugin extends Plugin {
  settings: GeminiToObsidianSettings = { ...DEFAULT_SETTINGS };
  private receiver: LocalReceiverServer | null = null;
  private importer!: ConversationImporter;
  private statusBarEl: HTMLElement | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.importer = new ConversationImporter(this.app, () => this.settings);
    const s = getStrings(this.settings.language);

    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass("gto-status-bar");
    this.statusBarEl.onClickEvent(() => {
      const cur = getStrings(this.settings.language);
      const activePort = this.getActivePort();
      new Notice(
        activePort
          ? cur.noticeRunning(activePort, this.app.vault.getName())
          : cur.noticeStopped
      );
    });

    this.addSettingTab(new GeminiToObsidianSettingTab(this.app, this));

    this.addCommand({
      id: "excerpt-selection-to-summary",
      name: s.cmdExcerpt,
      editorCallback: async (editor: Editor, view: MarkdownView) => {
        await excerptSelectionToSummary(this.app, editor, view, this.settings);
      },
    });

    this.addCommand({
      id: "open-or-create-summary-note",
      name: s.cmdOpenSummary,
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

    this.addCommand({
      id: "copy-agent-organize-prompt",
      name: s.cmdCopyAgentPrompt,
      checkCallback: (checking: boolean) => {
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile) return false;
        if (!checking) {
          void copyAgentOrganizePrompt(this.app, activeFile, this.settings);
        }
        return true;
      },
    });

    this.addCommand({
      id: "restart-receiver-server",
      name: s.cmdRestartServer,
      callback: async () => {
        const cur = getStrings(this.settings.language);
        await this.restartServer();
        const activePort = this.getActivePort();
        new Notice(
          activePort ? cur.noticeRestarted(activePort) : cur.noticeStopped
        );
      },
    });

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor, view) => {
        if (!(view instanceof MarkdownView) || !editor.getSelection().trim()) {
          return;
        }
        const cur = getStrings(this.settings.language);
        menu.addItem((item) => {
          item
            .setTitle(cur.menuExcerpt)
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

  refreshLocalizedUi(): void {
    this.updateStatusBar();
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
        const cur = getStrings(this.settings.language);
        const msg = result.isIncrementalUpdate
          ? cur.noticeIncremental(
              result.addedRounds,
              result.totalRounds,
              result.summaryUpdated
            )
          : cur.noticeImported(result.totalRounds, result.summaryUpdated);
        new Notice(msg, 5000);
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
      const cur = getStrings(this.settings.language);
      console.error("[Gemini to Obsidian] Failed to start server:", err);
      new Notice(cur.noticeStartFailed(this.settings.port, msg), 7000);
    }

    this.updateStatusBar();
  }

  private updateStatusBar(): void {
    if (!this.statusBarEl) return;
    const cur = getStrings(this.settings.language);
    const activePort = this.getActivePort();
    if (activePort) {
      this.statusBarEl.setText(`Gemini :${activePort}`);
      this.statusBarEl.setAttr(
        "title",
        cur.statusRunningTooltip(this.app.vault.getName(), activePort)
      );
    } else {
      this.statusBarEl.setText(cur.statusStoppedText);
      this.statusBarEl.setAttr("title", cur.statusStoppedTooltip);
    }
  }

  async loadSettings(): Promise<void> {
    const saved = await this.loadData();
    const isEnglishDefault = !saved && resolveLocale("auto") === "en";
    const baseDefaults: GeminiToObsidianSettings = isEnglishDefault
      ? {
          ...DEFAULT_SETTINGS,
          archiveFolder: "Gemini/Archive",
          summaryFolder: "Gemini/Notes",
          dailyNoteInsertMarker: "Gemini Smart Extract",
        }
      : { ...DEFAULT_SETTINGS };

    this.settings = Object.assign({}, baseDefaults, saved);
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
