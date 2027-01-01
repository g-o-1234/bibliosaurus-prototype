import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

import fs from "node:fs";
import { isSupportedBilingualTarget } from "./lib/bilingual";
import { translatePassageBatch } from "./lib/bilingual.server";
import { loadBookText } from "./lib/book-text-loader";
import { DEMO_MODE } from "./lib/demo-mode";
import { getSupabaseServerConfigStatus } from "./lib/family-auth.server";
import { WORD_LANGUAGES } from "./lib/lex";
import { handleLexChatRequest } from "./lib/lex-chat.server";
import { lookupPublicWord } from "./lib/lex.server";
import { CatalogUnavailableError, queryCatalog, queryCatalogById } from "./server/catalog-service";

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);

      if (
        url.pathname === "/api/health" &&
        (request.method === "GET" || request.method === "HEAD")
      ) {
        const supabaseStatus = getSupabaseServerConfigStatus();
        const body =
          request.method === "HEAD"
            ? null
            : JSON.stringify({
                ok: true,
                status: "ok",
                timestamp: new Date().toISOString(),
                uptimeSeconds: Math.round(process.uptime()),
                mode: DEMO_MODE ? "demo" : "supabase",
                services: {
                  geminiConfigured: Boolean(process.env["GEMINI_API_KEY"]?.trim()),
                  supabaseServerConfigured: supabaseStatus.configured,
                },
              });
        return new Response(body, {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
          },
        });
      }

      if (url.pathname === "/api/catalog") {
        try {
          const idParam = url.searchParams.get("id");
          if (idParam !== null) {
            const bookId = Number(idParam);
            if (!Number.isInteger(bookId) || bookId <= 0 || bookId > 10_000_000) {
              return new Response(JSON.stringify({ error: "Invalid book id" }), {
                status: 400,
                headers: { "content-type": "application/json" },
              });
            }
            const book = await queryCatalogById(bookId);
            if (!book) {
              return new Response(JSON.stringify({ error: "Book not found." }), {
                status: 404,
                headers: { "content-type": "application/json" },
              });
            }
            return new Response(JSON.stringify(book), {
              status: 200,
              headers: {
                "content-type": "application/json",
                "cache-control": "public, max-age=1800",
              },
            });
          }

          const page = await queryCatalog(url.searchParams);
          return new Response(JSON.stringify(page), {
            status: 200,
            headers: {
              "content-type": "application/json",
              "cache-control": "public, max-age=300",
            },
          });
        } catch (err) {
          const status = err instanceof CatalogUnavailableError ? 503 : 500;
          const message =
            err instanceof Error
              ? err.message
              : "The live library could not be reached. Please try again in a moment.";
          return new Response(JSON.stringify({ error: message }), {
            status,
            headers: { "content-type": "application/json" },
          });
        }
      }

      if (url.pathname === "/api/book-text") {
        const bookId = Number(url.searchParams.get("id"));
        if (!Number.isInteger(bookId) || bookId <= 0 || bookId > 10_000_000) {
          return new Response(
            JSON.stringify({ ok: false, kind: "missing", error: "Invalid book id" }),
            {
              status: 400,
              headers: { "content-type": "application/json" },
            },
          );
        }
        const result = await loadBookText(bookId);
        return new Response(JSON.stringify(result), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": result.ok ? "public, max-age=3600" : "no-store",
          },
        });
      }

      if (url.pathname === "/api/lex") {
        const word = (url.searchParams.get("word") ?? "").trim();
        const mode = url.searchParams.get("mode") === "translate" ? "translate" : "define";
        const from = url.searchParams.get("from") ?? "en";
        const to = url.searchParams.get("to") ?? "es";
        if (!word || word.length > 60 || !/^[\p{L}\p{M}'’-]+$/u.test(word)) {
          return new Response(
            JSON.stringify({
              ok: false,
              kind: "missing",
              message: "Type one word, without spaces or numbers.",
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }
        if (
          ![from, to].every((code) => WORD_LANGUAGES.some((l) => l.code === code)) ||
          (mode === "translate" && from === to)
        ) {
          return new Response(
            JSON.stringify({
              ok: false,
              kind: "missing",
              message: "Choose a supported language pair.",
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }
        if (mode === "define" && !/^[a-z'’-]+$/i.test(word)) {
          return new Response(
            JSON.stringify({
              ok: false,
              kind: "missing",
              message: "Definitions use English words. Choose Translate for another language.",
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }
        const result = await lookupPublicWord({
          word: word.toLowerCase(),
          mode,
          from,
          to,
        });
        return new Response(JSON.stringify(result), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": result.ok ? "public, max-age=86400" : "no-store",
          },
        });
      }

      if (url.pathname === "/api/lex-chat") {
        return await handleLexChatRequest(request);
      }

      if (url.pathname === "/api/translate" && request.method === "POST") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return new Response(
            JSON.stringify({ ok: false, kind: "unavailable", message: "Invalid JSON payload." }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }
        const payload = body as {
          segments?: unknown;
          from?: unknown;
          to?: unknown;
        };
        const rawSegments = Array.isArray(payload?.segments) ? payload.segments : null;
        const from =
          typeof payload?.from === "string" &&
          /^(auto|[a-z]{2,3}(-[A-Za-z]{2,4})?)$/.test(payload.from.trim())
            ? payload.from.trim()
            : "auto";
        const to = typeof payload?.to === "string" ? payload.to.trim() : "";

        if (!rawSegments || rawSegments.length === 0 || rawSegments.length > 60) {
          return new Response(
            JSON.stringify({
              ok: false,
              kind: "unavailable",
              message: "Provide between 1 and 60 text segments to translate.",
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }
        if (!isSupportedBilingualTarget(to)) {
          return new Response(
            JSON.stringify({
              ok: false,
              kind: "unavailable",
              message: "Choose a supported target translation language.",
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }

        const segments = rawSegments.map((s) => (typeof s === "string" ? s.slice(0, 3000) : ""));
        const result = await translatePassageBatch({ segments, from, to });
        return new Response(JSON.stringify(result), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
          },
        });
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      if (process.env["NODE_ENV"] !== "production") {
        try {
          const stack = error instanceof Error ? error.stack : "";
          fs.appendFileSync(
            "/tmp/server-error.log",
            `[${new Date().toISOString()}] Server fetch error: ${String(error)}\nStack: ${stack}\n\n`,
          );
        } catch {
          // ignore filesystem logging errors
        }
      }
      console.error(error);
      const isJson =
        request.headers.get("accept")?.includes("application/json") ||
        new URL(request.url).pathname.startsWith("/_server");
      if (isJson) {
        const message =
          process.env["NODE_ENV"] === "production" ? "Internal server error" : String(error);
        return new Response(JSON.stringify({ error: message }), {
          status: 500,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
