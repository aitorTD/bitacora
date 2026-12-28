import { logbook } from './datos.js';
import { summarize } from '../src/lib/logbook.js';
import { rgb, num, esc, clamp, reduced } from './agua.js';
import { descent } from './inmersion.js';

const $ = id => document.getElementById(id), root = document.documentElement;
root.classList.add('js');
// runs once, a little before the element comes into view
const near = (el, run, margin = '900px') => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting){ o.disconnect(); run(); } }, { rootMargin: `${margin} 0px` }); o.observe(el); };

/* ---------- opening ---------- */
{
  const cut = $('corte'), range = $('corteRango'), box = cut.querySelector('.pez'), [up, down] = cut.querySelectorAll('.lado');
  let raf = 0, at = 38, goal = 38, last = 0, t0 = 0;
  const put = v => { at = v; cut.style.setProperty('--x', v.toFixed(2)); up.style.opacity = v < (innerWidth < 760 ? 40 : 20) ? 0 : 1; down.style.opacity = v > (innerWidth < 760 ? 62 : 82) ? 0 : 1; };
  const follow = ms => { const dt = last ? Math.min(.05, (ms - last) / 1000) : 0; last = ms; put(at + (goal - at) * (1 - Math.exp(-dt / .06))); raf = Math.abs(goal - at) > .05 ? requestAnimationFrame(follow) : 0; };
  // the water comes in once, from the right, and stops under the title
  const enter = ms => { t0 ||= ms; const q = clamp((ms - t0 - 350) / 1500), e = 1 - (1 - q) ** 4; put(101 + (38 - 101) * e); raf = q < 1 ? requestAnimationFrame(enter) : 0; };
  if (!reduced.matches && scrollY < 40){ put(101); raf = requestAnimationFrame(enter); } else put(38);
  range.addEventListener('input', () => { goal = +range.value; range.setAttribute('aria-valuetext', `${100 - goal} % del pez bajo el agua`); cancelAnimationFrame(raf); last = 0; if (reduced.matches) put(goal); else raf = requestAnimationFrame(follow); });

  // the live fish takes the place of its picture once everything else has settled
  const wake = async () => {
    const [{ swim }, mesh] = await Promise.all([import('./pez.js'), import('./pez.bin?inline')]);
    const text = atob(mesh.default.split(',')[1]), bytes = Uint8Array.from(text, ch => ch.charCodeAt(0));
    const fish = await swim($('pezVivo'), bytes.buffer); if (!fish) return;
    box.classList.add('vivo'); let shown = true; const run = () => fish.play(shown && !document.hidden && !reduced.matches);
    new IntersectionObserver(([e]) => { shown = e.isIntersecting; run(); }).observe(cut); document.addEventListener('visibilitychange', run); reduced.addEventListener('change', run);
    $('superficie').addEventListener('pointermove', e => { if (e.pointerType === 'mouse') fish.look(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }, { passive: true });
  };
  const later = () => (window.requestIdleCallback || setTimeout)(() => wake().catch(err => console.warn('El pez se queda quieto', err)), { timeout: 1500 });
  if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true });
}

/* ---------- what depends on the logbook ---------- */
let stage, setRegister, book;
const many = (n, one, more) => `${num(n, 0)} ${n === 1 ? one : more}`;
function totals(dives){
  const s = summarize(dives), h = Math.floor(s.totalTime / 3600), m = Math.round(s.totalTime % 3600 / 60), depth = v => `<b style="color:${rgb(Math.max(20, v))}">${num(v)} metros</b>`;
  const time = [h && many(h, 'hora', 'horas'), m && many(m, 'minuto', 'minutos')].filter(Boolean).join(' y ');
  $('suma').innerHTML = `<b>${many(s.count, 'inmersión', 'inmersiones')}</b> en ${many(s.sites, 'sitio', 'sitios')} y <b>${time}</b> bajo el agua.` + (s.maxDepth ? ` ${dives.length > 1 ? 'La más honda llegó a' : 'Llegó a'} ${depth(s.maxDepth)}` : '') + (s.longest && dives.length > 1 ? `, la más larga duró ${Math.round(s.longest.duration / 60)} minutos` : '') + (s.minTemp != null ? ` y el agua más fría estaba a ${num(s.minTemp)} °C.` : '.');
}
let map;
async function places(dives){
  const { renderMap, groupSites } = await (map ||= import('../src/map.js')), el = $('plano');
  if (!renderMap(el, dives)) return $('mapa').remove();
  $('lugares').innerHTML = groupSites(dives).map(s => `<li><button type="button" aria-pressed="false" data-s="${esc(s.name)}"><b>${esc(s.name)}</b>${many(s.n, 'inmersión', 'inmersiones')}, máxima ${num(s.maxDepth)} m</button></li>`).join('');
}
$('lugares').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const on = b.getAttribute('aria-pressed') !== 'true'; $('lugares').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b && on)); $('plano').querySelectorAll('.site').forEach(d => d.classList.toggle('marca', on && d.getAttribute('aria-label').includes(b.dataset.s + ':'))); });
function courses(certs){
  $('cursos').hidden = !certs.length;
  $('listaCursos').innerHTML = certs.map(c => { const soon = c.status === 'planned', when = c.obtained_on && new Date(c.obtained_on + 'T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }); return `<li class="${soon ? 'luego' : ''}"><b>${esc(c.title)}</b>${[c.agency, soon ? 'próximamente' : when, c.center].filter(Boolean).map(esc).join(', ')}</li>`; }).join('');
}

logbook(now => {
  book = now; const { dives, certs } = now, deep = dives.filter(d => d.profile.length > 20).sort((a, b) => b.maxDepth - a.maxDepth)[0];
  if (deep){ if (!stage) stage = descent($('inmersion'), deep); else if (stage.dive.id !== deep.id && !stage.busy()) stage.set(deep); } else if (!stage) $('inmersion').remove();
  totals(dives); courses(certs); setRegister?.(dives); if (map) places(dives);
});
near($('registro'), async () => { const { register } = await import('./registro.js'); setRegister = register($('registro')); setRegister(book.dives); });
near($('colores'), async () => (await import('./colores.js')).colours($('colores')));
near($('mapa'), () => places(book.dives));
near($('plano'), () => setTimeout(() => $('plano').classList.add('dentro-ya'), 150), '-25%');
near($('especies'), async () => (await import('./album.js')).album($('especies')));
document.querySelectorAll('[data-in]').forEach(el => near(el, () => el.classList.add('ya'), '-12%'));

$('subir').addEventListener('click', () => { scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }); document.querySelector('.casa').focus({ preventScroll: true }); });
