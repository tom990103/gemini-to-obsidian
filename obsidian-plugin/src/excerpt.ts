import { App, Editor, MarkdownView, Notice, TFile, normalizePath } from "obsidian";
import { GeminiToObsidianSettings } from "./types";
import {
  formatLocalDateTime,
  quoteForCallout,
  renderSummaryDocument,
  sanitizeFilename,
  updateFrontmatterFields,
} from "./markdown";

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
    archiveFile.basename.replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/-原始对话$/, "");
  const safeTitle = sanitizeFilename(title);
  let targetPath = normalizePath(`${summaryFolder}/${safeTitle}.md`);
  if (app.vault.getAbstractFileByPath(targetPath)) {
    targetPath = normalizePath(`${summaryFolder}/${safeTitle}-要点笔记.md`);
  }

  const content = renderSummaryDocument({
    title,
    geminiId: String(fm?.gemini_id || ""),
    sourceUrl: String(fm?.source_url || ""),
    archiveBasename: archiveFile.basename,
    roundCount: Number(fm?.round_count || 0),
    syncedAt: formatLocalDateTime(),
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
  const file = view.file;
  if (!file) {
    new Notice("当前没有打开的笔记文件。");
    return;
  }

  const selection = editor.getSelection().trim();
  if (!selection) {
    new Notice("请先选中要摘录的文本。");
    return;
  }

  const cursor = editor.getCursor("from");
  const roundHeading = findNearestRoundHeading(editor, cursor.line);
  const summaryFile = await ensureSummaryNoteForArchive(app, file, settings);

  const link = roundHeading
    ? `[[${file.basename}#${roundHeading}|${roundHeading}]]`
    : `[[${file.basename}]]`;

  const block = `\n> [!quote] 摘录自 ${link}\n${quoteForCallout(selection)}\n`;
  const existing = await app.vault.read(summaryFile);

  let updated: string;
  if (/^## 我的摘录与批注/m.test(existing)) {
    updated = `${existing.trimEnd()}\n${block}`;
  } else {
    updated = `${existing.trimEnd()}\n\n## 我的摘录与批注\n${block}`;
  }

  await app.vault.modify(summaryFile, updated);
  new Notice(`已摘录到《${summaryFile.basename}》（附带 ${roundHeading || "原稿"} 回链）`);
}

export async function copyAgentOrganizePrompt(
  app: App,
  archiveFile: TFile,
  settings: GeminiToObsidianSettings
): Promise<void> {
  const summaryFile = await ensureSummaryNoteForArchive(app, archiveFile, settings);
  const prompt = [
    `请阅读原始对话文档 [[${archiveFile.basename}]]（路径：${archiveFile.path}），帮我提炼整理并更新到要点笔记 [[${summaryFile.basename}]]（路径：${summaryFile.path}）。`,
    "要求：",
    "1. 提炼「核心摘要」「关键要点」「关键代码/实操步骤」「待办与延伸思考」。",
    `2. 每条关键要点末尾必须附带指向原始对话对应回合的精确双链，格式如 [[${archiveFile.basename}#Round 3|Round 3]]，方便后续倒查原话。`,
    "3. 保留要点笔记中已有的「## 我的摘录与批注」章节内容，不要删除。",
  ].join("\n");

  await navigator.clipboard.writeText(prompt);
  new Notice(`已复制整理指令！可直接粘贴给 OB 智能体加工《${summaryFile.basename}》`);
}
