import * as THREE from 'three';
import { loadPositions } from './embeddings.js';

let split = false, sceneB = null, pointsB = null;

export async function showCompare(name) {
  const { points, material, scene } = window.cs;
  const geo = new THREE.BufferGeometry();
  for (const [key, attr] of Object.entries(points.geometry.attributes)) {
    if (key !== 'position' && key !== 'aPosB') geo.setAttribute(key, attr);
  }
  const pos = new THREE.BufferAttribute(await loadPositions(name), 3);
  geo.setAttribute('position', pos);
  geo.setAttribute('aPosB',    pos); // right view never morphs
  if (pointsB) pointsB.geometry.dispose();
  pointsB = new THREE.Points(geo, material);
  pointsB.onBeforeRender = window.cs.points.onBeforeRender;
  sceneB = new THREE.Scene();
  sceneB.background = scene.background;
  sceneB.add(pointsB);
  split = true;
  updateAspect();
}

export function hideCompare() { split = false; updateAspect(); }
export const isSplit = () => split;

export function updateAspect() {
  const { camera } = window.cs;
  camera.aspect = (split ? window.innerWidth / 2 : window.innerWidth) / window.innerHeight;
  camera.updateProjectionMatrix();
}

export function renderViews() {
  const { renderer, scene, camera } = window.cs;
  if (!split || renderer.xr.isPresenting) { renderer.render(scene, camera); return; }
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setScissorTest(true);
  renderer.setViewport(0,     0, w / 2, h); renderer.setScissor(0,     0, w / 2, h); renderer.render(scene,  camera);
  renderer.setViewport(w / 2, 0, w / 2, h); renderer.setScissor(w / 2, 0, w / 2, h); renderer.render(sceneB, camera);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
}
