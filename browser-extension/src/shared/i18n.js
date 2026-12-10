(function (global) {
  function detectLocale() {
    try {
      const ext = globalThis.browser ?? globalThis.chrome;
      const uiLang = ext?.i18n?.getUILanguage?.() || "";
      if (uiLang) return /^zh/i.test(uiLang) ? "zh" : "en";
    } catch {
      // ignore
    }
    const nav = typeof navigator !== "undefined" ? navigator.language || "" : "";
    return /^zh/i.test(nav) ? "zh" : "en";
  }

  const STRINGS = {
    zh: {
      subtitle: "一键自动总结 + 双文档精准回链",
      scanning: "扫描中…",
      scanFailed: "扫描失败",
      retry: "请重试",
      vaultLabel: "目标 Obsidian 库",
      refreshBtn: "↻ 刷新",
      refreshTitle: "重新扫描本机已打开的 Obsidian 库",
      autoSelectOption: "自动选择当前打开的库",
      autoSelectWithCurrent: (vault, port) => `自动（当前：${vault} · :${port}）`,
      vaultOnlineOption: (vault, port) => `🟢 ${vault}（端口 ${port}）`,
      vaultOfflineOption: (vault, port) => `⚪ ${vault}（端口 ${port} · 未打开）`,
      vaultClosedOption: (name) => `⚪ ${name}（当前未打开）`,
      foundVaults: (n) => `已发现 ${n} 个库`,
      noVaultBadge: "未检测到 OB",
      hintNoVault: "请打开至少一个已启用「Gemini to Obsidian」插件的 Obsidian 库。",
      hintMultiVault: "已检测到多个同时打开的库，在此选择后页面右下角按钮也会直接写入所选库。",
      hintSingleVault: (vault, port) =>
        `当前在线：${vault}（127.0.0.1:${port}）。同时开多个库时可随时在此切换。`,
      notGeminiHtml:
        "请先打开 <strong>gemini.google.com</strong> 的某个聊天主题页面，再点击同步。",
      titleLabel: "主题标题（可修改为最终笔记名）",
      titlePlaceholder: "读取中…",
      roundsVisible: (n) => `当前已加载：${n} 轮`,
      noChatDetected: "未检测到对话",
      openChatHint: "请先打开含对话的页面",
      hasSummaryTag: "✅ 已有总结轮（同步时自动拉全历史）",
      willSummarizeTag: "点击下方按钮将自动总结并拉全历史",
      refreshPageTag: "请刷新 Gemini 页面",
      refreshAfterInstallTag: "更新扩展后需按 F5 刷新页面",
      btnOneClick: "✨ 一键总结并存入 Obsidian",
      btnSyncingRaw: "正在拉全历史并保存…",
      btnSyncingSummary: "自动总结并同步中（可关闭弹窗在页面看进度）…",
      btnRawOnly: "跳过总结，仅保存原始对话",
      settingsSummary: "⚙️ 自定义库端口与令牌（可选）",
      settingsDesc:
        "默认自动扫描 27125–27134 端口，无需手动配置。若你在某个 OB 库修改了非默认端口或启用了访问令牌，可在此登记：",
      customNamePh: "库名称（如 obsidian）",
      customPortPh: "端口(27125)",
      customTokenPh: "访问令牌（OB 插件未设可留空）",
      btnAddCustom: "＋ 添加 / 更新自定义库",
      customTokenSet: "已设令牌",
      deleteBtn: "删除",
      invalidCustomInput: "请填写有效的库名称和端口号（1024-65535）。",
      savedCustomVault: (name, port) => `已保存自定义库「${name}」（端口 ${port}）。`,
      switchVaultFailed: (msg) => `切换目标库失败：${msg}`,
      deleteVaultFailed: (msg) => `删除自定义库失败：${msg}`,
      saveVaultFailed: (msg) => `保存自定义库失败：${msg}`,
      resultSuccessHeader: (vault, rounds) =>
        `✅ 已存入「${vault}」（共 ${rounds} 轮）`,
      resultArchiveLine: (path) => `原始对话：${path}`,
      resultSummaryLine: (path) => `要点笔记：${path}`,
      // Content script & floating button
      fabLabel: "总结并存入 OB",
      fabTitle: "点击一键让 Gemini 自动总结，并同步全部回合 + 要点笔记到 Obsidian",
      fabDone: (vault) => `已存入 ${vault}`,
      stageConnecting: "检查 OB 连接…",
      stageSummarizing: "自动总结中…",
      stageLoading: "加载全部回合…",
      stageLoadingCount: (n) => `加载历史 (${n}轮)…`,
      stageSaving: "正在写入 OB…",
      toastCancelled: "已取消同步",
      toastSuccess: (vault, rounds, hasSummary) =>
        `✅ 已存入「${vault}」！共 ${rounds} 轮（${
          hasSummary ? "原始对话 + 要点笔记" : "原始对话"
        }）`,
      toastContextInvalidated: "扩展刚刚更新，请按 F5 刷新当前 Gemini 页面后再试。",
      errNoTurns: "当前页面没有可导入的对话内容。",
      errNoEditor: "未找到 Gemini 输入框，请确认页面已加载完成。",
      errSummaryTimeout: "等待 Gemini 生成总结超时（超过 120 秒），请稍后重试。",
      errBusy: "正在同步中，请稍候完成或点击按钮取消。",
      errNoVaultRunning:
        "未检测到运行中的 Obsidian 插件，请先打开 Obsidian 并启用「Gemini to Obsidian」。",
      errImportFailed: "导入失败",
      untitledChat: "未命名Gemini对话",
    },
    en: {
      subtitle: "One-click summary & linked Obsidian archive",
      scanning: "Scanning…",
      scanFailed: "Scan failed",
      retry: "Retry",
      vaultLabel: "Target Obsidian Vault",
      refreshBtn: "↻ Refresh",
      refreshTitle: "Rescan open Obsidian vaults on this machine",
      autoSelectOption: "Auto (active open vault)",
      autoSelectWithCurrent: (vault, port) => `Auto (current: ${vault} · :${port})`,
      vaultOnlineOption: (vault, port) => `🟢 ${vault} (port ${port})`,
      vaultOfflineOption: (vault, port) => `⚪ ${vault} (port ${port} · offline)`,
      vaultClosedOption: (name) => `⚪ ${name} (currently closed)`,
      foundVaults: (n) => `${n} vault${n > 1 ? "s" : ""} online`,
      noVaultBadge: "OB offline",
      hintNoVault:
        'Open at least one Obsidian vault with the "Gemini to Obsidian" plugin enabled.',
      hintMultiVault:
        "Multiple open vaults detected. Selecting one here also applies to the floating button on Gemini.",
      hintSingleVault: (vault, port) =>
        `Online: ${vault} (127.0.0.1:${port}). Open another vault anytime to switch here.`,
      notGeminiHtml:
        "Open a conversation on <strong>gemini.google.com</strong> first, then click to sync.",
      titleLabel: "Topic Title (used as note filename)",
      titlePlaceholder: "Loading…",
      roundsVisible: (n) => `Loaded: ${n} rounds`,
      noChatDetected: "No chat detected",
      openChatHint: "Open a conversation with messages first",
      hasSummaryTag: "✅ Summary detected (full history loads on sync)",
      willSummarizeTag: "Click below to auto-summarize & load full history",
      refreshPageTag: "Please refresh Gemini",
      refreshAfterInstallTag: "Press F5 on Gemini after updating the extension",
      btnOneClick: "✨ Summarize & Save to Obsidian",
      btnSyncingRaw: "Loading full history & saving…",
      btnSyncingSummary: "Summarizing & syncing (you can watch progress on page)…",
      btnRawOnly: "Skip summary, save raw archive only",
      settingsSummary: "⚙️ Custom Vault Ports & Tokens (Optional)",
      settingsDesc:
        "Ports 27125–27134 are auto-discovered. Only add an entry below if you configured a custom port or auth token:",
      customNamePh: "Vault name (e.g. Work)",
      customPortPh: "Port (27125)",
      customTokenPh: "Auth token (leave blank if unused)",
      btnAddCustom: "+ Add / Update Custom Vault",
      customTokenSet: "token set",
      deleteBtn: "Remove",
      invalidCustomInput: "Please enter a valid vault name and port (1024–65535).",
      savedCustomVault: (name, port) => `Saved custom vault "${name}" (port ${port}).`,
      switchVaultFailed: (msg) => `Failed to switch vault: ${msg}`,
      deleteVaultFailed: (msg) => `Failed to remove custom vault: ${msg}`,
      saveVaultFailed: (msg) => `Failed to save custom vault: ${msg}`,
      resultSuccessHeader: (vault, rounds) =>
        `✅ Saved to "${vault}" (${rounds} rounds)`,
      resultArchiveLine: (path) => `Archive: ${path}`,
      resultSummaryLine: (path) => `Summary: ${path}`,
      // Content script & floating button
      fabLabel: "Save to OB",
      fabTitle:
        "Auto-summarize this Gemini thread and save both full archive and summary note to Obsidian",
      fabDone: (vault) => `Saved to ${vault}`,
      stageConnecting: "Checking OB…",
      stageSummarizing: "Summarizing…",
      stageLoading: "Loading history…",
      stageLoadingCount: (n) => `Loading (${n} rounds)…`,
      stageSaving: "Saving to OB…",
      toastCancelled: "Sync cancelled",
      toastSuccess: (vault, rounds, hasSummary) =>
        `✅ Saved to "${vault}"! ${rounds} rounds (${
          hasSummary ? "Archive + Summary" : "Archive"
        })`,
      toastContextInvalidated:
        "Extension was just updated. Press F5 to refresh this Gemini tab and try again.",
      errNoTurns: "No conversation turns detected on this page.",
      errNoEditor: "Gemini input box not found. Make sure the page finished loading.",
      errSummaryTimeout: "Timed out waiting for Gemini summary (>120s). Please try again.",
      errBusy: "Sync already in progress. Click the button again to cancel.",
      errNoVaultRunning:
        'No running Obsidian plugin detected. Open Obsidian and enable "Gemini to Obsidian".',
      errImportFailed: "Import failed",
      untitledChat: "Untitled Gemini Chat",
    },
  };

  const locale = detectLocale();
  global.GTO_I18N = {
    locale,
    t: STRINGS[locale],
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
