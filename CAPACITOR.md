# Bibliosaurus — Native Mobile Setup (Capacitor)

Bibliosaurus uses **TanStack Start + Nitro (`node-server`)** with server-side API routes (`/api/lex-chat`, `/api/lex`, `/api/catalog`, `/api/book-text`, `/api/translate`, `/api/health`) and server functions (`family.functions.ts`, `lex.functions.ts`, `book-text.functions.ts`). Because `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` must remain strictly on the server, the Capacitor native shells load your **deployed HTTPS Bibliosaurus server** rather than bundling a disconnected static SPA.

This approach:

- Preserves the existing web application and PWA unchanged.
- Keeps the existing Supabase database architecture, authentication, and account switching intact.
- Keeps all API secrets safely on the server and avoids cross-origin issues.
- Delivers web UI and feature updates immediately to Android and iOS users whenever you redeploy the web app (native store rebuilds are only needed when updating native plugins, icons, splash screens, or permissions).

---

## Status

**Not yet ready for App Store / Google Play publication.**  
The configuration, native bridge, icons, splash sources, and offline shell are prepared. Before publishing, you must generate the `android/` and `ios/` projects, set your real reverse-domain `CAPACITOR_APP_ID`, point `CAPACITOR_SERVER_URL` to your production HTTPS deployment, and test on real Android and iOS devices.

---

## Prerequisites

- **Common:** Node.js `>= 22`, npm, deployed HTTPS URL for Bibliosaurus.
- **Android:** Android Studio (latest stable), JDK 21, Android SDK / Emulator or physical device.
- **iOS:** macOS with Xcode (latest stable), CocoaPods (`brew install cocoapods`), Apple Developer account (for physical devices & TestFlight / App Store).

---

## Environment Variables

Set these when syncing/building native shells (never commit secrets):

| Variable                    | Required                  | Description                                                                                                                                                                                 |
| --------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CAPACITOR_MODE`            | Optional                  | `remote` (default — loads your deployed Vercel HTTPS site) or `bundled` (packages local web assets into the native app binary for future use).                                              |
| `CAPACITOR_SERVER_URL`      | Yes in `remote` mode      | Your existing Vercel **HTTPS** production URL (e.g. `https://your-bibliosaurus.vercel.app`). Rejected if non-HTTPS unless `CAPACITOR_ALLOW_CLEARTEXT=true` is explicitly set for local dev. |
| `CAPACITOR_WEB_DIR`         | Optional (`bundled` mode) | Local static web output directory to package when `CAPACITOR_MODE=bundled`. Defaults to `.output/public`.                                                                                   |
| `CAPACITOR_APP_ID`          | Recommended               | Reverse-domain app identifier (Bundle ID / Application ID). Defaults to `com.bibliosaurus.app`.                                                                                             |
| `CAPACITOR_ALLOW_CLEARTEXT` | Dev only                  | Set to `true` **only** when testing against a local `http://` dev server. Leave unset/false in production.                                                                                  |
| `CAPACITOR_DEBUG`           | Dev only                  | Set to `true` to enable WebView debugging & Capacitor logs. Leave unset/false in production.                                                                                                |

---

## Exact Commands to Generate & Build Android and iOS

### 1. Generate the Native Platform Projects (run once)

```bash
npm install
npm run cap:add:android
npm run cap:add:ios
```

### 2. Generate Icons & Splash Screens from `resources/`

Source assets using the original Lex mascot are already prepared in `resources/` (`icon-only.png`, `icon-foreground.png`, `icon-background.png`, `splash.png`, `splash-dark.png`).

```bash
npm run cap:assets
```

### 3. Sync Configuration with Your Existing Vercel Production URL

Replace the URL and App ID with your real Vercel production URL and reverse-domain ID:

```bash
CAPACITOR_MODE=remote \
CAPACITOR_APP_ID="com.yourdomain.bibliosaurus" \
CAPACITOR_SERVER_URL="https://your-bibliosaurus.vercel.app" \
npm run cap:sync
```

> **Future option — packaging local web assets (`CAPACITOR_MODE=bundled`):**
> Run `npm run build` followed by `CAPACITOR_MODE=bundled npm run cap:sync` (or `npm run cap:sync:bundled`). Before shipping a bundled build, note that `/api/*` and `/_server` server functions cannot execute inside the mobile WebView locally — you must configure those client calls to target an HTTPS API host with CORS enabled and keep `GEMINI_API_KEY` / `SUPABASE_SERVICE_ROLE_KEY` strictly server-side.

> Verify the environment at any time with `npm run cap:doctor`.

### 4. Build & Run on Android

```bash
# Open in Android Studio to run on an emulator or physical device and configure signing
npm run cap:open:android

# Or build a debug APK from the command line (after generating android/):
cd android && ./gradlew assembleDebug

# Release App Bundle for Google Play (requires configured release keystore):
cd android && ./gradlew bundleRelease
```

### 5. Build & Run on iOS (macOS + Xcode required)

```bash
# Install CocoaPods dependencies if needed, then open in Xcode
cd ios/App && pod install && cd ../..
npm run cap:open:ios
```

In Xcode:

1. Select your **Team** under **Signing & Capabilities**.
2. Confirm the **Bundle Identifier** matches `CAPACITOR_APP_ID`.
3. Select a simulator or connected iPhone/iPad and click **Run**.
4. For TestFlight / App Store: **Product → Archive**.

---

## Supabase Auth Checklist

- In your Supabase project **Authentication → URL Configuration**, keep your deployed HTTPS origin listed under **Site URL** and **Redirect URLs**.
- Because the WebView runs directly on your deployed HTTPS origin, standard email/password login, child login, account switching, and password reset links work identically to the web app (using `localStorage` session persistence).
- Do **not** embed `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` in the mobile shell.

---

## Receiving Updates

- **Web content, Lex prompts, reading features, UI updates:** Deploy your web app as usual. Installed Android and iOS apps load the updated web app automatically on next reload/launch.
- **Native changes (Capacitor plugins, `capacitor.config.ts`, icons, splash screens, permissions):** Re-run `CAPACITOR_SERVER_URL=... npm run cap:sync`, rebuild in Android Studio / Xcode, and submit a new store build.

---

## Pre-Publication Testing Checklist

- [ ] Test cold launch, Lex splash screen, and status bar colors (light, sepia, dark themes) on real iOS and Android devices.
- [ ] Test offline launch (confirm `capacitor-www/offline.html` appears cleanly with Retry).
- [ ] Test Supabase sign-in, sign-up, account switching, guest/private mode, and child sign-in.
- [ ] Test Explore Library (live Gutendex), My Library, reader, offline saved public-domain books, highlights, notes, vocabulary, and Lex AI chat.
- [ ] Test Android hardware back button across Explore → Book → Reader and back to Dashboard.
- [ ] Verify Apple App Store (guideline 4.2 minimum functionality / kids category requirements if applicable) and Google Play Families Policy / privacy disclosures before submitting.
