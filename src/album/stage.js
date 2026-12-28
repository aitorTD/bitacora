import * as THREE from 'three';
import { buildGeometry, MATERIAL, VIEWS, viewFor } from './models.js';

/*
 * The 3D side of the album: the small stage where a figure is lit and framed. The card thumbnails and
 * the viewer share it. It is loaded apart from ui.js so the album can be read before three.js arrives.
 */
const SILHOUETTE = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
export function makeStage(canvas, size){
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!size });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (size) renderer.setSize(size, size, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xeaf8ff, 0x22404e, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.3); sun.position.set(2, 4, 3); scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9fd8ff, .6); fill.position.set(-3, 1, -2); scene.add(fill);
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), MATERIAL); scene.add(mesh);
  return { renderer, scene, camera, mesh };
}
export function frame(stage, sp, az = 0, elOffset = 0){
  const g = buildGeometry(sp), R = g.boundingSphere.radius, [baseAz, el0] = VIEWS[viewFor(sp)], el = el0 + elOffset;
  // fit the bounding sphere in the narrower of the two directions of the canvas
  const fit = Math.max(1, 1 / (stage.camera.aspect || 1)), d = R / Math.sin(THREE.MathUtils.degToRad(15)) * 1.04 * fit * (stage.live ? 1.12 : 1), a = baseAz + az;
  stage.mesh.geometry = g;
  stage.camera.position.set(Math.sin(a) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(a) * Math.cos(el) * d);
  stage.camera.lookAt(0, 0, 0);
}
// the species already seen in colour, the rest as a black shape
export function paint(stage, isSeen){ stage.mesh.material = isSeen ? MATERIAL : SILHOUETTE; }
