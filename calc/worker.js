/* 계산 엔진 워커: Pyodide(Python) + SymPy 를 별도 스레드에서 실행 */
import { loadPyodide } from './vendor/pyodide/pyodide.mjs';

const V = 'v3';
let cas = null;

async function boot() {
  const t0 = Date.now();
  const py = await loadPyodide({ indexURL: new URL('vendor/pyodide/', self.location.href).href });
  const wheels = ['mpmath-1.3.0-py3-none-any.whl', 'sympy-1.14.0-py3-none-any.whl'];
  for (const w of wheels) {
    const buf = await (await fetch('vendor/pyodide/' + w)).arrayBuffer();
    py.unpackArchive(buf, 'wheel');
  }
  const src = await (await fetch('cas.py?' + V)).text();
  py.FS.writeFile('/home/pyodide/cas.py', src);
  py.runPython('import sys; sys.path.insert(0, "/home/pyodide"); import cas');
  cas = py.pyimport('cas');
  self.postMessage({ type: 'ready', ms: Date.now() - t0 });
}

boot().catch((e) => self.postMessage({ type: 'fatal', error: String(e && e.message || e) }));

self.onmessage = (ev) => {
  const m = ev.data;
  let res;
  try {
    if (!cas) throw new Error('엔진 준비 중');
    const fn = cas[m.fn];
    const out = fn(...(m.args || []));
    res = { id: m.id, out: typeof out === 'string' ? out : String(out) };
  } catch (e) {
    res = { id: m.id, error: String(e && e.message || e) };
  }
  self.postMessage(res);
};
