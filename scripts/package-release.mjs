import fs from "fs";
import path from "path";
import zlib from "zlib";
import { execSync } from "child_process";
import { fileURLToPath } from "url";
import { crc32 } from "./crc32.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const pluginDir = path.join(rootDir, "obsidian-plugin");
const distDir = path.join(rootDir, "dist");
const releaseDir = path.join(rootDir, "release");

// Ensure root manifest.json (used by BRAT) stays in sync with obsidian-plugin/manifest.json
const rootManifest = JSON.parse(
  fs.readFileSync(path.join(rootDir, "manifest.json"), "utf-8")
);
const pluginManifest = JSON.parse(
  fs.readFileSync(path.join(pluginDir, "manifest.json"), "utf-8")
);
if (rootManifest.version !== pluginManifest.version) {
  throw new Error(
    `Version mismatch: root manifest.json (${rootManifest.version}) !== obsidian-plugin/manifest.json (${pluginManifest.version})`
  );
}

// Pure Node.js ZIP writer that ALWAYS uses POSIX forward slashes ('/')
// so Mozilla AMO & cross-platform unzippers accept every archive cleanly.

function collectFiles(baseDir, currentDir = baseDir, list = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(baseDir, fullPath, list);
    } else if (entry.isFile()) {
      const relPosix = path
        .relative(baseDir, fullPath)
        .split(path.sep)
        .join("/");
      list.push({ fullPath, relPosix });
    }
  }
  return list;
}

function zipFolder(sourceFolder, zipPath) {
  if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });
  const files = collectFiles(sourceFolder).sort((a, b) =>
    a.relPosix.localeCompare(b.relPosix)
  );

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { fullPath, relPosix } of files) {
    const data = fs.readFileSync(fullPath);
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const nameBuf = Buffer.from(relPosix, "utf-8");
    const checksum = crc32(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // local file header sig
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // central dir sig
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0x5421, 14); // mod date
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(zipPath, Buffer.concat([...localParts, centralDirBuf, eocd]));
}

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
