(function (global) {
  const isFirefoxApi = typeof globalThis.browser !== "undefined";
  const ext = isFirefoxApi ? globalThis.browser : globalThis.chrome;
  const { SUMMARY_MARKER, getSummaryPromptForTurns } = global.GTO_PROMPT;
  const { domToMarkdown } = global.GTO_DOM_TO_MD;
  const { t } = global.GTO_I18N;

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

  const TURN_QUERY_SELECTOR =
    "section[data-test-id='user-query'], user-query";
  const TURN_ANY_SELECTOR =
    "section[data-test-id='user-query'], section[data-test-id='model-response'], user-query, model-response";

  function isElementHidden(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return true;
      if (
        (style.position === "absolute" || style.position === "fixed") &&
        parseFloat(style.width) <= 2 &&
        parseFloat(style.height) <= 2 &&
        style.overflow === "hidden"
      ) {
        return true;
      }
      if (style.clip === "rect(0px, 0px, 0px, 0px)" || style.clipPath === "inset(50%)") {
        return true;
      }
    } catch {
      // ignore
    }
    return false;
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

    // Collect hidden nodes in live DOM before cloning (getComputedStyle requires live DOM)
    const hiddenSet = new Set();
    const liveEls = Array.from(textRoot.querySelectorAll("*"));
    liveEls.forEach((node, idx) => {
      if (isElementHidden(node)) hiddenSet.add(idx);
    });

    const clone = textRoot.cloneNode(true);
    const cloneEls = Array.from(clone.querySelectorAll("*"));
    cloneEls.forEach((node, idx) => {
      if (hiddenSet.has(idx)) node.remove();
    });
    clone
      .querySelectorAll(
        "button, mat-icon, [aria-hidden='true'], .cdk-visually-hidden, .sr-only"
      )
      .forEach((n) => n.remove());

    return (clone.innerText || clone.textContent || "")
      .replace(/^(?:你说|You said)\s*\n+/i, "")
      .trim();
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
    if (md) {
      return md.replace(/^(?:Gemini\s*说|Gemini said)\s*\n+/i, "").trim();
    }

    const clone = contentRoot.cloneNode(true);
    clone
      .querySelectorAll(
        "button, mat-icon, [aria-hidden='true'], model-thoughts, .thoughts-container, .response-footer, message-actions"
      )
      .forEach((n) => n.remove());
    return (clone.innerText || clone.textContent || "").trim();
  }

  function extractRawTurns() {
    const turns = [];

    // Strategy 1: New React Gemini (section[data-test-id="user-query" / "model-response"])
    const reactNodes = Array.from(
      document.querySelectorAll(
        "section[data-test-id='user-query'], section[data-test-id='model-response']"
      )
    );
    if (reactNodes.length > 0) {
      let current = null;
      for (const node of reactNodes) {
        const tid = node.getAttribute("data-test-id");
        if (tid === "user-query") {
          if (current && (current.user || current.assistant)) turns.push(current);
          current = { user: cleanUserText(node), assistant: "" };
        } else if (tid === "model-response") {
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

    // Strategy 2: Legacy Angular Gemini (.conversation-container)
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

    // Strategy 3: Legacy Angular user-query / model-response elements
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
      "[data-chat-scrollport]",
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
      document.querySelector(TURN_ANY_SELECTOR) ||
      document.querySelector(".conversation-container");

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
        `.conversation-container, ${TURN_QUERY_SELECTOR}`
      ).length;
      const firstQueryEl = document.querySelector(TURN_QUERY_SELECTOR);
      const prevFirstText = (firstQueryEl?.textContent || "").slice(0, 80);

      // Scroll to very top & nudge scroll event so lazy-scroller fires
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
        `.conversation-container, ${TURN_QUERY_SELECTOR}`
      ).length;
      const nextFirstText = (
        document.querySelector(TURN_QUERY_SELECTOR)?.textContent || ""
      ).slice(0, 80);

      if (onProgress) {
        const estRounds = document.querySelectorAll(TURN_QUERY_SELECTOR).length;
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

  function extractTitle(turns, geminiId) {
    // Priority 1: document.title (always accurate in redesigned React Gemini, e.g. "Topic - Google Gemini")
    const docTitle = (document.title || "")
      .replace(/\s*[-–—|]\s*(Google\s+)?Gemini$/i, "")
      .replace(/^(Google\s+)?Gemini\s*[-–—|]\s*/i, "")
      .trim();

    if (docTitle && !/^(Google\s+)?Gemini$/i.test(docTitle)) {
      return docTitle;
    }

    // Priority 2: Sidebar link matching the exact active conversation ID
    if (geminiId && !geminiId.startsWith("local-")) {
      const activeLink = document.querySelector(`a[href*="${geminiId}"]`);
      if (activeLink) {
        const titleNode =
          activeLink.querySelector("[data-test-id='conversation-title'], .conversation-title") ||
          activeLink;
        const text = (titleNode.textContent || "").trim();
        if (text && !/^(Google\s+)?Gemini$/i.test(text)) {
          return text;
        }
      }
    }

    // Priority 3: Explicitly selected/active conversation title elements (never match unselected sidebar items)
    const selectors = [
      "a.selected .conversation-title",
      ".conversation.selected .conversation-title",
      "[aria-current='page'] [data-test-id='conversation-title']",
      "[aria-current='page'] .conversation-title",
      "header .conversation-title",
      "h1.conversation-title",
    ];

    for (const sel of selectors) {
      const el = document.querySelector(sel);
      const text = (el?.textContent || "").trim();
      if (text && !/^(Google\s+)?Gemini$/i.test(text)) {
        return text;
      }
    }

    const firstUser = (turns[0]?.user || "").replace(/\s+/g, " ").trim();
    if (firstUser) {
      return firstUser.length > 36 ? `${firstUser.slice(0, 36)}…` : firstUser;
    }

    return t.untitledChat;
  }

  function isSummaryTurn(turn) {
    if (!turn) return false;
    const u = turn.user || "";
    const a = turn.assistant || "";
    if (a.includes("OB_SUMMARY_START") || u.includes("OB_SUMMARY_START")) {
      return true;
    }
    if (
      (u.includes("适合存入 Obsidian 的「要点笔记」") && a.includes("核心摘要")) ||
      (u.includes("Obsidian Summary Note") && a.includes("Core Summary"))
    ) {
      return true;
    }
    return false;
  }

  function extractConversation(customTitle) {
    const rawTurns = extractRawTurns();
    if (rawTurns.length === 0) {
      throw new Error(t.errNoTurns);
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

    const sourceUrl = window.location.href;
    const provisionalId = extractGeminiId(
      sourceUrl,
      archiveTurns[0]?.user || ""
    );
    const title =
      (customTitle || "").trim() || extractTitle(archiveTurns, provisionalId);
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
      "[data-test-id='prompt-input'][contenteditable='true']",
      "[data-lexical-editor='true'][contenteditable='true']",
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
      "button[data-test-id*='send']",
      "button[aria-label*='发送']",
      "button[aria-label*='Send']",
      "button[aria-label*='Submit']",
      "button[aria-label*='提交']",
      "button.send-button",
      ".send-button-container button",
    ];
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn && !btn.disabled && btn.getAttribute("aria-disabled") !== "true") {
        const label = (btn.getAttribute("aria-label") || "").toLowerCase();
        if (
          label.includes("stop") ||
          label.includes("停止") ||
          label.includes("语音") ||
          label.includes("mic") ||
          label.includes("voice")
        ) {
          continue;
        }
        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) return btn;
      }
    }
    return null;
  }

  function isGeminiGenerating() {
    const stopSelectors = [
      "button[aria-label*='Stop']",
      "button[aria-label*='停止']",
      "button[data-test-id*='stop']",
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
    const busyEl = document.querySelector(
      "section[data-test-id='model-response'][aria-busy='true']"
    );
    if (busyEl) return true;
    return false;
  }

  async function insertAndSendSummaryPrompt(promptText) {
    const editor = findInputEditor();
    if (!editor) {
      throw new Error(t.errNoEditor);
    }

    editor.focus();
    const isLexical = editor.getAttribute("data-lexical-editor") === "true";

    if (editor.tagName === "TEXTAREA") {
      editor.value = promptText;
      editor.dispatchEvent(new Event("input", { bubbles: true }));
      editor.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      // Select existing text if any
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editor);
      selection.removeAllRanges();
      selection.addRange(range);

      // Method 1 (best for Lexical): synthetic ClipboardEvent('paste') with DataTransfer
      if (isLexical) {
        try {
          const dt = new DataTransfer();
          dt.setData("text/plain", promptText);
          const pasteEvt = new ClipboardEvent("paste", {
            clipboardData: dt,
            bubbles: true,
            cancelable: true,
          });
          editor.dispatchEvent(pasteEvt);
          await sleep(120);
        } catch {
          // fall through to execCommand
        }
      }

      // Method 2: execCommand('insertText') (works on both Quill and Lexical in Chrome & Firefox)
      if (!(editor.textContent || "").includes(SUMMARY_MARKER)) {
        editor.focus();
        try {
          document.execCommand("insertText", false, promptText);
          await sleep(120);
        } catch {
          // ignore
        }
      }

      // Method 3 (legacy non-Lexical fallback): manual DOM paragraphs + InputEvent
      if (!isLexical && !(editor.textContent || "").includes(SUMMARY_MARKER)) {
        editor.innerHTML = "";
        for (const line of promptText.split("\n")) {
          const p = document.createElement("p");
          p.textContent = line || "\u200B";
          editor.appendChild(p);
        }
        editor.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            inputType: "insertText",
            data: promptText,
          })
        );
      }
    }

    // Wait briefly for React/Angular to enable the Send button, then click it
    for (let i = 0; i < 12; i++) {
      await sleep(150);
      const sendBtn = findSendButton();
      if (sendBtn) {
        sendBtn.click();
        return true;
      }
    }

    // Fallback: dispatch Enter key directly to the focused editor
    editor.focus();
    editor.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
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
        throw new Error(t.toastCancelled);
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

    throw new Error(t.errSummaryTimeout);
  }

  async function sendRuntimeMessage(message) {
    if (isFirefoxApi) {
      return ext.runtime.sendMessage(message);
    }
    return new Promise((resolve, reject) => {
      try {
        ext.runtime.sendMessage(message, (response) => {
          const err = ext.runtime.lastError;
          if (err) reject(new Error(err.message));
          else resolve(response);
        });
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
      throw new Error(t.errBusy);
    }

    let aborted = false;
    activeJobAbort = () => {
      aborted = true;
    };

    try {
      // Pre-check that target Obsidian vault is reachable BEFORE asking Gemini to summarize!
      onStage("connecting", t.stageConnecting);
      const discovery = await sendRuntimeMessage({ type: "DISCOVER_VAULTS" });
      const onlineCount = discovery?.onlineCount || 0;
      if (onlineCount === 0) {
        throw new Error(t.errNoVaultRunning);
      }

      const initialTurns = extractRawTurns();
      if (initialTurns.length === 0) {
        throw new Error(t.errNoTurns);
      }

      const lastTurn = initialTurns[initialTurns.length - 1];
      const alreadyHasSummary =
        initialTurns.length >= 2 && isSummaryTurn(lastTurn) && Boolean(lastTurn.assistant);

      if (!skipSummary && !alreadyHasSummary) {
        onStage("summarizing", t.stageSummarizing);
        const promptText = getSummaryPromptForTurns(initialTurns);
        await insertAndSendSummaryPrompt(promptText);
        await waitForSummaryCompletion(initialTurns.length, () => aborted);
      }

      if (aborted) throw new Error(t.toastCancelled);

      onStage("loading", t.stageLoading);
      await ensureAllTurnsLoaded((count) => {
        if (!aborted) {
          onStage("loading", t.stageLoadingCount(count));
        }
      });

      if (aborted) throw new Error(t.toastCancelled);

      onStage("saving", t.stageSaving);
      const payload = extractConversation(customTitle);
      const res = await sendRuntimeMessage({
        type: "SEND_TO_OBSIDIAN",
        payload,
        targetVaultKey,
      });

      if (!res || !res.ok) {
        throw new Error(res?.error || t.errImportFailed);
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
    btn.title = t.fabTitle;

    const iconWrap = document.createElement("span");
    iconWrap.className = "gto-fab-icon";
    iconWrap.innerHTML = SPARKLE_ICON_SVG;

    const labelWrap = document.createElement("span");
    labelWrap.className = "gto-fab-label";
    labelWrap.textContent = t.fabLabel;

    btn.append(iconWrap, labelWrap);

    function setButtonVisual(state, text) {
      btn.classList.remove("gto-is-busy", "gto-is-done");
      if (state === "busy") {
        btn.classList.add("gto-is-busy");
        iconWrap.innerHTML = SPINNER_ICON_SVG;
        labelWrap.textContent = text || t.stageSaving;
      } else if (state === "done") {
        btn.classList.add("gto-is-done");
        iconWrap.innerHTML = CHECK_ICON_SVG;
        labelWrap.textContent = text || t.fabDone("OB");
      } else {
        iconWrap.innerHTML = SPARKLE_ICON_SVG;
        labelWrap.textContent = text || t.fabLabel;
      }
    }
    updateFloatingButtonVisual = setButtonVisual;

    btn.addEventListener("click", async () => {
      if (activeJobAbort) {
        activeJobAbort();
        setButtonVisual("idle");
        showToast(t.toastCancelled, false);
        return;
      }

      try {
        const res = await runOneClickFlow({
          skipSummary: false,
          onStage: (_stage, text) => setButtonVisual("busy", text),
        });

        setButtonVisual("done", t.fabDone(res.vaultName || "OB"));
        showToast(
          t.toastSuccess(res.vaultName || "Obsidian", res.totalRounds, res.hasSummary),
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
              ? t.toastContextInvalidated
              : err.message || t.errImportFailed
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
          updateFloatingButtonVisual?.("done", t.fabDone(res.vaultName || "OB"));
          showToast(
            t.toastSuccess(res.vaultName || "Obsidian", res.totalRounds, res.hasSummary),
            false
          );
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
                ? t.toastContextInvalidated
                : err.message || t.errImportFailed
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
