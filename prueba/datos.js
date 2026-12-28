/*
 * Where the logbook comes from. The page starts with what it has at hand (the copy of the last visit,
 * or the dives in the repository) and swaps to the fresh answer only when it is different. A build made
 * for a host that cannot call Supabase carries its own copy (COPIA, see vite.config.js) and asks nobody.
 */
import { listDives, listCerts, listSeen, recall, remember } from '../src/lib/public-api.js';
import { normalizeDive } from '../src/lib/logbook.js';
import local from '../src/data/dives.json';

const copy = __COPIA__;
const tidy = b => ({ dives: b.dives.filter(d => !d.hidden).map(normalizeDive), certs: b.certs || [] });

export function logbook(show){
  if (copy) return show(tidy(copy));
  const last = recall('logbook');
  show(tidy(last?.dives?.length ? last : { dives: local, certs: [] }));
  if (!import.meta.env.VITE_SUPABASE_URL) return;
  Promise.all([listDives(), listCerts().catch(() => last?.certs || [])]).then(([all, certs]) => {
    const fresh = { dives: all.filter(d => !d.hidden), certs };
    if (fresh.dives.length && remember('logbook', fresh)) show(tidy(fresh));
  }).catch(err => console.warn('No se pudo leer Supabase; sigo con la última copia.', err));
}

// the ids of the species already seen, or null while nobody knows
export function seen(show){
  if (copy) return show(copy.seen ? new Set(copy.seen) : null);
  const last = recall('seen'); const ids = rows => new Set(rows.map(r => r.species_id));
  show(Array.isArray(last) ? ids(last) : null);
  if (import.meta.env.VITE_SUPABASE_URL) listSeen().then(rows => { if (remember('seen', rows)) show(ids(rows)); }).catch(() => {});
}
