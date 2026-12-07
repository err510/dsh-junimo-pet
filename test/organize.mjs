/* Host-side test for POST /api/junimo-pet/organize — no DSH, no network.
   Feeds a fake llm.stream and checks the JSON the browser would receive. */
import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import { createJunimoHost } from '../host.js';

const results = [];
const check = (ok, label, detail) => {
  results.push({ ok, label });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (ok || !detail ? '' : '  ← ' + detail));
};

const makeCtx = (reply, options) => {
  const opts = options || {};
  const captured = { handler: null, prompts: [] };
  const ctx = {
    effect: (fn) => fn(),
    on: () => {},
    get(name) {
      if (name === 'llm') {
        return {
          listProviders: () => Promise.resolve(['fake']),
          listModels: () => Promise.resolve(['fake-model']),
          stream: (request) => {
            captured.prompts.push(request);
            return (async function* () {
              if (opts.throwOnStream) throw new Error('boom');
              yield { type: 'text-delta', text: reply.slice(0, 10) };
              yield { type: 'text-delta', text: reply.slice(10) };
              yield { type: 'finish', reason: { kind: 'stop' } };
            })();
          },
        };
      }
      if (name === 'webServer') return undefined;
      return undefined;
    },
    webServer: {
      register() {
        return () => {};
      },
    },
    tools: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  captured.handler = host.route.handler;
  return { captured, ctx };
};

const post = async (handler, body) => {
  const req = new EventEmitter();
  req.method = 'POST';
  req.url = '/api/junimo-pet/organize';
  req.destroy = () => {};
  const out = { status: 0, body: '' };
  const res = {
    setHeader() {},
    end(text) {
      out.body = text;
      return Promise.resolve();
    },
    writeHead(code) {
      out.status = code;
    },
  };
  const done = handler(req, res);
  req.emit('data', JSON.stringify(body));
  req.emit('end');
  await done;
  return JSON.parse(out.body);
};

const NOTE = '下午四点开会\n检查数据有没有脱敏\n开发新功能\n界面有点丑\n今天下雨了，睡得很好\n买猫粮\n最近冻干喂多了，猫有点挑食';

/* 1. 正常返回 */
{
  const reply = JSON.stringify({
    todos: [
      { text: '下午四点开会', due: '2026-12-08T16:00:00' },
      { text: '检查数据有没有脱敏', due: null },
      { text: '开发新功能', due: null },
      { text: '买猫粮', due: null },
    ],
    notes: ['界面有点丑，需要改', '今天下雨了，睡得很好', '冻干喂多了，猫有点挑食'],
  });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, { text: NOTE, provider: 'fake', model: 'fake-model', now: '2026-12-08T09:00:00+08:00' });
  check(data.ok === true, '返回 ok');
  check(data.todos.length === 4, '4 条待办', String(data.todos.length));
  check(data.todos[0].due === '2026-12-08T08:00:00.000Z', 'due 归一成 ISO（16:00+08:00）', data.todos[0].due);
  check(data.todos[1].due === null, '没时间的待办 due 为 null');
  check(data.notes.length === 3, '3 条记事');
  check(captured.prompts[0].purpose === 'junimo-pet', '调用带上 purpose');
  check(captured.prompts[0].provider === 'fake' && captured.prompts[0].model === 'fake-model', '用请求里指定的模型');
  const sent = captured.prompts[0].messages[0].content[0].text;
  check(sent.includes('2026-12-08T09:00:00+08:00'), '把当前时间给了模型');
  check(sent.includes('买猫粮'), '便签原文给了模型');
}

/* 2. 模型用代码块包住 JSON */
{
  const reply = '```json\n{"todos":[{"text":"买猫粮","due":null}],"notes":["今天下雨"]}\n```';
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, { text: '买猫粮', provider: 'fake', model: 'fake-model' });
  check(data.ok === true && data.todos.length === 1, '能解析 ```json 包裹的返回');
}

/* 3. 模型多说了一句话 */
{
  const reply = '好的，整理如下：\n{"todos":[{"text":"开会","due":null}],"notes":[]}\n希望有帮助。';
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, { text: '开会', provider: 'fake', model: 'fake-model' });
  check(data.ok === true && data.todos[0].text === '开会', '能容忍 JSON 前后的废话');
}

/* 4. due 是垃圾值 */
{
  const reply = JSON.stringify({ todos: [{ text: '开会', due: '明天下午' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, { text: '开会', provider: 'fake', model: 'fake-model' });
  check(data.ok === true && data.todos[0].due === null, 'due 解析不了就置空', String(data.todos[0].due));
}

/* 5. todos 是字符串数组 */
{
  const reply = JSON.stringify({ todos: ['开会', '买猫粮'], notes: ['下雨'] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, { text: 'x', provider: 'fake', model: 'fake-model' });
  check(data.ok === true && data.todos.length === 2 && data.todos[0].due === null, '字符串待办也能收下');
}

/* 6. 模型返回空 / 非 JSON */
{
  const { captured } = makeCtx('我不明白');
  const data = await post(captured.handler, { text: 'x', provider: 'fake', model: 'fake-model' });
  check(data.ok === false && data.reason === 'unparsed', '解析失败要报 unparsed', JSON.stringify(data));
}

/* 7. 空便签 */
{
  const { captured } = makeCtx('{}');
  const data = await post(captured.handler, { text: '   ', provider: 'fake', model: 'fake-model' });
  check(data.ok === false && data.reason === 'empty', '空便签不发请求', JSON.stringify(data));
}

/* 8. 没选模型 */
{
  const { captured } = makeCtx('{}');
  const data = await post(captured.handler, { text: '开会', provider: '', model: '' });
  check(data.ok === false && data.reason === 'no-model', '没选模型要报 no-model');
}

/* 9. 模型炸了 */
{
  const { captured } = makeCtx('{}', { throwOnStream: true });
  const data = await post(captured.handler, { text: '开会', provider: 'fake', model: 'fake-model' });
  check(data.ok === false && data.reason === 'error' && /boom/.test(data.message || ''), '模型异常要带回原因', JSON.stringify(data));
}

/* 10. 条目过多要截断 */
{
  const many = { todos: Array.from({ length: 40 }, (_, i) => ({ text: '事' + i, due: null })), notes: [] };
  const { captured } = makeCtx(JSON.stringify(many));
  const data = await post(captured.handler, { text: 'x', provider: 'fake', model: 'fake-model' });
  check(data.ok === true && data.todos.length === 30, '最多 30 条', String(data.todos.length));
}

const failed = results.filter((r) => !r.ok);
console.log('\n' + (failed.length ? 'FAILED ' + failed.length + ' / ' + results.length : 'ALL PASS  ' + results.length + ' 项'));
process.exit(failed.length ? 1 : 0);
