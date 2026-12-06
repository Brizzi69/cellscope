import { request, cancel } from './socket.js';
import { fetchGene } from './api.js';
import { selectedIndices, clearSelection } from './selection.js';

let current = null, timer = null;

// The comparison follows the selection: every change starts a new request and cancels the old one.
// onGene(symbol, data) is called when the user clicks a gene row; connect it to your colouring.
export function initPanel(onGene) {
  const status = document.getElementById('de-status');
  const table  = document.getElementById('de-table');
  document.getElementById('de-clear').addEventListener('click', clearSelection);

  document.addEventListener('selectionchange', () => {
    clearTimeout(timer);
    timer = setTimeout(update, 300);
  });

  async function update() {
    cancel(current);
    const a = selectedIndices();
    if (!a.length) { status.textContent = 'Shift + drag to select cells'; table.replaceChildren(); return; }
    status.textContent = `${a.length} cells selected: computing…`;
    current = request('compare', { a, b: null });
    try {
      renderTable(table, await current, onGene);
      status.textContent = `${a.length} cells vs. all other cells`;
    } catch (err) {
      if (err.message !== 'cancelled') status.textContent = String(err);
    }
  }
}

function renderTable(table, rows, onGene) {
  table.replaceChildren();
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const head = table.createTHead().insertRow();
  for (const k of keys) { const th = document.createElement('th'); th.textContent = k; head.appendChild(th); }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const k of keys) {
      const v = row[k];
      tr.insertCell().textContent = typeof v === 'number' ? (Math.abs(v) < 0.01 ? v.toExponential(1) : v.toFixed(2)) : v;
    }
    const symbol = row.names ?? row.gene;
    tr.tabIndex = 0;
    tr.addEventListener('click', async () => { const data = await fetchGene(symbol); if (data) onGene(symbol, data); });
  }
}
