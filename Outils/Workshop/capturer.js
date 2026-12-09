// Capture d'un outil du Workshop avec Chrome headless + CDP (zéro dépendance, Node >= 22).
// node capturer.js <url> <dossier-sortie> [etapes.json]
// Étapes : [{"shot":"nom"}, {"hover":"sel"}, {"click":"sel"}, {"wait":ms}, {"eval":"js", "log":true}, {"key":"Escape"}, {"move":[x,y]}]
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const [url, out, etapesF] = process.argv.slice(2);
if (!url || !out) { console.log('usage: node capturer.js <url> <dossier> [etapes.json]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const W = +(process.env.CAP_W || 1920), H = +(process.env.CAP_H || 1080);
const etapes = etapesF ? JSON.parse(fs.readFileSync(etapesF, 'utf8').replace(/^\uFEFF/, '')) : [{ wait: 4000 }, { shot: 'defaut' }];
const CHROME = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9300 + Math.floor(Math.random() * 500);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-'));
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + prof, '--window-size=' + W + ',' + H,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const dodo = ms => new Promise(r => setTimeout(r, ms));
async function main() {
  let liste;
  for (let i = 0; i < 50; i++) { try { liste = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json(); if (liste.find(t => t.type === 'page')) break; } catch (e) { /* attend */ } await dodo(200); }
  const ws = new WebSocket(liste.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const att = new Map(); const logs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && att.has(d.id)) { att.get(d.id)(d); att.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') logs.push('EXC ' + JSON.stringify(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text));
    if (d.method === 'Runtime.consoleAPICalled' && /error|warn/.test(d.params.type)) logs.push(d.params.type + ' ' + d.params.args.map(a => a.value || a.description).join(' '));
    if (d.method === 'Network.responseReceived' && d.params.response.status >= 400) logs.push('HTTP ' + d.params.response.status + ' ' + d.params.response.url); };
  const C = (method, params) => new Promise(r => { const i = ++id; att.set(i, r); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  await C('Page.enable'); await C('Runtime.enable'); await C('Network.enable');
  await C('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await C('Page.navigate', { url });
  const ev = async js => { const r = await C('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : r; };
  const centre = async sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2];})()`);
  for (const s of etapes) {
    if (s.wait) await dodo(s.wait);
    if (s.move) await C('Input.dispatchMouseEvent', { type: 'mouseMoved', x: s.move[0], y: s.move[1] });
    if (s.hover || s.click) {
      const p = await centre(s.hover || s.click);
      if (!p) { console.log('INTROUVABLE ' + (s.hover || s.click)); continue; }
      await C('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] });
      if (s.click) { await C('Input.dispatchMouseEvent', { type: 'mousePressed', x: p[0], y: p[1], button: 'left', clickCount: 1 }); await C('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p[0], y: p[1], button: 'left', clickCount: 1 }); }
      await dodo(s.pause || 700);
    }
    if (s.key) { await C('Input.dispatchKeyEvent', { type: 'keyDown', key: s.key, code: s.key, windowsVirtualKeyCode: s.key === 'Escape' ? 27 : 0 }); await C('Input.dispatchKeyEvent', { type: 'keyUp', key: s.key, code: s.key, windowsVirtualKeyCode: s.key === 'Escape' ? 27 : 0 }); await dodo(600); }
    if (s.eval) { const v = await ev(s.eval); if (s.log !== false) console.log('EVAL ' + (s.nom || '') + ' => ' + JSON.stringify(v)); }
    if (s.shot) { const r = await C('Page.captureScreenshot', { format: 'png' }); const f = path.join(out, s.shot + '.png'); fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); console.log('CAPTURE ' + f); }
  }
  logs.forEach(l => console.log('LOG ' + l));
  ws.close();
}
main().catch(e => { console.error('ERREUR', e); process.exitCode = 1; }).finally(() => { try { ch.kill(); } catch (e) { /* */ } setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { /* */ } process.exit(); }, 800); });
