const ext = globalThis.browser ?? globalThis.chrome;

const obStatusBadge = document.getElementById("obStatusBadge");
const vaultSelect = document.getElementById("vaultSelect");
const vaultHint = document.getElementById("vaultHint");
const btnRefreshVaults = document.getElementById("btnRefreshVaults");
const notGeminiView = document.getElementById("notGeminiView");
const geminiView = document.getElementById("geminiView");
const titleInput = document.getElementById("titleInput");
const roundCountTag = document.getElementById("roundCountTag");
const summaryTag = document.getElementById("summaryTag");
const btnOneClickSync = document.getElementById("btnOneClickSync");
const btnSaveRawOnly = document.getElementById("btnSaveRawOnly");
const resultBox = document.getElementById("resultBox");
const customVaultList = document.getElementById("customVaultList");
const customNameInput = document.getElementById("customNameInput");
const customPortInput = document.getElementById("customPortInput");
const customTokenInput = document.getElementById("customTokenInput");
const btnAddCustomVault = document.getElementById("btnAddCustomVault");

let activeTabId = null;
let latestDiscovery = null;

function queryActiveTab() {
  return new Promise((resolve) => {
    const res = ext.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs?.[0] || null);
    });
    if (res && typeof res.then === "function") {
      res.then((tabs) => resolve(tabs?.[0] || null));
    }
  });
}

function sendTabMessage(tabId, message) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };
    try {
      const res = ext.tabs.sendMessage(tabId, message, (response) => {
        const err = ext.runtime.lastError;
        if (err) finish(reject, new Error(err.message));
        else finish(resolve, response);
      });
      if (res && typeof res.then === "function") {
        res.then(
          (val) => finish(resolve, val),
          (err) => finish(reject, err)
        );
      }
    } catch (e) {
      finish(reject, e);
    }
  });
}

function sendRuntimeMessage(message) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };
    try {
      const res = ext.runtime.sendMessage(message, (response) => {
        const err = ext.runtime.lastError;
        if (err) finish(reject, new Error(err.message));
        else finish(resolve, response);
      });
      if (res && typeof res.then === "function") {
        res.then(
          (val) => finish(resolve, val),
          (err) => finish(reject, err)
        );
      }
    } catch (e) {
      finish(reject, e);
    }
  });
}

function showResult(text, isOk) {
  resultBox.textContent = text;
  resultBox.classList.remove("hidden", "ok", "err");
  resultBox.classList.add(isOk ? "ok" : "err");
}

function renderCustomVaults(customVaults) {
  customVaultList.innerHTML = "";
  if (!customVaults || customVaults.length === 0) return;

  for (const cv of customVaults) {
    const row = document.createElement("div");
    row.className = "custom-item";

    const info = document.createElement("span");
    info.textContent = `${cv.name || "未命名"} · 端口 ${cv.port}${
      cv.authToken ? " · 已设令牌" : ""
    }`;

    const del = document.createElement("button");
    del.className = "custom-del";
    del.type = "button";
    del.textContent = "删除";
    del.addEventListener("click", async () => {
      const next = customVaults.filter(
        (item) => !(item.name === cv.name && Number(item.port) === Number(cv.port))
      );
      try {
        const discovery = await sendRuntimeMessage({
          type: "SAVE_CUSTOM_VAULTS",
          customVaults: next,
        });
        if (discovery && discovery.ok) {
          renderDiscovery(discovery);
        }
      } catch (err) {
        showResult(`删除自定义库失败：${err.message || err}`, false);
      }
    });

    row.append(info, del);
    customVaultList.appendChild(row);
  }
}

function renderDiscovery(discovery) {
  latestDiscovery = discovery;
  const vaults = discovery?.vaults || [];
  const onlineCount = discovery?.onlineCount || 0;
  const selected = discovery?.selectedVault || "auto";

  if (onlineCount > 0) {
    obStatusBadge.textContent = `已发现 ${onlineCount} 个库`;
    obStatusBadge.className = "badge badge-ok";
  } else {
    obStatusBadge.textContent = "未检测到 OB";
    obStatusBadge.className = "badge badge-err";
  }

  vaultSelect.innerHTML = "";

  const autoOpt = document.createElement("option");
  autoOpt.value = "auto";
  const firstOnline = vaults.find((v) => v.online);
  autoOpt.textContent = firstOnline
    ? `自动（当前：${firstOnline.vault} · :${firstOnline.port}）`
    : "自动选择当前打开的库";
  vaultSelect.appendChild(autoOpt);

  for (const v of vaults) {
    const opt = document.createElement("option");
    opt.value = v.key;
    opt.textContent = v.online
      ? `🟢 ${v.vault}（端口 ${v.port}）`
      : `⚪ ${v.vault}（端口 ${v.port} · 未打开）`;
    vaultSelect.appendChild(opt);
  }

  // If saved selection isn't in current options (e.g. an auto-discovered vault that is currently closed), keep it visible
  const hasSelectedOption = Array.from(vaultSelect.options).some(
    (o) => o.value === selected
  );
  if (!hasSelectedOption && selected !== "auto") {
    const missingOpt = document.createElement("option");
    missingOpt.value = selected;
    missingOpt.textContent = `⚪ ${selected.replace(/^vault:/, "")}（当前未打开）`;
    vaultSelect.appendChild(missingOpt);
  }
  vaultSelect.value = selected;

  if (onlineCount === 0) {
    vaultHint.textContent = "请打开至少一个已启用「Gemini to Obsidian」插件的 Obsidian 库。";
  } else if (onlineCount > 1) {
    vaultHint.textContent =
      "已检测到多个同时打开的库，在此选择后页面右下角按钮也会直接写入所选库。";
  } else {
    vaultHint.textContent = `当前在线：${firstOnline.vault}（127.0.0.1:${firstOnline.port}）。同时开多个库时可随时在此切换。`;
  }

  renderCustomVaults(discovery?.customVaults || []);
}

