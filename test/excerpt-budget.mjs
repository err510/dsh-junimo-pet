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
const mod2 = new Function(consts + cut + '; return { clip, ledgerOf, excerptOf, toolsOfBlocks, redactSecrets };')();

const longTurn = 'x'.repeat(9000);
const turns = [
  { role: 'user', text: '把 Junimo 图标换成游戏原图', tools: [] },
  { role: 'assistant', text: longTurn, tools: [
    { name: 'Bash', args: '' },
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
console.log('');

let failed = 0;
function assert(ok, label, detail) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (ok ? '' : '  ' + JSON.stringify(detail)));
  if (!ok) failed += 1;
}

/* ---- 脱敏：A 工具参数只留文件名、B 抹掉凭据 ---- */

/* A：file_path 里的目录不该带出去 */
{
  const tools = mod2.toolsOfBlocks([
    { type: 'tool-call', name: 'Write', input: { file_path: '/Users/someone/secret-project/icon.svg' } },
    { type: 'tool-call', name: 'Read', input: { path: 'src/deep/nested/module.ts' } },
    { type: 'tool-call', name: 'Bash', input: { command: 'export TOKEN=abcdef1234567890' } },
    { type: 'tool-call', name: 'Grep', input: { pattern: 'api_key' } },
    { type: 'tool-call', name: 'WebFetch', input: { url: 'https://x.dev/?token=abc' } },
  ]);
  const joined = JSON.stringify(tools);
  assert(tools[0].args === 'icon.svg', 'A: 路径只留文件名', tools[0]);
  assert(tools[1].args === 'module.ts', 'A: 相对路径也只留文件名', tools[1]);
  assert(!joined.includes('Users'), 'A: 不带用户名');
  assert(!joined.includes('export'), 'A: 不带命令内容');
  assert(!joined.includes('api_key'), 'A: 不带搜索词');
  assert(!joined.includes('token=abc'), 'A: 不带 URL');
}

/* B：常见凭据形态必须被抹掉，正常文本不能被误伤 */
{
  const cases = [
    ['key 是 sk-abcdefghijklmnopqrstuvwxyz012345', 'sk-abcdefghijklmnopqrstuvwxyz012345'],
    ['用 ghp_abcdefghijklmnopqrstuvwxyz0123456789 推', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'],
    ['curl -H "Authorization: Bearer abcdefghijklmnopqrstuvwxyz"', 'abcdefghijklmnopqrstuvwxyz"'],
    ['AWS key AKIAIOSFODNN7EXAMPLE', 'AKIAIOSFODNN7EXAMPLE'],
    ['token=abcd1234efgh5678', 'abcd1234efgh5678'],
    ['password: "hunter2hunter2"', 'hunter2hunter2'],
  ];
  for (const [input, secret] of cases) {
    const out = mod2.redactSecrets(input);
    assert(!out.includes(secret), 'B: 已抹掉 ' + secret.slice(0, 12) + '…', out);
  }
  const pem = '-----BEGIN RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY-----';
  assert(!mod2.redactSecrets(pem).includes('MIIEow'), 'B: 抹掉 PEM 私钥');

  /* 误伤检查：正常的技术讨论不该被动 */
  const safe = '这段代码里 token 的过期时间要改成 30 分钟，password 校验逻辑在 auth.ts';
  assert(mod2.redactSecrets(safe) === safe, 'B: 正常文本不动', mod2.redactSecrets(safe));
  const safe2 = '把 sk- 前缀去掉，改成 sk 开头的短标识';
  assert(mod2.redactSecrets(safe2) === safe2, 'B: 短标识不误伤', mod2.redactSecrets(safe2));
}

/* B 接在 excerpt 上：整段摘录里不该再出现凭据 */
{
  const excerpt = mod2.excerptOf([
    { role: 'user', text: '帮我看看 sk-livekey0123456789abcdef 为什么失效', tools: [] },
    { role: 'assistant', text: '因为 Authorization: Bearer zzzzyyyyxxxxwwwwvvvv 过期了', tools: [{ name: 'Read', args: '.env' }] },
  ]);
  assert(!excerpt.includes('sk-livekey0123456789abcdef'), 'B: 摘录里没有 sk- 凭据', excerpt);
  assert(!excerpt.includes('zzzzyyyyxxxxwwwwvvvv'), 'B: 摘录里没有 Bearer 凭据', excerpt);
  assert(excerpt.includes('为什么失效'), 'B: 正常内容还在', excerpt);
}

console.log('');
if (failed > 0) {
  console.log('FAILED ' + failed);
  process.exit(1);
}
console.log('OK  excerpt-budget 全部通过');

/* B 续：本机绝对路径只留最后两级 */
{
  const out = mod2.redactSecrets('报错在 /Users/someone/work/proj/src/index.ts 第 12 行');
  assert(!out.includes('someone'), 'B: 不暴露用户名', out);
  assert(out.includes('src/index.ts'), 'B: 保留最后两级', out);
  const win = mod2.redactSecrets('文件 /Volumes/外置盘/项目/a/b.md');
  assert(!win.includes('外置盘'), 'B: 不暴露卷名', win);
}
