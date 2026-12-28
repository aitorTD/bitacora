/*
 * The dive you scroll through: one canvas, held on screen while the page moves the clock of a real
 * dive. Close up the camera follows the diver; at the end it pulls back until the same line is the
 * whole chart. Everything is drawn from the recorded [second, metres] points.
 */
import { rgb, water, left, clamp, mix, ease, reduced, num, day } from './agua.js';
import sheetUrl from './img/buzo.webp?url';

const FW = 440, FH = 220, FRAMES = 16;             // the sheet of kicks written by scripts/assets.mjs
const DIVE = [.03, .84], ZOOM = [.86, .97];        // shares of the scroll: the dive, then the pull back
const tone = d => rgb(d + 1.2);                    // a touch deeper, so the surface shows against the air
const wrap = (v, n) => ((v % n) + n) % n;

function model(d){
  const p = d.profile, T = p.at(-1)[0];
  const at = t => { let a = 0, b = p.length - 1; t = clamp(t, 0, T); while (b - a > 1){ const m = (a + b) >> 1; if (p[m][0] <= t) a = m; else b = m; } const k = (t - p[a][0]) / (p[b][0] - p[a][0] || 1); return mix(p[a][1], p[b][1], clamp(k)); };
  const around = (t, w) => { let s = 0; for (let i = -6; i <= 6; i++) s += at(t + i / 6 * w); return s / 13; };
  const peak = p.reduce((a, b) => (b[1] > a[1] ? b : a));
  const temp = t => { const l = d.temps; if (!l?.length) return null; let v = l[0][1]; for (const q of l){ if (q[0] > t) break; v = q[1]; } return v; };
  return { p, T, at, around, peak, temp, max: peak[1] };
}

// the sentences along the way, each one worked out from the points
function story(d, m){
  const out = [[0, `Entro al agua el ${day(d.start)} a las ${new Date(d.start).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })}.`]];
  const ten = m.p.find(q => q[1] >= 10);
  if (ten && ten[0] < m.peak[0]) out.push([ten[0], `Paso de los 10 metros. De la luz roja que había arriba queda un ${Math.round(left(10)[0] * 100)} %.`]);
  out.push([m.peak[0] - 40, `${num(m.max)} metros, lo más hondo de esta inmersión.`]);
  // the longest stretch kept within two and a half metres, away from the last stop
  let best = [0, 0, 0, 0];
  for (let i = 0; i < m.p.length; i++){ let lo = 99, hi = 0; for (let j = i; j < m.p.length; j++){ const v = m.p[j][1]; lo = Math.min(lo, v); hi = Math.max(hi, v); if (hi - lo > 2.5) break; const len = m.p[j][0] - m.p[i][0]; if (len > best[1] && lo > 7) best = [m.p[i][0], len, lo, hi]; } }
  if (best[1] > 240 && best[0] > m.peak[0] + 90) out.push([best[0] + 30, `${Math.round(best[1] / 60)} minutos seguidos entre ${Math.round(best[2])} y ${Math.round(best[3])} metros.`]);
  const leave = best[0] + best[1], up = m.p.find(q => q[0] > leave && q[1] <= 7);
  if (best[1] > 240 && up && up[0] - leave > 100) out.push([leave + 20, `Subo de ${Math.round(m.at(leave))} a 7 metros en ${Math.round((up[0] - leave) / 60)} minutos.`]);
  let i = m.p.length - 1; while (i > 0 && m.p[i][1] < 3) i--; const end = m.p[i][0]; while (i > 0 && m.p[i][1] >= 3 && m.p[i][1] <= 6) i--;
  const stop = end - m.p[i][0]; if (stop >= 100) out.push([m.p[i][0], `Parada de seguridad: ${Math.max(2, Math.round(stop / 60))} minutos entre 3 y 6 metros antes de salir.`]);
  else { const low = m.p.filter(q => q[1] > 8).at(-1), rest = low ? m.T - low[0] : 0; if (rest > 150 && rest < 900) out.push([low[0] + 15, `Los últimos ${Math.round(rest / 60)} minutos los paso a menos de 8 metros antes de salir.`]); }
  return out.sort((a, b) => a[0] - b[0]);
}

