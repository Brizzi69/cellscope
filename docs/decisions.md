# Design Decision Log

---

## D1 — Gene data storage

**Options considered:**
- (a) One big matrix file (all genes × cells)
- (b) One `.u8` file per gene + `genes.json` index ← chosen
- (c) HDF5

**Choice:** Option (b).  
**Why:** Lazy loading — only the gene the user picks is downloaded (~2.6 KB for 2638 cells). Option (a) would download 10+ MB upfront. Serves T2 directly.

---

## D2 — Expression scaling

**Options considered:**
- (a) Min–max normalisation
- (b) Percentile clip at p99 ← chosen
- (c) Z-score

**Choice:** Option (b), p99 clip.  
**Why:** A handful of very highly expressed cells would compress the whole colour scale into the dark end of the LUT. Clipping at p99 leaves ~1 % of cells at maximum colour; it doesn't hide outliers, but makes the typical range visible. Directly answers T2.

---

## D3 — Expression channel

**Options considered:**
- (a) Sequential LUT texture (cividis) ← chosen
- (b) Luminance only
- (c) Hue shift from cluster colour

**Choice:** Option (a), cividis.  
**Why:** Cividis is perceptually uniform AND CVD-safe (designed for deuteranopia). It is monotonic in both hue and lightness so viewers can judge relative values. Satisfies both T2 and R6.

---

## D4 — Category encoding (cluster colours + annotation)

**Choice:** Tableau-10 extended to 12 colours (existing PALETTE) + cell-type names from `annotation.json`.  
**Why:** Each cluster needs a distinct hue. The existing palette is already in use; adding annotation names gives T1/T8 context without changing the colour scheme. Names are derived from known PBMC3k marker genes (GNLY→NK, LYZ→Monocyte, etc.).

---

## D5 — Uncertainty measure

**Options considered:**
- (a) Cross-validated classifier confidence
- (b) Neighbourhood purity (k=15 nearest neighbours in PCA space) ← chosen
- (c) Distance to nearest cluster centroid

**Choice:** Option (b).  
**Why:** Requires no second model — only the PCA coordinates already computed in step 03. For each cell, fraction of k=15 PCA neighbours with a different cluster label gives a 0–1 impurity score. Directly encodes the intuition that border cells are uncertain. Answers T9.

---

## D6 — 2D linked view

**Options considered:**
- (a) Dot plot (mean expression × fraction per cluster per gene)
- (b) UMAP/t-SNE 2D scatter
- (c) Bar chart of cluster sizes ← chosen

**Choice:** Option (c).  
**Why:** Answers T1 directly with the least extra data: cluster sizes are computed from `obs_cluster.u8` and stored in `manifest.json`. Bar length is an accurate encoding of quantity. Clicking a bar highlights the cluster in the 3D view (bidirectional linking).

---

## D7 — Legends

- **Categorical:** panel top-right; one swatch + cell-type name + count per cluster; click highlights
- **Continuous (gene):** colour bar below HUD showing cividis gradient; tick marks at 0 and p99 value; label "log-norm expr"; hidden unless a gene is selected
- **Uncertainty:** no separate legend; the slider label and tooltip are enough since the encoding is monotonic

---

## D9 — Embedding alignment (Part 4)

**Choice:** Procrustes rotation to PCA reference frame.  
**Why:** Without alignment, switching embeddings causes the whole cloud to flip or rotate, making it hard to judge which cells moved. Procrustes finds the best rotation/reflection that maps each embedding to PCA, so the camera stays in a useful position and the morph animation shows real structural change rather than bulk rotation. Only rotation and reflection are allowed (no scaling), so relative distances within each embedding are preserved.

---

## D10 — Part 4 parameter study

**Choices:**
- t-SNE: single run, `perplexity=30` (the textbook default)
- UMAP: `n_neighbors ∈ {5, 15, 50}` (local vs global structure trade-off) + `n_neighbors=15` with `random_state=1` (stability check)

**Why:** The lab asks for ≥3 non-linear embeddings and ≥2 parameter values for one algorithm. Five UMAP variants cover both. Perplexity=30 for t-SNE is widely recommended and produces readable clusters on this dataset. Using `n_neighbors` as the varying parameter shows how UMAP trades local detail (small k) for global topology (large k) — a natural teaching point.

---

## D11 — Live server transport (Part 5, R1)

**Options considered:**
- (a) Server-Sent Events (SSE) — server-to-client only, simple
- (b) WebSocket — bidirectional ← chosen
- (c) Long-polling

**Choice:** Option (b), WebSocket.  
**Why:** The lab specification requires bidirectional messaging (the browser sends requests, the server streams partial results, and the browser can cancel). SSE is unidirectional. WebSocket is the simplest full-duplex option that works inside the same Vite dev-server proxy. The PDF's starter code already implements this protocol.

---

## D12 — Selection analysis test (Part 5, R2)

**Options considered:**
- (a) t-test on log-normalised expression
- (b) Wilcoxon rank-sum test ← chosen
- (c) Likelihood ratio test (edgeR/DESeq2 style)

