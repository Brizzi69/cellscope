import { request, cancel } from './socket.js';

let info = null;                 // the model description from the server's "hello"
let shap = null, done = null;   // Shapley values (cells × genes) and which cells have them
let job = null;                  // the running "explain all cells" request

const el = (id) => document.getElementById(id);

// Diverging colour map on a dark background: purple (pushes away), grey (no effect), orange (pushes towards).
// t in [-1, 1]; NaN = not explained yet.
const NEG = [94, 60, 153], MID = [85, 85, 85], POS = [230, 97, 1];
function diverging(t) {
  if (Number.isNaN(t)) return [40, 40, 40];
  const [a, b, s] = t < 0 ? [MID, NEG, -t] : [MID, POS, t];
  return a.map((v, k) => Math.round(v + (b[k] - v) * Math.min(s, 1)));
}

export function initExplain() {
  document.addEventListener('socketstatus', (e) => { el('xai-status').textContent = `Server: ${e.detail}`; });
  document.addEventListener('serverhello', (e) => {
    info = e.detail;
    el('xai-status').textContent =
      `Model: random forest on ${info.genes.length} genes, held-out accuracy ${(100 * info.accuracy).toFixed(1)} %`;
    el('xai-cluster').replaceChildren(...info.clusters.map((c, k) => new Option(`cluster ${c}`, k)));
    el('xai-gene').replaceChildren(...info.genes.map((g, k) => new Option(g, k)));
  });
  el('xai-run').addEventListener('click', () => explainAll(Number(el('xai-cluster').value)));
  el('xai-gene').addEventListener('change', colourByShap);
  el('xai-off').addEventListener('click', () => { window.cs.uniforms.uUseOverride.value = 0; });

  // A click (not a drag, not a lasso) on a cell asks the server to explain that cell.
  const canvas = window.cs.renderer.domElement;
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('click', async (e) => {
    if (e.shiftKey || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const i = await window.cs.pickGPU(e.clientX, e.clientY);
    if (i >= 0) explainCell(i);
  });
}

async function explainAll(cls) {
  const N = window.cs.manifest.n_cells, G = info.genes.length;
  cancel(job);
  shap = new Float32Array(N * G);
  done = new Uint8Array(N);
  el('xai-progress').value = 0;
  job = request('explain_all', { cluster_code: cls }, (msg) => {
    msg.cells.forEach((cell, k) => { shap.set(msg.values[k], cell * G); done[cell] = 1; });
    el('xai-progress').value = msg.done / msg.total;
    colourByShap();
  });
  try { await job; } catch (err) { if (err.message !== 'cancelled') el('xai-status').textContent = String(err); }
}

function colourByShap() {
  if (!shap) return;
  const { points, uniforms, manifest } = window.cs;
  const N = manifest.n_cells, G = info.genes.length, g = Number(el('xai-gene').value);
  let m = 1e-6;
  for (let i = 0; i < N; i++) if (done[i]) m = Math.max(m, Math.abs(shap[i * G + g]));
  const colours = points.geometry.attributes.aOverride;
  for (let i = 0; i < N; i++) colours.array.set(diverging(done[i] ? shap[i * G + g] / m : NaN), 3 * i);
  colours.needsUpdate = true;
  uniforms.uUseOverride.value = 1;
  drawLegend(m);
}

function drawLegend(m) {
  const c = el('xai-legend'), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  for (let x = 0; x < c.width; x++) {
    const [r, g, b] = diverging((2 * x) / (c.width - 1) - 1);
    ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(x, 0, 1, 12);
  }
  ctx.fillStyle = '#ddd'; ctx.font = '11px sans-serif';
  ctx.textAlign = 'left'; ctx.fillText(`−${m.toFixed(3)}`, 0, 25);
  ctx.textAlign = 'center'; ctx.fillText('0', c.width / 2, 25);
  ctx.textAlign = 'right'; ctx.fillText(`+${m.toFixed(3)}`, c.width, 25);
}

async function explainCell(i) {
  el('xai-cell').textContent = `cell ${i}: computing…`;
  try {
    const e = await request('explain_cell', { cell: i });
    const sumMain = e.main.reduce((s, v) => s + v, 0);
    el('xai-cell').textContent =
      `cell ${i}: model says cluster ${e.cluster} (p = ${e.probability.toFixed(2)}), clustering says ${e.true_cluster}. ` +
      `Average prediction ${e.baseline.toFixed(2)}; single genes add ${sumMain.toFixed(2)}, ` +
      `gene pairs add ${(e.probability - e.baseline - sumMain).toFixed(2)}.`;
    drawNetwork(el('xai-net'), e);
  } catch (err) { el('xai-cell').textContent = String(err); }
}

// Network plot: the 8 genes with the largest main effects on a circle.
// Node size = |main effect|, edge width = |pair interaction|, colour = sign.
function drawNetwork(canvas, e, K = 8) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const top = e.main.map((v, k) => k).sort((a, b) => Math.abs(e.main[b]) - Math.abs(e.main[a])).slice(0, K);
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 45;
  const pos = new Map(top.map((g, k) => [g, [cx + R * Math.cos((2 * Math.PI * k) / K - Math.PI / 2),
                                              cy + R * Math.sin((2 * Math.PI * k) / K - Math.PI / 2)]]));
  const maxMain = Math.max(...top.map((g) => Math.abs(e.main[g])), 1e-6);
  const edges = e.pairs.filter(([a, b]) => pos.has(a) && pos.has(b));
  const maxPair = Math.max(...edges.map((p) => Math.abs(p[2])), 1e-6);
  const rgb = (v) => `rgb(${diverging(Math.sign(v)).join(',')})`;
  for (const [a, b, v] of edges) {
    ctx.strokeStyle = rgb(v); ctx.lineWidth = 1 + 8 * Math.abs(v) / maxPair;
    ctx.beginPath(); ctx.moveTo(...pos.get(a)); ctx.lineTo(...pos.get(b)); ctx.stroke();
  }
  ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
  for (const g of top) {
    const [x, y] = pos.get(g), r = 5 + 18 * Math.sqrt(Math.abs(e.main[g]) / maxMain);
    ctx.fillStyle = rgb(e.main[g]); ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#eee'; ctx.fillText(e.genes[g], x, y + (y < cy ? -r - 6 : r + 14));
  }
}
