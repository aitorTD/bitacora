/*
 * What water does to light. Every colour of this version comes from here.
 *
 * Each channel fades exponentially with the metres of water above (Beer-Lambert), red first. The
 * figures are for clear water and approximate; every site is different. For the screen the result is
 * lifted a little, the way the eye gets used to the dark.
 */
const FADE = [.32, .065, .04];           // red, green, blue: share lost per metre

export const left = d => FADE.map(k => Math.exp(-k * d));     // what is left of each, 0..1
export function water(d){ const t = left(Math.max(0, d)), eye = t[2] ** .55; return t.map(v => v / eye); }
export const rgb = (d, a = 1) => { const [r, g, b] = water(d).map(v => Math.round(v * 255)); return a === 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${a})`; };

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const formats = {};
export const num = (n, d = 1) => (formats[d] = formats[d] || new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d })).format(n);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const day = (iso, month = 'long') => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month, year: 'numeric', timeZone: 'Europe/Madrid' });
