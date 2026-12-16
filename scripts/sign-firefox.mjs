import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const firefoxDist = path.join(rootDir, "dist", "extension-firefox");
const signedOutDir = path.join(rootDir, "release", "firefox-signed");
const envLocalPath = path.join(rootDir, ".env.local");

// Load optional .env.local (gitignored)
if (fs.existsSync(envLocalPath)) {
  const raw = fs.readFileSync(envLocalPath, "utf-8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (key && val && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

const apiKey = (process.env.AMO_JWT_ISSUER || "").trim();
const apiSecret = (process.env.AMO_JWT_SECRET || "").trim();

if (!apiKey || !apiSecret || apiKey.startsWith("填这里") || apiSecret.startsWith("填这里")) {
  console.log(
    [
      "请先将 Mozilla AMO API 凭据填入项目根目录的 .env.local（已加入 .gitignore，绝不会上传 GitHub）：",
      "获取地址：https://addons.mozilla.org/developers/addon/api/key/",
      "",
      "  AMO_JWT_ISSUER=user:xxxxxxx:xxx",
      "  AMO_JWT_SECRET=xxxxxxxxxxxxxxxx",
    ].join("\n")
  );
  process.exit(1);
}

console.log("1/3 Building Firefox extension...");
execSync(`node "${path.join(__dirname, "build-extensions.mjs")}"`, {
  stdio: "inherit",
});

fs.rmSync(signedOutDir, { recursive: true, force: true });
fs.mkdirSync(signedOutDir, { recursive: true });

console.log("2/3 Signing unlisted permanent XPI via Mozilla AMO (web-ext)...");
execSync(
  `npx --yes web-ext sign --channel=unlisted --source-dir="${firefoxDist}" --artifacts-dir="${signedOutDir}"`,
  {
    stdio: "inherit",
    env: {
      ...process.env,
      WEB_EXT_API_KEY: apiKey,
      WEB_EXT_API_SECRET: apiSecret,
      NODE_USE_ENV_PROXY: "1",
    },
  }
);

const xpiFiles = fs
  .readdirSync(signedOutDir)
  .filter((f) => f.toLowerCase().endsWith(".xpi"));

if (xpiFiles.length === 0) {
  console.error("未在输出目录找到已签名的 .xpi 文件。");
  process.exit(1);
}

const signedXpi = path.join(signedOutDir, xpiFiles[0]);
const releaseXpi = path.join(rootDir, "release", "gemini-to-obsidian-firefox.xpi");
fs.mkdirSync(path.dirname(releaseXpi), { recursive: true });
fs.copyFileSync(signedXpi, releaseXpi);

console.log(`3/3 Done! Official Mozilla-signed XPI saved to:\n  ${releaseXpi}`);
