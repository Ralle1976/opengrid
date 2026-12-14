/// <reference types="vite/client" />

// The build env of the workbench. Vite inlines the VITE_* variables it finds
// in the environment or in .env files; an unset variable hides the feature it
// drives (legal links, hub link) and leaves the locale at the browser default.
interface ImportMetaEnv {
  readonly VITE_DEFAULT_LOCALE?: string;
  readonly VITE_LEGAL_IMPRINT_URL?: string;
  readonly VITE_LEGAL_PRIVACY_URL?: string;
  readonly VITE_HUB_URL?: string;
}

// Injected statically at build time via Vite `define` (see buildMeta.ts at the repo root).
declare const __APP_VERSION__: string;
declare const __BUILD_SHA__: string;
declare const __BUILD_DATE__: string;
