import { App, Notice, TFile, normalizePath } from "obsidian";
import {
  GeminiToObsidianSettings,
  ImportPayload,
  ImportResult,
} from "./types";
import {
  extractManualNotesSection,
  formatLocalDate,
  formatLocalDateTime,
  insertEntryIntoDailyNote,
  renderArchiveDocument,
  renderRoundSection,
  renderSummaryDocument,
  sanitizeFilename,
  updateFrontmatterFields,
} from "./markdown";
import { resolveTodayDailyNotePath } from "./daily-note";
import { getStrings } from "./i18n";

export class ConversationImporter {
  constructor(
    private app: App,
    private getSettings: () => GeminiToObsidianSettings
  ) {}

  async importConversation(payload: ImportPayload): Promise<ImportResult> {
    if (!payload || !Array.isArray(payload.rounds) || payload.rounds.length === 0) {
      throw new Error("对话内容为空，未检测到有效回合。");
    }

    const settings = this.getSettings();
    const s = getStrings(settings.language);
    const now = new Date();
    const dateStr = formatLocalDate(now);
    const syncedAt = formatLocalDateTime(now);
    const title = (payload.title || s.untitledChat).trim();
    const safeTitle = sanitizeFilename(title);

    const archiveFolder = normalizePath(settings.archiveFolder || "Gemini/原始对话");
    const summaryFolder = normalizePath(settings.summaryFolder || "Gemini/笔记");

    await this.ensureFolder(archiveFolder);
    await this.ensureFolder(summaryFolder);

    const normalizedRounds = payload.rounds.map((r, i) => ({
      index: i + 1,
      user: (r.user || "").trim(),
      assistant: (r.assistant || "").trim(),
    }));

    const existingArchive = this.findFileByGeminiId(
      archiveFolder,
      payload.geminiId,
      "gemini-archive"
    );
    const existingSummary = this.findFileByGeminiId(
      summaryFolder,
      payload.geminiId,
      "gemini-note"
    );

    const shouldCreateSummary =
      Boolean(payload.hasSummary && payload.summaryMarkdown?.trim()) ||
      settings.createSkeletonWhenNoSummary ||
      Boolean(existingSummary);

    // Determine target summary file path first so archive can link to it
    let summaryFile: TFile | null = existingSummary;
    let summaryBasename: string | null = existingSummary
      ? existingSummary.basename
      : null;

    if (shouldCreateSummary && !summaryFile) {
      const targetSummaryPath = await this.allocateUniquePath(
        summaryFolder,
        safeTitle,
        dateStr
      );
      summaryBasename = targetSummaryPath
        .split("/")
        .pop()!
        .replace(/\.md$/i, "");
    }

    let archiveFile: TFile;
    let isIncrementalUpdate = false;
    let addedRounds = normalizedRounds.length;

    if (existingArchive) {
      archiveFile = existingArchive;
      isIncrementalUpdate = true;

      const existingContent = await this.app.vault.read(existingArchive);
      const cache = this.app.metadataCache.getFileCache(existingArchive);
      const existingRoundCount = Number(cache?.frontmatter?.round_count || 0);
      const existingCreatedAt =
        typeof cache?.frontmatter?.created_at === "string"
          ? cache.frontmatter.created_at
          : syncedAt;

      const firstRoundMatch = existingContent.match(
        /## Round 1\r?\n\r?\n> \[!question\] (?:提问|Question)\r?\n([\s\S]*?)\r?\n\r?\n(?:### (?:Gemini 回答|Gemini Answer)|> \[!note\]- (?:Gemini 回答|Gemini Answer))/
      );
      const existingFirstUser = firstRoundMatch
        ? firstRoundMatch[1].replace(/^>\s?/gm, "").trim()
        : "";
      const incomingFirstUser = (normalizedRounds[0]?.user || "").trim();
      const firstRoundChanged =
        Boolean(existingFirstUser) &&
        Boolean(incomingFirstUser) &&
        existingFirstUser !== incomingFirstUser;

      if (firstRoundChanged && normalizedRounds.length >= existingRoundCount) {
        // Earlier lazy-loaded turns were recovered at the top; rebuild archive cleanly
        addedRounds = Math.max(0, normalizedRounds.length - existingRoundCount);
        const rebuilt = renderArchiveDocument({
          title,
          geminiId: payload.geminiId,
          sourceUrl: payload.sourceUrl || "",
          rounds: normalizedRounds,
          summaryBasename,
          syncedAt,
          collapseAssistantCallout: settings.collapseAssistantCallout,
          language: settings.language,
        });
        const withCreatedAt = updateFrontmatterFields(rebuilt, {
          created_at: existingCreatedAt,
        });
        await this.app.vault.modify(existingArchive, withCreatedAt);
      } else if (normalizedRounds.length > existingRoundCount) {
        const newRounds = normalizedRounds.slice(existingRoundCount);
        addedRounds = newRounds.length;

        const appendedSections = newRounds
          .map((r) =>
            renderRoundSection(
              r,
              settings.collapseAssistantCallout,
              settings.language
            )
          )
          .join("\n---\n\n");

        const updates: Record<string, string | number> = {
          round_count: normalizedRounds.length,
          synced_at: syncedAt,
        };
        if (summaryBasename) {
          updates.summary_note = `[[${summaryBasename}]]`;
        }

        const updatedHeader = updateFrontmatterFields(existingContent, updates);
        const separator = updatedHeader.trimEnd().endsWith("---")
          ? "\n\n"
          : "\n\n---\n\n";
        await this.app.vault.modify(
          existingArchive,
          `${updatedHeader.trimEnd()}${separator}${appendedSections}`
        );
      } else {
        addedRounds = 0;
        const updates: Record<string, string | number> = {
          synced_at: syncedAt,
        };
        if (summaryBasename) {
          updates.summary_note = `[[${summaryBasename}]]`;
        }
        const updatedHeader = updateFrontmatterFields(existingContent, updates);
        await this.app.vault.modify(existingArchive, updatedHeader);
      }
    } else {
      const archivePath = await this.allocateUniquePath(
        archiveFolder,
        `${dateStr}-${safeTitle}${s.archiveSuffix}`,
        payload.geminiId.slice(0, 6)
      );

      const archiveContent = renderArchiveDocument({
        title,
        geminiId: payload.geminiId,
        sourceUrl: payload.sourceUrl || "",
        rounds: normalizedRounds,
        summaryBasename,
        syncedAt,
        collapseAssistantCallout: settings.collapseAssistantCallout,
        language: settings.language,
      });

      archiveFile = await this.app.vault.create(archivePath, archiveContent);
    }

    let summaryUpdated = false;
    if (shouldCreateSummary && summaryBasename) {
      const hasNewSummary = Boolean(
        payload.hasSummary && payload.summaryMarkdown?.trim()
      );

      if (summaryFile) {
        if (hasNewSummary) {
          const prev = await this.app.vault.read(summaryFile);
          const preservedNotes = extractManualNotesSection(prev);
          const nextSummaryContent = renderSummaryDocument({
            title,
            geminiId: payload.geminiId,
            sourceUrl: payload.sourceUrl || "",
            archiveBasename: archiveFile.basename,
            roundCount: normalizedRounds.length,
            syncedAt,
            summaryMarkdown: payload.summaryMarkdown,
            preservedNotesSection: preservedNotes,
            language: settings.language,
          });
          await this.app.vault.modify(summaryFile, nextSummaryContent);
          summaryUpdated = true;
        } else {
          const prev = await this.app.vault.read(summaryFile);
          const updated = updateFrontmatterFields(prev, {
            round_count: normalizedRounds.length,
            synced_at: syncedAt,
          });
          if (updated !== prev) {
            await this.app.vault.modify(summaryFile, updated);
          }
        }
      } else {
        const targetSummaryPath = normalizePath(
          `${summaryFolder}/${summaryBasename}.md`
        );
        const summaryContent = renderSummaryDocument({
          title,
          geminiId: payload.geminiId,
          sourceUrl: payload.sourceUrl || "",
          archiveBasename: archiveFile.basename,
          roundCount: normalizedRounds.length,
          syncedAt,
          summaryMarkdown: hasNewSummary ? payload.summaryMarkdown : undefined,
          language: settings.language,
        });
        summaryFile = await this.app.vault.create(
          targetSummaryPath,
          summaryContent
        );
        summaryUpdated = true;
      }
    }

    let dailyNoteUpdated = false;
    if (settings.appendToDailyNote) {
      const linkedNoteName = summaryFile
        ? summaryFile.basename
        : archiveFile.basename;
      dailyNoteUpdated = await this.appendLinkToDailyNote(
        linkedNoteName,
        title,
        now
      );
    }

    // Open imported note in a new tab (never overwrite the active note the user is editing)
    const targetToOpen =
      settings.openAfterImport === "summary"
        ? summaryFile || archiveFile
        : settings.openAfterImport === "archive"
        ? archiveFile
        : null;

    if (targetToOpen) {
      let existingLeaf = null;
      this.app.workspace.iterateAllLeaves((leaf) => {
        const viewFile = (leaf.view as { file?: TFile | null })?.file;
        if (viewFile && viewFile.path === targetToOpen.path) {
          existingLeaf = leaf;
        }
      });

      if (existingLeaf) {
        this.app.workspace.setActiveLeaf(existingLeaf, { focus: true });
      } else {
        const newLeaf = this.app.workspace.getLeaf("tab");
        await newLeaf.openFile(targetToOpen);
      }
    }

    return {
      ok: true,
      archivePath: archiveFile.path,
      summaryPath: summaryFile ? summaryFile.path : null,
      isIncrementalUpdate,
      addedRounds,
      totalRounds: normalizedRounds.length,
      summaryUpdated,
      dailyNoteUpdated,
    };
  }

