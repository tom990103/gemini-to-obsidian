import { App, moment, normalizePath } from "obsidian";

export interface DailyNoteConfig {
  enabled: boolean;
  folder: string;
  format: string;
  template: string;
  source: "periodic-notes" | "daily-notes" | "none";
}

interface InternalPluginsHost {
  internalPlugins?: {
    getPluginById?: (id: string) => {
      enabled?: boolean;
      instance?: {
        options?: {
          folder?: string;
          format?: string;
          template?: string;
        };
      };
    } | null;
  };
  plugins?: {
    getPlugin?: (id: string) => {
      settings?: {
        daily?: {
          enabled?: boolean;
          folder?: string;
          format?: string;
          template?: string;
        };
      };
    } | null;
  };
}

/**
 * Automatically read daily note folder/format/template from Obsidian's
 * Periodic Notes plugin (if enabled) or built-in Daily Notes core plugin.
 */
export function resolveDailyNoteConfig(app: App): DailyNoteConfig {
  const host = app as unknown as InternalPluginsHost;

  const periodicDaily = host.plugins?.getPlugin?.("periodic-notes")?.settings?.daily;
  if (periodicDaily && periodicDaily.enabled) {
    return {
      enabled: true,
      folder: (periodicDaily.folder || "").trim(),
      format: (periodicDaily.format || "YYYY-MM-DD").trim(),
      template: (periodicDaily.template || "").trim(),
      source: "periodic-notes",
    };
  }

  const coreDaily = host.internalPlugins?.getPluginById?.("daily-notes");
  if (coreDaily && coreDaily.enabled) {
    const coreOpts = coreDaily.instance?.options || {};
    return {
      enabled: true,
      folder: (coreOpts.folder || "").trim(),
      format: (coreOpts.format || "YYYY-MM-DD").trim(),
      template: (coreOpts.template || "").trim(),
      source: "daily-notes",
    };
  }

  return {
    enabled: false,
    folder: "",
    format: "YYYY-MM-DD",
    template: "",
    source: "none",
  };
}

export function resolveTodayDailyNotePath(
  app: App,
  now = new Date()
): { path: string | null; config: DailyNoteConfig } {
  const config = resolveDailyNoteConfig(app);
  if (!config.enabled) {
    return { path: null, config };
  }

  const formatted = moment(now).format(config.format || "YYYY-MM-DD");
  const rawPath = config.folder
    ? `${config.folder}/${formatted}.md`
    : `${formatted}.md`;

  return {
    path: normalizePath(rawPath),
    config,
  };
}
