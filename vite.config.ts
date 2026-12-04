import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'inject-sw-precache',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          const swPath = path.join(distDir, 'sw.js');
          if (!fs.existsSync(swPath)) return;

          const precache = [
            './',
            './index.html',
            './manifest.webmanifest',
            './icon-180.png',
            './icon-192.png',
            './icon-512.png',
            './icon-512-maskable.png',
            './icon.svg',
          ];

          const assetsDir = path.join(distDir, 'assets');
          if (fs.existsSync(assetsDir)) {
            for (const file of fs.readdirSync(assetsDir)) {
              if (/\.(js|css|svg|png|woff2?)$/i.test(file)) {
                precache.push(`./assets/${file}`);
              }
            }
          }

          const buildTag = `vault-shell-${Date.now().toString(36)}`;
          let swCode = fs.readFileSync(swPath, 'utf8');
          swCode = swCode.replace(
            /const CACHE_NAME = '[^']+';/,
            `const CACHE_NAME = '${buildTag}';`
          );
          swCode = swCode.replace(
            /\/\*__PRECACHE_START__\*\/[\s\S]*?\/\*__PRECACHE_END__\*\//,
            JSON.stringify(precache, null, 2)
          );
          fs.writeFileSync(swPath, swCode, 'utf8');
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
