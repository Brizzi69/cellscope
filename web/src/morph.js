import * as THREE from 'three';
import { loadPositions } from './embeddings.js';

const DURATION = 1500;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let morph = null;

export async function morphTo(name) {
  const { points, uniforms } = window.cs;
  const geo = points.geometry, pos = geo.attributes.position;
  const to = await loadPositions(name);

  if (morph) {
    // freeze cells at current interpolated position
    const a = pos.array, b = geo.attributes.aPosB.array, t = uniforms.uMix.value;
    for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * t;
    pos.needsUpdate = true;
  }
  geo.setAttribute('aPosB', new THREE.BufferAttribute(to, 3));
  uniforms.uMix.value = 0;
  morph = { t0: performance.now(), name };
  if (reduceMotion) finish();
}

export function stepMorph(now) {
  if (!morph) return;
  const t = Math.min((now - morph.t0) / DURATION, 1);
  window.cs.uniforms.uMix.value = t * t * (3 - 2 * t); // smoothstep
  if (t === 1) finish();
}

export const isMorphing = () => morph !== null;

function finish() {
  const { points, uniforms } = window.cs;
  const geo = points.geometry;
  geo.attributes.position.array.set(geo.attributes.aPosB.array);
  geo.attributes.position.needsUpdate = true;
  geo.computeBoundingSphere();
  uniforms.uMix.value = 0;
  window.cs.embedding = morph.name;
  morph = null;
  // notify listeners (e.g. refresh per-cell preservation scores)
  window.cs.onEmbeddingChanged?.();
}
