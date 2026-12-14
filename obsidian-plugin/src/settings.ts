import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type GeminiToObsidianPlugin from "./main";
import { LanguageMode, OpenAfterImportMode } from "./types";
import { resolveTodayDailyNotePath } from "./daily-note";
import { getStrings } from "./i18n";

export class GeminiToObsidianSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: GeminiToObsidianPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    const s = getStrings(this.plugin.settings.language);
    containerEl.createEl("h2", { text: s.settingsTitle });

    const statusEl = containerEl.createDiv({ cls: "gto-status-banner" });
    this.renderStatusBanner(statusEl);

    new Setting(containerEl)
      .setName(s.settingLangName)
      .setDesc(s.settingLangDesc)
      .addDropdown((dropdown) =>
        dropdown
          .addOption("auto", s.langAuto)
          .addOption("zh", s.langZh)
          .addOption("en", s.langEn)
          .setValue(this.plugin.settings.language || "auto")
          .onChange(async (value) => {
            this.plugin.settings.language = value as LanguageMode;
            await this.plugin.saveSettings();
            this.plugin.refreshLocalizedUi();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(s.settingServerEnableName)
      .setDesc(s.settingServerEnableDesc)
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
      .setName(s.settingPortName)
      .setDesc(s.settingPortDesc)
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
        btn.setButtonText(s.btnRestartServer).onClick(async () => {
          await this.plugin.restartServer();
          this.renderStatusBanner(statusEl);
          const activePort = this.plugin.getActivePort();
          new Notice(
            activePort ? s.noticeRestarted(activePort) : s.noticeStopped
          );
        })
      );

    new Setting(containerEl)
      .setName(s.settingTokenName)
      .setDesc(s.settingTokenDesc)
      .addText((text) =>
        text
          .setPlaceholder(s.settingTokenPlaceholder)
          .setValue(this.plugin.settings.authToken)
          .onChange(async (value) => {
            this.plugin.settings.authToken = value.trim();
            await this.plugin.saveSettings();
            await this.plugin.restartServer();
          })
      );

    containerEl.createEl("h3", { text: s.sectionFolders });

    new Setting(containerEl)
      .setName(s.settingArchiveFolderName)
      .setDesc(s.settingArchiveFolderDesc)
      .addText((text) =>
        text
          .setPlaceholder("Gemini/Archive")
          .setValue(this.plugin.settings.archiveFolder)
          .onChange(async (value) => {
            this.plugin.settings.archiveFolder =
              value.trim() || "Gemini/Archive";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(s.settingSummaryFolderName)
      .setDesc(s.settingSummaryFolderDesc)
      .addText((text) =>
        text
          .setPlaceholder("Gemini/Notes")
          .setValue(this.plugin.settings.summaryFolder)
          .onChange(async (value) => {
            this.plugin.settings.summaryFolder = value.trim() || "Gemini/Notes";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(s.settingSkeletonName)
      .setDesc(s.settingSkeletonDesc)
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.createSkeletonWhenNoSummary)
          .onChange(async (value) => {
            this.plugin.settings.createSkeletonWhenNoSummary = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(s.settingCollapseName)
      .setDesc(s.settingCollapseDesc)
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.collapseAssistantCallout)
          .onChange(async (value) => {
            this.plugin.settings.collapseAssistantCallout = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(s.settingOpenAfterName)
      .setDesc(s.settingOpenAfterDesc)
      .addDropdown((dropdown) =>
        dropdown
          .addOption("summary", s.openSummary)
          .addOption("archive", s.openArchive)
          .addOption("none", s.openNone)
          .setValue(this.plugin.settings.openAfterImport)
          .onChange(async (value) => {
            this.plugin.settings.openAfterImport = value as OpenAfterImportMode;
            await this.plugin.saveSettings();
          })
      );

    containerEl.createEl("h3", { text: s.sectionDaily });

    const { path: detectedDailyPath, config: dailyConfig } =
      resolveTodayDailyNotePath(this.app);

    const dailyDesc =
      dailyConfig.enabled && detectedDailyPath
        ? s.settingDailyDescWithPath(detectedDailyPath)
        : s.settingDailyDescPlain;

    const warnEl = containerEl.createDiv({ cls: "gto-warn-banner" });
    const updateDailyWarning = () => {
      const shouldShow =
        !dailyConfig.enabled && this.plugin.settings.appendToDailyNote;
      warnEl.toggleClass("gto-hidden", !shouldShow);
      warnEl.setText(s.dailyWarnBanner);
    };

    new Setting(containerEl)
      .setName(s.settingDailyName)
      .setDesc(dailyDesc)
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.appendToDailyNote)
          .onChange(async (value) => {
            this.plugin.settings.appendToDailyNote = value;
            await this.plugin.saveSettings();
            updateDailyWarning();
            if (value && !dailyConfig.enabled) {
              new Notice(s.dailyWarnNotice, 6000);
            }
          })
      );

    containerEl.appendChild(warnEl);
    updateDailyWarning();

    new Setting(containerEl)
      .setName(s.settingDailyMarkerName)
      .setDesc(s.settingDailyMarkerDesc)
      .addText((text) =>
        text
          .setPlaceholder(s.settingDailyMarkerPlaceholder)
          .setValue(this.plugin.settings.dailyNoteInsertMarker || "")
          .onChange(async (value) => {
            this.plugin.settings.dailyNoteInsertMarker = value.trim();
            await this.plugin.saveSettings();
          })
      );
  }

  private renderStatusBanner(el: HTMLElement): void {
    el.empty();
    const s = getStrings(this.plugin.settings.language);
    const activePort = this.plugin.getActivePort();
    const running = activePort !== null;
    el.toggleClass("is-running", running);
    el.toggleClass("is-stopped", !running);
    el.setText(
      running
        ? s.bannerRunning(activePort!, this.app.vault.getName())
        : s.bannerStopped
    );
  }
}
