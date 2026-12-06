import * as THREE from 'three';
import { isSplit } from './compare.js';

const overlay = document.getElementById('lasso');
const ctx = overlay.getContext('2d');
let path = null, mode = 'replace';

function resizeOverlay() { overlay.width = window.innerWidth; overlay.height = window.innerHeight; }
window.addEventListener('resize', resizeOverlay);
resizeOverlay();

// Shift + drag draws a lasso (Shift+Ctrl adds, Shift+Alt subtracts). onDone(indices, mode) receives the cells inside.
export function initLasso(onDone) {
  const app = document.getElementById('app');
  app.addEventListener('pointerdown', (e) => {
    if (!e.shiftKey) return;
    window.cs.controls.enabled = false;
    mode = e.ctrlKey ? 'add' : e.altKey ? 'subtract' : 'replace';
    path = [[e.clientX, e.clientY]];
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!path) return;
    path.push([e.clientX, e.clientY]);
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); path.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
  });
  window.addEventListener('pointerup', () => {
    if (!path) return;
    const poly = path; path = null;
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    window.cs.controls.enabled = true;
    if (poly.length > 2) onDone(cellsInPolygon(poly), mode);
  });
}

export function cellsInPolygon(poly) {
  const { camera, points } = window.cs;
  const pos = points.geometry.attributes.position.array;
  const width = isSplit() ? window.innerWidth / 2 : window.innerWidth;
  const height = window.innerHeight;
  camera.updateMatrixWorld();
  const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
                               .multiply(points.matrixWorld);
  const e = m.elements;
  const out = [];
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (w <= 0) continue;
    const sx = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2 * width;
    const sy = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2 * height;
    if (insidePolygon(sx, sy, poly)) out.push(i);
  }
  return out;
}

function insidePolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
