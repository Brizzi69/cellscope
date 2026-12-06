import { loadU32 } from './data.js';
import { hasSelection } from './selection.js';

let knn = null, K = 0;

export async function loadNeighbours() {
  const { manifest } = window.cs;
  if (!manifest.knn) return;
  knn = await loadU32('/data/' + manifest.knn.file);
  K = manifest.knn.k;
}

export function markNeighbourhood(i) {
  if (hasSelection()) return;  // keep lasso selection visible while hovering
  const { points, uniforms } = window.cs;
  const sel = points.geometry.attributes.aSelected;
  if (!sel) return;
  sel.array.fill(0);
  if (i >= 0 && knn) {
    for (let j = 0; j < K; j++) sel.array[knn[i * K + j]] = 1;
    sel.array[i] = 2;
  }
  sel.needsUpdate = true;
  uniforms.uDimOthers.value = i >= 0 ? 1 : 0;
}
