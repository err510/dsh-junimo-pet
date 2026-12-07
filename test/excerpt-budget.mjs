/* prove the excerpt budget holds and that tool calls survive clipping */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(HERE, '..', 'host.js'), 'utf8');
/* pull the pure helpers out of the module (it imports nothing else) */
const cut = src.slice(src.indexOf('function toolsOfBlocks('), src.indexOf('function sessionIdVariants('));
/* the constants live above the cut, so re-declare them exactly as the module does */
const consts = src.slice(src.indexOf('const EXCERPT_MAX_CHARS'), src.indexOf('function sendJson'));
const mod2 = new Function(consts + cut + '; return { clip, ledgerOf, excerptOf, toolsOfBlocks };')();

const longTurn = 'x'.repeat(9000);
const turns = [
  { role: 'user', text: '把 Junimo 图标换成游戏原图', tools: [] },
  { role: 'assistant', text: longTurn, tools: [
    { name: 'Bash', args: 'python3 /tmp/x.py' },
    { name: 'Write', args: 'icon.svg' },
  ] },
  { role: 'assistant', text: '完成了', tools: [] },
];
const out = mod2.excerptOf(turns);
console.log('excerpt chars:', out.length, '(budget 2400)');
console.log('holds budget:', out.length <= 2400 ? 'PASS' : 'FAIL');
console.log('keeps tool ledger:', out.includes('[动作]') && out.includes('Write ') ? 'PASS' : 'FAIL');
console.log('keeps the newest turn:', out.trimEnd().endsWith('完成了') ? 'PASS' : 'FAIL');
console.log('---- sample ----');
console.log(out.slice(-320));
process.exit(0);