  private findFileByGeminiId(
    folder: string,
    geminiId: string,
    expectedType: string
  ): TFile | null {
    if (!geminiId) return null;
    const prefix = `${normalizePath(folder)}/`;
    const files = this.app.vault.getMarkdownFiles();

    for (const file of files) {
      if (!file.path.startsWith(prefix)) continue;
      const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (fm && fm.gemini_id === geminiId && fm.type === expectedType) {
        return file;
      }
    }
    return null;
  }

  private async ensureFolder(folderPath: string): Promise<void> {
    const normalized = normalizePath(folderPath);
    if (!normalized || normalized === ".") return;

    const parts = normalized.split("/");
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      const existing = this.app.vault.getAbstractFileByPath(current);
      if (!existing) {
        await this.app.vault.createFolder(current);
      }
    }
  }

  private async allocateUniquePath(
    folder: string,
    baseName: string,
    fallbackSuffix: string
  ): Promise<string> {
    const cleanFolder = normalizePath(folder);
    const first = normalizePath(`${cleanFolder}/${baseName}.md`);
    if (!this.app.vault.getAbstractFileByPath(first)) {
      return first;
    }

    const withSuffix = normalizePath(
      `${cleanFolder}/${baseName}-${sanitizeFilename(fallbackSuffix || "2", 16)}.md`
    );
    if (!this.app.vault.getAbstractFileByPath(withSuffix)) {
      return withSuffix;
    }

    let counter = 2;
    while (counter < 100) {
      const candidate = normalizePath(
        `${cleanFolder}/${baseName}-${counter}.md`
      );
      if (!this.app.vault.getAbstractFileByPath(candidate)) {
        return candidate;
      }
      counter++;
    }
    return normalizePath(`${cleanFolder}/${baseName}-${Date.now()}.md`);
  }

  private async appendLinkToDailyNote(
    linkedNoteName: string,
    _title: string,
    now: Date
  ): Promise<boolean> {
    const settings = this.getSettings();
    const s = getStrings(settings.language);
    const { path: dailyPath, config } = resolveTodayDailyNotePath(this.app, now);
    if (!config.enabled || !dailyPath) {
      new Notice(s.noticeDailySkipped, 6000);
      return false;
    }
    const existing = this.app.vault.getAbstractFileByPath(dailyPath);
    const marker = (settings.dailyNoteInsertMarker || "").trim();
    const sep = s.dailyEntryLabel === "Gemini Smart Extract" ? ": " : "：";
    const entryLine = marker
      ? `<span class="gto-gemini-icon">✦</span> [[${linkedNoteName}]]`
      : `<span class="gto-gemini-icon">✦</span> **${s.dailyEntryLabel}**${sep}[[${linkedNoteName}]]`;

    if (existing instanceof TFile) {
      const content = await this.app.vault.read(existing);
      if (content.includes(`[[${linkedNoteName}]]`)) {
        return false;
      }
      const nextContent = insertEntryIntoDailyNote(content, entryLine, marker);
      await this.app.vault.modify(existing, nextContent);
      return true;
    }

    const parentDir = dailyPath.split("/").slice(0, -1).join("/");
    if (parentDir) {
      await this.ensureFolder(parentDir);
    }

    // If user configured a daily note template in Obsidian, initialize from it
    let baseContent = "";
    if (config.template) {
      const tplPath = normalizePath(
        config.template.endsWith(".md") ? config.template : `${config.template}.md`
      );
      const tplFile = this.app.vault.getAbstractFileByPath(tplPath);
      if (tplFile instanceof TFile) {
        const rawTpl = await this.app.vault.read(tplFile);
        const dateStr = formatLocalDate(now);
        const fileTitle = dailyPath.split("/").pop()?.replace(/\.md$/i, "") || dateStr;
        baseContent = rawTpl
          .replace(/\{\{date\}\}/gi, dateStr)
          .replace(/\{\{title\}\}/gi, fileTitle);
      }
    }

    const initialContent = insertEntryIntoDailyNote(
      baseContent,
      entryLine,
      marker
    );
    await this.app.vault.create(dailyPath, initialContent);
    return true;
  }
}
