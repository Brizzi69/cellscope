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

### 3. Start the analysis server (Part 5)

Open a **second terminal**, activate the virtual environment, then start the FastAPI server from the `python/` folder:

```bash
cd cellscope/python
python -m uvicorn api.main:app --reload --port 8000
```

Wait for `Application startup complete` — training the Random Forest takes a few seconds. Leave this terminal open (it shows all Python errors and auto-restarts when you edit a Python file).

> **Why `python -m uvicorn` instead of just `uvicorn`?** This ensures the uvicorn from your virtual environment runs, with scanpy and shapiq installed there. A plain `uvicorn` command might find a system-level install and fail with `ModuleNotFoundError`.

### 4. Install web dependencies

```bash
cd ../web
npm install
```

### 5. Start the web dev server

```bash
npm run dev
```

Then open **http://localhost:5173** in your browser.

> The `vite.config.js` proxies `/api` and `/ws` to `http://localhost:8000`, so the browser talks to both servers through one URL.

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
| **Shift + drag** (lasso) | Draw a polygon to select cells. The left panel shows the differentially expressed genes for the selection vs. all others. Click a gene row to colour by it. |
| **Shift+Ctrl drag** | Add cells to the current selection. |
| **Shift+Alt drag** | Remove cells from the selection. |
| **XAI panel** (bottom-right, requires server) | Choose a cluster, click *Explain all cells* to colour the cloud by each gene's Shapley contribution. Click any cell to see its per-gene main effects and pairwise interactions in a network plot. |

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
├── python/
│   ├── api/
│   │   ├── main.py      # FastAPI server: WebSocket protocol, gene endpoint, DE analysis, SHAP handlers
│   │   └── explain.py   # CellModel: Random Forest + shapiq TreeExplainer
│   ├── 00_download.py – 10_export_embeddings.py  # pipeline scripts
│   └── run_pipeline.py
├── web/
│   ├── vite.config.js   # Proxies /api and /ws to localhost:8000
│   ├── public/data/     # Generated binary data files (not in git)
│   └── src/
│       ├── main.js      # Entry point: scene, picking, initPart5
│       ├── socket.js    # WebSocket client with reconnect and request/cancel
│       ├── api.js       # fetchGene (plain HTTP)
│       ├── selection.js # Lasso selection state (aSelected attribute)
│       ├── lasso.js     # Canvas overlay, polygon projection, inside test
│       ├── panel.js     # DE comparison panel (live updates on selection change)
│       ├── explain.js   # XAI panel: SHAP colouring, network plot
│       ├── embeddings.js / morph.js / compare.js / neighbours.js / ui-embeddings.js
│       └── shaders/
└── docs/
    ├── lab-notes.md
    └── decisions.md     # D1–D15
```

---

## Running just one pipeline step

```bash
cd cellscope/python
python 10_export_embeddings.py   # re-export embeddings only
python 09_export_genes.py        # re-export gene expression only
```