export function descent(section, first){
  const $ = id => document.getElementById(id), stage = section.querySelector('.escena'), title = $('h-bajada'), lines = $('frases'), read = section.querySelector('.lectura');
  const canvas = $('lienzo'), c = canvas.getContext('2d', { alpha: false });
  const tint = document.createElement('canvas'); tint.width = FW; tint.height = FH; const tc = tint.getContext('2d');
  let dive, m, beats = [], W = 0, H = 0, k = 1, quality = 1, p = 0, clock = 0, last = 0, raf = 0, seenNow = false, kick = 0, sheet = null, slow = 0, frames = 0;
  const words = {};
  const say = (id, text) => { if (words[id] !== text){ words[id] = text; $(id).textContent = text; } };
  const flag = (el, name, on) => { if (words[name] !== on){ words[name] = on; el.classList.toggle(name, on); } };

  function set(d){
    dive = d; m = model(d); beats = story(d, m);
    title.textContent = `${Math.round(m.T / 60)} minutos en ${d.site?.name || 'el agua'}`;
    lines.replaceChildren(...beats.map(b => { const e = document.createElement('p'); e.textContent = b[1]; return e; }));
    const t = d.tank, facts = [['Máxima', num(d.maxDepth) + ' m'], d.avgDepth && ['Media', num(d.avgDepth) + ' m'], d.minTemp != null && ['Agua', num(d.minTemp) + ' °C'], t?.start != null && t?.end != null && ['Botella', `${num(t.start, 0)} a ${num(t.end, 0)} bar`]].filter(Boolean);
    $('resumen').replaceChildren(...facts.map(([a, b]) => { const e = document.createElement('div'); const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = a; dd.textContent = b; e.append(dt, dd); return e; }));
    if (W) draw(0);
  }

  function size(){
    W = stage.clientWidth; H = stage.clientHeight;
    k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (W * H))) * quality;
    canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); draw(0);
  }
  const target = () => (reduced.matches ? 1 : clamp(-section.getBoundingClientRect().top / (section.offsetHeight - H || 1)));

  /* loose things in the water, kept in share of the screen so any size gets the same amount */
  const motes = Array.from({ length: 70 }, (_, i) => ({ x: (i * .618) % 1, y: (i * .377) % 1, z: .35 + ((i * 7) % 10) / 14 }));
  const bubbles = []; let breath = 1.2;

  function draw(dt){
    if (!m || !W) return;
    const t = m.T * clamp((p - DIVE[0]) / (DIVE[1] - DIVE[0])), z = ease((p - ZOOM[0]) / (ZOOM[1] - ZOOM[0])), d = m.at(t), small = W < 760;
    const mx = small ? 22 : Math.max(48, W * .06), my = small ? .3 : .24;
    const ppm = Math.exp(mix(Math.log(H / 17), Math.log(H * (small ? .34 : .42) / m.max), z)), pps = Math.exp(mix(Math.log(W / ((small ? 7 : 12) * 60)), Math.log((W - 2 * mx - (small ? 34 : 40)) / m.T), z));
    const cam = m.around(t, 70), sx = mix(W * (small ? .46 : .52), W - mx - (small ? 34 : 40), z), sy = mix(H * .47, H * my, z);
    const ox = sx - t * pps, oy = sy - mix(cam, d, z) * ppm, X = s => ox + s * pps, Y = v => oy + v * ppm, depthAt = y => (y - oy) / ppm;
    c.setTransform(k, 0, 0, k, 0, 0);

    // air and water
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    const top = Math.max(0, oy), g = c.createLinearGradient(0, top, 0, H);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, tone(Math.max(0, depthAt(mix(top, H, i / 8)))));
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
    if (oy > -12){ const a = mix(5, 2, z); for (let x = 0; x <= W + 16; x += 16) c.lineTo(x, oy + Math.sin((x - ox) * .011 + clock * 1.1) * a + Math.sin((x - ox) * .023 - clock * .8) * a * .5); } else { c.lineTo(0, 0); c.lineTo(W, 0); }
    c.lineTo(W, H); c.closePath(); c.fill();

    // sunlight, gone after some fifteen metres
    const reach = 15 * ppm, sun = clamp(1 - depthAt(0) / 13) * (1 - z);
    if (sun > .01){
      const s = c.createLinearGradient(0, top, 0, oy + reach); s.addColorStop(0, `rgb(255 255 255/${.3 * sun})`); s.addColorStop(1, 'rgb(255 255 255/0)'); c.fillStyle = s;
      for (let i = 0; i < 7; i++){ const x = wrap(i * W * .21 + (ox * .55), W * 1.47) - W * .25, w = W * (.03 + (i % 3) * .022), lean = W * .16 + Math.sin(clock * .3 + i) * 18; const y0 = Math.max(oy + 6, 0), sh = (y0 - oy) / reach * lean; c.beginPath(); c.moveTo(x + sh, y0); c.lineTo(x + w + sh, y0); c.lineTo(x + w * 2.1 + lean, oy + reach); c.lineTo(x - w * .4 + lean, oy + reach); c.fill(); }
    }
    c.fillStyle = '#fff';
    for (const q of motes){ const x = wrap(q.x * W * 1.2 + ox * q.z, W + 20) - 10, y = wrap(q.y * H * 1.2 + oy * q.z + clock * 5 * q.z, H + 20) - 10; if (y < oy + 10) continue; c.globalAlpha = .38 * q.z * (1 - z * .8); c.beginPath(); c.arc(x, y, q.z * 1.9, 0, 7); c.fill(); }
    c.globalAlpha = 1;

    // the metres, on the right edge
    c.font = '600 15px Figtree, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle';
    for (let v = Math.max(5, Math.ceil(depthAt(0) / 5) * 5); v <= 45; v += 5){ const y = Y(v); if (y > H - 12) break; if (y < 14 || (z > .5 && v > m.max + 3)) continue; const ink = v < 13 ? '6 34 46' : '255 255 255'; c.fillStyle = `rgb(${ink}/.16)`; c.fillRect(0, y, W - 58, 1); c.fillStyle = `rgb(${ink}/.95)`; c.fillText(v + ' m', W - 14, y); }

    // the line: what is left to come, faint; what has been swum, solid
    const trace = (from, to) => { c.beginPath(); c.moveTo(X(from), Y(m.at(from))); for (const q of m.p) if (q[0] > from && q[0] < to) c.lineTo(X(q[0]), Y(q[1])); c.lineTo(X(to), Y(m.at(to))); };
    const ink = c.createLinearGradient(0, oy, 0, oy + 8 * ppm); ink.addColorStop(0, '#0386c3'); ink.addColorStop(.62, '#0386c3'); ink.addColorStop(.88, '#fff');
    c.lineJoin = c.lineCap = 'round'; c.strokeStyle = ink; c.lineWidth = 2; c.globalAlpha = .4; const seg = (W * .7) / pps; trace(t, Math.min(m.T, t + seg)); c.stroke();
    c.globalAlpha = 1; const back = Math.max(0, t - (W * 1.1) / pps);
    if (t > 0){                                       // it fades behind the diver, and comes back whole at the end
      c.lineWidth = mix(4, 3.5, z); c.lineCap = 'butt';
      const reach = (W * .42) / pps; for (let i = 0; i < 9; i++){ const a = t - reach * (i + 1) / 9, b = t - reach * i / 9; if (b <= 0) break; c.globalAlpha = mix(1 - i / 11, 1, z); trace(Math.max(0, a), b); c.stroke(); }
      if (t > reach){ c.globalAlpha = mix(.18, 1, z); trace(back, t - reach); c.stroke(); }
      if (z > 0){ trace(back, t); c.lineTo(X(t), oy); c.lineTo(X(back), oy); c.closePath(); c.globalAlpha = .13 * z; c.fillStyle = '#fff'; c.fill(); }
      c.globalAlpha = 1; c.lineCap = 'round';
    }

    // once the whole line is in view: its minutes and its deepest point
    const far = clamp((z - .7) / .3);
    if (far > 0){
      c.globalAlpha = far; c.fillStyle = '#06222e'; c.textAlign = 'center'; const end = Math.round(m.T / 60);
      for (let v = 0; v < end - 4; v += small ? 20 : 10) c.fillText(v ? `${v}` : '0', X(v * 60), oy - 22); c.fillText(end + ' min', X(m.T) - (small ? 6 : 0), oy - 46);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(X(m.peak[0]), Y(m.max), 6, 0, 7); c.fill(); c.font = '600 20px Figtree, sans-serif'; c.fillText(num(m.max) + ' m', X(m.peak[0]), Y(m.max) + 28); c.globalAlpha = 1;
    }

    // the diver, tinted by the water between them and the sun
    const w = mix(small ? 210 : clamp(W * .27, 260, 400), small ? 90 : 120, z), rise = (m.around(t + 25, 15) - m.around(t - 25, 15)) * ppm, run = 50 * pps, tilt = clamp(Math.atan2(rise, run), -.55, .55) * (1 - z), dx = X(t), dy = Y(d);
    if (dt){
      kick += dt * (9 + Math.min(14, Math.abs(p - (draw.was ?? p)) / dt * 260));
      breath -= dt; if (breath < 0 && z < .4 && d > .8){ breath = 3.4; for (let i = 0; i < 9; i++) bubbles.push({ s: t + (w * .4 * Math.cos(tilt) + Math.random() * 14) / pps, v: d + (w * .4 * Math.sin(tilt) - w * .07 - i * 2) / ppm, r: 2 + Math.random() * 5, go: -i * .06, f: Math.random() * 6 }); }
      for (let i = bubbles.length - 1; i >= 0; i--){ const b = bubbles[i]; b.go += dt; if (b.go > 0){ b.v -= dt * (1.5 + b.r * .18); b.r += dt * .7; } if (b.v < .15 || Y(b.v) < -20) bubbles.splice(i, 1); }
    }
    draw.was = p;
    if (z < .6){ c.lineWidth = 1.5; for (const b of bubbles) if (b.go > 0){ const x = X(b.s) + Math.sin(b.go * 4 + b.f) * 4, y = Y(b.v); c.globalAlpha = 1 - z; c.fillStyle = 'rgb(255 255 255/.22)'; c.strokeStyle = 'rgb(255 255 255/.85)'; c.beginPath(); c.arc(x, y, b.r, 0, 7); c.fill(); c.stroke(); } c.globalAlpha = 1; }
    if (sheet){
      const f = Math.floor(kick) % FRAMES, fx = (f % 4) * FW, fy = (f >> 2) * FH;
      tc.globalCompositeOperation = 'copy'; tc.drawImage(sheet, fx, fy, FW, FH, 0, 0, FW, FH);
      tc.globalCompositeOperation = 'multiply'; const [r, gg, b] = water(d).map(v => Math.round(v * 255)); tc.fillStyle = `rgb(${r} ${gg} ${b})`; tc.fillRect(0, 0, FW, FH);
      tc.globalCompositeOperation = 'destination-in'; tc.drawImage(sheet, fx, fy, FW, FH, 0, 0, FW, FH);
      c.save(); c.translate(dx, dy); c.rotate(tilt); c.drawImage(tint, -w * .52, -w * .25, w, w / 2); c.restore();
    }

    // words
    say('lHondo', num(d)); say('lMin', `Minuto ${Math.floor(t / 60)}`); const tt = m.temp(t); say('lTemp', tt == null ? '' : num(tt) + ' °C');
    const dark = (el, y) => { const v = depthAt(H * y) > 13; if (el._d !== v){ el._d = v; el.style.color = v ? '#fff' : '#06222e'; } };
    dark(read, .8); dark(lines, small ? .1 : .88); dark(title, small ? .7 : .15);
    let now = 0; beats.forEach((b, i) => { if (t >= b[0]) now = i; }); if (p < .055) now = -1;
    if (words.now !== now){ words.now = now; [...lines.children].forEach((e, i) => { e.className = i === now ? 'si' : i < now ? 'ya' : ''; }); }
    flag(stage, 'anda', p > .055); flag(stage, 'lejos', p > .865); flag(stage, 'fin', p > .95);
  }

  function loop(ms){
    raf = requestAnimationFrame(loop);
    const real = last ? (ms - last) / 1000 : 0, dt = Math.min(.05, real); last = ms; clock += dt;
    p += (target() - p) * (1 - Math.exp(-dt / .09));       // glides over the steps of a mouse wheel
    draw(dt);
    // a device that cannot keep up gets fewer pixels, not fewer frames
    if (dt){ frames++; if (real > .024) slow++; if (frames === 90){ if (slow > 40 && quality > .5){ quality *= .75; size(); } frames = slow = 0; } }
  }
  function run(){
    const go = seenNow && !document.hidden && !reduced.matches;
    if (go && !raf){ last = 0; frames = slow = 0; raf = requestAnimationFrame(loop); } else if (!go && raf){ cancelAnimationFrame(raf); raf = 0; }
    if (reduced.matches){ p = 1; draw(0); }
  }
  set(first);
  new ResizeObserver(size).observe(stage);
  new IntersectionObserver(([e]) => { seenNow = e.isIntersecting; if (seenNow && !raf) p = target(); run(); }, { rootMargin: '5% 0px' }).observe(section);
  document.addEventListener('visibilitychange', run); reduced.addEventListener('change', run);
  const img = new Image(); img.src = sheetUrl; img.decode().then(() => { sheet = img; if (!raf) draw(0); }).catch(() => {});
  document.fonts?.ready.then(() => { if (!raf) draw(0); });
  return { set, get dive(){ return dive; }, busy: () => target() > 0 && target() < 1 };
}
