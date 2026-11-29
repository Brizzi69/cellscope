# CellScope

Interactive 3D viewer for single-cell RNA-seq data with dimensionality reduction, gene expression colouring, and neighbourhood exploration.

---

## Quick start (after a fresh clone)

### 1. Install Python dependencies

```bash
cd cellscope/python
pip install -r requirements.txt
```

### 2. Run the full data pipeline

```bash
python run_pipeline.py
```

This runs every preprocessing step in order and writes all output files to `web/public/data/`. It takes a few minutes the first time (UMAP + t-SNE). Re-running is safe — each script skips work that is already done unless you delete its output.

### 3. Install web dependencies

```bash
cd ../web
npm install
```

### 4. Start the dev server

```bash
npm run dev
```

Then open **http://localhost:5173** in your browser.

---

## What you'll see

| Control | What it does |
|---|---|
| **Embedding** dropdown (top-right) | Switch between PCA, t-SNE, and three UMAP variants. Each shows its trustworthiness score. |
| **Compare with** checkbox | Splits the viewport so you can see two embeddings side by side. |
| **Colour by** | *Cluster* = cell-type colours. *Neighbourhood preservation* = how well each cell's local neighbourhood is kept (blue=bad, yellow=good). *Gene expression* = type a gene name below. |
| **Gene search** (bottom-left) | Type a gene name (e.g. `MS4A1`, `IL7R`, `CD3D`). Hit Enter or pick from the dropdown. Press Escape to clear. |
| **Uncertainty slider** | Desaturates cells whose cluster assignment was uncertain. |
| **CVD toggle** | Simulates deuteranopia (green-blindness) for accessibility checks. |
| **Show spheres** button | Switches from flat points to 3D spheres (better depth cues, but slower). |
| **Cluster legend** (right side) | Click any row to highlight that cluster everywhere. |
| **Bar chart** (bottom-right) | Shows cell counts per cluster. Click a bar to highlight. |
| **Hover** | Hovering a cell shows its cell type and top marker genes. Its PCA neighbours light up. |

---

## Troubleshooting

**Black screen / no data**
Run `python run_pipeline.py` from inside `cellscope/python/`. Check that `web/public/data/manifest.json` exists. Then reload the page.

**Gene not found**
Gene names are case-sensitive in the index. If nothing appears, check the exact spelling (e.g. `MS4A1` not `ms4a1`). Genes from the synthetic embedding are not available — switch to PCA or a UMAP embedding first.

**t-SNE / UMAP take a long time**
Only the first run computes them; results are cached as `.f32` files. Subsequent runs load from disk instantly.

**Port already in use**
Vite will try the next available port and print it. Just open the URL it shows.

---

## Project layout

```
cellscope/
├── python/              # Data pipeline scripts (run in order via run_pipeline.py)
│   ├── 00_download.py   # Download raw data
│   ├── ...
│   ├── 09_export_genes.py
│   └── 10_export_embeddings.py   # t-SNE + UMAP + quality metrics
├── web/
│   ├── public/data/     # Generated binary data files (not in git)
│   └── src/
│       ├── main.js      # Entry point: Three.js scene, picking, event wiring
│       ├── embeddings.js # Load and switch embeddings
│       ├── morph.js     # Animated transition between embeddings
│       ├── neighbours.js # kNN neighbourhood highlight on hover
│       ├── compare.js   # Side-by-side split viewport
│       └── ui-embeddings.js  # Embedding panel UI
└── docs/
    ├── lab-notes.md     # Design rationale (T1–T9)
    └── decisions.md     # Architecture decisions (D1–D9+)
```

---

## Running just one pipeline step

```bash
cd cellscope/python
python 10_export_embeddings.py   # re-export embeddings only
python 09_export_genes.py        # re-export gene expression only
```
