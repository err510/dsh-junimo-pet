/* 「主动表情」开关的宿主侧测试：不需要 DSH，也不联网。
   核心是——关着的时候工具根本不注册，模型上下文里没有它，所以一个 token 都不花。 */
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';

const STATE_FILE = path.join(os.tmpdir(), 'junimo-emote-tool-test-' + process.pid + '.json');
process.env.JUNIMO_PET_TOOL_STATE = STATE_FILE;
try { fs.unlinkSync(STATE_FILE); } catch (error) { /* 本来就没有 */ }

const { createJunimoHost } = await import('../host.js');

const results = [];
const check = (ok, label, detail) => {
  results.push({ ok, label });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (ok || !detail ? '' : '  ← ' + detail));
};

const make = () => {
  const stat = { registered: [], disposed: 0 };
  const ctx = {
    effect: (fn) => fn(),
    on: () => {},
    get(name) {
      if (name === 'tools') {
        return {
          register(spec) {
            stat.registered.push(spec.name);
            return () => {
              stat.disposed += 1;
            };
          },
        };
      }
      if (name === 'webServer') return undefined;
      return undefined;
    },
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  return { host, stat };
};

const call = async (host, method, body) => {
  const req = new EventEmitter();
  req.method = method;
  req.url = '/api/junimo-pet/tool';
  req.destroy = () => {};
  const out = { body: '' };
  const res = { setHeader() {}, end(text) { out.body = text; return Promise.resolve(); } };
  const done = host.route.handler(req, res);
  if (body !== undefined) {
    req.emit('data', JSON.stringify(body));
  }
  req.emit('end');
  await done;
  return JSON.parse(out.body || '{}');
};

/* 1. 默认关：注册时什么都不加 */
{
  const { host, stat } = make();
  const off = host.registerTools();
  check(stat.registered.length === 0, '默认关着：工具不注册（不占 token）', JSON.stringify(stat.registered));
  const got = await call(host, 'GET');
  check(got.ok === true && got.emote === false, 'GET /tool 回报关着', JSON.stringify(got));
  if (typeof off === 'function') off();
}

/* 2. 打开 → 注册；关掉 → 注销 */
{
  const { host, stat } = make();
  const off = host.registerTools();
  const on = await call(host, 'POST', { emote: true });
  check(on.ok === true && on.emote === true, 'POST 打开后回报开着', JSON.stringify(on));
  check(stat.registered.length === 1 && stat.registered[0] === 'junimo_emote', '打开后注册了 junimo_emote', JSON.stringify(stat.registered));
  check(host.emoteToolOn() === true, '宿主状态是开');

  const twice = await call(host, 'POST', { emote: true });
  check(twice.emote === true && stat.registered.length === 1, '重复打开不会重复注册', JSON.stringify(stat.registered));

  const stop = await call(host, 'POST', { emote: false });
  check(stop.emote === false, 'POST 关掉后回报关着', JSON.stringify(stop));
  check(stat.disposed === 1, '关掉后注销了工具', String(stat.disposed));
  check(host.emoteToolOn() === false, '宿主状态是关');
  /* 留一个「开」的状态给下一条用 */
  await call(host, 'POST', { emote: true });
  if (typeof off === 'function') off();
}

/* 3. 开关存在宿主侧，重启后还在 */
{
  const { host, stat } = make();
  check(host.emoteToolOn() === true, '重启后读到上次打开的开关');
  host.registerTools();
  check(stat.registered.length === 1, '重启后按存下的状态自动注册', JSON.stringify(stat.registered));
  try { fs.unlinkSync(STATE_FILE); } catch (error) { /* ignore */ }
}

const failed = results.filter((r) => !r.ok);
console.log(failed.length ? 'FAILED ' + failed.length + ' / ' + results.length : 'OK  主动表情开关（宿主侧）全部通过');
process.exit(failed.length ? 1 : 0);
