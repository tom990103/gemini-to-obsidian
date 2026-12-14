import { ConversationRound, LanguageMode } from "./types";
import { getStrings } from "./i18n";

const INVALID_FILENAME_CHARS = /[\\/:*?"<>|\r\n]+/g;
const CN_MONTHS = [
  "一",
  "二",
  "三",
  "四",
  "五",
  "六",
  "七",
  "八",
  "九",
  "十",
  "十一",
  "十二",
];
const CN_WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export function sanitizeFilename(raw: string, maxLength = 80): string {
  const cleaned = (raw || "")
    .replace(INVALID_FILENAME_CHARS, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .trim();

  if (!cleaned) {
    return "未命名Gemini对话";
  }

  return cleaned.length > maxLength
    ? cleaned.slice(0, maxLength).trim()
    : cleaned;
}

export function formatLocalDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatLocalDateTime(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${formatLocalDate(date)} ${hh}:${mm}:${ss}`;
}

export function renderDailyNotePath(
  template: string,
  date = new Date()
): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const mCn = CN_MONTHS[date.getMonth()] || "";
  const weekdayCn = CN_WEEKDAYS[date.getDay()] || "";

  return template
    .replace(/\{\{YYYY\}\}/g, yyyy)
    .replace(/\{\{MM\}\}/g, mm)
    .replace(/\{\{DD\}\}/g, dd)
    .replace(/\{\{M_CN\}\}/g, mCn)
    .replace(/\{\{WEEKDAY_CN\}\}/g, weekdayCn)
    .replace(/\\/g, "/");
}

export function escapeYamlString(value: string): string {
  const safe = (value || "").replace(/\r?\n/g, " ").trim();
  return JSON.stringify(safe);
}

/**
 * Shift markdown headings inside assistant answers down by 2 levels
 * so they never break the top-level `## Round N` outline structure,
 * while ignoring headings inside fenced code blocks.
 */
export function shiftMarkdownHeadings(markdown: string, shift = 2): string {
  const lines = (markdown || "").replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  let fenceChar = "";

  return lines
    .map((line) => {
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
      if (fenceMatch) {
        const ch = fenceMatch[1][0];
        if (!inFence) {
          inFence = true;
          fenceChar = ch;
        } else if (ch === fenceChar) {
          inFence = false;
          fenceChar = "";
        }
        return line;
      }
      if (inFence) return line;

      const headingMatch = line.match(/^(#{1,6})(\s+.*)$/);
      if (!headingMatch) return line;
      const newLevel = Math.min(6, headingMatch[1].length + shift);
      return `${"#".repeat(newLevel)}${headingMatch[2]}`;
    })
    .join("\n");
}

export function quoteForCallout(text: string): string {
  const normalized = (text || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return "> （空）";
  return normalized
    .split("\n")
    .map((line) => (line.length > 0 ? `> ${line}` : ">"))
    .join("\n");
}

export function renderRoundSection(
  round: ConversationRound,
  collapseAssistantCallout = false,
  language: LanguageMode = "auto"
): string {
  const s = getStrings(language);
  const userBlock = `> [!question] ${s.questionLabel}\n${quoteForCallout(
    round.user
  )}`;
  const assistantBody = shiftMarkdownHeadings(round.assistant.trim(), 2);

  if (collapseAssistantCallout) {
    const assistantBlock = `> [!note]- ${s.assistantLabel}\n${quoteForCallout(
      assistantBody
    )}`;
    return `## Round ${round.index}\n\n${userBlock}\n\n${assistantBlock}\n`;
  }

  return `## Round ${round.index}\n\n${userBlock}\n\n### ${s.assistantLabel}\n\n${assistantBody}\n`;
}

export function renderArchiveDocument(params: {
  title: string;
  geminiId: string;
  sourceUrl: string;
  rounds: ConversationRound[];
  summaryBasename: string | null;
  syncedAt: string;
  collapseAssistantCallout: boolean;
  language?: LanguageMode;
}): string {
  const {
    title,
    geminiId,
    sourceUrl,
    rounds,
    summaryBasename,
    syncedAt,
    collapseAssistantCallout,
    language = "auto",
  } = params;
  const s = getStrings(language);

  const frontmatterLines = [
    "---",
    "type: gemini-archive",
    `title: ${escapeYamlString(title)}`,
    `gemini_id: ${escapeYamlString(geminiId)}`,
    `source_url: ${escapeYamlString(sourceUrl)}`,
    `round_count: ${rounds.length}`,
    `created_at: ${escapeYamlString(syncedAt)}`,
    `synced_at: ${escapeYamlString(syncedAt)}`,
  ];

  if (summaryBasename) {
    frontmatterLines.push(
      `summary_note: ${escapeYamlString(`[[${summaryBasename}]]`)}`
    );
  }
  frontmatterLines.push("tags:", "  - gemini", "  - gemini-archive", "---");

  const headerLines = [`# ${title}${s.archiveTitleSuffix}`, ""];
  if (summaryBasename) {
    headerLines.push(`> 📌 ${s.metaSummaryNote}：[[${summaryBasename}]]`);
  }
  if (sourceUrl) {
    headerLines.push(
      `> 🔗 ${s.metaSourceUrl}：[${s.metaSourceLinkText}](${sourceUrl})`
    );
  }
  headerLines.push(`> 🕒 ${s.metaLastSynced(syncedAt, rounds.length)}`);
  headerLines.push("", "---", "");

  const body = rounds
    .map((round) =>
      renderRoundSection(round, collapseAssistantCallout, language)
    )
    .join("\n---\n\n");

  return `${frontmatterLines.join("\n")}\n\n${headerLines.join("\n")}${body}`;
}

/**
 * Convert `[Round 3]`, `` `[Round 2, Round 5]` ``, `[Round 2-4]`, `[第3轮]`
 * into Obsidian wikilinks pointing to `[[archiveBasename#Round N|Round N]]`.
 * Strips accidental surrounding inline backticks so Obsidian renders clickable links.
 * Skips fenced code blocks and existing wikilinks.
 */
export function linkRoundReferences(
  markdown: string,
  archiveBasename: string,
  maxRound: number
): string {
  if (!markdown || !archiveBasename) return markdown;

  const makeLink = (n: number): string => {
    const safeN =
      maxRound > 0 ? Math.min(Math.max(1, n), maxRound) : Math.max(1, n);
    return `[[${archiveBasename}#Round ${safeN}|Round ${safeN}]]`;
  };

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  let fenceChar = "";

  return lines
    .map((line) => {
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
      if (fenceMatch) {
        const ch = fenceMatch[1][0];
        if (!inFence) {
          inFence = true;
          fenceChar = ch;
        } else if (ch === fenceChar) {
          inFence = false;
          fenceChar = "";
        }
        return line;
      }
      if (inFence) return line;

      // Replace bracketed Round references (with optional accidental inline code backticks)
      let updated = line.replace(
        /`?(?<!\[)\[(?!\[)((?:Round\s*\d+(?:\s*[-–~]\s*(?:Round\s*)?\d+)?(?:\s*[,，、;；]\s*(?:Round\s*)?\d+(?:\s*[-–~]\s*(?:Round\s*)?\d+)?)*))\](?!\])`?/gi,
        (_full, inner: string) => {
          const parts = inner.split(/[,，、;；]/).map((p) => p.trim());
          const rendered: string[] = [];

          for (const part of parts) {
            const rangeMatch = part.match(
              /^(?:Round\s*)?(\d+)\s*[-–~]\s*(?:Round\s*)?(\d+)$/i
            );
            if (rangeMatch) {
              const start = Number(rangeMatch[1]);
              const end = Number(rangeMatch[2]);
              const token = `${makeLink(start)}–${makeLink(end)}`;
              if (!rendered.includes(token)) rendered.push(token);
              continue;
            }
            const singleMatch = part.match(/^(?:Round\s*)?(\d+)$/i);
            if (singleMatch) {
              const token = makeLink(Number(singleMatch[1]));
              if (!rendered.includes(token)) rendered.push(token);
            } else if (part) {
              rendered.push(part);
            }
          }
          return rendered.join("、");
        }
      );

      // Also support Chinese style [第3轮] or `[第2、4轮]`
      updated = updated.replace(
        /`?(?<!\[)\[第\s*(\d+(?:\s*[,，、]\s*\d+)*)\s*轮\](?!\])`?/g,
        (_full, nums: string) => {
          const rendered: string[] = [];
          for (const n of nums.split(/[,，、]/)) {
            const token = makeLink(Number(n.trim()));
            if (!rendered.includes(token)) rendered.push(token);
          }
          return rendered.join("、");
        }
      );

      return updated;
    })
    .join("\n");
}

export function cleanSummaryBody(rawSummary: string): string {
  return (rawSummary || "")
    .replace(/\r\n/g, "\n")
    .replace(/^\s*`?\[?OB_SUMMARY_START\]?`?\s*\n*/i, "")
    .replace(/^\s*<!--\s*OB_SUMMARY_START\s*-->\s*\n*/i, "")
    .trim();
}

export function renderSummaryDocument(params: {
  title: string;
  geminiId: string;
  sourceUrl: string;
  archiveBasename: string;
  roundCount: number;
  syncedAt: string;
  summaryMarkdown?: string;
  preservedNotesSection?: string;
  language?: LanguageMode;
}): string {
  const {
    title,
    geminiId,
    sourceUrl,
    archiveBasename,
    roundCount,
    syncedAt,
    summaryMarkdown,
    preservedNotesSection,
    language = "auto",
  } = params;
  const s = getStrings(language);

  const hasSummary = Boolean(summaryMarkdown && summaryMarkdown.trim());
  const status = hasSummary ? s.statusExtracted : s.statusPending;

  const frontmatter = [
    "---",
    "type: gemini-note",
    `title: ${escapeYamlString(title)}`,
    `gemini_id: ${escapeYamlString(geminiId)}`,
    `source_url: ${escapeYamlString(sourceUrl)}`,
    `archive_note: ${escapeYamlString(`[[${archiveBasename}]]`)}`,
    `round_count: ${roundCount}`,
    `status: ${status}`,
    `synced_at: ${escapeYamlString(syncedAt)}`,
    "tags:",
    "  - gemini",
    "  - gemini-note",
    "---",
  ].join("\n");

  const metaCallout = [
    `# ${title}`,
    "",
    `> 📚 ${s.metaArchiveNote}：[[${archiveBasename}]]（${s.metaRoundCount(
      roundCount
    )}）`,
    sourceUrl
      ? `> 🔗 ${s.metaSourceUrl}：[${s.metaSourceLinkText}](${sourceUrl})`
      : "",
    `> 🕒 ${s.metaUpdatedAt}：${syncedAt}`,
    "",
  ]
    .filter((line) => line !== "")
    .join("\n");

  let body: string;
  if (hasSummary) {
    const cleaned = cleanSummaryBody(summaryMarkdown!);
    body = linkRoundReferences(cleaned, archiveBasename, roundCount);
  } else {
    body = [
      s.headingCoreSummary,
      "",
      s.skeletonSummaryHint(archiveBasename),
      "",
      s.headingKeyPoints,
      "",
      "- ",
      "",
      s.headingNextSteps,
      "",
      "- ",
    ].join("\n");
  }

  const manualSection = preservedNotesSection
    ? `\n\n${preservedNotesSection.trim()}\n`
    : `\n\n${s.headingManualNotes}\n\n`;

  return `${frontmatter}\n\n${metaCallout}\n\n${body}${manualSection}`;
}

export function extractManualNotesSection(existingContent: string): string {
  const match = existingContent.match(
    /(^## (?:我的摘录与批注|My Excerpts & Notes)[\s\S]*$)/m
  );
  return match ? match[1].trim() : "";
}

export function updateFrontmatterFields(
  content: string,
  updates: Record<string, string | number>
): string {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return content;

  const lines = match[1].split(/\r?\n/);
  const seen = new Set<string>();

  const nextLines = lines.map((line) => {
    const keyMatch = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!keyMatch) return line;
    const key = keyMatch[1];
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      seen.add(key);
      const val = updates[key];
      return `${key}: ${typeof val === "number" ? val : escapeYamlString(val)}`;
    }
    return line;
  });

  for (const [key, val] of Object.entries(updates)) {
    if (!seen.has(key)) {
      nextLines.push(
        `${key}: ${typeof val === "number" ? val : escapeYamlString(val)}`
      );
    }
  }

  return content.replace(match[0], `---\n${nextLines.join("\n")}\n---`);
}

/**
 * Insert a single-line daily note entry neatly under a specified heading or tag marker
 * (e.g. "Gemini资源导入", "## Gemini资源导入", or "#Gemini资源导入").
 * - If marker is empty, appends to the end of the note.
 * - If marker is found as a heading or tag line, inserts inside that section right before
 *   the next heading or horizontal rule (`---`), replacing a lone empty `- ` placeholder.
 * - If marker is not yet present in the note, creates a clean `## <marker>` section at the end.
 */
export function insertEntryIntoDailyNote(
  content: string,
  entryLine: string,
  marker: string
): string {
  const cleanEntry = entryLine.trim();
  const rawMarker = (marker || "").trim();
  const normalized = (content || "").replace(/\r\n/g, "\n");

  if (!rawMarker) {
    if (!normalized.trim()) return `${cleanEntry}\n`;
    return `${normalized.trimEnd()}\n\n${cleanEntry}\n`;
  }

  const headingSpecMatch = rawMarker.match(/^(#{1,6})\s+(.+)$/);
  const isTagMarker = !headingSpecMatch && /^#[^\s#]+$/.test(rawMarker);
  const plainMarker = (headingSpecMatch ? headingSpecMatch[2] : rawMarker).trim();
  const plainLower = plainMarker.toLowerCase();

  const lines = normalized.split("\n");

  // Skip YAML frontmatter if present
  let searchStart = 0;
  if (lines[0]?.trim() === "---") {
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === "---") {
        searchStart = i + 1;
        break;
      }
    }
  }

  let matchIdx = -1;
  let matchedHeadingLevel = 0;

  for (let i = searchStart; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const hMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (hMatch) {
      const hText = hMatch[2].trim().toLowerCase();
      if (hText === plainLower) {
        matchIdx = i;
        matchedHeadingLevel = hMatch[1].length;
        break;
      }
    }
    if (isTagMarker) {
      if (trimmed.toLowerCase() === plainLower || trimmed.includes(rawMarker)) {
        matchIdx = i;
        matchedHeadingLevel = 0;
        break;
      }
    } else if (!headingSpecMatch && trimmed.toLowerCase() === plainLower) {
      matchIdx = i;
      matchedHeadingLevel = 0;
      break;
    }
  }

  if (matchIdx === -1) {
    const sectionHeader = headingSpecMatch
      ? rawMarker
      : isTagMarker
      ? rawMarker
      : `## ${plainMarker}`;
    if (!normalized.trim()) {
      return `${sectionHeader}\n\n${cleanEntry}\n`;
    }
    return `${normalized.trimEnd()}\n\n${sectionHeader}\n\n${cleanEntry}\n`;
  }

  // Find the boundary of this section (next heading of same/higher level or horizontal rule)
  let sectionEnd = lines.length;
  for (let i = matchIdx + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      sectionEnd = i;
      break;
    }
    const nextH = trimmed.match(/^(#{1,6})\s+/);
    if (nextH) {
      if (matchedHeadingLevel === 0 || nextH[1].length <= matchedHeadingLevel) {
        sectionEnd = i;
        break;
      }
    }
  }

  // Check if the section only has an empty bullet placeholder like "-  "
  const nonEmptyIndices: number[] = [];
  for (let i = matchIdx + 1; i < sectionEnd; i++) {
    if (lines[i].trim() !== "") {
      nonEmptyIndices.push(i);
    }
  }

  if (
    nonEmptyIndices.length === 1 &&
    /^\s*[-*+]\s*$/.test(lines[nonEmptyIndices[0]])
  ) {
    const placeholderIdx = nonEmptyIndices[0];
    if (placeholderIdx === matchIdx + 1) {
      lines.splice(placeholderIdx, 1, "", cleanEntry);
    } else {
      lines[placeholderIdx] = cleanEntry;
    }
    return `${lines.join("\n").trimEnd()}\n`;
  }

  // Insert right after the last non-empty line inside the section,
  // or leave one blank line below the heading when inserting the first item.
  if (nonEmptyIndices.length > 0) {
    const insertPos = nonEmptyIndices[nonEmptyIndices.length - 1] + 1;
    lines.splice(insertPos, 0, cleanEntry);
  } else {
    if (matchIdx + 1 < sectionEnd && lines[matchIdx + 1].trim() === "") {
      const needsTrailingBlank =
        matchIdx + 2 === sectionEnd &&
        sectionEnd < lines.length &&
        /^(?:---+|\*\*\*+|___+)$/.test(lines[sectionEnd].trim());
      if (needsTrailingBlank) {
        lines.splice(matchIdx + 2, 0, cleanEntry, "");
      } else {
        lines.splice(matchIdx + 2, 0, cleanEntry);
      }
    } else {
      const needsTrailingBlank =
        matchIdx + 1 === sectionEnd &&
        sectionEnd < lines.length &&
        /^(?:---+|\*\*\*+|___+)$/.test(lines[sectionEnd].trim());
      if (needsTrailingBlank) {
        lines.splice(matchIdx + 1, 0, "", cleanEntry, "");
      } else {
        lines.splice(matchIdx + 1, 0, "", cleanEntry);
      }
    }
  }
  return `${lines.join("\n").trimEnd()}\n`;
}
