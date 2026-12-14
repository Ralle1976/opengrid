import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readBuildMeta } from './buildMeta';

const buildMeta = readBuildMeta();

function emitBuildMeta(): Plugin {
  return {
    name: 'opengrid-emit-build-meta',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'build-meta.json',
        source:
          JSON.stringify(
            {
              version: buildMeta.__APP_VERSION__,
              sha: buildMeta.__BUILD_SHA__,
              date: buildMeta.__BUILD_DATE__,
            },
            null,
            2
          ) + '\n',
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), emitBuildMeta()],
  // The import worker is a module worker, so the build has to leave it in module shape.
  worker: { format: 'es' },
  define: {
    // define injects raw code, so the values must be stringified to become string literals.
    __APP_VERSION__: JSON.stringify(buildMeta.__APP_VERSION__),
    __BUILD_SHA__: JSON.stringify(buildMeta.__BUILD_SHA__),
    __BUILD_DATE__: JSON.stringify(buildMeta.__BUILD_DATE__),
  },
});
