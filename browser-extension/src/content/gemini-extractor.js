(function (global) {
  const ext = globalThis.browser ?? globalThis.chrome;
  const { SUMMARY_MARKER, DEFAULT_SUMMARY_PROMPT } = global.GTO_PROMPT;
  const { domToMarkdown } = global.GTO_DOM_TO_MD;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function simpleHash(str) {
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  function extractGeminiId(url, fallbackSeed) {
    try {
      const u = new URL(url);
      const m = u.pathname.match(/\/(?:app|gem\/[^/]+)\/([a-zA-Z0-9_-]{6,})/);
      if (m) return m[1];
    } catch {
      // ignore
    }
    return `local-${simpleHash(fallbackSeed || url || String(Date.now()))}`;
  }

  function cleanUserText(el) {
    if (!el) return "";
    const textRoot =
      el.querySelector(".query-text") ||
      el.querySelector("[data-test-id='user-query-text']") ||
      el.querySelector(".user-query-bubble-with-background") ||
      el;

    const lines = Array.from(textRoot.querySelectorAll(".query-text-line"));
    if (lines.length > 0) {
      return lines
        .map((line) => (line.innerText || line.textContent || "").trimEnd())
        .join("\n")
        .trim();
    }

    const clone = textRoot.cloneNode(true);
    clone
      .querySelectorAll("button, mat-icon, .cdk-visually-hidden, .sr-only")
      .forEach((n) => n.remove());
    return (clone.innerText || clone.textContent || "").trim();
  }

  function cleanAssistantMarkdown(el) {
    if (!el) return "";
    const contentRoot =
      el.querySelector("message-content .markdown") ||
      el.querySelector(".model-response-text .markdown") ||
      el.querySelector("message-content") ||
      el.querySelector(".response-container-content") ||
      el;

    const md = domToMarkdown(contentRoot);
    if (md) return md;

    const clone = contentRoot.cloneNode(true);
    clone
      .querySelectorAll(
        "button, mat-icon, model-thoughts, .thoughts-container, .response-footer, message-actions"
      )
      .forEach((n) => n.remove());
    return (clone.innerText || clone.textContent || "").trim();
  }

  function extractRawTurns() {
    const turns = [];

    const containers = Array.from(
      document.querySelectorAll(".conversation-container")
    ).filter(
      (c) => c.querySelector("user-query") || c.querySelector("model-response")
    );

    if (containers.length > 0) {
      for (const container of containers) {
        const userEl = container.querySelector("user-query");
        const modelEl = container.querySelector("model-response");
        const user = cleanUserText(userEl);
        const assistant = cleanAssistantMarkdown(modelEl);
        if (user || assistant) {
          turns.push({ user, assistant });
        }
      }
      if (turns.length > 0) return turns;
    }

    const nodes = Array.from(
      document.querySelectorAll("user-query, model-response")
    );
    if (nodes.length > 0) {
      let current = null;
      for (const node of nodes) {
        const tag = node.tagName.toUpperCase();
        if (tag === "USER-QUERY") {
          if (current) turns.push(current);
          current = { user: cleanUserText(node), assistant: "" };
        } else if (tag === "MODEL-RESPONSE") {
          const md = cleanAssistantMarkdown(node);
          if (!current) {
            current = { user: "", assistant: md };
          } else if (!current.assistant) {
            current.assistant = md;
          } else {
            current.assistant = `${current.assistant}\n\n${md}`;
          }
          turns.push(current);
          current = null;
        }
      }
      if (current && (current.user || current.assistant)) {
        turns.push(current);
      }
      if (turns.length > 0) return turns;
    }

    const queryNodes = Array.from(
      document.querySelectorAll("[data-test-id='user-query-text'], .query-text")
    );
    const respNodes = Array.from(document.querySelectorAll("message-content"));
    const maxLen = Math.max(queryNodes.length, respNodes.length);
    for (let i = 0; i < maxLen; i++) {
      const user = cleanUserText(queryNodes[i]);
      const assistant = cleanAssistantMarkdown(respNodes[i]);
      if (user || assistant) {
        turns.push({ user, assistant });
      }
    }
    return turns;
  }

  /**
   * Locate Gemini's chat history scroller so we can scroll to top
   * and trigger lazy-loading of earlier turns (Round 1, etc.).
   */
  function findChatScroller() {
    const directSelectors = [
      "infinite-scroller.chat-history",
      "[data-test-id='chat-history-container']",
      "infinite-scroller[class*='chat']",
      "infinite-scroller",
      ".chat-history-scroll-container",
    ];
    for (const sel of directSelectors) {
      const el = document.querySelector(sel);
      if (el && el.scrollHeight > el.clientHeight + 20) {
        return el;
      }
    }

    // Walk up from first conversation turn to find scrollable ancestor
    const anchor =
      document.querySelector(".conversation-container") ||
      document.querySelector("user-query") ||
      document.querySelector("model-response");

    let cur = anchor?.parentElement || null;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const style = window.getComputedStyle(cur);
      const overflowY = style.overflowY;
      if (
        (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
        cur.scrollHeight > cur.clientHeight + 20
      ) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function hasTopLoadingSpinner(scroller) {
    const scope = scroller || document;
    const spinners = scope.querySelectorAll(
      "mat-progress-spinner, .loading-history-spinner, [role='progressbar']"
    );
    for (const sp of spinners) {
      const rect = sp.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight * 0.6) {
        return true;
      }
    }
    return false;
  }

  /**
   * Scroll to the top of the Gemini conversation in a loop until no earlier turns load.
   * Ensures long conversations (10+ rounds) include Round 1 completely.
   */
  async function ensureAllTurnsLoaded(onProgress) {
    const scroller = findChatScroller();
    if (!scroller) return;

    const initialScrollTop = scroller.scrollTop;
    let stableCycles = 0;

    for (let attempt = 0; attempt < 25; attempt++) {
      const prevCount = document.querySelectorAll(
        ".conversation-container, user-query"
      ).length;
      const firstQueryEl = document.querySelector("user-query");
      const prevFirstText = (firstQueryEl?.textContent || "").slice(0, 80);

      // Scroll to very top & nudge scroll event so Angular infinite-scroller fires
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
      if (firstQueryEl) {
        try {
          firstQueryEl.scrollIntoView({ block: "start" });
        } catch {
          // ignore
        }
      }
      scroller.scrollTop = 0;

      await sleep(550);

      // If a top loading spinner is active, wait up to 2.5s for it to settle
      let spinWait = 0;
      while (hasTopLoadingSpinner(scroller) && spinWait < 2500) {
        await sleep(300);
        spinWait += 300;
      }

      const nextCount = document.querySelectorAll(
        ".conversation-container, user-query"
      ).length;
      const nextFirstText = (
        document.querySelector("user-query")?.textContent || ""
      ).slice(0, 80);

      if (onProgress) {
        const estRounds = document.querySelectorAll("user-query").length;
        onProgress(estRounds);
      }

      if (nextCount > prevCount || nextFirstText !== prevFirstText) {
        stableCycles = 0;
      } else {
        stableCycles++;
        if (stableCycles >= 2) {
          break;
        }
      }
    }

    // Scroll gently back to bottom so the user stays at the latest turn
    scroller.scrollTop = Math.max(initialScrollTop, scroller.scrollHeight);
    await sleep(150);
  }

  function extractTitle(turns) {
    const selectors = [
      "a.selected .conversation-title",
      ".conversation.selected .conversation-title",
      "[aria-current='page'] .conversation-title",
      "header .conversation-title",
      "[data-test-id='conversation-title']",
      "h1.conversation-title",
    ];

    for (const sel of selectors) {
      const el = document.querySelector(sel);
      const text = (el?.textContent || "").trim();
      if (text && !/^gemini$/i.test(text) && text !== "Google Gemini") {
        return text;
      }
    }

    const docTitle = (document.title || "")
      .replace(/\s*[-–—|]\s*(Google\s+)?Gemini$/i, "")
      .replace(/^(Google\s+)?Gemini\s*[-–—|]\s*/i, "")
      .trim();

    if (docTitle && !/^(Google\s+)?Gemini$/i.test(docTitle)) {
      return docTitle;
    }

    const firstUser = (turns[0]?.user || "").replace(/\s+/g, " ").trim();
    if (firstUser) {
      return firstUser.length > 36 ? `${firstUser.slice(0, 36)}…` : firstUser;
    }

    return "未命名Gemini对话";
  }

  function isSummaryTurn(turn) {
    if (!turn) return false;
    const u = turn.user || "";
    const a = turn.assistant || "";
    if (a.includes("OB_SUMMARY_START") || u.includes("OB_SUMMARY_START")) {
      return true;
    }
    if (
      u.includes("适合存入 Obsidian 的「要点笔记」") &&
      a.includes("核心摘要")
    ) {
      return true;
    }
    return false;
  }

  function extractConversation(customTitle) {
    const rawTurns = extractRawTurns();
    if (rawTurns.length === 0) {
      throw new Error(
        "未在当前页面检测到 Gemini 对话内容。请先打开一个有聊天记录的对话页面。"
      );
    }

    let hasSummary = false;
    let summaryMarkdown = "";
    let archiveTurns = rawTurns;

    const lastTurn = rawTurns[rawTurns.length - 1];
    if (rawTurns.length >= 2 && isSummaryTurn(lastTurn) && lastTurn.assistant) {
      hasSummary = true;
      summaryMarkdown = lastTurn.assistant;
      archiveTurns = rawTurns.slice(0, -1);
    }

    const title = (customTitle || "").trim() || extractTitle(archiveTurns);
    const sourceUrl = window.location.href;
    const geminiId = extractGeminiId(
      sourceUrl,
      `${title}:${archiveTurns[0]?.user || ""}`
    );

    const rounds = archiveTurns.map((t, idx) => ({
      index: idx + 1,
      user: t.user,
      assistant: t.assistant,
    }));

    return {
      geminiId,
      title,
      sourceUrl,
      exportedAt: new Date().toISOString(),
      rounds,
      hasSummary,
      summaryMarkdown: hasSummary ? summaryMarkdown : undefined,
    };
  }

  function findInputEditor() {
    const selectors = [
      "rich-textarea .ql-editor[contenteditable='true']",
      ".ql-editor[contenteditable='true']",
      "div[contenteditable='true'][role='textbox']",
      "textarea[aria-label]",
      "textarea",
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function findSendButton() {
    const selectors = [
      "button.send-button",
      "button[aria-label*='Send']",
      "button[aria-label*='发送']",
      "button[data-test-id='send-button']",
      ".send-button-container button",
    ];
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn && !btn.disabled && btn.getAttribute("aria-disabled") !== "true") {
        // Make sure it's not a Stop button
        const label = (btn.getAttribute("aria-label") || "").toLowerCase();
        if (label.includes("stop") || label.includes("停止")) continue;
        return btn;
      }
    }
    return null;
  }

  function isGeminiGenerating() {
    const stopSelectors = [
      "button[aria-label*='Stop']",
      "button[aria-label*='停止']",
      "button.stop",
      ".stop-icon",
      "mat-icon[fonticon='stop']",
      "mat-icon[data-mat-icon-name='stop']",
      "button[aria-label*='Cancel']",
    ];
    for (const sel of stopSelectors) {
      const el = document.querySelector(sel);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) return true;
      }
    }
    return false;
  }

  async function insertAndSendSummaryPrompt() {
    const editor = findInputEditor();
    if (!editor) {
      throw new Error("未找到 Gemini 输入框，请确认页面已加载完成。");
    }

    editor.focus();

    if (editor.tagName === "TEXTAREA") {
      editor.value = DEFAULT_SUMMARY_PROMPT;
      editor.dispatchEvent(new Event("input", { bubbles: true }));
      editor.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editor);
      selection.removeAllRanges();
      selection.addRange(range);

      let inserted = false;
      try {
        inserted = document.execCommand(
          "insertText",
          false,
          DEFAULT_SUMMARY_PROMPT
        );
      } catch {
        inserted = false;
      }

      if (!inserted || !(editor.textContent || "").includes(SUMMARY_MARKER)) {
        editor.innerHTML = "";
        for (const line of DEFAULT_SUMMARY_PROMPT.split("\n")) {
          const p = document.createElement("p");
          p.textContent = line || "\u200B";
          editor.appendChild(p);
        }
        editor.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            inputType: "insertText",
            data: DEFAULT_SUMMARY_PROMPT,
          })
        );
      }
    }

    // Wait briefly for Angular to enable the send button, then click it
    for (let i = 0; i < 10; i++) {
      await sleep(150);
      const sendBtn = findSendButton();
      if (sendBtn) {
        sendBtn.click();
        return true;
      }
    }

    // Fallback: dispatch Enter key
    editor.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        bubbles: true,
      })
    );
    return true;
  }

  /**
   * Wait until Gemini creates the summary response and finishes streaming it.
   */
  async function waitForSummaryCompletion(prevTurnCount, isAborted) {
    const startTime = Date.now();
    const timeoutMs = 120000;
    let lastText = "";
    let stableSince = 0;
    let seenSummaryTurn = false;

    while (Date.now() - startTime < timeoutMs) {
      if (isAborted && isAborted()) {
        throw new Error("已取消本次操作");
      }

      await sleep(450);
      const turns = extractRawTurns();
      const lastTurn = turns[turns.length - 1];

      if (turns.length > prevTurnCount && lastTurn && isSummaryTurn(lastTurn)) {
        seenSummaryTurn = true;
      }

      if (!seenSummaryTurn) {
        continue;
      }

      const currentAnswer = (lastTurn?.assistant || "").trim();
      const generating = isGeminiGenerating();

      if (currentAnswer.length > 20 && currentAnswer === lastText && !generating) {
        if (!stableSince) {
          stableSince = Date.now();
        } else if (Date.now() - stableSince >= 1500) {
          return true;
        }
      } else {
        lastText = currentAnswer;
        stableSince = 0;
      }
    }

    throw new Error("等待 Gemini 生成总结超时（超过 120 秒），请稍后重试。");
  }

  function sendRuntimeMessage(message) {
    return new Promise((resolve, reject) => {
      try {
        const res = ext.runtime.sendMessage(message, (response) => {
          const err = ext.runtime.lastError;
          if (err) reject(new Error(err.message));
          else resolve(response);
        });
        if (res && typeof res.then === "function") {
          res.then(resolve, reject);
        }
      } catch (e) {
        reject(e);
      }
    });
  }

  // ---- Unified One-Click Flow: Auto Summarize -> Load All Turns -> Push to OB ----
  let activeJobAbort = null;

  async function runOneClickFlow({
    skipSummary = false,
    customTitle = "",
    targetVaultKey = null,
    onStage = () => {},
  } = {}) {
    if (activeJobAbort) {
      throw new Error("正在同步中，请稍候完成或点击按钮取消。");
    }

    let aborted = false;
    activeJobAbort = () => {
      aborted = true;
    };

    try {
      // Pre-check that target Obsidian vault is reachable BEFORE asking Gemini to summarize!
      onStage("connecting", "检查 OB 连接…");
      const discovery = await sendRuntimeMessage({ type: "DISCOVER_VAULTS" });
      const onlineCount = discovery?.onlineCount || 0;
      if (onlineCount === 0) {
        throw new Error(
          "未检测到运行中的 Obsidian 插件，请先打开 Obsidian 并启用「Gemini to Obsidian」。"
        );
      }

      const initialTurns = extractRawTurns();
      if (initialTurns.length === 0) {
        throw new Error("当前页面没有可导入的对话内容。");
      }

      const lastTurn = initialTurns[initialTurns.length - 1];
      const alreadyHasSummary =
        initialTurns.length >= 2 && isSummaryTurn(lastTurn) && Boolean(lastTurn.assistant);

      if (!skipSummary && !alreadyHasSummary) {
        onStage("summarizing", "自动总结中…");
        await insertAndSendSummaryPrompt();
        await waitForSummaryCompletion(initialTurns.length, () => aborted);
      }

      if (aborted) throw new Error("已取消本次操作");

      onStage("loading", "加载全部回合…");
      await ensureAllTurnsLoaded((count) => {
        if (!aborted) {
          onStage("loading", `加载历史 (${count}轮)…`);
        }
      });

      if (aborted) throw new Error("已取消本次操作");

      onStage("saving", "正在写入 OB…");
      const payload = extractConversation(customTitle);
      const res = await sendRuntimeMessage({
        type: "SEND_TO_OBSIDIAN",
        payload,
        targetVaultKey,
      });

      if (!res || !res.ok) {
        throw new Error(res?.error || "写入 Obsidian 失败");
      }

      return { ...res, hasSummary: payload.hasSummary };
    } finally {
      activeJobAbort = null;
    }
  }

  // ---- Sleek Single Floating Pill Button ----
  let toastTimer = null;

  function showToast(text, isError = false) {
    let toast = document.getElementById("gto-page-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "gto-page-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.classList.toggle("gto-error", Boolean(isError));
    toast.classList.add("gto-visible");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("gto-visible");
    }, 4800);
  }

  const SPARKLE_ICON_SVG = `<svg class="gto-icon-svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.3L19 10.2l-5.1 1.9L12 17.5l-1.9-5.4L5 10.2l5.1-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/></svg>`;
  const SPINNER_ICON_SVG = `<svg class="gto-icon-svg gto-spin" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;
  const CHECK_ICON_SVG = `<svg class="gto-icon-svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

  let updateFloatingButtonVisual = null;

  function mountSingleFloatingButton() {
    if (document.getElementById("gto-fab")) return;
    if (!document.body) return;

    const btn = document.createElement("button");
    btn.id = "gto-fab";
    btn.type = "button";
    btn.title = "点击一键让 Gemini 自动总结，并同步全部回合 + 要点笔记到 Obsidian";

    const iconWrap = document.createElement("span");
    iconWrap.className = "gto-fab-icon";
    iconWrap.innerHTML = SPARKLE_ICON_SVG;

    const labelWrap = document.createElement("span");
    labelWrap.className = "gto-fab-label";
    labelWrap.textContent = "总结并存入 OB";

    btn.append(iconWrap, labelWrap);

    function setButtonVisual(state, text) {
      btn.classList.remove("gto-is-busy", "gto-is-done");
      if (state === "busy") {
        btn.classList.add("gto-is-busy");
        iconWrap.innerHTML = SPINNER_ICON_SVG;
        labelWrap.textContent = text || "处理中…";
      } else if (state === "done") {
        btn.classList.add("gto-is-done");
        iconWrap.innerHTML = CHECK_ICON_SVG;
        labelWrap.textContent = text || "已存入 OB";
      } else {
        iconWrap.innerHTML = SPARKLE_ICON_SVG;
        labelWrap.textContent = text || "总结并存入 OB";
      }
    }
    updateFloatingButtonVisual = setButtonVisual;

    btn.addEventListener("click", async () => {
      if (activeJobAbort) {
        activeJobAbort();
        setButtonVisual("idle");
        showToast("已取消同步", false);
        return;
      }

      try {
        const res = await runOneClickFlow({
          skipSummary: false,
          onStage: (_stage, text) => setButtonVisual("busy", text),
        });

        const vaultTag = res.vaultName ? `「${res.vaultName}」` : "Obsidian";
        const modeTag = res.hasSummary
          ? "原始对话 + 要点笔记"
          : "原始对话";
        setButtonVisual("done", `已存入 ${res.vaultName || "OB"}`);
        showToast(
          `✅ 已存入${vaultTag}！共 ${res.totalRounds} 轮（${modeTag}）`,
          false
        );

        setTimeout(() => {
          if (!activeJobAbort) setButtonVisual("idle");
        }, 3200);
      } catch (err) {
        setButtonVisual("idle");
        showToast(
          `❌ ${
            /Extension context invalidated/i.test(err?.message || "")
              ? "扩展刚刚更新，请按 F5 刷新当前 Gemini 页面后再试。"
              : err.message || "导入失败"
          }`,
          true
        );
      }
    });

    document.body.appendChild(btn);
  }

  // Listen to messages from extension popup
  ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    let replied = false;
    const safeSend = (payload) => {
      if (replied) return;
      replied = true;
      try {
        sendResponse(payload);
      } catch {
        // Ignore if popup was closed before response
      }
    };

    if (message.type === "GET_CONVERSATION_PREVIEW") {
      try {
        const data = extractConversation();
        safeSend({
          ok: true,
          title: data.title,
          geminiId: data.geminiId,
          sourceUrl: data.sourceUrl,
          roundCount: data.rounds.length,
          hasSummary: data.hasSummary,
        });
      } catch (err) {
        safeSend({ ok: false, error: err.message });
      }
      return false;
    }

    if (message.type === "RUN_ONE_CLICK_SYNC") {
      runOneClickFlow({
        skipSummary: Boolean(message.skipSummary),
        customTitle: message.customTitle || "",
        targetVaultKey: message.targetVaultKey || null,
        onStage: (_stage, text) => updateFloatingButtonVisual?.("busy", text),
      })
        .then((res) => {
          updateFloatingButtonVisual?.("done", `已存入 ${res.vaultName || "OB"}`);
          const vaultTag = res.vaultName ? `「${res.vaultName}」` : "Obsidian";
          showToast(`✅ 已存入${vaultTag}！共 ${res.totalRounds} 轮`, false);
          setTimeout(() => {
            if (!activeJobAbort) updateFloatingButtonVisual?.("idle");
          }, 3200);
          safeSend(res);
        })
        .catch((err) => {
          updateFloatingButtonVisual?.("idle");
          showToast(
          `❌ ${
            /Extension context invalidated/i.test(err?.message || "")
              ? "扩展刚刚更新，请按 F5 刷新当前 Gemini 页面后再试。"
              : err.message || "导入失败"
          }`,
          true
        );
          safeSend({ ok: false, error: err.message });
        });
      return true;
    }

    return false;
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountSingleFloatingButton);
  } else {
    mountSingleFloatingButton();
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
