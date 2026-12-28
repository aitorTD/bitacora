/*
 * Every dive hung from the same surface at the same scale. Choosing another one bends the line from
 * the old profile into the new one, so the difference between the two is what moves.
 */
import { rgb, clamp, mix, ease, reduced, num, esc, day } from './agua.js';
import { statOn } from '../src/lib/logbook.js';

const N = 220;
const stops = max => Array.from({ length: 9 }, (_, i) => `<stop offset="${i / 8}" stop-color="${rgb(1.2 + max * i / 8)}"/>`).join('');
// dives logged by hand have no points: a plain slab down to their maximum
const points = d => (d.profile.length ? d.profile : [[0, 0], [90, d.maxDepth || 0], [(d.duration || 600) - 90, d.maxDepth || 0], [d.duration || 600, 0]]);
function sample(d, T){                               // N depths over the shared time axis
  const p = points(d), out = new Float32Array(N); let j = 0;
  for (let i = 0; i < N; i++){ const t = i / (N - 1) * T; while (j < p.length - 2 && p[j + 1][0] < t) j++; const a = p[j], b = p[j + 1]; out[i] = t > p.at(-1)[0] ? 0 : mix(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0] || 1))); }
  return out;
}

export function register(root){
  const big = root.querySelector('#grande'), svg = big.querySelector('svg'), tip = big.querySelector('.lee'), range = big.querySelector('input'), card = root.querySelector('#ficha'), strip = root.querySelector('#tira');
  let dives = [], T = 1, M = 1, W = 0, H = 0, now = null, pick = null, raf = 0, area, line, dot;
  const top = 26, X = t => t / T * W, Y = d => top + d / M * (H - top - 8);

  function frame(){                                  // axes and the empty shapes, only on resize or new data
    W = big.clientWidth; H = big.clientHeight; if (!W || !now) return;
    let marks = ''; const step = W < 760 ? 20 : 10;
    for (let v = step; v * 60 < T - 120; v += step) marks += `<text x="${X(v * 60)}" y="14" text-anchor="middle">${v} min</text>`;
    for (let v = 10; v < M; v += 10) marks += `<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#06222e" stroke-opacity=".12"/><text x="${W - 14}" y="${Y(v) - 7}" text-anchor="end">${v} m</text>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><linearGradient id="hondura" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${top}" y2="${Y(M)}">${stops(M)}</linearGradient></defs>${marks}<path fill="url(#hondura)"/><line x1="0" x2="${W}" y1="${top}" y2="${top}" stroke="#0386c3" stroke-width="2"/><g visibility="hidden"><line y1="${top}" stroke="#06222e" stroke-width="1.5"/><circle r="6" fill="#fff" stroke="#06222e" stroke-width="2.5"/></g>`;
    area = svg.querySelector('path'); dot = svg.querySelector('g'); shape();
  }
  function shape(){ let s = `M0 ${top}`; for (let i = 0; i < N; i++) s += `L${(i / (N - 1) * W).toFixed(1)} ${Y(now[i]).toFixed(1)}`; area.setAttribute('d', s + `L${W} ${top}Z`); }

  function choose(d, move = true){
    pick = d; hide(); const to = sample(d, T);
    strip.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === String(d.id)));
    const f = [], t = d.tank;
    if (d.maxDepth) f.push(['Máxima', num(d.maxDepth) + ' m']); if (d.avgDepth && statOn(d, 'avgDepth')) f.push(['Media', num(d.avgDepth) + ' m']);
    if (d.duration && statOn(d, 'time')) f.push(['Tiempo', Math.round(d.duration / 60) + ' min']); if (d.minTemp != null && statOn(d, 'minTemp')) f.push(['Agua', num(d.minTemp) + ' °C']);
    if (t?.start != null && t?.end != null) f.push(['Botella', `${num(t.start, 0)} a ${num(t.end, 0)} bar`]);
    card.innerHTML = `<div><h3>${esc(d.site?.name || 'Sin nombre')}</h3><p class="cuando">${d.number ? `Inmersión ${esc(d.number)}, ` : ''}${day(d.start)}${d.type === 'training' ? ', de entrenamiento' : ''}</p></div><div><ul>${f.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('')}</ul>${d.notes ? `<p class="apunte">${esc(d.notes)}</p>` : ''}${d.profile.length ? '' : '<p class="apunte">Apuntada a mano, sin perfil del reloj: solo se dibuja la profundidad máxima.</p>'}</div>`;
    range.max = Math.floor((d.duration || points(d).at(-1)[0]) / 60);
    cancelAnimationFrame(raf);
    if (!move || !now || reduced.matches || !area){ now = to; if (area) shape(); return; }
    const from = now.slice(), t0 = performance.now(); card.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.16,1,.3,1)' });
    (function step(ms){ const q = (Math.max(ms, t0) - t0) / 750; for (let i = 0; i < N; i++) now[i] = mix(from[i], to[i], ease(q * 1.35 - i / N * .35)); shape(); if (q < 1) raf = requestAnimationFrame(step); })(t0);
  }

  function readAt(min, sec = min * 60){
    if (!pick?.profile.length || !dot) return; const end = pick.profile.at(-1)[0]; sec = clamp(sec, 0, end);
    const d = now[Math.round(sec / T * (N - 1))], p = pick.profile; let v = d; for (let i = 1; i < p.length; i++) if (p[i][0] >= sec){ v = mix(p[i - 1][1], p[i][1], (sec - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1)); break; }
    dot.setAttribute('visibility', 'visible'); dot.setAttribute('transform', `translate(${X(sec)} 0)`); dot.firstChild.setAttribute('y2', Y(v)); dot.lastChild.setAttribute('cy', Y(v));
    const text = `Minuto ${Math.floor(sec / 60)}: ${num(v)} m`; tip.hidden = false; tip.textContent = text; range.setAttribute('aria-valuetext', text);
    const w = tip.offsetWidth; tip.style.transform = `translate(${clamp(X(sec) - w / 2, 8, W - w - 8)}px,${Math.min(Y(v) + 16, H - 44)}px)`;
  }
  function hide(){ tip.hidden = true; dot?.setAttribute('visibility', 'hidden'); }
  range.addEventListener('pointermove', e => readAt(0, (e.clientX - big.getBoundingClientRect().left) / W * T));
  range.addEventListener('pointerdown', e => readAt(0, (e.clientX - big.getBoundingClientRect().left) / W * T));
  range.addEventListener('pointerleave', hide); range.addEventListener('blur', hide);
  range.addEventListener('keydown', () => requestAnimationFrame(() => readAt(+range.value)));
  strip.addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(dives.find(d => String(d.id) === b.dataset.id)); });

  new ResizeObserver(frame).observe(big);
  return function set(list){
    dives = list; T = Math.max(...list.map(d => points(d).at(-1)[0])) * 1.02; M = Math.max(...list.map(d => d.maxDepth || 0), 10) * 1.08;
    const h = 84;
    strip.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><linearGradient id="honduraMini" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="${h}">${stops(M)}</linearGradient></svg>` + list.map(d => { const p = points(d), w = Math.max(56, p.at(-1)[0] / T * 170), every = Math.ceil(p.length / 60); return `<button type="button" data-id="${esc(d.id)}" aria-pressed="false"><svg width="${w}" height="${h}" aria-hidden="true"><path fill="url(#honduraMini)" d="M0 0${p.filter((_, i) => i % every === 0 || i === p.length - 1).map(q => `L${(q[0] / p.at(-1)[0] * w).toFixed(1)} ${(q[1] / M * h).toFixed(1)}`).join('')}Z"/></svg><span>${esc(d.site?.name || 'Sin nombre')}</span><span>${day(d.start, 'short')}</span></button>`; }).join('');
    choose(list.find(d => String(d.id) === String(pick?.id)) || list[0], false); frame();
  };
}
