import test from "node:test";
import assert from "node:assert/strict";
import esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(__dirname, "..");

async function loadTsModule(relPath) {
  const out = await esbuild.build({
    entryPoints: [path.join(pluginRoot, relPath)],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    external: ["obsidian"],
  });
  const code = out.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  return import(dataUrl);
}

test("linkRoundReferences converts round references, strips accidental backticks, and skips code blocks", async () => {
  const { linkRoundReferences } = await loadTsModule("src/markdown.ts");
  const input = [
    "- 推荐采用浏览器扩展方案 `[Round 2]`",
    "- 增量更新与回链规则 `[Round 3, Round 5]`",
    "- 区间引用 [Round 1-3] 以及中文引用 `[第4轮]`",
    "- 超界去重 `[Round 5, Round 6]`",
    "```md",
    "代码里的 [Round 2] 不应该被替换",
    "```",
  ].join("\n");

  const result = linkRoundReferences(input, "2026-12-10-测试主题-原始对话", 5);
  assert.doesNotMatch(result, /`\[\[/);
  assert.doesNotMatch(result, /\]\]`/);
  assert.match(result, /浏览器扩展方案 \[\[2026-12-10-测试主题-原始对话#Round 2\|Round 2\]\]$/m);
  assert.match(
    result,
    /\[\[2026-12-10-测试主题-原始对话#Round 3\|Round 3\]\]、\[\[2026-12-10-测试主题-原始对话#Round 5\|Round 5\]\]/
  );
  assert.match(
    result,
    /\[\[2026-12-10-测试主题-原始对话#Round 1\|Round 1\]\]–\[\[2026-12-10-测试主题-原始对话#Round 3\|Round 3\]\]/
  );
  assert.match(result, /中文引用 \[\[2026-12-10-测试主题-原始对话#Round 4\|Round 4\]\]$/m);
  assert.match(result, /超界去重 \[\[2026-12-10-测试主题-原始对话#Round 5\|Round 5\]\]$/m);
  assert.match(result, /代码里的 \[Round 2\] 不应该被替换/);
});

test("shiftMarkdownHeadings shifts headings down and ignores code fences", async () => {
  const { shiftMarkdownHeadings } = await loadTsModule("src/markdown.ts");
  const input = ["# 标题一", "## 标题二", "```python", "# Python 注释", "```"].join("\n");
  const out = shiftMarkdownHeadings(input, 2);
  assert.equal(
    out,
    ["### 标题一", "#### 标题二", "```python", "# Python 注释", "```"].join("\n")
  );
});

test("renderSummaryDocument strips marker, converts links, and preserves manual notes", async () => {
  const { renderSummaryDocument, extractManualNotesSection } = await loadTsModule(
    "src/markdown.ts"
  );

  const prev = "# 旧笔记\n\n## 核心摘要\n旧摘要\n\n## 我的摘录与批注\n\n> 保留这条人工批注\n";
  const preserved = extractManualNotesSection(prev);

  const next = renderSummaryDocument({
    title: "OB 插件设计",
    geminiId: "abc123",
    sourceUrl: "https://gemini.google.com/app/abc123",
    archiveBasename: "2026-12-10-OB 插件设计-原始对话",
    roundCount: 4,
    syncedAt: "2026-12-10 11:00:00",
    summaryMarkdown: "[OB_SUMMARY_START]\n\n## 核心摘要\n这是结论 [Round 2]。",
    preservedNotesSection: preserved,
  });

  assert.doesNotMatch(next, /OB_SUMMARY_START/);
  assert.match(next, /\[\[2026-12-10-OB 插件设计-原始对话#Round 2\|Round 2\]\]/);
  assert.match(next, /保留这条人工批注/);
});

test("renderDailyNotePath formats Chinese month and weekday", async () => {
  const { renderDailyNotePath } = await loadTsModule("src/markdown.ts");
  const d = new Date(2026, 11, 10, 10, 0, 0); // 2026-12-10 (Thursday)
  const pathStr = renderDailyNotePath(
    "Timestamps/{{YYYY}}/{{MM}}-{{M_CN}}月/{{YYYY}}-{{MM}}-{{DD}}-星期{{WEEKDAY_CN}}.md",
    d
  );
  assert.equal(pathStr, "Timestamps/2026/12-十二月/2026-12-10-星期四.md");
});

test("LocalReceiverServer handles /health, auth, and /import", async () => {
  const { LocalReceiverServer } = await loadTsModule("src/server.ts");
  const port = 28765;
  let received = null;

  const srv = new LocalReceiverServer({
    port,
    authToken: "secret-token",
    vaultName: "OBTest",
    pluginVersion: "0.1.0",
    onImport: async (payload) => {
      received = payload;
      return {
        ok: true,
        archivePath: "Gemini/原始对话/test.md",
        summaryPath: "Gemini/笔记/test.md",
        isIncrementalUpdate: false,
        addedRounds: payload.rounds.length,
        totalRounds: payload.rounds.length,
        summaryUpdated: true,
        dailyNoteUpdated: false,
      };
    },
  });

  await srv.start();
  try {
    const healthResp = await fetch(`http://127.0.0.1:${port}/health`);
    const health = await healthResp.json();
    assert.equal(health.ok, true);
    assert.equal(health.vault, "OBTest");
    assert.equal(health.requiresAuth, true);

    const unauthorized = await fetch(`http://127.0.0.1:${port}/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ geminiId: "1", title: "T", sourceUrl: "", rounds: [], hasSummary: false }),
    });
    assert.equal(unauthorized.status, 401);

    const okResp = await fetch(`http://127.0.0.1:${port}/import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Obsidian-Token": "secret-token",
      },
      body: JSON.stringify({
        geminiId: "conv-1",
        title: "测试主题",
        sourceUrl: "https://gemini.google.com/app/conv-1",
        rounds: [{ index: 1, user: "你好", assistant: "你好！" }],
        hasSummary: true,
        summaryMarkdown: "[OB_SUMMARY_START]\n## 核心摘要\n测试 [Round 1]",
      }),
    });
    assert.equal(okResp.status, 200);
    const data = await okResp.json();
    assert.equal(data.ok, true);
    assert.equal(received.title, "测试主题");
  } finally {
    await srv.stop();
  }
});

test("LocalReceiverServer automatically falls back to next port for multi-vault setups", async () => {
  const { LocalReceiverServer } = await loadTsModule("src/server.ts");
  const basePort = 28820;

  const srv1 = new LocalReceiverServer({
    port: basePort,
    authToken: "",
    vaultName: "OBTest",
    pluginVersion: "0.1.0",
    onImport: async () => ({
      ok: true,
      archivePath: "",
      summaryPath: null,
      isIncrementalUpdate: false,
      addedRounds: 0,
      totalRounds: 0,
      summaryUpdated: false,
      dailyNoteUpdated: false,
    }),
  });

  const srv2 = new LocalReceiverServer({
    port: basePort,
    authToken: "",
    vaultName: "obsidian",
    pluginVersion: "0.1.0",
    onImport: async () => ({
      ok: true,
      archivePath: "",
      summaryPath: null,
      isIncrementalUpdate: false,
      addedRounds: 0,
      totalRounds: 0,
      summaryUpdated: false,
      dailyNoteUpdated: false,
    }),
  });

  const p1 = await srv1.start();
  const p2 = await srv2.start();
  try {
    assert.equal(p1, basePort);
    assert.equal(p2, basePort + 1);

    const h1 = await (await fetch(`http://127.0.0.1:${p1}/health`)).json();
    const h2 = await (await fetch(`http://127.0.0.1:${p2}/health`)).json();
    assert.equal(h1.vault, "OBTest");
    assert.equal(h2.vault, "obsidian");
    assert.equal(h2.port, basePort + 1);
  } finally {
    await srv2.stop();
    await srv1.stop();
  }
});

test("bilingual rendering produces English and Chinese notes and preserves manual notes across both", async () => {
  const {
    renderArchiveDocument,
    renderSummaryDocument,
    extractManualNotesSection,
  } = await loadTsModule("src/markdown.ts");

  const enArchive = renderArchiveDocument({
    title: "API Design",
    geminiId: "en-1",
    sourceUrl: "https://gemini.google.com/app/en-1",
    rounds: [{ index: 1, user: "How to version APIs?", assistant: "Use semantic versioning." }],
    summaryBasename: "API Design",
    syncedAt: "2026-12-10 13:30:00",
    collapseAssistantCallout: false,
    language: "en",
  });
  assert.match(enArchive, /> \[!question\] Question/);
  assert.match(enArchive, /### Gemini Answer/);

  const enPrev = "## Core Summary\nOld\n\n## My Excerpts & Notes\n\n> Keep me\n";
  const enSummary = renderSummaryDocument({
    title: "API Design",
    geminiId: "en-1",
    sourceUrl: "https://gemini.google.com/app/en-1",
    archiveBasename: "2026-12-10-API Design-Archive",
    roundCount: 1,
    syncedAt: "2026-12-10 13:30:00",
    summaryMarkdown: "[OB_SUMMARY_START]\n## Core Summary\nSemVer works [Round 1].",
    preservedNotesSection: extractManualNotesSection(enPrev),
    language: "en",
  });
  assert.match(enSummary, /\[\[2026-12-10-API Design-Archive#Round 1\|Round 1\]\]/);
  assert.match(enSummary, /> Keep me/);
  assert.match(enSummary, /status: extracted/);
});

test("insertEntryIntoDailyNote inserts under heading, replaces empty bullet, stacks items, and handles missing marker", async () => {
  const { insertEntryIntoDailyNote } = await loadTsModule("src/markdown.ts");

  const tpl = [
    "---",
    "tags:",
    "- 01-笔记",
    "---",
    "",
    "# 灵感记录",
    "- ",
    "",
    "---",
    "## Gemini资源导入",
    "-  ",
    "",
    "---",
    "# 每日提问",
  ].join("\n");

  const entry1 = '<span class="gto-gemini-icon">✦</span> **Gemini会话智能提取**：[[笔记一]]';
  const entry2 = '<span class="gto-gemini-icon">✦</span> **Gemini会话智能提取**：[[笔记二]]';

  // 1st insert replaces empty placeholder bullet inside ## Gemini资源导入
  const after1 = insertEntryIntoDailyNote(tpl, entry1, "Gemini资源导入");
  assert.match(after1, /## Gemini资源导入\n<span class="gto-gemini-icon">✦<\/span> \*\*Gemini会话智能提取\*\*：\[\[笔记一\]\]\n\n---/);
  assert.doesNotMatch(after1, /## Gemini资源导入\n-  /);

  // 2nd insert stacks cleanly right below 1st entry and above ---
  const after2 = insertEntryIntoDailyNote(after1, entry2, "## Gemini资源导入");
  assert.match(
    after2,
    /## Gemini资源导入\n<span class="gto-gemini-icon">✦<\/span> \*\*Gemini会话智能提取\*\*：\[\[笔记一\]\]\n<span class="gto-gemini-icon">✦<\/span> \*\*Gemini会话智能提取\*\*：\[\[笔记二\]\]\n\n---/
  );

  // Missing section creates ## Gemini资源导入 cleanly at end
  const plainNote = "# 2026-12-14\n\n今日记录";
  const afterMissing = insertEntryIntoDailyNote(plainNote, entry1, "Gemini资源导入");
  assert.match(afterMissing, /今日记录\n\n## Gemini资源导入\n<span class="gto-gemini-icon">✦<\/span> \*\*Gemini会话智能提取\*\*：\[\[笔记一\]\]\n$/);

  // Tag marker support (#Gemini资源导入)
  const tagNote = "# 今日\n#Gemini资源导入\n\n---";
  const afterTag = insertEntryIntoDailyNote(tagNote, entry1, "#Gemini资源导入");
  assert.match(afterTag, /#Gemini资源导入\n<span class="gto-gemini-icon">✦<\/span> \*\*Gemini会话智能提取\*\*：\[\[笔记一\]\]\n\n---/);
});
