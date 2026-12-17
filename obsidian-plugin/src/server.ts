import * as http from "http";
import { ImportPayload, ImportResult, LanguageMode } from "./types";
import { getStrings } from "./i18n";

export interface ReceiverServerOptions {
  port: number;
  authToken: string;
  vaultName: string;
  pluginVersion: string;
  getLanguage?: () => LanguageMode;
  onImport: (payload: ImportPayload) => Promise<ImportResult>;
  onError?: (err: Error) => void;
}

const MAX_BODY_BYTES = 25 * 1024 * 1024; // 25 MB

export class LocalReceiverServer {
  private server: http.Server | null = null;
  private listeningPort: number | null = null;

  constructor(private options: ReceiverServerOptions) {}

  isRunning(): boolean {
    return this.server !== null && this.listeningPort !== null;
  }

  getPort(): number | null {
    return this.listeningPort;
  }

  async start(maxPortFallback = 10): Promise<number> {
    if (this.server) {
      await this.stop();
    }

    let lastError: Error | null = null;

    for (let offset = 0; offset < maxPortFallback; offset++) {
      const candidatePort = this.options.port + offset;
      if (candidatePort > 65535) break;

      const server = http.createServer((req, res) => {
        void this.handleRequest(req, res);
      });

      try {
        await new Promise<void>((resolve, reject) => {
          const onError = (err: Error) => {
            server.off("listening", onListening);
            reject(err);
          };
          const onListening = () => {
            server.off("error", onError);
            this.server = server;
            this.listeningPort = candidatePort;
            resolve();
          };

          server.once("error", onError);
          server.once("listening", onListening);
          server.listen(candidatePort, "127.0.0.1");
        });

        server.on("error", (err) => {
          this.options.onError?.(err);
        });
        return candidatePort;
      } catch (err) {
        const nodeErr = err as NodeJS.ErrnoException;
        lastError = nodeErr;
        try {
          server.close();
        } catch {
          // ignore close error
        }
        if (nodeErr.code !== "EADDRINUSE") {
          throw nodeErr;
        }
      }
    }

    throw lastError || new Error(this.strings().errPortsInUse(this.options.port));
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    const target = this.server;
    this.server = null;
    this.listeningPort = null;

    await new Promise<void>((resolve) => {
      target.close(() => resolve());
    });
  }

  private strings() {
    return getStrings(this.options.getLanguage?.() ?? "auto");
  }

  private setCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse): void {
    const origin = req.headers.origin;
    res.setHeader("Access-Control-Allow-Origin", origin || "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Obsidian-Token"
    );
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Vary", "Origin");
  }

  private sendJson(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    statusCode: number,
    data: unknown
  ): void {
    this.setCorsHeaders(req, res);
    res.statusCode = statusCode;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(data));
  }

  private checkAuth(req: http.IncomingMessage): boolean {
    const expected = (this.options.authToken || "").trim();
    if (!expected) return true;

    const headerToken = req.headers["x-obsidian-token"];
    if (typeof headerToken === "string" && headerToken === expected) {
      return true;
    }

    const auth = req.headers.authorization;
    if (typeof auth === "string" && auth === `Bearer ${expected}`) {
      return true;
    }

    return false;
  }

  private readJsonBody(req: http.IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let total = 0;

      req.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_BODY_BYTES) {
          reject(new Error(this.strings().errBodyTooLarge));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });

      req.on("end", () => {
        try {
          const raw = Buffer.concat(chunks).toString("utf-8");
          resolve(JSON.parse(raw));
        } catch {
          reject(new Error(this.strings().errInvalidJson));
        }
      });

      req.on("error", (err) => reject(err));
    });
  }

  private async handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    const urlPath = (req.url || "/").split("?")[0];

    if (req.method === "OPTIONS") {
      this.setCorsHeaders(req, res);
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method === "GET" && urlPath === "/health") {
      this.sendJson(req, res, 200, {
        ok: true,
        plugin: "gemini-to-obsidian",
        version: this.options.pluginVersion,
        vault: this.options.vaultName,
        port: this.listeningPort ?? this.options.port,
        requiresAuth: Boolean(this.options.authToken.trim()),
      });
      return;
    }

    if (req.method === "POST" && urlPath === "/import") {
      if (!this.checkAuth(req)) {
        this.sendJson(req, res, 401, {
          ok: false,
          error: this.strings().errAuthFailed,
        });
        return;
      }

      try {
        const body = (await this.readJsonBody(req)) as ImportPayload;
        const result = await this.options.onImport(body);
        this.sendJson(req, res, 200, result);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.sendJson(req, res, 400, { ok: false, error: message });
      }
      return;
    }

    this.sendJson(req, res, 404, {
      ok: false,
      error: this.strings().errRouteNotFound(req.method || "UNKNOWN", urlPath),
    });
  }
}
