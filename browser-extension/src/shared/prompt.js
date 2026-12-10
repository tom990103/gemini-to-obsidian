(function (global) {
  const SUMMARY_MARKER = "[OB_SUMMARY_START]";

  const ZH_SUMMARY_PROMPT = [
    "请帮我把我们上面关于本主题的所有对话（从第 1 轮到最近一轮，不要遗漏最初的提问）整理成一份适合存入 Obsidian 的「要点笔记」，严格满足以下要求：",
    `1. 在回复的最开头单独一行原样输出纯文本标记（不要加代码块或反引号）：${SUMMARY_MARKER}`,
    "2. 使用清晰、精炼的 Markdown 结构输出以下章节：",
    "   - ## 核心摘要（2-4 句话概括核心结论与最终方案）",
    "   - ## 关键要点（分点提炼最有价值的知识点、决策或结论；每条要点末尾必须用纯文本 [Round N] 标注出自第几轮对话，例如 [Round 2] 或 [Round 2, Round 5] —— 严禁给 [Round N] 加反引号或代码块包裹！）",
    "   - ## 关键代码与实操步骤（汇总值得复用的代码片段、命令或步骤；若无则省略此节）",
    "   - ## 待办与延伸思考（列出后续待跟进的行动项或值得深挖的问题）",
    "3. 严格基于上述真实对话内容提炼，不要编造未讨论的内容，也不要把本条总结指令本身计入对话轮次。",
  ].join("\n");

  const EN_SUMMARY_PROMPT = [
    "Please synthesize our entire conversation above (from Round 1 to the latest turn, without omitting the initial question) into a concise Obsidian Summary Note, strictly following these rules:",
    `1. Output the plain text marker on the very first line by itself (no code blocks or backticks): ${SUMMARY_MARKER}`,
    "2. Use clean, structured Markdown with these sections:",
    "   - ## Core Summary (2-4 sentences summarizing the main conclusions and final decisions)",
    "   - ## Key Takeaways (bullet points of the most valuable insights, solutions, or facts; append plain text [Round N] citations at the end of each bullet, e.g. [Round 2] or [Round 2, Round 5] — NEVER wrap [Round N] in backticks or code blocks!)",
    "   - ## Key Code & Actionable Steps (summarize reusable snippets, commands, or procedures; omit if none)",
    "   - ## Next Steps & Open Questions (follow-up actions or areas to explore further)",
    "3. Base everything strictly on our actual conversation above, do not fabricate details, and do not count this summary instruction as a conversation round.",
  ].join("\n");

  function detectConversationLanguage(turns) {
    const sample = (turns || [])
      .slice(-6)
      .map((t) => `${t.user || ""} ${t.assistant || ""}`)
      .join(" ");
    const cjkMatches = sample.match(/[\u4e00-\u9fff]/g);
    if (cjkMatches && cjkMatches.length >= 4) {
      return "zh";
    }
    if (sample.trim().length > 20) {
      return "en";
    }
    return global.GTO_I18N?.locale === "zh" ? "zh" : "en";
  }

  function getSummaryPromptForTurns(turns) {
    return detectConversationLanguage(turns) === "zh"
      ? ZH_SUMMARY_PROMPT
      : EN_SUMMARY_PROMPT;
  }

  global.GTO_PROMPT = {
    SUMMARY_MARKER,
    DEFAULT_SUMMARY_PROMPT: ZH_SUMMARY_PROMPT,
    ZH_SUMMARY_PROMPT,
    EN_SUMMARY_PROMPT,
    getSummaryPromptForTurns,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
