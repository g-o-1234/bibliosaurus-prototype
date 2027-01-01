import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { DEMO_MODE } from "@/lib/demo-mode";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

import fs from "node:fs";

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  try {
    return await next();
  } catch (error) {
    if (process.env["NODE_ENV"] !== "production") {
      try {
        const stack = error instanceof Error ? error.stack : "";
        fs.appendFileSync(
          "/tmp/start-error.log",
          `[${new Date().toISOString()}] Error: ${String(error)}\nStack: ${stack}\n\n`,
        );
      } catch {
        // ignore filesystem logging errors
      }
    }
    // Never intercept server functions or JSON API calls with HTML error pages
    const isServerFnOrJson =
      request?.headers.get("accept")?.includes("application/json") ||
      (request?.url && new URL(request.url).pathname.startsWith("/_server"));
    if (isServerFnOrJson || (error != null && typeof error === "object" && "statusCode" in error)) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  functionMiddleware: DEMO_MODE ? [] : [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
