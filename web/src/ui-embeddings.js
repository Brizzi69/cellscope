import { listEmbeddings, loadPreservation } from './embeddings.js';
import { morphTo } from './morph.js';
import { showCompare, hideCompare } from './compare.js';

export function initEmbeddingUI() {
  const { manifest } = window.cs;

  // ── Main embedding selector ───────────────────────────────────────────────
  const main = document.getElementById('embedding');
  if (!main) return;
  main.innerHTML = '';
  for (const name of listEmbeddings(manifest)) {
    const e = manifest.embeddings[name];
    const label = e.trustworthiness !== undefined
      ? `${name}  (T=${e.trustworthiness})`
      : name;
    main.add(new Option(label, name));
  }
  main.value = window.cs.embedding;
  main.addEventListener('change', () => morphTo(main.value).catch(console.error));

  // ── Compare selector ─────────────────────────────────────────────────────
  const other  = document.getElementById('compare-with');
  const toggle = document.getElementById('compare');
  if (other) {
    other.innerHTML = '';
    for (const name of listEmbeddings(manifest)) other.add(new Option(name, name));
    // default "other" to first embedding that is not the current one
    other.value = listEmbeddings(manifest).find((n) => n !== main.value) || main.value;
  }
  const updateCompare = () => {
    if (toggle && toggle.checked && other) showCompare(other.value).catch(console.error);
    else hideCompare();
  };
  if (toggle) toggle.addEventListener('change', updateCompare);
  if (other)  other.addEventListener('change',  updateCompare);

  // ── Colour-by selector (extends Part 3 gene selector) ───────────────────
  const colourBy = document.getElementById('colour-by');
  if (colourBy) {
    colourBy.addEventListener('change', async () => {
      const val = colourBy.value;
      if (val === 'cluster') {
        window.cs.uniforms.uMode.value = 0;
        document.getElementById('gene-legend').style.display = 'none';
        return;
      }
      if (val === 'preservation') {
        const q = await loadPreservation(window.cs.embedding);
        if (!q) { colourBy.value = 'cluster'; return; }
        const attr = window.cs.points.geometry.attributes.aValue;
        const arr  = new Float32Array(q.length);
        for (let i = 0; i < q.length; i++) arr[i] = q[i] / 255;
        attr.array.set(arr);
        attr.needsUpdate = true;
        window.cs.uniforms.uMode.value = 1;
        const el = document.getElementById('gene-legend');
        const nm = document.getElementById('gene-name');
        const sc = document.getElementById('gene-scale');
        if (el) el.style.display = 'flex';
        if (nm) nm.textContent = 'Neighbourhood preservation';
        if (sc) sc.textContent = '0 (scattered) — 1 (kept)';
      }
    });
  }
}

// Called from main.js whenever the embedding changes (morph finishes or setEmbedding)
export async function refreshPreservationIfActive() {
  const colourBy = document.getElementById('colour-by');
  if (!colourBy || colourBy.value !== 'preservation') return;
  const q = await loadPreservation(window.cs.embedding);
  if (!q) return;
  const attr = window.cs.points.geometry.attributes.aValue;
  const arr  = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) arr[i] = q[i] / 255;
  attr.array.set(arr);
  attr.needsUpdate = true;
}
