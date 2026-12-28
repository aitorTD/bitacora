/*
 * A tank seen through n metres of water, and a torch. The tank is multiplied by the colour of the water;
 * the torch is a round window onto a second copy without it. Moving it only changes two transforms.
 */
import { rgb, left, clamp, reduced, num } from './agua.js';
const pics = import.meta.glob('./img/especies/{gorgonia,vieja,pulpo,estrella-roja,coral-naranja,vaca,flabelina,doncella,huevo-frito,salmonete}-640.webp', { eager: true, query: '?url', import: 'default' });
const src = id => pics[`./img/especies/${id}-640.webp`];
//            id, x, y (centre, %), width (% of the short side), and the same for a tall screen
const PUT = [['gorgonia', 13, 72, 52, 16, 62, 44], ['vieja', 47, 45, 40, 62, 40, 46], ['pulpo', 34, 83, 32, 54, 69, 34], ['estrella-roja', 57, 88, 22, 84, 70, 26], ['huevo-frito', 84, 22, 32, 82, 28, 32], ['doncella', 70, 63, 34, 22, 45, 40], ['salmonete', 23, 43, 26, 34, 35, 26]];

export function colours(root){
  const tank = root.querySelector('#tanque'), a = root.querySelector('#bichos'), tint = root.querySelector('.tinte'), torch = root.querySelector('#foco'), inner = torch.querySelector('.dentro'), depth = root.querySelector('#metros'), out = root.querySelector('#metrosTxt'), bars = [...root.querySelectorAll('.queda li')];
  let W = 0, H = 0, x = .47, y = .45, gx = x, gy = y, raf = 0, last = 0, held = false, on = false, idle = 0;
  const fill = () => { const tall = H > W, s = tall ? W * 1.15 : Math.min(W, H * 1.4); const html = PUT.map(p => { const [px, py, w] = tall ? p.slice(4) : p.slice(1, 4), side = s * w / 100; return `<img src="${src(p[0])}" alt="" width="640" height="640" style="width:${side.toFixed()}px;left:${(px / 100 * W - side / 2).toFixed()}px;top:${(py / 100 * H - side / 2).toFixed()}px">`; }).join(''); a.innerHTML = html; inner.innerHTML = html; inner.style.width = W + 'px'; inner.style.height = H + 'px'; };
  function place(){ const px = x * W, py = y * H; torch.style.transform = `translate3d(${px}px,${py}px,0)`; inner.style.transform = `translate3d(${-px}px,${-py}px,0)`; }
  function loop(ms){
    const dt = last ? Math.min(.05, (ms - last) / 1000) : 0; last = ms;
    if (!held){ idle += dt; const tall = H > W; gx = (tall ? .58 : .47) + Math.sin(idle * .5) * .2; gy = (tall ? .43 : .47) + Math.sin(idle * .83) * .1; }     // it wanders until somebody takes it
    const k = 1 - Math.exp(-dt / (held ? .07 : .5)); x += (gx - x) * k; y += (gy - y) * k; place();
    raf = held && Math.abs(gx - x) + Math.abs(gy - y) < .0004 ? 0 : requestAnimationFrame(loop);
  }
  const go = () => { if (on && !raf && !reduced.matches){ last = 0; raf = requestAnimationFrame(loop); } else if (reduced.matches){ x = gx; y = gy; place(); } };
  const aim = e => { const r = tank.getBoundingClientRect(); held = true; gx = clamp((e.clientX - r.left) / r.width); gy = clamp((e.clientY - r.top) / r.height); go(); };
  root.addEventListener('pointermove', aim, { passive: true }); root.addEventListener('pointerdown', aim, { passive: true });
  function water(){
    const d = +depth.value; out.textContent = d; depth.setAttribute('aria-valuetext', d + ' metros'); tint.style.background = rgb(d); root.style.background = rgb(d); root.style.setProperty('--letra', d > 14 ? '#fff' : '#06222e');
    left(d).forEach((v, i) => { bars[i].children[0].textContent = (v > 0 && v < .01 ? 'menos de 1' : num(v * 100, 0)).replace('menos de 1', '<1') + ' %'; bars[i].children[1].style.setProperty('--q', v.toFixed(4)); });
  }
  depth.addEventListener('input', water); water();
  new ResizeObserver(() => { W = tank.clientWidth; H = tank.clientHeight; fill(); place(); }).observe(tank);
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (!on){ cancelAnimationFrame(raf); raf = 0; } else go(); }).observe(root);
}
