/* The wall of species: filters that move the pictures to their new place, and a card that grows out of the one you touch. */
import { SPECIES, GROUPS, REGIONS } from '../src/album/species.js';
import { seen } from './datos.js';
import { esc, reduced } from './agua.js';
const pics = import.meta.glob('./img/especies/*.webp', { eager: true, query: '?url', import: 'default' });
const src = (id, n) => pics[`./img/especies/${id}-${n}.webp`];
const EASE = 'cubic-bezier(.16,1,.3,1)';

export function album(root){
  const $ = id => document.getElementById(id), wall = $('muro'), bar = $('filtros'), card = $('cromo'), photo = $('cFoto');
  let known = null, group = '', open = null, closing = false;
  bar.innerHTML = [['', 'Todas'], ...GROUPS].map(([id, name]) => `<button type="button" data-g="${id}" aria-pressed="${!id}">${esc(name)}</button>`).join('');
  wall.innerHTML = SPECIES.map(s => `<li data-g="${s.group}"><button type="button" data-id="${s.id}"><img src="${src(s.id, 240)}" width="240" height="240" loading="lazy" decoding="async" alt=""><span>${esc(s.name)}</span></button></li>`).join('');
  const items = [...wall.children], button = id => wall.querySelector(`[data-id="${id}"]`);

  seen(ids => {
    known = ids; if (!ids) return; let n = 0;
    SPECIES.forEach(s => { const yes = ids.has(s.id), b = button(s.id); n += yes; b.classList.toggle('no', !yes); b.setAttribute('aria-label', s.name + (yes ? '' : ', aún sin ver')); });
    $('h-especies').textContent = `He visto ${n} de ${SPECIES.length} especies`; $('albumTxt').textContent = 'Las que me faltan están en sombra. Toca cualquiera para verla de cerca.';
  });

  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.dataset.g === group) return; group = b.dataset.g;
    [...bar.children].forEach(x => x.setAttribute('aria-pressed', x === b));
    const was = new Map(items.filter(i => !i.hidden).map(i => [i, i.getBoundingClientRect()]));
    items.forEach(i => { i.hidden = !!group && i.dataset.g !== group; });
    if (bar.getBoundingClientRect().top <= 1) wall.scrollIntoView({ block: 'start' }), scrollBy(0, -bar.offsetHeight);
    if (reduced.matches) return;
    const vh = innerHeight; let n = 0;
    const next = items.filter(i => !i.hidden).map(i => [i, i.getBoundingClientRect()]);          // read everything, then write
    for (const [i, r] of next){ if (r.bottom < 0 || r.top > vh) continue; const o = was.get(i); const near = o && Math.abs(o.top - r.top) < vh;
      i.animate(near ? [{ transform: `translate(${o.left - r.left}px,${o.top - r.top}px)` }, { transform: 'none' }] : [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: near ? 650 : 500, delay: near ? 0 : Math.min(n++ * 25, 240), easing: EASE, fill: 'backwards' }); }
  });

  function fill(s){
    const no = known && !known.has(s.id); open = s; card.classList.toggle('no', !!no); photo.src = src(s.id, 640); photo.alt = s.name;
    $('cNombre').textContent = s.name; $('cSci').textContent = s.sci; $('cDato').textContent = s.fact;
    $('cVisto').textContent = `${known ? (no ? 'Aún no la he visto. ' : 'Ya la he visto. ') : ''}Vive en: ${s.regions.map(r => REGIONS[r]).join(', ')}.`;
  }
  // the picture travels between the wall and the card
  function travel(id, back){
    const from = button(id)?.querySelector('img'); if (!from || reduced.matches || from.closest('li').hidden) return null;
    const a = from.getBoundingClientRect(), b = photo.getBoundingClientRect(); if (!a.width || a.bottom < 0 || a.top > innerHeight) return null;
    const small = { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})` };
    return photo.animate(back ? [{ transform: 'none' }, small] : [small, { transform: 'none' }], { duration: back ? 320 : 620, easing: back ? 'cubic-bezier(.5,0,.2,1)' : EASE });
  }
  const fade = (o, ms) => !reduced.matches && card.animate(o, { duration: ms, easing: 'ease-out', fill: 'forwards' });
  wall.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fill(SPECIES.find(s => s.id === b.dataset.id)); card.getAnimations().forEach(x => x.cancel()); card.showModal(); card.style.overflow = 'visible'; const t = travel(open.id); card.querySelector('.texto').animate?.([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: reduced.matches ? 0 : 600, delay: reduced.matches ? 0 : 120, easing: EASE, fill: 'backwards' }); if (t) t.finished.finally(() => { card.style.overflow = ''; }); else card.style.overflow = ''; });
  async function close(){
    if (closing || !card.open) return; closing = true; const id = open.id, t = travel(id, true);
    if (t){ card.style.overflow = 'visible'; const f = fade([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], 320); await t.finished.catch(() => {}); f?.cancel?.(); }
    card.style.overflow = ''; card.close(); closing = false; const b = button(id); if (b && !b.closest('li').hidden) b.focus({ preventScroll: true });
  }
  function step(n){
    const list = SPECIES.filter(s => !group || s.group === group), s = list[(list.findIndex(x => x.id === open.id) + n + list.length) % list.length]; fill(s);
    if (!reduced.matches) photo.animate([{ opacity: 0, transform: `translateX(${n * 40}px)` }, { opacity: 1, transform: 'none' }], { duration: 480, easing: EASE });
  }
  $('cSig').onclick = () => step(1); $('cAnt').onclick = () => step(-1); $('cCerrar').onclick = close;
  card.addEventListener('cancel', e => { e.preventDefault(); close(); });
  card.addEventListener('click', e => { if (e.target === card) close(); });
  card.addEventListener('keydown', e => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
}
