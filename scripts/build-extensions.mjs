import fs from "fs";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const srcDir = path.join(rootDir, "browser-extension", "src");
const distDir = path.join(rootDir, "dist");

// Minimal pure-Node PNG generator for crisp rounded-square purple-blue gradient icons
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateIconPng(size) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rawRows = [];
  const radius = size * 0.22;
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0; // filter type None
    for (let x = 0; x < size; x++) {
      // Rounded rect alpha
      const dx = Math.max(0, Math.abs(x + 0.5 - cx) - (size / 2 - radius));
      const dy = Math.max(0, Math.abs(y + 0.5 - cy) - (size / 2 - radius));
      const dist = Math.hypot(dx, dy);
      const inside = dist <= radius;

      const offset = 1 + x * 4;
      if (!inside) {
        row[offset] = 0;
        row[offset + 1] = 0;
        row[offset + 2] = 0;
        row[offset + 3] = 0;
        continue;
      }

      // Purple (#7c3aed) -> Blue (#2563eb) diagonal gradient
      const t = (x + y) / (2 * size);
      let r = Math.round(124 * (1 - t) + 37 * t);
      let g = Math.round(58 * (1 - t) + 99 * t);
      let b = Math.round(237 * (1 - t) + 235 * t);

      // Draw a crisp white diamond/sparkle emblem in the center (Obsidian crystal + Gemini star)
      const nx = Math.abs((x + 0.5 - cx) / (size * 0.32));
      const ny = Math.abs((y + 0.5 - cy) / (size * 0.32));
      const diamond = nx + ny <= 1.0 && nx + ny >= 0.42;
      const coreStar = Math.pow(nx, 0.7) + Math.pow(ny, 0.7) <= 0.62;
      if (diamond || coreStar) {
        r = 255;
        g = 255;
        b = 255;
      }

      row[offset] = r;
      row[offset + 1] = g;
      row[offset + 2] = b;
      row[offset + 3] = 255;
    }
    rawRows.push(row);
  }

  const compressed = zlib.deflateSync(Buffer.concat(rawRows));
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const srcPath = path.join(from, entry.name);
    const destPath = path.join(to, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const LOCALES = {
  en: {
    extName: { message: "Gemini to Obsidian" },
    extDesc: {
      message:
        "One-click summarize and sync Gemini Web conversations into Obsidian as linked archive & summary notes.",
    },
  },
  zh_CN: {
    extName: { message: "Gemini to Obsidian" },
    extDesc: {
      message:
        "在 Gemini 网页版一键自动总结，并将完整对话与精准回链要点笔记推送到 Obsidian。",
    },
  },
};

const baseManifest = {
  manifest_version: 3,
  default_locale: "en",
  name: "__MSG_extName__",
  version: "1.0.1",
  description: "__MSG_extDesc__",
  permissions: ["activeTab", "storage"],
  host_permissions: [
    "https://gemini.google.com/*",
    "http://127.0.0.1/*",
    "http://localhost/*",
  ],
  icons: {
    16: "icons/icon16.png",
    48: "icons/icon48.png",
    128: "icons/icon128.png",
  },
  action: {
    default_title: "__MSG_extName__",
    default_popup: "popup/popup.html",
    default_icon: {
      16: "icons/icon16.png",
      48: "icons/icon48.png",
    },
  },
  content_scripts: [
    {
      matches: ["https://gemini.google.com/*"],
      js: [
        "shared/i18n.js",
        "shared/prompt.js",
        "content/dom-to-markdown.js",
        "content/gemini-extractor.js",
      ],
      css: ["content/floating-bar.css"],
      run_at: "document_idle",
    },
  ],
};

function buildTarget(targetName, manifestOverride) {
  const outDir = path.join(distDir, targetName);
  fs.rmSync(outDir, { recursive: true, force: true });
  copyDir(srcDir, outDir);

  const iconsDir = path.join(outDir, "icons");
  fs.mkdirSync(iconsDir, { recursive: true });
  for (const size of [16, 48, 128]) {
    fs.writeFileSync(path.join(iconsDir, `icon${size}.png`), generateIconPng(size));
  }

  for (const [loc, messages] of Object.entries(LOCALES)) {
    const locDir = path.join(outDir, "_locales", loc);
    fs.mkdirSync(locDir, { recursive: true });
    fs.writeFileSync(
      path.join(locDir, "messages.json"),
      JSON.stringify(messages, null, 2),
      "utf-8"
    );
  }

  const manifest = { ...baseManifest, ...manifestOverride };
  fs.writeFileSync(
    path.join(outDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf-8"
  );
  console.log(`Built ${targetName} -> ${outDir}`);
}

buildTarget("extension-chrome-edge", {
  background: {
    service_worker: "background.js",
  },
});

buildTarget("extension-firefox", {
  background: {
    scripts: ["background.js"],
  },
  browser_specific_settings: {
    gecko: {
      id: "gemini-to-obsidian@tom990103.github.io",
      strict_min_version: "109.0",
      data_collection_permissions: {
        required: ["none"],
      },
    },
  },
});
