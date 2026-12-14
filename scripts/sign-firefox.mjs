import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const firefoxDist = path.join(rootDir, "dist", "extension-firefox");
const signedOutDir = path.join(rootDir, "release", "firefox-signed");

const apiKey = process.env.AMO_JWT_ISSUER;
const apiSecret = process.env.AMO_JWT_SECRET;

if (!apiKey || !apiSecret) {
  console.log(
    [
      "请先设置 Mozilla AMO 开发者 API 凭据（免费获取：https://addons.mozilla.org/developers/addon/api/key/）：",
      "",
      '  $env:AMO_JWT_ISSUER="user:xxxxxxx:xxx"',
      '  $env:AMO_JWT_SECRET="xxxxxxxxxxxxxxxx"',
      "  node scripts/sign-firefox.mjs",
      "",
      "或者直接手动上传 release/gemini-to-obsidian-firefox.xpi 到：",
      "  https://addons.mozilla.org/developers/addon/submit/distribution",
      "选择「On your own（自用分发）」即可 1-5 分钟拿到官方签名的永久 .xpi 文件。",
    ].join("\n")
  );
  process.exit(1);
}

console.log("Building Firefox extension...");
execSync(`node "${path.join(__dirname, "build-extensions.mjs")}"`, {
  stdio: "inherit",
});

console.log("Signing unlisted permanent XPI via Mozilla AMO (web-ext)...");
execSync(
  `npx --yes web-ext sign --channel=unlisted --source-dir="${firefoxDist}" --artifacts-dir="${signedOutDir}" --api-key="${apiKey}" --api-secret="${apiSecret}"`,
  { stdio: "inherit" }
);

console.log(`\nSigned permanent Firefox XPI saved in: ${signedOutDir}`);
