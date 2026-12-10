const ext = globalThis.browser ?? globalThis.chrome;
const { t, locale } = globalThis.GTO_I18N;

const subtitleText = document.getElementById("subtitleText");
const obStatusBadge = document.getElementById("obStatusBadge");
const vaultLabel = document.getElementById("vaultLabel");
const vaultSelect = document.getElementById("vaultSelect");
const vaultHint = document.getElementById("vaultHint");
const btnRefreshVaults = document.getElementById("btnRefreshVaults");
const notGeminiView = document.getElementById("notGeminiView");
const notGeminiText = document.getElementById("notGeminiText");
const geminiView = document.getElementById("geminiView");
const titleLabel = document.getElementById("titleLabel");
const titleInput = document.getElementById("titleInput");
const roundCountTag = document.getElementById("roundCountTag");
const summaryTag = document.getElementById("summaryTag");
const btnOneClickSync = document.getElementById("btnOneClickSync");
const btnSaveRawOnly = document.getElementById("btnSaveRawOnly");
const resultBox = document.getElementById("resultBox");
const settingsSummary = document.getElementById("settingsSummary");
const settingsDesc = document.getElementById("settingsDesc");
const customVaultList = document.getElementById("customVaultList");
const customNameInput = document.getElementById("customNameInput");
const customPortInput = document.getElementById("customPortInput");
const customTokenInput = document.getElementById("customTokenInput");
const btnAddCustomVault = document.getElementById("btnAddCustomVault");

let activeTabId = null;
let latestDiscovery = null;

function applyStaticLabels() {
  document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  subtitleText.textContent = t.subtitle;
  obStatusBadge.textContent = t.scanning;
  vaultLabel.textContent = t.vaultLabel;
  btnRefreshVaults.textContent = t.refreshBtn;
  btnRefreshVaults.title = t.refreshTitle;
  notGeminiText.innerHTML = t.notGeminiHtml;
  titleLabel.textContent = t.titleLabel;
  titleInput.placeholder = t.titlePlaceholder;
  btnOneClickSync.textContent = t.btnOneClick;
  btnSaveRawOnly.textContent = t.btnRawOnly;
  settingsSummary.textContent = t.settingsSummary;
  settingsDesc.textContent = t.settingsDesc;
  customNameInput.placeholder = t.customNamePh;
  customPortInput.placeholder = t.customPortPh;
  customTokenInput.placeholder = t.customTokenPh;
  btnAddCustomVault.textContent = t.btnAddCustom;
}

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
    info.textContent = `${cv.name || "Vault"} · :${cv.port}${
      cv.authToken ? ` · ${t.customTokenSet}` : ""
    }`;

    const del = document.createElement("button");
    del.className = "custom-del";
    del.type = "button";
    del.textContent = t.deleteBtn;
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
        showResult(t.deleteVaultFailed(err.message || err), false);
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
    obStatusBadge.textContent = t.foundVaults(onlineCount);
    obStatusBadge.className = "badge badge-ok";
  } else {
    obStatusBadge.textContent = t.noVaultBadge;
    obStatusBadge.className = "badge badge-err";
  }

  vaultSelect.innerHTML = "";

  const autoOpt = document.createElement("option");
  autoOpt.value = "auto";
  const firstOnline = vaults.find((v) => v.online);
  autoOpt.textContent = firstOnline
    ? t.autoSelectWithCurrent(firstOnline.vault, firstOnline.port)
    : t.autoSelectOption;
  vaultSelect.appendChild(autoOpt);

  for (const v of vaults) {
    const opt = document.createElement("option");
    opt.value = v.key;
    opt.textContent = v.online
      ? t.vaultOnlineOption(v.vault, v.port)
      : t.vaultOfflineOption(v.vault, v.port);
    vaultSelect.appendChild(opt);
  }

  const hasSelectedOption = Array.from(vaultSelect.options).some(
    (o) => o.value === selected
  );
  if (!hasSelectedOption && selected !== "auto") {
    const missingOpt = document.createElement("option");
    missingOpt.value = selected;
    missingOpt.textContent = t.vaultClosedOption(selected.replace(/^vault:/, ""));
    vaultSelect.appendChild(missingOpt);
  }
  vaultSelect.value = selected;

  if (onlineCount === 0) {
    vaultHint.textContent = t.hintNoVault;
  } else if (onlineCount > 1) {
    vaultHint.textContent = t.hintMultiVault;
  } else {
    vaultHint.textContent = t.hintSingleVault(firstOnline.vault, firstOnline.port);
  }

  renderCustomVaults(discovery?.customVaults || []);
}

async function refreshVaults() {
  obStatusBadge.textContent = t.scanning;
  obStatusBadge.className = "badge badge-loading";
  try {
    const discovery = await sendRuntimeMessage({ type: "DISCOVER_VAULTS" });
    if (discovery && discovery.ok) {
      renderDiscovery(discovery);
    } else {
      obStatusBadge.textContent = t.scanFailed;
      obStatusBadge.className = "badge badge-err";
    }
  } catch {
    obStatusBadge.textContent = t.retry;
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
      roundCountTag.textContent = t.noChatDetected;
      summaryTag.textContent = preview?.error || t.openChatHint;
      summaryTag.className = "pill pill-muted";
      titleInput.value = "";
      return;
    }

    titleInput.value = preview.title || "";
    roundCountTag.textContent = t.roundsVisible(preview.roundCount);
    if (preview.hasSummary) {
      summaryTag.textContent = t.hasSummaryTag;
      summaryTag.className = "pill pill-success";
    } else {
      summaryTag.textContent = t.willSummarizeTag;
      summaryTag.className = "pill pill-muted";
    }
  } catch {
    roundCountTag.textContent = t.refreshPageTag;
    summaryTag.textContent = t.refreshAfterInstallTag;
    summaryTag.className = "pill pill-muted";
  }
}

async function triggerSync(skipSummary) {
  if (!activeTabId) return;
  btnOneClickSync.disabled = true;
  btnSaveRawOnly.disabled = true;
  btnOneClickSync.textContent = skipSummary
    ? t.btnSyncingRaw
    : t.btnSyncingSummary;

  try {
    const res = await sendTabMessage(activeTabId, {
      type: "RUN_ONE_CLICK_SYNC",
      skipSummary,
      customTitle: titleInput.value.trim(),
      targetVaultKey: vaultSelect.value,
    });
    if (!res || !res.ok) {
      throw new Error(res?.error || t.errImportFailed);
    }

    const lines = [
      t.resultSuccessHeader(res.vaultName || "Obsidian", res.totalRounds),
      t.resultArchiveLine(res.archivePath),
    ];
    if (res.summaryPath) {
      lines.push(t.resultSummaryLine(res.summaryPath));
    }
    showResult(lines.join("\n"), true);
    await refreshVaults();
  } catch (err) {
    showResult(`❌ ${err.message || t.errImportFailed}`, false);
  } finally {
    btnOneClickSync.disabled = false;
    btnSaveRawOnly.disabled = false;
    btnOneClickSync.textContent = t.btnOneClick;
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
    showResult(t.switchVaultFailed(err.message || err), false);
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
    showResult(t.invalidCustomInput, false);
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
    showResult(t.savedCustomVault(name, port), true);
  } catch (err) {
    showResult(t.saveVaultFailed(err.message || err), false);
  }
});

(async function init() {
  applyStaticLabels();
  try {
    await Promise.allSettled([refreshVaults(), refreshPreview()]);
  } catch {
    // ignore popup teardown errors
  }
})();
