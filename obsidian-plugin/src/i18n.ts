import { LanguageMode } from "./types";

export type ResolvedLocale = "zh" | "en";

export function resolveLocale(mode: LanguageMode = "auto"): ResolvedLocale {
  if (mode === "zh" || mode === "en") return mode;
  try {
    const stored =
      typeof window !== "undefined"
        ? window.localStorage?.getItem("language") || ""
        : "";
    if (stored) {
      return /^zh/i.test(stored) ? "zh" : "en";
    }
  } catch {
    // ignore storage access errors
  }

  try {
    const globalMoment = (
      globalThis as unknown as { moment?: { locale?: () => string } }
    ).moment;
    const mLocale = globalMoment?.locale?.() || "";
    if (mLocale) {
      return /^zh/i.test(mLocale) ? "zh" : "en";
    }
  } catch {
    // ignore moment errors
  }

  const navLang =
    typeof navigator !== "undefined" ? navigator.language || "" : "";
  return /^zh/i.test(navLang) ? "zh" : "en";
}

export interface PluginStrings {
  // Status & Notices
  statusRunningTooltip: (vault: string, port: number) => string;
  statusStoppedText: string;
  statusStoppedTooltip: string;
  noticeRunning: (port: number, vault: string) => string;
  noticeStopped: string;
  noticeRestarted: (port: number) => string;
  noticeStartFailed: (port: number, msg: string) => string;
  noticeImported: (totalRounds: number, summaryUpdated: boolean) => string;
  noticeIncremental: (
    addedRounds: number,
    totalRounds: number,
    summaryUpdated: boolean
  ) => string;
  noticeDailySkipped: string;
  noticeNoActiveFile: string;
  noticeSelectTextFirst: string;
  noticeExcerpted: (summaryName: string, anchor: string) => string;
  noticePromptCopied: (summaryName: string) => string;
  // Commands & Menu
  cmdExcerpt: string;
  cmdOpenSummary: string;
  cmdCopyAgentPrompt: string;
  cmdRestartServer: string;
  menuExcerpt: string;
  // Settings
  settingsTitle: string;
  bannerRunning: (port: number, vault: string) => string;
  bannerStopped: string;
  settingLangName: string;
  settingLangDesc: string;
  langAuto: string;
  langZh: string;
  langEn: string;
  settingServerEnableName: string;
  settingServerEnableDesc: string;
  settingPortName: string;
  settingPortDesc: string;
  btnRestartServer: string;
  settingTokenName: string;
  settingTokenDesc: string;
  settingTokenPlaceholder: string;
  sectionFolders: string;
  settingArchiveFolderName: string;
  settingArchiveFolderDesc: string;
  settingSummaryFolderName: string;
  settingSummaryFolderDesc: string;
  settingSkeletonName: string;
  settingSkeletonDesc: string;
  settingCollapseName: string;
  settingCollapseDesc: string;
  settingOpenAfterName: string;
  settingOpenAfterDesc: string;
  openSummary: string;
  openArchive: string;
  openNone: string;
  sectionDaily: string;
  settingDailyName: string;
  settingDailyDescWithPath: (path: string) => string;
  settingDailyDescPlain: string;
  settingDailyMarkerName: string;
  settingDailyMarkerDesc: string;
  settingDailyMarkerPlaceholder: string;
  dailyWarnBanner: string;
  dailyWarnNotice: string;
  // Markdown content labels
  untitledChat: string;
  archiveSuffix: string;
  archiveTitleSuffix: string;
  questionLabel: string;
  assistantLabel: string;
  emptyBlock: string;
  metaSummaryNote: string;
  metaArchiveNote: string;
  metaSourceUrl: string;
  metaSourceLinkText: string;
  metaLastSynced: (syncedAt: string, count: number) => string;
  metaRoundCount: (count: number) => string;
  metaUpdatedAt: string;
  statusExtracted: string;
  statusPending: string;
  headingCoreSummary: string;
  skeletonSummaryHint: (archiveName: string) => string;
  headingKeyPoints: string;
  headingNextSteps: string;
  headingManualNotes: string;
  excerptCalloutPrefix: string;
  excerptFallbackSource: string;
  dailyEntryLabel: string;
  // Server & import errors
  errEmptyPayload: string;
  errPortsInUse: (port: number) => string;
  errBodyTooLarge: string;
  errInvalidJson: string;
  errAuthFailed: string;
  errRouteNotFound: (method: string, urlPath: string) => string;
  agentPrompt: (
    archiveName: string,
    archivePath: string,
    summaryName: string,
    summaryPath: string
  ) => string;
}

