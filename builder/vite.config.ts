import { execFileSync } from 'node:child_process';
import { defineConfig } from 'vite';
import manifest from '../package.json' with { type: 'json' };

const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();

// The builder is one static page: `npm run build` writes it to dist/, which the Pages workflow publishes. The
// schema is published beside it, so that an exported profile can name it.
export default defineConfig({
  base: './',
  publicDir: '../schema',
  define: { __BUILD__: JSON.stringify(`${manifest.version} · ${commit}`) },
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
