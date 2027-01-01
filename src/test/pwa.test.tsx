import fs from "node:fs";
import path from "node:path";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppLaunchScreen, StandaloneBootSplash } from "@/components/AppLaunchScreen";
import {
  PWAInstallInstructionsDialog,
  SettingsPWAInstallControls,
  SidebarInstallButton,
} from "@/components/PWAInstallPrompt";
import {
  clearServiceWorkerPageCache,
  type BeforeInstallPromptEvent,
} from "@/hooks/use-pwa-install";

const publicDir = path.resolve(process.cwd(), "public");

describe("PWA manifest, icons, offline page, and service worker", () => {
  it("provides a valid web app manifest with standalone display and separate any/maskable icons", () => {
    const manifestPath = path.join(publicDir, "manifest.webmanifest");
    expect(fs.existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      id: string;
      name: string;
      short_name: string;
      start_url: string;
      scope: string;
      display: string;
      theme_color: string;
      background_color: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
      shortcuts?: Array<{ url: string; name: string }>;
    };

    expect(manifest.id).toBe("/");
    expect(manifest.name).toContain("Bibliosaurus");
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);

    const any192 = manifest.icons.find(
      (i) => i.sizes === "192x192" && i.purpose === "any" && i.type === "image/png",
    );
    const any512 = manifest.icons.find(
      (i) => i.sizes === "512x512" && i.purpose === "any" && i.type === "image/png",
    );
    const maskable512 = manifest.icons.find(
      (i) => i.sizes === "512x512" && i.purpose === "maskable" && i.type === "image/png",
    );

    expect(any192).toBeDefined();
    expect(any512).toBeDefined();
    expect(maskable512).toBeDefined();

    for (const icon of manifest.icons) {
      const iconFile = path.join(publicDir, icon.src.replace(/^\//, ""));
      expect(fs.existsSync(iconFile)).toBe(true);
      expect(fs.statSync(iconFile).size).toBeGreaterThan(1000);
    }

    expect(fs.existsSync(path.join(publicDir, "apple-touch-icon.png"))).toBe(true);
  });

  it("includes an offline fallback page and auth-safe service worker bypass rules", () => {
    const offlineHtml = fs.readFileSync(path.join(publicDir, "offline.html"), "utf8");
    expect(offlineHtml).toContain("You’re offline right now");
    expect(offlineHtml).toContain("/shelf");
    expect(offlineHtml).toContain("/pwa-192x192.png");

    const sw = fs.readFileSync(path.join(publicDir, "sw.js"), "utf8");
    expect(sw).toContain('request.method !== "GET"');
    expect(sw).toContain('request.headers.has("authorization")');
    expect(sw).toContain("/node_modules/");
    expect(sw).toContain("/@vite/");
    expect(sw).toContain("/api/");
    expect(sw).toContain("/_server");
    expect(sw).toContain("supabase.co");
    expect(sw).toContain("gutendex.com");
    expect(sw).toContain("CLEAR_PAGE_CACHE");
    expect(sw).toContain("/offline.html");
    expect(sw).toContain("!response.redirected");
  });
});

describe("PWA install prompt controls", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: originalMatchMedia,
    });
    delete (navigator as Navigator & { standalone?: boolean }).standalone;
    vi.restoreAllMocks();
  });

  it("triggers the browser install prompt when beforeinstallprompt is available", async () => {
    const promptSpy = vi.fn().mockResolvedValue(undefined);
    render(<SettingsPWAInstallControls />);

    expect(screen.getByRole("button", { name: /how to install/i })).toBeInTheDocument();

    const evt = new Event("beforeinstallprompt") as BeforeInstallPromptEvent;
    Object.assign(evt, {
      platforms: ["web"],
      prompt: promptSpy,
      userChoice: Promise.resolve({ outcome: "accepted" as const, platform: "web" }),
    });

    act(() => {
      window.dispatchEvent(evt);
    });

    const installBtn = await screen.findByRole("button", { name: /^install app$/i });
    fireEvent.click(installBtn);

    await waitFor(() => {
      expect(promptSpy).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/installed on this device/i)).toBeInTheDocument();
  });

  it("hides sidebar install button and shows standalone indicator when already installed", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(display-mode: standalone)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const { container } = render(<SidebarInstallButton />);
    expect(container.firstChild).toBeNull();

    render(<SettingsPWAInstallControls />);
    expect(screen.getByText(/running as installed app/i)).toBeInTheDocument();
  });

  it("shows iPhone/iPad, Android, and Desktop install instructions in the dialog", async () => {
    render(<SettingsPWAInstallControls />);
    fireEvent.click(screen.getByRole("button", { name: /how to install/i }));

    expect(
      await screen.findByRole("heading", { name: /install bibliosaurus/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /iphone \/ ipad/i }));
    expect(screen.getByText(/add to home screen/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /android/i }));
    expect(screen.getByText(/chrome on android/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /desktop/i }));
    expect(screen.getByText(/desktop browsers/i)).toBeInTheDocument();
  });

  it("posts CLEAR_PAGE_CACHE to the active service worker controller on account switch/logout", () => {
    const postMessage = vi.fn();
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { controller: { postMessage } },
    });

    clearServiceWorkerPageCache();
    expect(postMessage).toHaveBeenCalledWith({ type: "CLEAR_PAGE_CACHE" });
  });

  it("auto-selects the detected platform tab when the install dialog opens", async () => {
    const { rerender } = render(
      <PWAInstallInstructionsDialog
        open={false}
        onOpenChange={vi.fn()}
        platform="desktop"
        canPromptInstall={false}
        onPromptInstall={vi.fn().mockResolvedValue("unavailable")}
      />,
    );

    rerender(
      <PWAInstallInstructionsDialog
        open={true}
        onOpenChange={vi.fn()}
        platform="ios"
        canPromptInstall={false}
        onPromptInstall={vi.fn().mockResolvedValue("unavailable")}
      />,
    );

    expect(await screen.findByRole("tab", { name: /iphone \/ ipad/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText(/safari on iphone or ipad/i)).toBeInTheDocument();

    rerender(
      <PWAInstallInstructionsDialog
        open={true}
        onOpenChange={vi.fn()}
        platform="android"
        canPromptInstall={false}
        onPromptInstall={vi.fn().mockResolvedValue("unavailable")}
      />,
    );

    expect(screen.getByRole("tab", { name: /android/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(/chrome on android/i)).toBeInTheDocument();
  });
});

describe("App launch and loading experience", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: originalMatchMedia,
    });
    vi.useRealTimers();
  });

  it("renders an accessible branded loading screen with Lex", () => {
    render(
      <AppLaunchScreen
        message="Loading your adventure…"
        submessage="Lex is checking your bookshelf."
      />,
    );

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Bibliosaurus");
    expect(screen.getByAltText("Lex the reading dinosaur")).toBeInTheDocument();
    expect(screen.getByText("Loading your adventure…")).toBeInTheDocument();
    expect(screen.getByText("Lex is checking your bookshelf.")).toBeInTheDocument();
  });

  it("skips the standalone boot splash in a normal browser tab", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const { container } = render(<StandaloneBootSplash />);
    expect(container.firstChild).toBeNull();
  });

  it("shows the standalone boot splash once per session and dismisses it automatically", () => {
    vi.useFakeTimers();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(display-mode: standalone)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const { unmount } = render(
      <StandaloneBootSplash visibleDurationMs={200} fadeDurationMs={100} />,
    );
    expect(screen.getByTestId("standalone-boot-splash")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(screen.queryByTestId("standalone-boot-splash")).not.toBeInTheDocument();

    unmount();

    // Subsequent mounts within the same session should not replay the splash.
    render(<StandaloneBootSplash visibleDurationMs={200} fadeDurationMs={100} />);
    expect(screen.queryByTestId("standalone-boot-splash")).not.toBeInTheDocument();
  });
});
