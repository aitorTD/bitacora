#!/usr/bin/env node
/*
 * Saves the public logbook (visible dives, courses, species seen) to a file, for a build that cannot
 * call Supabase from the page:
 *   node scripts/copia.mjs copia.json && COPIA=copia.json npm run build
 */
import { readFileSync, writeFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split('\n').filter(l => /^\w+=/.test(l)).map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
const get = async path => { const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` } }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r.json(); };
const [dives, certs, seen] = await Promise.all([get('dives?select=data,hidden,no_sac&order=start_at.desc'), get('certifications?select=*'), get('species_seen?select=species_id')]);
const order = c => (c.status === 'done' ? '0' : '1') + (c.obtained_on || '9999');
const keep = { dives: dives.filter(r => !r.hidden).map(r => ({ ...r.data, noSac: !!r.no_sac })), certs: certs.sort((a, b) => order(a).localeCompare(order(b))).map(({ title, agency, status, obtained_on, center }) => ({ title, agency, status, obtained_on, center })), seen: seen.map(r => r.species_id) };
writeFileSync(process.argv[2] || 'copia.json', JSON.stringify(keep));
console.log(`${keep.dives.length} inmersiones, ${keep.certs.length} titulaciones, ${keep.seen.length} especies`);
