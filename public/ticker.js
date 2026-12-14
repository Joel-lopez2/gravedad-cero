// Reloj que no se frena en segundo plano.
// Los navegadores frenan setInterval cuando la pestaña no se ve (como mucho 1 vez por segundo, y aún menos pasados
// 5 minutos). El anfitrión ejecuta la partida de todos, así que si cambiaba de pestaña la partida iba a tirones.
// Un "worker" (un hilo aparte) sí mantiene su ritmo: él cuenta el tiempo y avisa a la página en cada paso.
// Fuera del navegador (las pruebas con Node) se usa setInterval normal.
const WORKER_SRC = 'const t = {}; onmessage = e => { const [op, id, ms] = e.data; if (op === "on") t[id] = setInterval(() => postMessage(id), ms); else { clearInterval(t[id]); delete t[id]; } };';
let worker = null, nextId = 1;
const handlers = new Map();
function getWorker() {
  if (worker !== null) return worker;
  try {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) throw new Error('sin worker');
    worker = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' })));
    worker.onmessage = e => { const fn = handlers.get(e.data); if (fn) fn(); };
  } catch { worker = false; }
  return worker;
}
// llama a fn cada ms milisegundos; devuelve una función para pararlo
export function every(fn, ms) {
  const w = getWorker();
  if (!w) { const h = setInterval(fn, ms); return () => clearInterval(h); }
  const id = nextId++;
  handlers.set(id, () => { try { fn(); } catch (e) { console.error(e); } });
  w.postMessage(['on', id, ms]);
  return () => { handlers.delete(id); w.postMessage(['off', id]); };
}
