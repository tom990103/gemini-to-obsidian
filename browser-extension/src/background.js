const isFirefoxApi = typeof globalThis.browser !== "undefined";
const ext = isFirefoxApi ? globalThis.browser : globalThis.chrome;

const IS_ZH = (() => {
  try {
    const lang = ext?.i18n?.getUILanguage?.() || navigator.language || "";
    return /^zh/i.test(lang);
  } catch {
    return false;
  }
})();

const BG_ERR = IS_ZH
  ? {
      noOnline:
        "未检测到运行中的 Obsidian 插件。请先打开 Obsidian 并启用「Gemini to Obsidian」插件。",
      targetOffline: (target, online) =>
        `目标库「${target}」当前未打开（当前在线：${online}）。请在浏览器扩展弹窗中切换目标库，或打开该库。`,
      httpErr: (status) => `Obsidian 返回错误（HTTP ${status}）`,
      connectErr: (vault, port) =>
        `无法连接 Obsidian 库「${vault}」(127.0.0.1:${port})。`,
    }
  : {
      noOnline:
        'No running Obsidian plugin detected. Open Obsidian and enable "Gemini to Obsidian".',
      targetOffline: (target, online) =>
        `Target vault "${target}" is currently closed (online: ${online}). Switch target vault in the extension popup or open that vault.`,
      httpErr: (status) => `Obsidian returned an error (HTTP ${status})`,
      connectErr: (vault, port) =>
        `Unable to connect to Obsidian vault "${vault}" (127.0.0.1:${port}).`,
    };

const SCAN_PORT_START = 27125;
const SCAN_PORT_COUNT = 10;

const DEFAULT_STORAGE = {
  // "auto" = auto-pick first online vault; otherwise vault name like "OBTest" or "port:27125"
  selectedVault: "auto",
  customVaults: [], // [{ id, name, port, authToken }]
  authToken: "",
};

async function storageGet(defaults) {
  try {
    if (isFirefoxApi) {
      const items = await ext.storage.local.get(defaults);
      return { ...defaults, ...(items || {}) };
    }
    return await new Promise((resolve) => {
      ext.storage.local.get(defaults, (items) => {
        resolve({ ...defaults, ...(items || {}) });
      });
    });
  } catch {
    return { ...defaults };
  }
}

async function storageSet(obj) {
  try {
    if (isFirefoxApi) {
      await ext.storage.local.set(obj);
      return;
    }
    await new Promise((resolve) => {
      ext.storage.local.set(obj, () => resolve());
    });
  } catch {
    // ignore storage errors
  }
}

