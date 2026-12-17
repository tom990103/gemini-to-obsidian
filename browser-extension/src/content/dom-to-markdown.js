(function (global) {
  const IGNORED_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "BUTTON",
    "SVG",
    "MAT-ICON",
    "MESSAGE-ACTIONS",
    "MODEL-THOUGHTS",
    "THOUGHTS",
    "TTS-CONTROL",
    "SOURCES-CAROUSEL",
    "SOURCES-CAROUSEL-INLINE",
    "FEEDBACK-BUTTONS",
  ]);

  const IGNORED_SELECTOR = [
    ".code-block-decoration",
    ".thoughts-container",
    "[data-test-id='thoughts-container']",
    ".response-footer",
    ".buttons-container",
    ".feedback-container",
    ".copy-button",
    ".cdk-visually-hidden",
    ".sr-only",
  ].join(",");

  function isVisuallyHidden(el) {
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

  const ACCESSIBILITY_HEADINGS = new Set([
    "你说",
    "gemini 说",
    "you said",
    "gemini said",
    "与 gemini 对话",
    "conversation with gemini",
  ]);

  function isIgnoredElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (IGNORED_TAGS.has(el.tagName)) return true;
    try {
      if (el.matches(IGNORED_SELECTOR)) return true;
    } catch {
      // ignore selector errors on custom elements
    }
    const ariaHidden = el.getAttribute("aria-hidden");
    if (ariaHidden === "true" && !el.classList.contains("katex-html")) {
      if (
        (el.tagName === "SPAN" || el.tagName === "I" || el.tagName === "DIV") &&
        !el.querySelector("annotation")
      ) {
        return true;
      }
    }
    if (/^H[1-6]$/.test(el.tagName)) {
      const headingText = (el.textContent || "").trim().toLowerCase();
      if (ACCESSIBILITY_HEADINGS.has(headingText) && isVisuallyHidden(el)) {
        return true;
      }
    }
    if (isVisuallyHidden(el) && !el.querySelector("annotation")) {
      return true;
    }
    return false;
  }

  function extractTexFromMathNode(el) {
    const dataMath = el.getAttribute("data-math");
    if (dataMath && dataMath.trim()) {
      return dataMath.trim();
    }
    const annotation = el.querySelector('annotation[encoding="application/x-tex"]');
    if (annotation && annotation.textContent) {
      return annotation.textContent.trim();
    }
    return null;
  }

  function extractCodeBlock(node) {
    // Gemini wraps code blocks in <code-block> or <pre>
    let lang = "";
    const langCandidates = [
      node.querySelector(".code-block-decoration span"),
      node.querySelector("[class*='language-label']"),
      node.querySelector(".language"),
    ];
    for (const el of langCandidates) {
      if (el && el.textContent) {
        const text = el.textContent.trim().toLowerCase();
        if (text && text !== "copy code" && text !== "复制代码" && text.length < 32) {
          lang = text.replace(/\s+/g, "-");
          break;
        }
      }
    }

    const codeEl = node.querySelector("pre code") || node.querySelector("code") || node.querySelector("pre");
    if (!lang && codeEl) {
      const cls = codeEl.className || "";
      const m = cls.match(/language-([a-zA-Z0-9_+#.-]+)/);
      if (m) lang = m[1].toLowerCase();
    }
    if (!lang && node.tagName === "PRE") {
      // New React Gemini places language label in a header sibling right before <pre>
      const prev = node.previousElementSibling;
      if (prev && prev.querySelector("button[aria-label*='复制'], button[aria-label*='Copy']")) {
        const clone = prev.cloneNode(true);
        clone.querySelectorAll("button, [aria-hidden='true']").forEach((n) => n.remove());
        const maybeLang = (clone.textContent || "").trim().toLowerCase();
        if (maybeLang && maybeLang.length < 32) {
          lang = maybeLang.replace(/\s+/g, "-");
        }
      }
    }

    const rawCode = (codeEl ? codeEl.textContent : node.textContent) || "";
    const code = rawCode.replace(/\r\n/g, "\n").replace(/\n+$/, "");
    const fence = code.includes("```") ? "````" : "```";
    return `\n\n${fence}${lang}\n${code}\n${fence}\n\n`;
  }

  function convertTable(tableEl) {
    const rows = Array.from(tableEl.querySelectorAll("tr"));
    if (rows.length === 0) return "";

    const matrix = rows.map((tr) =>
      Array.from(tr.querySelectorAll("th, td")).map((cell) =>
        convertChildren(cell, { inline: true })
          .replace(/\n+/g, " ")
          .replace(/\|/g, "\\|")
          .trim()
      )
    );

    const colCount = Math.max(...matrix.map((r) => r.length));
    if (colCount === 0) return "";

    const normalizeRow = (r) => {
      const padded = [...r];
      while (padded.length < colCount) padded.push("");
      return `| ${padded.join(" | ")} |`;
    };

    const header = normalizeRow(matrix[0]);
    const divider = `| ${Array(colCount).fill("---").join(" | ")} |`;
    const body = matrix.slice(1).map(normalizeRow);

    return `\n\n${[header, divider, ...body].join("\n")}\n\n`;
  }

  function convertList(listEl, depth) {
    const isOrdered = listEl.tagName === "OL";
    const startAttr = parseInt(listEl.getAttribute("start") || "1", 10);
    let idx = Number.isFinite(startAttr) ? startAttr : 1;
    const indent = "  ".repeat(depth);
    const items = [];

    for (const child of Array.from(listEl.children)) {
      if (child.tagName !== "LI") continue;
      const prefix = isOrdered ? `${idx++}. ` : "- ";
      const parts = [];
      const subLists = [];

      for (const liChild of Array.from(child.childNodes)) {
        if (
          liChild.nodeType === 1 &&
          (liChild.tagName === "UL" || liChild.tagName === "OL")
        ) {
          subLists.push(convertList(liChild, depth + 1));
        } else {
          parts.push(convertNode(liChild, { listDepth: depth }));
        }
      }

      const mainText = parts
        .join("")
        .replace(/^\n+|\n+$/g, "")
        .replace(/\n{2,}/g, `\n${indent}  `);

      let line = `${indent}${prefix}${mainText}`;
      if (subLists.length > 0) {
        line += `\n${subLists.join("\n")}`;
      }
      items.push(line);
    }

    const joined = items.join("\n");
    return depth === 0 ? `\n\n${joined}\n\n` : joined;
  }

  function convertChildren(node, ctx) {
    return Array.from(node.childNodes)
      .map((child) => convertNode(child, ctx))
      .join("");
  }

  function convertNode(node, ctx = {}) {
    if (!node) return "";

    if (node.nodeType === 3) {
      // Text node
      const text = node.nodeValue || "";
      return text.replace(/\u00a0/g, " ");
    }

    if (node.nodeType !== 1) return "";
    if (isIgnoredElement(node)) return "";

    const tag = node.tagName;

    // Math blocks & inline math (KaTeX / Gemini math wrappers)
    if (
      node.classList.contains("math-block") ||
      node.classList.contains("katex-display")
    ) {
      const tex = extractTexFromMathNode(node);
      if (tex) return `\n\n$$\n${tex}\n$$\n\n`;
    }
    if (
      node.classList.contains("math-inline") ||
      node.classList.contains("katex") ||
      node.hasAttribute("data-math")
    ) {
      const tex = extractTexFromMathNode(node);
      if (tex) {
        const isBlock =
          node.classList.contains("math-block") ||
          node.tagName === "DIV" ||
          Boolean(node.closest(".math-block, .katex-display"));
        return isBlock ? `\n\n$$\n${tex}\n$$\n\n` : `$${tex}$`;
      }
    }

    // Code block wrapper
    if (tag === "CODE-BLOCK" || tag === "PRE") {
      return extractCodeBlock(node);
    }

    // Inline code
    if (tag === "CODE") {
      const text = (node.textContent || "").replace(/\r?\n/g, " ");
      if (!text) return "";
      return text.includes("`") ? `\`\` ${text} \`\`` : `\`${text}\``;
    }

    // Headings
    if (/^H[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const text = convertChildren(node, { inline: true }).trim();
      if (!text) return "";
      return `\n\n${"#".repeat(level)} ${text}\n\n`;
    }

    if (tag === "P") {
      const text = convertChildren(node, ctx).trim();
      if (!text) return "";
      return ctx.inline ? text : `\n\n${text}\n\n`;
    }

    if (tag === "BR") {
      return "\n";
    }

    if (tag === "HR") {
      return "\n\n---\n\n";
    }

    if (tag === "STRONG" || tag === "B") {
      const text = convertChildren(node, { ...ctx, inline: true }).trim();
      return text ? `**${text}**` : "";
    }

    if (tag === "EM" || tag === "I") {
      const text = convertChildren(node, { ...ctx, inline: true }).trim();
      return text ? `*${text}*` : "";
    }

    if (tag === "DEL" || tag === "S") {
      const text = convertChildren(node, { ...ctx, inline: true }).trim();
      return text ? `~~${text}~~` : "";
    }

    if (tag === "A") {
      const href = node.getAttribute("href") || "";
      const text = convertChildren(node, { ...ctx, inline: true }).trim();
      if (!href || href.startsWith("javascript:")) return text;
      return `[${text || href}](${href})`;
    }

    if (tag === "IMG") {
      const src = node.getAttribute("src") || "";
      const alt = (node.getAttribute("alt") || "image").replace(/[\[\]]/g, "");
      if (!src || src.startsWith("data:image/svg")) return "";
      return `![${alt}](${src})`;
    }

    if (tag === "BLOCKQUOTE") {
      const inner = convertChildren(node, ctx).trim();
      if (!inner) return "";
      const quoted = inner
        .split("\n")
        .map((line) => (line.trim() ? `> ${line}` : ">"))
        .join("\n");
      return `\n\n${quoted}\n\n`;
    }

    if (tag === "UL" || tag === "OL") {
      return convertList(node, ctx.listDepth || 0);
    }

    if (tag === "TABLE") {
      return convertTable(node);
    }

    return convertChildren(node, ctx);
  }

  function domToMarkdown(rootEl) {
    if (!rootEl) return "";
    const raw = convertNode(rootEl, { listDepth: 0 });
    return raw
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  global.GTO_DOM_TO_MD = { domToMarkdown, isVisuallyHidden };
})(typeof globalThis !== "undefined" ? globalThis : window);
