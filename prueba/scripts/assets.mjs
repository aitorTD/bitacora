#!/usr/bin/env node
/*
 * Draws the pictures of the trial version from the site's own 3D figures, so that page needs
 * no three.js: every species as a transparent WebP, the diver's kick as a sheet of frames, the
 * watch as a still, and the hero fish as a tiny mesh (positions + colours) for pez.js.
 * Run it again after changing src/album/models.js or species.js.
 *
 *   node prueba/scripts/assets.mjs [especies|pez|buzo|reloj]   from the repository root  (needs Playwright with Chromium: npm i -g playwright)
 */
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');

const HERO = 'catalufa';
const OUT = 'prueba/img/';
const server = await createServer({ server: { port: 5311 }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', e => console.error(e.message));
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto('http://localhost:5311/404.html');
await mkdir(OUT + 'especies', { recursive: true });
const save = (name, url) => writeFile(OUT + name, Buffer.from(url.split(',')[1], 'base64'));

/* species: the album's own framing and light, at the size of the wall and at the size of the card */
const only = process.argv[2];
if (!only || only === 'especies'){
  const figs = await page.evaluate(async () => {
    const { SPECIES } = await import('/src/album/species.js'), { makeStage, frame, paint } = await import('/src/album/stage.js');
    const out = [];
    for (const size of [240, 640]){
      const st = makeStage(document.createElement('canvas'), size); st.renderer.setPixelRatio(1);
      for (const sp of SPECIES){ frame(st, sp); paint(st, true); st.renderer.render(st.scene, st.camera); out.push([`especies/${sp.id}-${size}.webp`, st.renderer.domElement.toDataURL('image/webp', size > 300 ? .86 : .82)]); }
    }
    return out;
  });
  for (const [n, u] of figs) await save(n, u);
  console.log('especies', figs.length);
}

/* the hero fish: triangles with one colour each, 12 bytes a corner (int16 xyz, a gap, rgb8, a gap) */
if (!only || only === 'pez'){
  const mesh = await page.evaluate(async id => {
    const { SPECIES } = await import('/src/album/species.js'), { buildGeometry } = await import('/src/album/models.js');
    const g = buildGeometry(SPECIES.find(s => s.id === id)), p = g.attributes.position, c = g.attributes.color;
    let far = 0; for (const v of p.array) far = Math.max(far, Math.abs(v));
    const buf = new ArrayBuffer(4 + p.count * 12), dv = new DataView(buf); dv.setFloat32(0, far, true);
    const s = v => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055));
    for (let i = 0; i < p.count; i++){ const o = 4 + i * 12;
      [p.getX(i), p.getY(i), p.getZ(i)].forEach((v, k) => dv.setInt16(o + k * 2, Math.round(v / far * 32767), true));
      [c.getX(i), c.getY(i), c.getZ(i)].forEach((v, k) => dv.setUint8(o + 8 + k, Math.max(0, Math.min(255, s(v))))); }
    return { n: p.count, far, b64: btoa(String.fromCharCode(...new Uint8Array(buf))) };
  }, HERO);
  await writeFile('prueba/pez.bin', Buffer.from(mesh.b64, 'base64')); console.log('pez', mesh.n / 3, 'triángulos');
  // and its still picture, drawn by the page's own shader: the live one takes over without a jump
  const still = await page.evaluate(async () => {
    const { swim } = await import('/prueba/pez.js'), c = document.createElement('canvas');
    c.style.cssText = 'position:fixed;left:0;top:0;width:1400px;height:930px'; document.body.append(c);
    await swim(c, await (await fetch('/prueba/pez.bin')).arrayBuffer(), { still: true }); return c.toDataURL('image/webp', .88);
  });
  await save('pez.webp', still);
}

/* the diver: one kick in 16 frames, 4 x 4, seen from the side and swimming to the right */
if (!only || only === 'buzo'){
  const url = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js').catch(() => null) || await import('/node_modules/.vite/deps/three.js');
    const { loadDiver, updateDiver } = await import('/src/diver.js'), THREE = T;
    const W = 440, H = 220, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H, false);
    const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x6d8794, 2.6));
    const sun = new THREE.DirectionalLight(0xffffff, 3.2); sun.position.set(1, 5, 3); scene.add(sun);
    const rig = await loadDiver('/src/models/diver.glb'), box = new THREE.Box3(), g = new THREE.Group(); g.add(rig.object); scene.add(g);
    g.rotation.y = Math.PI / 2; const N = 16, step = rig.period / N;
    updateDiver(rig, { rate: 1, amp: .8, descend: 0, ascend: 0, dt: 0 }); g.updateMatrixWorld(true);
    const v = new THREE.Vector3(); rig.object.traverse(o => { if (o.isSkinnedMesh){ const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 7){ o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); box.expandByPoint(v); } } });
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), w = Math.max(s.x, s.y * W / H) * 1.12;
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, w * H / W / 2, -w * H / W / 2, .1, 50); cam.position.set(c.x, c.y, c.z + 10); cam.lookAt(c);
    const sheet = document.createElement('canvas'); sheet.width = W * 4; sheet.height = H * 4; const x = sheet.getContext('2d');
    for (let i = 0; i < N; i++){ r.render(scene, cam); x.drawImage(r.domElement, (i % 4) * W, (i >> 2) * H); updateDiver(rig, { rate: 1, amp: .8, descend: 0, ascend: 0, dt: step }); }
    return sheet.toDataURL('image/webp', .86);
  });
  await save('buzo.webp', url); console.log('buzo');
}

/* the watch, three-quarter view */
if (!only || only === 'reloj'){
  const url = await page.evaluate(async () => {
    const THREE = await import('/node_modules/three/build/three.module.js').catch(() => null) || await import('/node_modules/.vite/deps/three.js');
    const { mountWatch } = await import('/src/watch.js');
    const box = document.createElement('div'), c = document.createElement('canvas'); box.append(c); c.style.cssText = 'width:900px;height:900px;display:block'; box.style.cssText = 'position:fixed;inset:0'; document.body.append(box);
    const get = c.getContext.bind(c); c.getContext = (t, o) => get(t, { ...o, preserveDrawingBuffer: true });
    await mountWatch(c, { reduce: true }); await new Promise(d => setTimeout(d, 1500));
    return c.toDataURL('image/webp', .88);
  });
  await save('reloj.webp', url); console.log('reloj');
}
await browser.close(); await server.close();
