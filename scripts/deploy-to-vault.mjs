import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const pluginDir = path.join(rootDir, "obsidian-plugin");

const targetVault = process.argv[2];
if (!targetVault) {
  console.error(
    '请传入目标 Obsidian 库路径，例如：\n  node scripts/deploy-to-vault.mjs "C:\\Path\\To\\YourVault"'
  );
  process.exit(1);
}
const targetPluginDir = path.join(
  targetVault,
  ".obsidian",
  "plugins",
  "gemini-to-obsidian"
);

console.log("Building Obsidian plugin...");
execSync("npm run build", { cwd: pluginDir, stdio: "inherit" });

fs.mkdirSync(targetPluginDir, { recursive: true });

for (const file of ["main.js", "manifest.json", "styles.css"]) {
  const src = path.join(pluginDir, file);
  const dest = path.join(targetPluginDir, file);
  fs.copyFileSync(src, dest);
}

console.log(`Deployed Obsidian plugin to: ${targetPluginDir}`);