const ZH_STRINGS: PluginStrings = {
  statusRunningTooltip: (vault, port) =>
    `Gemini to Obsidian 运行中（库：${vault}，端口 ${port}）`,
  statusStoppedText: "Gemini: 已停止",
  statusStoppedTooltip: "Gemini to Obsidian 接收服务未启动",
  noticeRunning: (port, vault) =>
    `Gemini 接收服务运行中：http://127.0.0.1:${port}（库：${vault}）`,
  noticeStopped: "Gemini 接收服务未启动，可在插件设置中开启。",
  noticeRestarted: (port) => `已重启 Gemini 接收服务：127.0.0.1:${port}`,
  noticeStartFailed: (port, msg) =>
    `Gemini 接收服务启动失败（端口 ${port}）：${msg}`,
  noticeImported: (total, summaryUpdated) =>
    `✅ 已导入 Gemini 对话（共 ${total} 轮）${
      summaryUpdated ? "，已生成/更新要点笔记" : ""
    }`,
  noticeIncremental: (added, total, summaryUpdated) =>
    `✅ 增量更新完成（新增 ${added} 轮，共 ${total} 轮）${
      summaryUpdated ? "，已生成/更新要点笔记" : ""
    }`,
  noticeDailySkipped:
    "⚠️ 未检测到已启用的 Obsidian「日记」插件，已跳过追加到日记（请在「设置 → 核心插件」中启用「日记」）。",
  noticeNoActiveFile: "当前没有打开的笔记文件。",
  noticeSelectTextFirst: "请先选中要摘录的文本。",
  noticeExcerpted: (summaryName, anchor) =>
    `已摘录到《${summaryName}》（附带 ${anchor} 回链）`,
  noticePromptCopied: (summaryName) =>
    `已复制整理指令！可直接粘贴给 OB 智能体加工《${summaryName}》`,
  cmdExcerpt: "摘录选中内容到要点笔记（自动附带 Round 回链）",
  cmdOpenSummary: "打开或生成当前对话的要点笔记",
  cmdCopyAgentPrompt: "复制整理提示词（交给 OB 智能体提炼当前对话）",
  cmdRestartServer: "重启 Gemini 本机接收服务",
  menuExcerpt: "摘录到 Gemini 要点笔记（带 Round 回链）",
  settingsTitle: "Gemini to Obsidian 设置",
  bannerRunning: (port, vault) =>
    `● 本机接收服务运行中：http://127.0.0.1:${port}（库：${vault}）`,
  bannerStopped: "○ 本机接收服务未启动",
  settingLangName: "界面语言 / Language",
  settingLangDesc: "默认自动跟随 Obsidian 界面语言，也可手动固定为中文或英文。",
  langAuto: "自动跟随 Obsidian",
  langZh: "简体中文",
  langEn: "English",
  settingServerEnableName: "启用本机接收服务",
  settingServerEnableDesc:
    "仅监听本机 127.0.0.1，用于接收浏览器扩展推送的 Gemini 对话。",
  settingPortName: "起始监听端口",
  settingPortDesc:
    "默认 27125。若同时打开多个 Obsidian 库，后打开的库会自动顺延监听 27126、27127…，浏览器扩展会自动识别所有已打开的库。",
  btnRestartServer: "重启服务",
  settingTokenName: "访问令牌（可选）",
  settingTokenDesc: "留空则不校验；若填写，请在浏览器扩展设置中填入相同令牌。",
  settingTokenPlaceholder: "留空表示不启用",
  sectionFolders: "文档归档路径",
  settingArchiveFolderName: "原始对话存放目录",
  settingArchiveFolderDesc: "保留 Gemini 完整多轮问答记录的目录，便于精确倒查。",
  settingSummaryFolderName: "要点笔记存放目录",
  settingSummaryFolderDesc:
    "存放提炼后的要点笔记（自动附带 [[原始对话#Round X]] 精确回链）。",
  settingSkeletonName: "无总结时自动生成空白要点框架",
  settingSkeletonDesc:
    "若跳过总结直接导入，仍创建一个已关联原始对话的要点笔记框架，方便交给 OB 智能体后续加工。",
  settingCollapseName: "折叠原始对话中的 Gemini 回答",
  settingCollapseDesc:
    "开启后每轮回答用折叠 Callout 包裹；关闭则直接以正文展示（更适合智能体直接阅读和划词摘录）。",
  settingOpenAfterName: "导入完成后自动打开",
  settingOpenAfterDesc: "控制收到浏览器推送后，Obsidian 自动跳转到哪份文档。",
  openSummary: "打开要点笔记（推荐）",
  openArchive: "打开原始对话",
  openNone: "不自动跳转",
  sectionDaily: "日记联动（可选）",
  settingDailyName: "导入后自动追加到当天日记",
  settingDailyDescWithPath: (path) =>
    `自动读取 Obsidian 自带「日记」（或 Periodic Notes）配置，在当天日记末尾追加单行直链。当前识别的今日日记：${path}`,
  settingDailyDescPlain:
    "自动读取 Obsidian 自带「日记」（或 Periodic Notes）配置，在当天日记末尾追加单行直链。",
  settingDailyMarkerName: "日记插入位置标题 / 标记（可选）",
  settingDailyMarkerDesc:
    "默认为「Gemini会话智能提取」；插件会定位到该标题下方空一行后插入带 Gemini 图标的直链（无重复前缀，若当天日记尚无此小节则自动创建）。留空则直接追加到日记末尾。",
  settingDailyMarkerPlaceholder: "Gemini会话智能提取",
  dailyWarnBanner:
    "⚠️ 当前库尚未启用 Obsidian「日记」或「Periodic Notes」插件。请先在「设置 → 核心插件」中开启「日记」并设置存放目录，否则导入时会自动跳过写入日记（不会在根目录乱建文件）。",
  dailyWarnNotice:
    "⚠️ 当前库未启用 Obsidian「日记」插件，请先在「设置 → 核心插件 → 日记」中开启后再使用此功能。",
  untitledChat: "未命名Gemini对话",
  archiveSuffix: "-原始对话",
  archiveTitleSuffix: "（原始对话）",
  questionLabel: "提问",
  assistantLabel: "Gemini 回答",
  emptyBlock: "> （空）",
  metaSummaryNote: "要点笔记",
  metaArchiveNote: "原始对话",
  metaSourceUrl: "Gemini 原对话",
  metaSourceLinkText: "打开原对话",
  metaLastSynced: (syncedAt, count) => `最近同步：${syncedAt} · 共 ${count} 轮`,
  metaRoundCount: (count) => `共 ${count} 轮`,
  metaUpdatedAt: "更新时间",
  statusExtracted: "已提取",
  statusPending: "待整理",
  headingCoreSummary: "## 核心摘要",
  skeletonSummaryHint: (archiveName) =>
    `> 暂未在 Gemini 中生成总结。你可以直接用 OB 内的智能体基于 [[${archiveName}]] 生成要点，或在原始对话中划词右键「摘录到要点笔记」。`,
  headingKeyPoints: "## 关键要点",
  headingNextSteps: "## 待办与延伸思考",
  headingManualNotes: "## 我的摘录与批注",
  excerptCalloutPrefix: "摘录自",
  excerptFallbackSource: "原稿",
  dailyEntryLabel: "Gemini会话智能提取",
  errEmptyPayload: "对话内容为空，未检测到有效回合。",
  errPortsInUse: (port) => `端口 ${port} 及后续端口均被占用`,
  errBodyTooLarge: "请求体过大（超过 25MB）。",
  errInvalidJson: "无效的 JSON 请求体。",
  errAuthFailed:
    "鉴权失败：请检查浏览器扩展与 OB 插件中设置的访问令牌是否一致。",
  errRouteNotFound: (method, urlPath) => `未找到接口: ${method} ${urlPath}`,
  agentPrompt: (archiveName, archivePath, summaryName, summaryPath) =>
    [
      `请阅读原始对话文档 [[${archiveName}]]（路径：${archivePath}），帮我提炼整理并更新到要点笔记 [[${summaryName}]]（路径：${summaryPath}）。`,
      "要求：",
      "1. 提炼「核心摘要」「关键要点」「关键代码/实操步骤」「待办与延伸思考」。",
      `2. 每条关键要点末尾必须附带指向原始对话对应回合的精确双链，格式如 [[${archiveName}#Round 3|Round 3]]，方便后续倒查原话。`,
      "3. 保留要点笔记中已有的「## 我的摘录与批注」章节内容，不要删除。",
    ].join("\n"),
};

