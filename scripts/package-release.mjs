import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const pluginDir = path.join(rootDir, "obsidian-plugin");
const distDir = path.join(rootDir, "dist");
const releaseDir = path.join(rootDir, "release");

console.log("1/3 Building browser extensions...");
execSync(`node "${path.join(__dirname, "build-extensions.mjs")}"`, {
  stdio: "inherit",
});

console.log("2/3 Building Obsidian plugin...");
execSync("npm run build", { cwd: pluginDir, stdio: "inherit" });

console.log("3/3 Assembling standalone release artifacts...");
fs.rmSync(releaseDir, { recursive: true, force: true });

// Standalone Obsidian plugin folder (ready to copy into any <Vault>/.obsidian/plugins/)
const standalonePluginDir = path.join(
  releaseDir,
  "obsidian-plugin",
  "gemini-to-obsidian"
);
fs.mkdirSync(standalonePluginDir, { recursive: true });

for (const file of ["main.js", "manifest.json", "styles.css"]) {
  const src = path.join(pluginDir, file);
  fs.copyFileSync(src, path.join(standalonePluginDir, file));
  // Also place top-level copies in release/ for direct GitHub Release / BRAT upload
  fs.copyFileSync(src, path.join(releaseDir, file));
}

function zipFolder(sourceFolder, zipPath) {
  if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });
  // Use Windows PowerShell Compress-Archive (built-in, zero external dependencies)
  const cmd = `powershell -NoProfile -Command "Compress-Archive -Path '${sourceFolder}\\*' -DestinationPath '${zipPath}' -Force"`;
  execSync(cmd, { stdio: "inherit" });
}

zipFolder(
  path.join(releaseDir, "obsidian-plugin"),
  path.join(releaseDir, "gemini-to-obsidian-plugin.zip")
);
zipFolder(
  path.join(distDir, "extension-chrome-edge"),
  path.join(releaseDir, "gemini-to-obsidian-chrome-edge.zip")
);

const firefoxZip = path.join(releaseDir, "gemini-to-obsidian-firefox.zip");
const firefoxXpi = path.join(releaseDir, "gemini-to-obsidian-firefox.xpi");
zipFolder(path.join(distDir, "extension-firefox"), firefoxZip);
fs.copyFileSync(firefoxZip, firefoxXpi);

console.log(`\nRelease artifacts ready in: ${releaseDir}`);
