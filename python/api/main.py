# python/api/main.py — start from the python/ folder with:
#   python -m uvicorn api.main:app --reload --port 8000
import asyncio, json, time
import numpy as np, pandas as pd, scanpy as sc
from fastapi import FastAPI, HTTPException, Response, WebSocket, WebSocketDisconnect
from .explain import CellModel

adata = sc.read_h5ad("out/03_clustered.h5ad")  # loaded once, when the server starts
raw = adata.raw.to_adata()                      # all genes, log-normalised, same cell order

markers = json.load(open("out/markers.json"))
panel = list(dict.fromkeys(m["gene"] for ms in markers["markers"].values() for m in ms[:4]))
model = CellModel(adata, panel)                 # trained once, at start-up

app = FastAPI()


@app.get("/api/gene/{symbol}")
def gene(symbol: str):
    if symbol not in raw.var_names:
        raise HTTPException(status_code=404, detail=f"unknown gene {symbol}")
    x = raw[:, symbol].X
    x = x.toarray().ravel() if hasattr(x, "toarray") else np.ravel(x)
    hi = float(x.max()) or 1.0
    q = np.round(x / hi * 255).astype(np.uint8)
    return Response(q.tobytes(), media_type="application/octet-stream",
                    headers={"X-Max": str(hi)})


# ---------------------------------------------------------------- the analysis protocol
HANDLERS = {}

def handler(name):
    def register(f):
        HANDLERS[name] = f
        return f
    return register

log = open("out/analysis_log.jsonl", "a", encoding="utf-8")


@app.websocket("/ws")
async def analysis_socket(ws: WebSocket):
    await ws.accept()
    await ws.send_json({"type": "hello", "model": {
        "genes": model.genes, "clusters": model.labels, "accuracy": model.accuracy}})
    running = {}
    try:
        while True:
            msg = await ws.receive_json()
            log.write(json.dumps({"time": time.time(), **msg}) + "\n"); log.flush()
            if msg.get("type") == "cancel":
                task = running.pop(msg.get("target"), None)
                if task:
                    task.cancel()
                continue
            running[msg["id"]] = asyncio.create_task(run(ws, msg, running))
    except WebSocketDisconnect:
        for task in running.values():
            task.cancel()


async def run(ws, msg, running):
    rid = msg["id"]
    async def send(kind, **data):
        await ws.send_json({"id": rid, "type": kind, **data})
    try:
        f = HANDLERS.get(msg["type"])
        if f is None:
            raise ValueError(f"unknown request type {msg['type']!r}")
        await send("result", data=await f(msg, send))
    except asyncio.CancelledError:
        pass
    except Exception as e:
        try:
            await send("error", message=str(e))
        except Exception:
            pass
    finally:
        running.pop(rid, None)


def de_table(a, b=None, top=20):
    """Wilcoxon test of group a against group b (or all other cells), top genes by score."""
    n_other = raw.n_obs - len(set(a)) if b is None else len(b)
    if len(a) < 3 or n_other < 3:
        raise ValueError("both groups need at least 3 cells")
    labels = np.full(raw.n_obs, "rest", dtype=object)
    if b is not None:
        labels[b] = "B"
    labels[a] = "A"
    keep = np.ones(raw.n_obs, bool) if b is None else np.isin(labels, ["A", "B"])
    sub = raw[keep].copy()
    sub.obs["_grp"] = pd.Categorical(labels[keep])
    sc.tl.rank_genes_groups(sub, "_grp", groups=["A"], reference="rest" if b is None else "B",
                            method="wilcoxon")
    df = sc.get.rank_genes_groups_df(sub, group="A").replace([np.inf, -np.inf], np.nan).dropna().head(top)
    return df[["names", "scores", "logfoldchanges", "pvals_adj"]].to_dict(orient="records")


@handler("compare")
async def compare(msg, send):
    return await asyncio.to_thread(de_table, msg["a"], msg.get("b"))


@handler("explain_cell")
async def explain_cell(msg, send):
    return await asyncio.to_thread(model.explain_cell, int(msg["cell"]))


@handler("explain_all")
async def explain_all(msg, send):
    cls, n, step = int(msg["cluster_code"]), len(model.X), 200
    for start in range(0, n, step):
        cells = list(range(start, min(start + step, n)))
        values = await asyncio.to_thread(model.shapley_values, cells, cls)
        await send("partial", cells=cells, values=values, done=cells[-1] + 1, total=n)
    return {"genes": model.genes, "cluster": model.labels[cls]}
