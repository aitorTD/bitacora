import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const here = fileURLToPath(new URL('.', import.meta.url));
// COPIA=file.json builds a page that carries its own logbook, for hosts where Supabase cannot be called
const copy = process.env.COPIA ? readFileSync(process.env.COPIA, 'utf8') : 'null';

/*
 * The trial version is a site of its own: it lives in this folder and only reads from ../src (the
 * species list, the logbook helpers, the map and the Supabase reader). Nothing there is changed.
 */
const inlineCss = {
  name: 'inline-css',
  transformIndexHtml: {
    order: 'post',
    handler(page, { bundle }){
      if (!bundle) return;
      const files = Object.values(bundle);
      const font = files.find(f => f.type === 'asset' && f.fileName.includes('figtree'));
      return {
        html: page.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+\.css)"[^>]*>/g, (_, name) => `<style>${bundle[name].source.replace(/url\((?:\.\/)?([\w.-]+)\)/g, 'url(./assets/$1)')}</style>`),
        tags: [{ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: './' + font.fileName, crossorigin: '' }, injectTo: 'head-prepend' }],
      };
    },
  },
};

export default defineConfig({
  root: here,
  base: './',                    // it also has to work inside a folder
  define: { __COPIA__: copy },
  envDir: resolve(here, '..'),
  publicDir: false,
  plugins: [inlineCss],
  server: { fs: { allow: [resolve(here, '..')] } },
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0,
    // a copy keeps the same file names from one publication to the next
    rollupOptions: copy === 'null' ? {} : { output: { assetFileNames: 'assets/[name][extname]', chunkFileNames: 'assets/[name].js', entryFileNames: 'assets/[name].js' } } },
  assetsInclude: ['**/*.bin'],
});
