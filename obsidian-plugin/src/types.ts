export interface ConversationRound {
  index: number;
  user: string;
  assistant: string;
}

export interface ImportPayload {
  geminiId: string;
  title: string;
  sourceUrl: string;
  exportedAt?: string;
  rounds: ConversationRound[];
  hasSummary: boolean;
  summaryMarkdown?: string;
}

export interface ImportResult {
  ok: true;
  archivePath: string;
  summaryPath: string | null;
  isIncrementalUpdate: boolean;
  addedRounds: number;
  totalRounds: number;
  summaryUpdated: boolean;
  dailyNoteUpdated: boolean;
}

export type OpenAfterImportMode = "summary" | "archive" | "none";
export type LanguageMode = "auto" | "zh" | "en";

export interface GeminiToObsidianSettings {
  language: LanguageMode;
  serverEnabled: boolean;
  port: number;
  authToken: string;
  archiveFolder: string;
  summaryFolder: string;
  createSkeletonWhenNoSummary: boolean;
  openAfterImport: OpenAfterImportMode;
  collapseAssistantCallout: boolean;
  appendToDailyNote: boolean;
  dailyNoteInsertMarker: string;
}

export const DEFAULT_SETTINGS: GeminiToObsidianSettings = {
  language: "auto",
  serverEnabled: true,
  port: 27125,
  authToken: "",
  archiveFolder: "Gemini/原始对话",
  summaryFolder: "Gemini/笔记",
  createSkeletonWhenNoSummary: true,
  openAfterImport: "summary",
  collapseAssistantCallout: false,
  appendToDailyNote: false,
  dailyNoteInsertMarker: "Gemini会话智能提取",
};
