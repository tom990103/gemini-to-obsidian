import { App, normalizePath } from "obsidian";
import { sanitizeFilename } from "./markdown";

export async function ensureFolder(app: App, folderPath: string): Promise<void> {
  const normalized = normalizePath(folderPath);
  if (!normalized || normalized === ".") return;

  const parts = normalized.split("/");
  let current = "";
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    if (!app.vault.getAbstractFileByPath(current)) {
      await app.vault.createFolder(current);
    }
  }
}

export async function allocateUniquePath(
  app: App,
  folder: string,
  baseName: string,
  fallbackSuffix: string
): Promise<string> {
  const cleanFolder = normalizePath(folder);
  const first = normalizePath(`${cleanFolder}/${baseName}.md`);
  if (!app.vault.getAbstractFileByPath(first)) {
    return first;
  }

  const withSuffix = normalizePath(
    `${cleanFolder}/${baseName}-${sanitizeFilename(fallbackSuffix || "2", 16)}.md`
  );
  if (!app.vault.getAbstractFileByPath(withSuffix)) {
    return withSuffix;
  }

  let counter = 2;
  while (counter < 100) {
    const candidate = normalizePath(`${cleanFolder}/${baseName}-${counter}.md`);
    if (!app.vault.getAbstractFileByPath(candidate)) {
      return candidate;
    }
    counter++;
  }
  return normalizePath(`${cleanFolder}/${baseName}-${Date.now()}.md`);
}
