import React from 'react';

// The three globals are injected statically at build time via Vite `define`
// (see buildMeta.ts); the badge shows what the running bundle was built from
// without any network request.
export const BuildVersion: React.FC = () => (
  <span className="og-build-version" title={`Built ${__BUILD_DATE__}`}>
    v{__APP_VERSION__} · {__BUILD_SHA__}
  </span>
);
