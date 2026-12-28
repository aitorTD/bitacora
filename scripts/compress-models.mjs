#!/usr/bin/env node
/*
 * Shrinks the diver, the Nomai mask and Beedle's boat for the web (the page decodes them with
 * three's MeshoptDecoder). Nothing here changes what is seen on screen:
 *   - repeated vertices are merged into an index;
 *   - the diver and the mask are flat shaded (the normals come from the shader), so their NORMAL
 *     attribute is dropped; the boat keeps its own;
 *   - the diver is skinned and src/diver.js places the dive light and the regulator at fixed points
 *     in its bind space, so its positions are NOT quantized (quantizing rewrites that space): only
 *     its colours, skin weights and joints go to smaller integers. The other two are quantized too;
 *   - the mask texture is resized; the boat's pixel art goes to lossless WebP.
 *
 *   npm i --no-save @gltf-transform/core@4.1.1 @gltf-transform/extensions@4.1.1 @gltf-transform/functions@4.1.1 meshoptimizer@0.22.0 sharp@0.33.5
 *   node scripts/compress-models.mjs src/models/diver.glb src/models/nomai-mask.glb src/models/beedle-boat.glb
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup, weld, reorder, quantize, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// RGBA colours whose alpha is always 1 → RGB
function dropOpaqueAlpha(doc){
  const done = new Set();
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()){
    const c = prim.getAttribute('COLOR_0');
    if (!c || c.getType() !== 'VEC4' || done.has(c)) continue;
    const n = c.getCount(), el = [], rgb = new Float32Array(n * 3); let opaque = true;
    for (let i = 0; i < n; i++){ c.getElement(i, el); rgb.set(el.slice(0, 3), i * 3); if (el[3] < 1) opaque = false; }
    if (opaque){ c.setType('VEC3').setArray(rgb); done.add(c); }
  }
}

for (const file of process.argv.slice(2)){
  const doc = await io.read(file), root = doc.getRoot();
  const skinned = root.listSkins().length > 0, boat = /boat/.test(file);
  if (!boat) for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) prim.setAttribute('NORMAL', null);
  dropOpaqueAlpha(doc);
  await doc.transform(
    prune(), dedup(), weld(),
    textureCompress(boat ? { encoder: sharp, targetFormat: 'webp', lossless: true } : { encoder: sharp, targetFormat: 'jpeg', resize: [768, 768], quality: 80 }),
    ...(skinned
      ? [reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(COLOR|WEIGHTS|JOINTS)(_\d+)?$/, quantizeColor: 16, quantizeWeight: 16 })]
      : [meshopt({ encoder: MeshoptEncoder, level: 'medium' })]),
  );
  if (skinned) doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(file, doc);
  console.log(file, 'done');
}