const EN_STRINGS: PluginStrings = {
  statusRunningTooltip: (vault, port) =>
    `Gemini to Obsidian running (Vault: ${vault}, Port ${port})`,
  statusStoppedText: "Gemini: Stopped",
  statusStoppedTooltip: "Gemini to Obsidian local receiver is stopped",
  noticeRunning: (port, vault) =>
    `Gemini receiver running on http://127.0.0.1:${port} (Vault: ${vault})`,
  noticeStopped:
    "Gemini receiver is stopped. Enable it in plugin settings.",
  noticeRestarted: (port) =>
    `Gemini receiver restarted on 127.0.0.1:${port}`,
  noticeStartFailed: (port, msg) =>
    `Failed to start Gemini receiver (port ${port}): ${msg}`,
  noticeImported: (total, summaryUpdated) =>
    `✅ Imported Gemini chat (${total} rounds)${
      summaryUpdated ? " + summary note updated" : ""
    }`,
  noticeIncremental: (added, total, summaryUpdated) =>
    `✅ Incrementally updated (+${added} rounds, ${total} total)${
      summaryUpdated ? " + summary note updated" : ""
    }`,
  noticeDailySkipped:
    "⚠️ Obsidian Daily Notes plugin is not enabled; skipped appending to daily note (enable Daily Notes under Core plugins).",
  noticeNoActiveFile: "No active note file.",
  noticeSelectTextFirst: "Please select text to excerpt first.",
  noticeExcerpted: (summaryName, anchor) =>
    `Excerpted to "${summaryName}" (linked to ${anchor})`,
  noticePromptCopied: (summaryName) =>
    `Prompt copied! Paste it into your Obsidian AI agent to process "${summaryName}".`,
  cmdExcerpt: "Excerpt selection to summary note (with Round backlink)",
  cmdOpenSummary: "Open or create summary note for current conversation",
  cmdCopyAgentPrompt: "Copy organize prompt for Obsidian AI agent",
  cmdRestartServer: "Restart Gemini local receiver server",
  menuExcerpt: "Excerpt to Gemini summary note (with Round backlink)",
  settingsTitle: "Gemini to Obsidian Settings",
  bannerRunning: (port, vault) =>
    `● Local receiver running: http://127.0.0.1:${port} (Vault: ${vault})`,
  bannerStopped: "○ Local receiver is stopped",
  settingLangName: "Language / 界面语言",
  settingLangDesc:
    "Follows Obsidian's interface language by default, or override manually.",
  langAuto: "Auto (Follow Obsidian)",
  langZh: "简体中文",
  langEn: "English",
  settingServerEnableName: "Enable local receiver server",
  settingServerEnableDesc:
    "Listens strictly on 127.0.0.1 to receive Gemini chats pushed from the browser extension.",
  settingPortName: "Starting port",
  settingPortDesc:
    "Default 27125. When multiple vaults are open simultaneously, extra vaults automatically bind 27126, 27127…, and the extension discovers all of them.",
  btnRestartServer: "Restart",
  settingTokenName: "Auth token (optional)",
  settingTokenDesc:
    "Leave empty to disable auth. If set, configure the same token in the browser extension.",
  settingTokenPlaceholder: "Optional",
  sectionFolders: "Archive & Notes Folders",
  settingArchiveFolderName: "Archive folder",
  settingArchiveFolderDesc:
    "Folder for full raw multi-turn Gemini conversation logs.",
  settingSummaryFolderName: "Summary notes folder",
  settingSummaryFolderDesc:
    "Folder for extracted key-takeaway notes with clickable [[Archive#Round N]] backlinks.",
  settingSkeletonName: "Create skeleton summary note when skipping summary",
  settingSkeletonDesc:
    "Even when importing raw turns without auto-summary, create a pre-linked skeleton note ready for manual curation or your Obsidian AI agent.",
  settingCollapseName: "Collapse Gemini answers in archive notes",
  settingCollapseDesc:
    "When enabled, wraps each assistant answer in a collapsible callout. Disable to show full markdown inline for easier reading and excerpting.",
  settingOpenAfterName: "Open after import",
  settingOpenAfterDesc:
    "Choose which note Obsidian opens automatically after receiving a conversation.",
  openSummary: "Open summary note (Recommended)",
  openArchive: "Open archive note",
  openNone: "Do not auto-open",
  sectionDaily: "Daily Note Integration (Optional)",
  settingDailyName: "Auto-append link to today's daily note",
  settingDailyDescWithPath: (path) =>
    `Automatically reads Obsidian's Daily Notes (or Periodic Notes) config and appends a single-line link. Detected today's note: ${path}`,
  settingDailyDescPlain:
    "Automatically reads Obsidian's Daily Notes (or Periodic Notes) config and appends a single-line link.",
  settingDailyMarkerName: "Daily note section heading / marker (optional)",
  settingDailyMarkerDesc:
    'Defaults to "Gemini Smart Extract". Inserts clean Gemini-badged links under that heading with a blank line after the title (auto-created if missing). Leave blank to append directly at the end of the daily note.',
  settingDailyMarkerPlaceholder: "Gemini Smart Extract",
  dailyWarnBanner:
    "⚠️ Neither Obsidian's built-in Daily Notes nor Periodic Notes is enabled in this vault. Enable Daily Notes under Settings → Core plugins first, otherwise daily-note appending will be safely skipped.",
  dailyWarnNotice:
    "⚠️ Daily Notes plugin is not enabled in this vault. Enable it under Settings → Core plugins first.",
  untitledChat: "Untitled Gemini Chat",
  archiveSuffix: "-Archive",
  archiveTitleSuffix: " (Archive)",
  questionLabel: "Question",
  assistantLabel: "Gemini Answer",
  emptyBlock: "> (empty)",
  metaSummaryNote: "Summary Note",
  metaArchiveNote: "Archive",
  metaSourceUrl: "Gemini Thread",
  metaSourceLinkText: "Open original chat",
  metaLastSynced: (syncedAt, count) =>
    `Last synced: ${syncedAt} · ${count} rounds`,
  metaRoundCount: (count) => `${count} rounds`,
  metaUpdatedAt: "Updated",
  statusExtracted: "extracted",
  statusPending: "pending",
  headingCoreSummary: "## Core Summary",
  skeletonSummaryHint: (archiveName) =>
    `> No summary was generated in Gemini yet. You can ask your Obsidian AI agent to summarize [[${archiveName}]], or right-click selected passages in the archive to excerpt them here.`,
  headingKeyPoints: "## Key Takeaways",
  headingNextSteps: "## Next Steps & Open Questions",
  headingManualNotes: "## My Excerpts & Notes",
  excerptCalloutPrefix: "Excerpt from",
  excerptFallbackSource: "Archive",
  dailyEntryLabel: "Gemini Smart Extract",
  errEmptyPayload: "Empty conversation payload: no valid rounds detected.",
  errPortsInUse: (port) => `Port ${port} and fallback ports are all in use`,
  errBodyTooLarge: "Request body too large (exceeds 25MB).",
  errInvalidJson: "Invalid JSON request body.",
  errAuthFailed:
    "Authentication failed: ensure the auth token matches between the browser extension and Obsidian plugin.",
  errRouteNotFound: (method, urlPath) =>
    `Endpoint not found: ${method} ${urlPath}`,
  agentPrompt: (archiveName, archivePath, summaryName, summaryPath) =>
    [
      `Please read the raw conversation archive [[${archiveName}]] (path: ${archivePath}), extract key takeaways, and update the summary note [[${summaryName}]] (path: ${summaryPath}).`,
      "Requirements:",
      "1. Structure into Core Summary, Key Takeaways, Key Code / Actionable Steps, and Next Steps.",
      `2. Append exact wikilink citations pointing back to the corresponding round after each key point, e.g. [[${archiveName}#Round 3|Round 3]].`,
      "3. Preserve any existing content under the manual excerpts/notes section.",
    ].join("\n"),
};

export function getStrings(mode: LanguageMode = "auto"): PluginStrings {
  return resolveLocale(mode) === "zh" ? ZH_STRINGS : EN_STRINGS;
}
