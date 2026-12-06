// Plain request/response calls to the server (one gene for all cells).
export async function fetchGene(symbol) {
  const res = await fetch(`/api/gene/${encodeURIComponent(symbol)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`gene ${symbol}: HTTP ${res.status}`);
  return { values: new Uint8Array(await res.arrayBuffer()), max: Number(res.headers.get('X-Max')) };
}
