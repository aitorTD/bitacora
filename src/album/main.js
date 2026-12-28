import './page.css';
import './ui.css';
import { inject } from '@vercel/analytics';
import { createAlbum } from './ui.js';
import { listSeen, recall, remember } from '../lib/public-api.js';

// Public album: read-only. What has been seen is edited from the admin dashboard.
inject();
const root = document.getElementById('album');
(async () => {
  const last = recall('seen');
  const fresh = import.meta.env.VITE_SUPABASE_URL
    ? listSeen().catch(err => { console.warn('Álbum:', err.message || err); return null; })
    : Promise.resolve([]);
  // a returning visitor sees the album as it was last time; a new one waits for the answer only a moment
  const first = Array.isArray(last) ? last : await Promise.race([fresh, new Promise(done => setTimeout(done, 900))]);
  const album = createAlbum(root, { seen: first || [] });
  const rows = await fresh;
  if (rows && (remember('seen', rows) || !first) && rows !== first) album.setSeen(rows);
})();
