import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getNativePlatform, isNativeApp } from "@/lib/native-bridge";

const rootDir = process.cwd();

describe("Capacitor native integration readiness", () => {
  const originalServerUrl = process.env["CAPACITOR_SERVER_URL"];
  const originalCleartext = process.env["CAPACITOR_ALLOW_CLEARTEXT"];
  const originalAppId = process.env["CAPACITOR_APP_ID"];
  const originalMode = process.env["CAPACITOR_MODE"];
  const originalWebDir = process.env["CAPACITOR_WEB_DIR"];

  afterEach(() => {
    vi.resetModules();
    if (originalServerUrl === undefined) delete process.env["CAPACITOR_SERVER_URL"];
    else process.env["CAPACITOR_SERVER_URL"] = originalServerUrl;
    if (originalCleartext === undefined) delete process.env["CAPACITOR_ALLOW_CLEARTEXT"];
    else process.env["CAPACITOR_ALLOW_CLEARTEXT"] = originalCleartext;
    if (originalAppId === undefined) delete process.env["CAPACITOR_APP_ID"];
    else process.env["CAPACITOR_APP_ID"] = originalAppId;
    if (originalMode === undefined) delete process.env["CAPACITOR_MODE"];
    else process.env["CAPACITOR_MODE"] = originalMode;
    if (originalWebDir === undefined) delete process.env["CAPACITOR_WEB_DIR"];
    else process.env["CAPACITOR_WEB_DIR"] = originalWebDir;
  });

  it("provides valid default config, dedicated webDir, HTTPS defaults, and splash/status settings", async () => {
    delete process.env["CAPACITOR_SERVER_URL"];
    delete process.env["CAPACITOR_ALLOW_CLEARTEXT"];
    delete process.env["CAPACITOR_APP_ID"];
    delete process.env["CAPACITOR_MODE"];
    delete process.env["CAPACITOR_WEB_DIR"];

    const mod = await import("../../capacitor.config");
    const cfg = mod.default;

    expect(cfg.appId).toBe("com.bibliosaurus.app");
    expect(cfg.appName).toBe("Bibliosaurus");
    expect(cfg.webDir).toBe("capacitor-www");
    expect(cfg.backgroundColor).toBe("#fcf5e6");
    expect(cfg.server?.cleartext).toBe(false);
    expect(cfg.server?.errorPath).toBe("offline.html");
    expect(cfg.server?.androidScheme).toBe("https");
    expect(cfg.android?.allowMixedContent).toBe(false);
    expect(cfg.android?.webContentsDebuggingEnabled).toBe(false);
    expect(cfg.ios?.contentInset).toBe("automatic");
    expect(cfg.plugins?.SplashScreen?.launchAutoHide).toBe(false);
  });

  it("accepts a valid HTTPS server URL and scopes allowNavigation strictly to that host", async () => {
    process.env["CAPACITOR_MODE"] = "remote";
    process.env["CAPACITOR_SERVER_URL"] = "https://books.example.com/app";
    process.env["CAPACITOR_APP_ID"] = "com.example.bibliosaurus";
    delete process.env["CAPACITOR_ALLOW_CLEARTEXT"];

    const mod = await import("../../capacitor.config");
    const cfg = mod.default;

    expect(cfg.appId).toBe("com.example.bibliosaurus");
    expect(cfg.webDir).toBe("capacitor-www");
    expect(cfg.server?.url).toBe("https://books.example.com");
    expect(cfg.server?.allowNavigation).toEqual(["books.example.com"]);
    expect(cfg.server?.cleartext).toBe(false);
  });

  it("supports bundled local web assets mode without setting server.url", async () => {
    process.env["CAPACITOR_MODE"] = "bundled";
    process.env["CAPACITOR_SERVER_URL"] = "https://books.example.com";
    delete process.env["CAPACITOR_WEB_DIR"];

    const mod = await import("../../capacitor.config");
    const cfg = mod.default;

    expect(cfg.webDir).toBe(".output/public");
    expect(cfg.server?.url).toBeUndefined();
    expect(cfg.server?.allowNavigation).toBeUndefined();
  });

  it("rejects invalid CAPACITOR_MODE values", async () => {
    process.env["CAPACITOR_MODE"] = "hybrid";
    await expect(import("../../capacitor.config")).rejects.toThrow(/CAPACITOR_MODE/i);
  });

  it("rejects insecure http:// server URLs unless CAPACITOR_ALLOW_CLEARTEXT=true", async () => {
    process.env["CAPACITOR_SERVER_URL"] = "http://example.com";
    delete process.env["CAPACITOR_ALLOW_CLEARTEXT"];

    await expect(import("../../capacitor.config")).rejects.toThrow(/https:\/\//i);
  });

  it("rejects server URLs containing embedded credentials", async () => {
    process.env["CAPACITOR_SERVER_URL"] = "https://user:pass@example.com";

    await expect(import("../../capacitor.config")).rejects.toThrow(/credentials/i);
  });

  it("includes native shell fallback HTML and Lex source icon/splash assets", () => {
    for (const relPath of [
      "capacitor-www/index.html",
      "capacitor-www/offline.html",
      "capacitor-www/lex-icon.png",
      "resources/icon-only.png",
      "resources/icon-foreground.png",
      "resources/icon-background.png",
      "resources/splash.png",
      "resources/splash-dark.png",
      "CAPACITOR.md",
    ]) {
      const fullPath = path.join(rootDir, relPath);
      expect(fs.existsSync(fullPath), relPath).toBe(true);
      expect(fs.statSync(fullPath).size, relPath).toBeGreaterThan(200);
    }

    const offlineHtml = fs.readFileSync(path.join(rootDir, "capacitor-www/offline.html"), "utf8");
    expect(offlineHtml).toContain("Can’t reach Bibliosaurus");
    expect(offlineHtml).toContain("./lex-icon.png");
  });

  it("safely reports non-native web platform inside browser/jsdom environments", () => {
    expect(isNativeApp()).toBe(false);
    expect(getNativePlatform()).toBe("web");
  });
});
