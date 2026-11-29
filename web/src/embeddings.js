import { loadF32, loadU8 } from './data.js';

const cache = {};

export function listEmbeddings(manifest) {
  return Object.keys(manifest.embeddings).filter(
    (name) => !manifest.embeddings[name].synthetic
  );
}

export async function loadPositions(name) {
  const { manifest } = window.cs;
  if (!cache[name]) {
    const pos = await loadF32('/data/' + manifest.embeddings[name].file);
    if (pos.length !== manifest.n_cells * 3) throw new Error(`${name}: size mismatch`);
    cache[name] = pos;
  }
  return cache[name];
}

export async function setEmbedding(name) {
  const geo = window.cs.points.geometry;
  const to = await loadPositions(name);
  geo.attributes.position.array.set(to);
  geo.attributes.position.needsUpdate = true;
  geo.computeBoundingSphere();
  window.cs.embedding = name;
}

export async function loadPreservation(name) {
  const entry = window.cs.manifest.obs['knnpres_' + name];
  return entry ? loadU8('/data/' + entry.file) : null;
}
