import { App, Editor, MarkdownView, Notice, TFile, normalizePath } from "obsidian";
import { GeminiToObsidianSettings } from "./types";
import {
  formatLocalDateTime,
  quoteForCallout,
  renderSummaryDocument,
  sanitizeFilename,
  updateFrontmatterFields,
} from "./markdown";
import { getStrings } from "./i18n";

/**
 * Find the nearest `## Round N` heading at or above the given line.
 */
export function findNearestRoundHeading(
  editor: Editor,
  lineNumber: number
): string | null {
  for (let i = lineNumber; i >= 0; i--) {
    const line = editor.getLine(i);
    const match = line.match(/^##\s+(Round\s+\d+)\s*$/i);
    if (match) {
      return match[1];
    }
  }
  return null;
}

function parseWikilinkTarget(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = raw.match(/\[\[([^\]|#]+)/);
  return m ? m[1].trim() : null;
}

export async function ensureSummaryNoteForArchive(
  app: App,
  archiveFile: TFile,
  settings: GeminiToObsidianSettings
): Promise<TFile> {
  const fm = app.metadataCache.getFileCache(archiveFile)?.frontmatter;
  const linkedTarget = parseWikilinkTarget(fm?.summary_note);

  if (linkedTarget) {
    const resolved = app.metadataCache.getFirstLinkpathDest(
      linkedTarget,
      archiveFile.path
    );
    if (resolved instanceof TFile) {
      return resolved;
    }
  }

  // Create a new skeleton summary note linked to this archive
  const summaryFolder = normalizePath(settings.summaryFolder || "Gemini/笔记");
  const parts = summaryFolder.split("/");
  let current = "";
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    if (!app.vault.getAbstractFileByPath(current)) {
      await app.vault.createFolder(current);
    }
  }

  const title =
    (typeof fm?.title === "string" && fm.title.trim()) ||
    archiveFile.basename
      .replace(/^\d{4}-\d{2}-\d{2}-/, "")
      .replace(/-(?:原始对话|Archive)$/, "");
  const safeTitle = sanitizeFilename(title);
  let targetPath = normalizePath(`${summaryFolder}/${safeTitle}.md`);
  if (app.vault.getAbstractFileByPath(targetPath)) {
    targetPath = normalizePath(`${summaryFolder}/${safeTitle}-Summary.md`);
  }

  const content = renderSummaryDocument({
    title,
    geminiId: String(fm?.gemini_id || ""),
    sourceUrl: String(fm?.source_url || ""),
    archiveBasename: archiveFile.basename,
    roundCount: Number(fm?.round_count || 0),
    syncedAt: formatLocalDateTime(),
    language: settings.language,
  });

  const summaryFile = await app.vault.create(targetPath, content);

  // Back-link summary_note into archive frontmatter
  const archiveText = await app.vault.read(archiveFile);
  const updatedArchive = updateFrontmatterFields(archiveText, {
    summary_note: `[[${summaryFile.basename}]]`,
  });
  await app.vault.modify(archiveFile, updatedArchive);

  return summaryFile;
}

export async function excerptSelectionToSummary(
  app: App,
  editor: Editor,
  view: MarkdownView,
  settings: GeminiToObsidianSettings
): Promise<void> {
  const s = getStrings(settings.language);
  const file = view.file;
  if (!file) {
    new Notice(s.noticeNoActiveFile);
    return;
  }

  const selection = editor.getSelection().trim();
  if (!selection) {
    new Notice(s.noticeSelectTextFirst);
    return;
  }

  const cursor = editor.getCursor("from");
  const roundHeading = findNearestRoundHeading(editor, cursor.line);
  const summaryFile = await ensureSummaryNoteForArchive(app, file, settings);

  const link = roundHeading
    ? `[[${file.basename}#${roundHeading}|${roundHeading}]]`
    : `[[${file.basename}]]`;

  const block = `\n> [!quote] ${s.excerptCalloutPrefix} ${link}\n${quoteForCallout(
    selection
  )}\n`;
  const existing = await app.vault.read(summaryFile);

  let updated: string;
  if (/^## (?:我的摘录与批注|My Excerpts & Notes)/m.test(existing)) {
    updated = `${existing.trimEnd()}\n${block}`;
  } else {
    updated = `${existing.trimEnd()}\n\n${s.headingManualNotes}\n${block}`;
  }

  await app.vault.modify(summaryFile, updated);
  new Notice(
    s.noticeExcerpted(summaryFile.basename, roundHeading || s.excerptFallbackSource)
  );
}

export async function copyAgentOrganizePrompt(
  app: App,
  archiveFile: TFile,
  settings: GeminiToObsidianSettings
): Promise<void> {
  const s = getStrings(settings.language);
  const summaryFile = await ensureSummaryNoteForArchive(app, archiveFile, settings);
  const prompt = s.agentPrompt(
    archiveFile.basename,
    archiveFile.path,
    summaryFile.basename,
    summaryFile.path
  );

  await navigator.clipboard.writeText(prompt);
  new Notice(s.noticePromptCopied(summaryFile.basename));
}