async function probePort(port, timeoutMs = 450) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`http://127.0.0.1:${port}/health`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (data && data.ok && data.plugin === "gemini-to-obsidian") {
      return {
        port: Number(data.port || port),
        vault: String(data.vault || `Vault:${port}`),
        version: data.version || "",
        requiresAuth: Boolean(data.requiresAuth),
        online: true,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function discoverVaults() {
  const cfg = await storageGet(DEFAULT_STORAGE);
  const customVaults = Array.isArray(cfg.customVaults) ? cfg.customVaults : [];

  const portsToProbe = new Set();
  for (let i = 0; i < SCAN_PORT_COUNT; i++) {
    portsToProbe.add(SCAN_PORT_START + i);
  }
  for (const cv of customVaults) {
    const p = Number(cv?.port);
    if (Number.isInteger(p) && p >= 1024 && p <= 65535) {
      portsToProbe.add(p);
    }
  }

  const probeResults = await Promise.all(
    Array.from(portsToProbe).map((p) => probePort(p))
  );

  const onlineByPort = new Map();
  const onlineList = [];

  for (const item of probeResults) {
    if (!item) continue;
    onlineByPort.set(item.port, item);
    // Attach matching custom authToken if any
    const matchedCustom = customVaults.find(
      (c) => Number(c.port) === item.port || c.name === item.vault
    );
    onlineList.push({
      key: `vault:${item.vault}`,
      vault: item.vault,
      port: item.port,
      online: true,
      requiresAuth: item.requiresAuth,
      authToken: matchedCustom?.authToken || cfg.authToken || "",
      isCustom: Boolean(matchedCustom),
    });
  }

  onlineList.sort((a, b) => a.port - b.port);

  // Include offline custom vaults so user can still see configured vaults
  const offlineCustom = [];
  for (const cv of customVaults) {
    const p = Number(cv.port);
    const alreadyOnline =
      onlineByPort.has(p) || onlineList.some((v) => v.vault === cv.name);
    if (!alreadyOnline) {
      offlineCustom.push({
        key: cv.name ? `vault:${cv.name}` : `port:${p}`,
        vault: cv.name || `端口 ${p}`,
        port: p,
        online: false,
        requiresAuth: Boolean(cv.authToken),
        authToken: cv.authToken || cfg.authToken || "",
        isCustom: true,
      });
    }
  }

  return {
    ok: true,
    selectedVault: cfg.selectedVault || "auto",
    vaults: [...onlineList, ...offlineCustom],
    onlineCount: onlineList.length,
    customVaults,
  };
}

async function resolveTargetVault(explicitKey) {
  const discovery = await discoverVaults();
  const onlineVaults = discovery.vaults.filter((v) => v.online);
  const desiredKey = explicitKey || discovery.selectedVault || "auto";

  if (onlineVaults.length === 0) {
    return {
      ok: false,
      error: BG_ERR.noOnline,
    };
  }

  if (desiredKey === "auto") {
    return { ok: true, target: onlineVaults[0], discovery };
  }

  // Try exact match by key (`vault:<name>` or `port:<num>`)
  let matched = onlineVaults.find((v) => v.key === desiredKey);
  if (!matched && desiredKey.startsWith("port:")) {
    const portNum = Number(desiredKey.slice(5));
    matched = onlineVaults.find((v) => v.port === portNum);
  }
  if (!matched) {
    // Also check matching custom vault port
    const custom = discovery.customVaults.find(
      (c) => `vault:${c.name}` === desiredKey || `port:${c.port}` === desiredKey
    );
    if (custom) {
      matched = onlineVaults.find((v) => v.port === Number(custom.port));
    }
  }

  if (matched) {
    return { ok: true, target: matched, discovery };
  }

  const targetDisplay = desiredKey
    .replace(/^vault:/, "")
    .replace(/^port:/, IS_ZH ? "端口 " : "port ");
  const onlineNames = onlineVaults
    .map((v) => `${v.vault}(:${v.port})`)
    .join(IS_ZH ? "、" : ", ");
  return {
    ok: false,
    error: BG_ERR.targetOffline(targetDisplay, onlineNames),
  };
}

async function sendToObsidian(payload, targetVaultKey) {
  const resolved = await resolveTargetVault(targetVaultKey);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }

  const target = resolved.target;
  const url = `http://127.0.0.1:${target.port}/import`;
  const headers = { "Content-Type": "application/json" };
  if (target.authToken && target.authToken.trim()) {
    headers["X-Obsidian-Token"] = target.authToken.trim();
  }

  try {
    const resp = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || BG_ERR.httpErr(resp.status),
      };
    }
    return {
      ...data,
      vaultName: target.vault,
      port: target.port,
    };
  } catch {
    return {
      ok: false,
      error: BG_ERR.connectErr(target.vault, target.port),
    };
  }
}

ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  let replied = false;
  const safeSend = (payload) => {
    if (replied) return;
    replied = true;
    try {
      sendResponse(payload);
    } catch {
      // Ignore if sender (e.g. popup) was already closed
    }
  };

  const runAsync = (fn) => {
    Promise.resolve()
      .then(fn)
      .then((res) => safeSend(res))
      .catch((err) =>
        safeSend({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        })
      );
    return true;
  };

  if (message.type === "DISCOVER_VAULTS") {
    return runAsync(() => discoverVaults());
  }

  if (message.type === "SET_SELECTED_VAULT") {
    return runAsync(async () => {
      await storageSet({ selectedVault: message.selectedVault || "auto" });
      return discoverVaults();
    });
  }

  if (message.type === "SAVE_CUSTOM_VAULTS") {
    return runAsync(async () => {
      await storageSet({
        customVaults: Array.isArray(message.customVaults)
          ? message.customVaults
          : [],
        ...(message.authToken !== undefined
          ? { authToken: message.authToken }
          : {}),
      });
      return discoverVaults();
    });
  }

  if (message.type === "SEND_TO_OBSIDIAN") {
    return runAsync(() =>
      sendToObsidian(message.payload, message.targetVaultKey)
    );
  }

  return false;
});