async function refreshVaults() {
  obStatusBadge.textContent = "扫描中…";
  obStatusBadge.className = "badge badge-loading";
  try {
    const discovery = await sendRuntimeMessage({ type: "DISCOVER_VAULTS" });
    if (discovery && discovery.ok) {
      renderDiscovery(discovery);
    } else {
      obStatusBadge.textContent = "扫描失败";
      obStatusBadge.className = "badge badge-err";
    }
  } catch {
    obStatusBadge.textContent = "请重试";
    obStatusBadge.className = "badge badge-err";
  }
}

async function refreshPreview() {
  const tab = await queryActiveTab();
  const url = tab?.url || "";
  if (!tab || !url.startsWith("https://gemini.google.com/")) {
    geminiView.classList.add("hidden");
    notGeminiView.classList.remove("hidden");
    return;
  }

  activeTabId = tab.id;
  geminiView.classList.remove("hidden");
  notGeminiView.classList.add("hidden");

  try {
    const preview = await sendTabMessage(activeTabId, {
      type: "GET_CONVERSATION_PREVIEW",
    });
    if (!preview || !preview.ok) {
      roundCountTag.textContent = "未检测到对话";
      summaryTag.textContent = preview?.error || "请先打开含对话的页面";
      summaryTag.className = "pill pill-muted";
      titleInput.value = "";
      return;
    }

    titleInput.value = preview.title || "";
    roundCountTag.textContent = `当前已加载：${preview.roundCount} 轮`;
    if (preview.hasSummary) {
      summaryTag.textContent = "✅ 已有总结轮（同步时自动拉全历史）";
      summaryTag.className = "pill pill-success";
    } else {
      summaryTag.textContent = "点击下方按钮将自动总结并拉全历史";
      summaryTag.className = "pill pill-muted";
    }
  } catch {
    roundCountTag.textContent = "请刷新 Gemini 页面";
    summaryTag.textContent = "更新扩展后需按 F5 刷新页面";
    summaryTag.className = "pill pill-muted";
  }
}

async function triggerSync(skipSummary) {
  if (!activeTabId) return;
  btnOneClickSync.disabled = true;
  btnSaveRawOnly.disabled = true;
  const prevLabel = btnOneClickSync.textContent;
  btnOneClickSync.textContent = skipSummary
    ? "正在拉全历史并保存…"
    : "自动总结并同步中（可关闭弹窗在页面看进度）…";

  try {
    const res = await sendTabMessage(activeTabId, {
      type: "RUN_ONE_CLICK_SYNC",
      skipSummary,
      customTitle: titleInput.value.trim(),
      targetVaultKey: vaultSelect.value,
    });
    if (!res || !res.ok) {
      throw new Error(res?.error || "导入失败");
    }

    const lines = [
      `✅ 已存入「${res.vaultName || "Obsidian"}」（共 ${res.totalRounds} 轮）`,
      `原始对话：${res.archivePath}`,
    ];
    if (res.summaryPath) {
      lines.push(`要点笔记：${res.summaryPath}`);
    }
    showResult(lines.join("\n"), true);
    await refreshVaults();
  } catch (err) {
    showResult(`❌ ${err.message || "导入失败"}`, false);
  } finally {
    btnOneClickSync.disabled = false;
    btnSaveRawOnly.disabled = false;
    btnOneClickSync.textContent = prevLabel;
  }
}

vaultSelect.addEventListener("change", async () => {
  try {
    const discovery = await sendRuntimeMessage({
      type: "SET_SELECTED_VAULT",
      selectedVault: vaultSelect.value,
    });
    if (discovery && discovery.ok) {
      renderDiscovery(discovery);
    }
  } catch (err) {
    showResult(`切换目标库失败：${err.message || err}`, false);
  }
});

btnRefreshVaults.addEventListener("click", refreshVaults);
btnOneClickSync.addEventListener("click", () => triggerSync(false));
btnSaveRawOnly.addEventListener("click", () => triggerSync(true));

btnAddCustomVault.addEventListener("click", async () => {
  const name = customNameInput.value.trim();
  const port = Number(customPortInput.value.trim());
  const authToken = customTokenInput.value.trim();

  if (!name || !Number.isInteger(port) || port < 1024 || port > 65535) {
    showResult("请填写有效的库名称和端口号（1024-65535）。", false);
    return;
  }

  const prev = Array.isArray(latestDiscovery?.customVaults)
    ? latestDiscovery.customVaults
    : [];
  const next = [
    ...prev.filter((c) => c.name !== name && Number(c.port) !== port),
    { name, port, authToken },
  ];

  try {
    const discovery = await sendRuntimeMessage({
      type: "SAVE_CUSTOM_VAULTS",
      customVaults: next,
    });
    if (discovery && discovery.ok) {
      renderDiscovery(discovery);
    }
    customNameInput.value = "";
    customPortInput.value = "";
    customTokenInput.value = "";
    showResult(`已保存自定义库「${name}」（端口 ${port}）。`, true);
  } catch (err) {
    showResult(`保存自定义库失败：${err.message || err}`, false);
  }
});

(async function init() {
  try {
    await Promise.allSettled([refreshVaults(), refreshPreview()]);
  } catch {
    // ignore popup teardown errors
  }
})();
