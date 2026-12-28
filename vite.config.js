import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// /admin is a separate page; in development serve it at /admin too, as Vercel does with cleanUrls
const adminRoute = {
  name: 'admin-route',
  configureServer(server){
    server.middlewares.use((req, _res, next) => { if (req.url === '/admin' || req.url === '/admin/') req.url = '/admin.html'; if (req.url === '/album' || req.url === '/album/') req.url = '/album.html'; next(); });
  },
};

// Share cards need absolute URLs: the official address in production builds, the deployment's own
// address on previews, localhost locally. __SITE_URL__ in the HTML is replaced with it.
const SITE = 'https://bitacora-aitor.vercel.app';
const siteUrl = {
  name: 'site-url',
  transformIndexHtml: {
    order: 'pre',
    handler(html){
      const url = process.env.VERCEL_ENV === 'production' ? SITE : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:5173';
      return html.replaceAll('__SITE_URL__', url);
    },
  },
};

// What each page is going to need, announced in its HTML so it all downloads at once: without this the
// browser found each file only after running the previous one (page → main.js → scene.js → three.js →
// models). The models are asked for with low priority, behind the text and the code.
const PRELOAD = {
  'index.html': { fonts: ['anybody', 'instrument-sans', 'plex-mono-400'], chunks: ['src/scene.js'], models: ['beedle-boat', 'diver'] },
  'album.html': { fonts: ['anybody', 'instrument-sans', 'plex-mono-400'], chunks: ['src/album/stage.js'], models: [] },
};
const preloads = {
  name: 'preloads',
  transformIndexHtml: {
    order: 'post',
    handler(page, { bundle, filename }){
      const want = PRELOAD[filename.split('/').pop()];
      if (!bundle || !want) return;     // development server: nothing is bundled
      const files = Object.values(bundle), tags = [];
      const asset = path => {
        const a = files.find(f => f.type === 'asset' && f.originalFileNames.includes(path));
        if (!a) throw new Error(`preload: ${path} is not in the build`);
        return '/' + a.fileName;
      };
      const link = attrs => tags.push({ tag: 'link', attrs, injectTo: 'head' });
      for (const f of want.fonts) link({ rel: 'preload', as: 'font', type: 'font/woff2', href: asset(`src/fonts/${f}.woff2`), crossorigin: '' });
      const chunks = new Set();
      const add = name => { if (chunks.has(name)) return; chunks.add(name); bundle[name].imports.forEach(add); };
      for (const c of want.chunks){
        const entry = files.find(f => f.type === 'chunk' && f.facadeModuleId?.endsWith('/' + c));
        if (!entry) throw new Error(`preload: ${c} has no chunk of its own`);
        add(entry.fileName);
      }
      for (const name of chunks) if (!page.includes(name)) link({ rel: 'modulepreload', href: '/' + name, crossorigin: '' });
      for (const m of want.models) link({ rel: 'preload', as: 'fetch', href: asset(`src/models/${m}.glb`), crossorigin: '', fetchpriority: 'low' });
      // the stylesheet goes inside the page (6 kB): the text paints without waiting for a second request
      const html = page.replace(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g, (_, name) => `<style>${bundle[name].source}</style>`);
      return { html, tags };
    },
  },
};

export default defineConfig({
  plugins: [adminRoute, siteUrl, preloads],
  assetsInclude: ['**/*.glb'],
  build: {
    // three.js alone is ~500 kB; it loads in its own chunk after the page content.
    chunkSizeWarningLimit: 700,
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), admin: resolve(__dirname, 'admin.html'), notfound: resolve(__dirname, '404.html'), album: resolve(__dirname, 'album.html') } },
  },
});
