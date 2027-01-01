import type { CapacitorConfig } from "@capacitor/cli";

const DEFAULT_APP_ID = "com.bibliosaurus.app";
const DEFAULT_APP_NAME = "Bibliosaurus";
const allowCleartext = process.env["CAPACITOR_ALLOW_CLEARTEXT"] === "true";
const enableDebug = process.env["CAPACITOR_DEBUG"] === "true";
const appId = process.env["CAPACITOR_APP_ID"]?.trim() || DEFAULT_APP_ID;
const requestedMode = process.env["CAPACITOR_MODE"]?.trim().toLowerCase();
const bundledWebDir = process.env["CAPACITOR_WEB_DIR"]?.trim() || ".output/public";

/**
 * Validates the hosted Bibliosaurus HTTPS URL (e.g. your Vercel production URL)
 * loaded by the native WebView in remote mode. Keeping the app pointed at the
 * deployed HTTPS origin preserves server-side API routes (/api/lex-chat,
 * /api/catalog, /api/book-text, /api/translate), server functions, and secret
 * isolation while delivering web updates automatically.
 */
function parseServerUrl(raw: string | undefined): URL | undefined {
  const value = raw?.trim();
  if (!value) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid CAPACITOR_SERVER_URL: "${value}" is not a valid URL.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error("CAPACITOR_SERVER_URL must not contain embedded credentials.");
  }

  const isHttps = parsed.protocol === "https:";
  const isLocalHttp = allowCleartext && parsed.protocol === "http:";
  if (!isHttps && !isLocalHttp) {
    throw new Error(
      "CAPACITOR_SERVER_URL must use https:// (set CAPACITOR_ALLOW_CLEARTEXT=true only for local http:// testing).",
    );
  }

  return parsed;
}

if (requestedMode && requestedMode !== "remote" && requestedMode !== "bundled") {
  throw new Error(`Invalid CAPACITOR_MODE: "${requestedMode}". Expected "remote" or "bundled".`);
}

const isBundledMode = requestedMode === "bundled";
const serverUrl = isBundledMode ? undefined : parseServerUrl(process.env["CAPACITOR_SERVER_URL"]);

const config: CapacitorConfig = {
  appId,
  appName: DEFAULT_APP_NAME,
  // Remote mode (Vercel HTTPS) bundles only the lightweight offline shell.
  // Bundled mode packages local static build assets (default: .output/public).
  webDir: isBundledMode ? bundledWebDir : "capacitor-www",
  backgroundColor: "#fcf5e6",
  loggingBehavior: enableDebug ? "debug" : "none",
  server: {
    androidScheme: "https",
    iosScheme: "capacitor",
    cleartext: allowCleartext,
    errorPath: "offline.html",
    ...(serverUrl
      ? {
          url: serverUrl.origin,
          allowNavigation: [serverUrl.hostname],
        }
      : {}),
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: false,
      launchFadeOutDuration: 260,
      backgroundColor: "#fcf5e6",
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: "LIGHT",
      backgroundColor: "#fcf5e6",
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#fcf5e6",
    webContentsDebuggingEnabled: enableDebug,
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#fcf5e6",
    limitsNavigationsToAppBoundDomains: false,
    preferredContentMode: "mobile",
  },
};

export default config;
