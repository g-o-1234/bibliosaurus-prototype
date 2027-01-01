import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

export type NativePlatform = "android" | "ios" | "web";

/**
 * Returns true when Bibliosaurus is running inside a Capacitor native shell
 * (Android or iOS). Always false on SSR, desktop browsers, and installed PWAs.
 */
export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getNativePlatform(): NativePlatform {
  if (!isNativeApp()) return "web";
  const platform = Capacitor.getPlatform();
  if (platform === "android" || platform === "ios") return platform;
  return "web";
}

/**
 * Syncs native status bar text/icon polarity and background color with the
 * active Bibliosaurus reader theme (light cream, sepia, or dark forest green).
 */
export async function syncNativeStatusBarTheme(theme?: "light" | "sepia" | "dark"): Promise<void> {
  if (!isNativeApp()) return;

  const activeTheme =
    theme ??
    (document.body?.dataset["activeReaderTheme"] === "dark"
      ? "dark"
      : document.body?.dataset["activeReaderTheme"] === "sepia"
        ? "sepia"
        : "light");

  const backgroundColor =
    activeTheme === "dark" ? "#152a1d" : activeTheme === "sepia" ? "#f4ead5" : "#fcf5e6";
  const style = activeTheme === "dark" ? Style.Dark : Style.Light;

  try {
    await StatusBar.setStyle({ style });
    if (getNativePlatform() === "android") {
      await StatusBar.setBackgroundColor({ color: backgroundColor });
    }
  } catch {
    /* StatusBar plugin may be unavailable on older OS/emulator builds */
  }
}

/**
 * Hides the native Capacitor launch splash screen once the web UI is interactive.
 */
export async function hideNativeSplashScreen(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 260 });
  } catch {
    /* ignore if splash is already hidden or plugin unavailable */
  }
}

/**
 * Attaches Android hardware back button handling so navigation respects
 * Bibliosaurus's context-aware history stack before exiting the app.
 */
export async function registerNativeBackButton(onNavigateBack: () => boolean): Promise<() => void> {
  if (getNativePlatform() !== "android") return () => undefined;

  try {
    const handle = await CapacitorApp.addListener("backButton", () => {
      const handled = onNavigateBack();
      if (!handled) {
        void CapacitorApp.exitApp();
      }
    });
    return () => {
      void handle.remove();
    };
  } catch {
    return () => undefined;
  }
}