**Choice:** Option (b), Wilcoxon (via scanpy's `rank_genes_groups`).  
**Why:** The lab PDF specifies it, and it was already used for cluster markers in Part 2 — no new dependency. The UI explicitly warns the user that p-values overstate the evidence when the selection was drawn on the data: "read them as a ranking, not as proof." This satisfies R2's requirement to explain what the statistic does and does not mean.

---

## D13 — Classification model (Part 5, R3)

**Options considered:**
- (a) Logistic regression (sklearn)
- (b) Random Forest ← chosen
- (c) Neural network (MLP)

**Choice:** Option (b), Random Forest.  
**Why:** The lab PDF specifies it, and it is the simplest model that shapiq can explain efficiently with its `TreeExplainer`. Logistic regression lacks interactions; a neural network would require a slower model-agnostic explainer. The gene panel (top-4 markers per cluster from Part 2) is small enough that the forest trains in a few seconds at startup.

---

## D14 — SHAP explainer (Part 5, R4)

**Options considered:**
- (a) Kernel SHAP (model-agnostic, slow)
- (b) shapiq TreeExplainer with SV (order 1) for all cells + k-SII (order 2) for single cell ← chosen

**Choice:** Option (b).  
**Why:** TreeExplainer is exact for Random Forest and runs in ~1.5 ms per cell for Shapley values, making it feasible to colour all 2638 cells within a few seconds. Order-2 k-SII interactions are only computed on demand for one cell (the one the user clicks), because all pairs is O(genes²) and slower. This matches the lab's design exactly: 3D colouring for all cells (R4a), 2D network plot for one cell (R4b).

---

## D15 — SHAP colour map (Part 5, R4)

**Choice:** Diverging purple–grey–orange (`NEG=[94,60,153]`, `MID=[85,85,85]`, `POS=[230,97,1]`).  
**Why:** Shapley values are signed (negative = pushes away from cluster, positive = pushes towards it). A diverging map encodes both direction and magnitude. Grey midpoint is neutral on the dark background. The colours are distinguishable under deuteranopia (orange and purple differ in luminance).

---

## D8 — Accessibility

Three measures implemented:

| # | Measure | Standard addressed |
|---|---------|-------------------|
| 1 | CVD toggle (deuteranopia simulation in GLSL) | WCAG 1.4.1 Use of Colour; tests that cividis remains interpretable |
| 2 | Keyboard navigation: Tab focus + Enter/Space on legend rows and bar chart | WCAG 2.1.1 Keyboard |
| 3 | Text contrast: #ddd on #101114 ≈ 7.6:1 ratio, #aaa on #101114 ≈ 5.0:1 | WCAG 1.4.3 Contrast Minimum (AA requires 4.5:1) |

**CVD toggle implementation note:** The deuteranopia simulation matrix (Viénot et al. 1999) is applied per-vertex in the GLSL shader so it works across both cluster and gene expression modes without any post-processing pass.

---

## Part 6 — Immersive CellScope (WebXR)

---

## D16 — Placement and scale (R2)

**Options considered:**
- (a) Tabletop model: scale 0.4 (≈ 0.8 m wide), positioned at (0, 1.1, −0.8) ← chosen
- (b) Room-scale: 1:1 world units, user walks through the cloud
- (c) Head-locked HUD: cloud follows the headset

**Choice:** Option (a), tabletop.  
**Why:** Easiest to implement (just set dataGroup.scale and dataGroup.position on sessionstart) and easiest to use — the whole dataset is visible at once, the user can walk around it without locomotion, and it works seated. Room-scale requires a large clear space and makes distant clusters hard to pick. Head-locked breaks spatial memory.

---

## D17 — Info panel reference frame (R3)

**Options considered:**
- (a) Hand-locked: panel is a child of the left controller ← chosen
- (b) Object-locked: panel floats above the selected cell
- (c) World-locked: panel is parked at a fixed world position

**Choice:** Option (a), hand-locked.  
**Why:** Easiest option — it is already in the starter code with two lines (`controllers[1].add(panel.mesh)` + position/rotation). It is always visible regardless of where the user is looking, and the user controls when to look at it by turning their wrist.

---

## D18 — Navigation and comfort (R4 — Interaction layer)

**Options considered:**
- (a) No artificial locomotion; user moves data via world-in-hand (squeeze) ← chosen
- (b) Thumbstick translation (smooth locomotion)
- (c) Teleportation

**Choice:** Option (a).  
**Why:** Safest comfort option — zero vection, so no motion sickness risk. The world-in-hand metaphor (squeezing a controller to drag the whole cloud) is already in the starter code and requires no extra implementation. The user can also physically step around the tabletop model.

---

## D19 — Selection method (R3)

**Options considered:**
- (a) Controller ray + trigger ← chosen
- (b) Proximity grab (closest cell to controller tip)
- (c) Gaze dwell (look at a cell for N ms)

**Choice:** Option (a), ray + trigger.  
**Why:** Standard VR interaction pattern, works with any controller type (3-DoF or 6-DoF), and the full implementation is provided in the starter code. The raycaster threshold is set to half the visible point radius in world space, so it scales correctly with the tabletop's group scale.

---

## D20 — Point size formula (R2 — Perceptual layer)

**Choice:** Replaced `uWorldSize * uPxPerUnit / -mv.z` with `uWorldSize * length(modelViewMatrix[0].xyz) * projectionMatrix[1][1] * 0.5 * uViewportHeight / -mv.z`.  
**Why:** The old formula used a pre-computed `uPxPerUnit` valid only for the full canvas height and the desktop camera FOV. In stereo XR, each eye has its own projection matrix and its own viewport height (roughly half the framebuffer). The new formula derives the pixels-per-world-unit directly from the GPU's current projection matrix and the actual viewport height provided by `renderer.getCurrentViewport()` via the `onBeforeRender` callback — so point sizes are correct for every eye, every frame, regardless of scale.
