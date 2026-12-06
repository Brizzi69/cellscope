// One persistent connection to the analysis server. Every request carries an id; the server answers
// with messages that carry the same id: zero or more "partial" messages, then one "result" or "error".
let ws = null, nextId = 1;
const pending = new Map();  // id -> { resolve, reject, onPartial }

export function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.addEventListener('open', () => status('connected'));
  ws.addEventListener('message', (e) => handle(JSON.parse(e.data)));
  ws.addEventListener('close', () => {
    status('disconnected, retrying…');
    for (const p of pending.values()) p.reject(new Error('connection lost'));
    pending.clear();
    setTimeout(connect, 2000);
  });
}

function handle(msg) {
  if (msg.type === 'hello') {
    document.dispatchEvent(new CustomEvent('serverhello', { detail: msg.model }));
    return;
  }
  const p = pending.get(msg.id);
  if (!p) return;
  if (msg.type === 'partial') { if (p.onPartial) p.onPartial(msg); return; }
  pending.delete(msg.id);
  if (msg.type === 'result') p.resolve(msg.data);
  else p.reject(new Error(msg.message || msg.type));
}

export function request(type, payload = {}, onPartial = null) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error('not connected'));
  const id = nextId++;
  const promise = new Promise((resolve, reject) => pending.set(id, { resolve, reject, onPartial }));
  ws.send(JSON.stringify({ id, type, ...payload }));
  promise.id = id;
  return promise;
}

export function cancel(promise) {
  if (!promise || !pending.has(promise.id)) return;
  ws.send(JSON.stringify({ type: 'cancel', target: promise.id }));
  pending.get(promise.id).reject(new Error('cancelled'));
  pending.delete(promise.id);
}

function status(text) { document.dispatchEvent(new CustomEvent('socketstatus', { detail: text })); }
