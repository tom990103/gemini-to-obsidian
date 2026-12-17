import test from "node:test";
import assert from "node:assert/strict";
import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(pluginRoot, "..");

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

test("sanitizeFilename strips illegal chars, trims length, and respects language fallback", async () => {
  const { sanitizeFilename } = await loadTsModule("src/markdown.ts");
  assert.equal(sanitizeFilename('  foo/bar:baz*?"<>|  '), "foo bar baz");
  assert.equal(sanitizeFilename("a".repeat(120), 20).length, 20);
  assert.equal(sanitizeFilename("   ", 80, "en"), "Untitled Gemini Chat");
  assert.equal(sanitizeFilename("   ", 80, "zh"), "未命名Gemini对话");
});

test("quoteForCallout prefixes every line and localizes empty placeholder", async () => {
  const { quoteForCallout } = await loadTsModule("src/markdown.ts");
  assert.equal(quoteForCallout("line 1\n\nline 2"), "> line 1\n>\n> line 2");
  assert.equal(quoteForCallout("   ", "en"), "> (empty)");
  assert.equal(quoteForCallout("   ", "zh"), "> （空）");
});

test("updateFrontmatterFields updates existing fields and appends missing ones", async () => {
  const { updateFrontmatterFields } = await loadTsModule("src/markdown.ts");
  const doc = "---\ntype: gemini-archive\nround_count: 2\n---\n\n# Body\n";
  const next = updateFrontmatterFields(doc, {
    round_count: 5,
    summary_note: "[[My Summary]]",
  });
  assert.match(next, /^round_count: 5$/m);
  assert.match(next, /^summary_note: "\[\[My Summary\]\]"$/m);
  assert.match(next, /^type: gemini-archive$/m);
  assert.match(next, /# Body/);
});

test("renderArchiveDocument supports collapsed callout mode", async () => {
  const { renderArchiveDocument } = await loadTsModule("src/markdown.ts");
  const out = renderArchiveDocument({
    title: "Test Topic",
    geminiId: "id-1",
    sourceUrl: "https://gemini.google.com/app/id-1",
    rounds: [{ index: 1, user: "Hi", assistant: "# Heading\nAnswer body" }],
    summaryBasename: "Test Topic",
    syncedAt: "2026-12-17 10:00:00",
    collapseAssistantCallout: true,
    language: "en",
  });
  assert.match(out, /> \[!note\]- Gemini Answer/);
  assert.match(out, /> ### Heading/);
  assert.match(out, /summary_note: "\[\[Test Topic\]\]"/);
});

test("LocalReceiverServer handles CORS preflight, Bearer auth, 400 invalid JSON, and 404", async () => {
  const { LocalReceiverServer } = await loadTsModule("src/server.ts");
  const port = 28860;
  const srv = new LocalReceiverServer({
    port,
    authToken: "bearer-secret",
    vaultName: "TestVault",
    pluginVersion: "1.0.2",
    getLanguage: () => "en",
    onImport: async () => ({
      ok: true,
      archivePath: "a.md",
      summaryPath: null,
      isIncrementalUpdate: false,
      addedRounds: 1,
      totalRounds: 1,
      summaryUpdated: false,
      dailyNoteUpdated: false,
    }),
  });

  await srv.start();
  try {
    const preflight = await fetch(`http://127.0.0.1:${port}/import`, {
      method: "OPTIONS",
      headers: { Origin: "https://gemini.google.com" },
    });
    assert.equal(preflight.status, 204);
    assert.equal(
      preflight.headers.get("access-control-allow-origin"),
      "https://gemini.google.com"
    );

    const notFound = await fetch(`http://127.0.0.1:${port}/unknown`);
    assert.equal(notFound.status, 404);
    const notFoundBody = await notFound.json();
    assert.match(notFoundBody.error, /Endpoint not found/);

    const badJson = await fetch(`http://127.0.0.1:${port}/import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer bearer-secret",
      },
      body: "{not-json",
    });
    assert.equal(badJson.status, 400);
    const badJsonBody = await badJson.json();
    assert.match(badJsonBody.error, /Invalid JSON/);

    const okResp = await fetch(`http://127.0.0.1:${port}/import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer bearer-secret",
      },
      body: JSON.stringify({
        geminiId: "g1",
        title: "T",
        sourceUrl: "",
        rounds: [{ index: 1, user: "u", assistant: "a" }],
        hasSummary: false,
      }),
    });
    assert.equal(okResp.status, 200);
  } finally {
    await srv.stop();
  }
});

test("browser extension prompt.js selects language prompt based on conversation turns", () => {
  const promptSrc = fs.readFileSync(
    path.join(repoRoot, "browser-extension", "src", "shared", "prompt.js"),
    "utf-8"
  );
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(promptSrc, sandbox);

  assert.equal(sandbox.GTO_PROMPT.SUMMARY_MARKER, "[OB_SUMMARY_START]");
  const zhPrompt = sandbox.GTO_PROMPT.getSummaryPromptForTurns([
    { user: "请帮我分析一下这个架构方案", assistant: "好的，我们可以分三部分来看。" },
  ]);
  assert.match(zhPrompt, /核心摘要/);

  const enPrompt = sandbox.GTO_PROMPT.getSummaryPromptForTurns([
    {
      user: "Please review this architecture proposal and list risks.",
      assistant: "Sure, here are the main trade-offs and risks.",
    },
  ]);
  assert.match(enPrompt, /Core Summary/);
});
