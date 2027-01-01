import { useEffect } from "react";
import {
  getNativePlatform,
  hideNativeSplashScreen,
  isNativeApp,
  registerNativeBackButton,
  syncNativeStatusBarTheme,
} from "@/lib/native-bridge";

/**
 * Initializes Capacitor native behavior when Bibliosaurus runs inside Android
 * or iOS WebViews. Renders nothing and exits immediately on web/PWA/SSR.
 */
export function NativeAppBootstrap() {
  useEffect(() => {
    if (!isNativeApp()) return;

    document.documentElement.dataset["capacitorPlatform"] = getNativePlatform();

    void syncNativeStatusBarTheme();
    const splashTimer = window.setTimeout(() => {
      void hideNativeSplashScreen();
    }, 120);

    // Keep native status bar matched when the user switches Light/Sepia/Dark reader themes.
    const observer = new MutationObserver(() => {
      void syncNativeStatusBarTheme();
    });
    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ["data-active-reader-theme"],
      });
    }

    let disposeBackButton: (() => void) | undefined;
    let cancelled = false;

    void registerNativeBackButton(() => {
      const path = window.location.pathname;
      if (path === "/" || path === "/dashboard" || path === "/auth") {
        return false;
      }
      if (window.history.length > 1) {
        window.history.back();
        return true;
      }
      return false;
    }).then((cleanup) => {
      if (cancelled) cleanup();
      else disposeBackButton = cleanup;
    });

    return () => {
      cancelled = true;
      window.clearTimeout(splashTimer);
      observer.disconnect();
      disposeBackButton?.();
    };
  }, []);

  return null;
}
