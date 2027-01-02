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
          resolveModelInfo: opts.resolveModelInfo || undefined,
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
      if (name === 'attachments') return opts.attachments || undefined;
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
  const data = await post(captured.handler, {
    text: NOTE,
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T03:38:00+08:00',
    local: '2026-12-08 03:38 周二 (UTC+08:00)',
    tomorrow: '2026-12-09 03:38 周三 (UTC+08:00)',
  });
  check(data.ok === true, '返回 ok');
  check(data.todos.length === 4, '4 条待办', String(data.todos.length));
  check(data.todos[0].due === '2026-12-08T08:00:00.000Z', 'due 归一成 ISO（16:00+08:00）', data.todos[0].due);
  check(data.todos[1].due === null, '没时间的待办 due 为 null');
  check(data.notes.length === 3, '3 条记事');
  check(captured.prompts[0].purpose === 'junimo-pet', '调用带上 purpose');
  check(captured.prompts[0].provider === 'fake' && captured.prompts[0].model === 'fake-model', '用请求里指定的模型');
  const sent = captured.prompts[0].messages[0].content[0].text;
  check(sent.includes('2026-12-08 03:38 周二 (UTC+08:00)'), '把本地时间（不是 UTC）给了模型', sent.split('\n')[0]);
  check(sent.includes('今天：2026-12-08'), '明确告诉模型今天几号');
  check(sent.includes('明天：2026-12-09'), '明确告诉模型明天几号');
  const rules = captured.prompts[0].system || '';
  check(rules.includes('不要带 Z'), '要求 due 不带 UTC 标记');
  check(rules.includes('如果今天的这个时刻已经过去，就用明天'), '规定了过去时刻的语义');
  check(rules.includes('所有日期都以它为准'), '要求以本地时间为准');
  check(sent.includes('买猫粮'), '便签原文给了模型');
}

/* 1.5 客户端没给本地时间时，host 自己按本地时区补上 */
{
  const { captured } = makeCtx('{"todos":[{"text":"x","due":null}],"notes":[]}');
  await post(captured.handler, { text: 'x', provider: 'fake', model: 'fake-model', now: '2026-12-08T03:38:00+08:00' });
  const sent = captured.prompts[0].messages[0].content[0].text;
  check(/当前本地时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2} \S+ \(UTC[+-]\d{2}:\d{2}\)/.test(sent), 'host 能自己兜底格式化本地时间', sent.split('\n')[0]);
  check(!sent.includes('T03:38:00+08:00'), '提示词里不出现裸 ISO');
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

/* 9.5 本地凌晨时模型把“今天”算成 UTC 的昨天，要补回一天 */
{
  const reply = JSON.stringify({ todos: [{ text: '下午四点开会', due: '2026-12-07T16:00:00' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, {
    text: '下午四点开会',
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T03:38:00+08:00',
    local: '2026-12-08 03:38 周二 (UTC+08:00)',
  });
  const due = new Date(data.todos[0].due);
  check(due.getDate() === 8 && due.getHours() === 16, 'UTC 日期滑移被纠正成今天 16:00', data.todos[0].due);
}

/* 9.6 模型写对了就不动 */
{
  const reply = JSON.stringify({ todos: [{ text: '下午四点开会', due: '2026-12-08T16:00:00' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, {
    text: '下午四点开会',
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T03:38:00+08:00',
    local: '2026-12-08 03:38 周二 (UTC+08:00)',
  });
  const due = new Date(data.todos[0].due);
  check(due.getDate() === 8 && due.getHours() === 16, '写对的日期不被改动', data.todos[0].due);
}

/* 9.7 写成 Z 的同一个滑移也要补回来 */
{
  const reply = JSON.stringify({ todos: [{ text: '开会', due: '2026-12-07T08:00:00Z' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, {
    text: '下午四点开会',
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T03:38:00+08:00',
    local: '2026-12-08 03:38 周二 (UTC+08:00)',
  });
  check(data.todos[0].due === '2026-12-08T08:00:00.000Z', 'Z 格式的日期滑移也能补回来', data.todos[0].due);
}

/* 9.8 原文说了“昨天”，过去的日期就不动 */
{
  const reply = JSON.stringify({ todos: [{ text: '开会', due: '2026-12-07T08:00:00Z' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, {
    text: '昨天下午四点开会',
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T03:38:00+08:00',
    local: '2026-12-08 03:38 周二 (UTC+08:00)',
  });
  check(data.todos[0].due === '2026-12-07T08:00:00.000Z', '提到“昨天”时不擅自改日期', data.todos[0].due);
}

/* 9.9 未来的日期本来就对，不动 */
{
  const reply = JSON.stringify({ todos: [{ text: '开会', due: '2026-12-09T16:00:00' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, {
    text: '明天下午四点开会',
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T03:38:00+08:00',
    local: '2026-12-08 03:38 周二 (UTC+08:00)',
  });
  const due = new Date(data.todos[0].due);
  check(due.getDate() === 9 && due.getHours() === 16, '未来日期保持原样', data.todos[0].due);
}

/* 9.10 只给日期 = 全天 */
{
  const reply = JSON.stringify({ todos: [{ text: '买猫粮', due: '2026-12-09' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, {
    text: '明天买猫粮',
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T10:00:00+08:00',
    local: '2026-12-08 10:00 周二 (UTC+08:00)',
  });
  const due = new Date(data.todos[0].due);
  check(data.todos[0].allDay === true, '只有日期时标记为全天', String(data.todos[0].allDay));
  check(due.getDate() === 9 && due.getHours() === 0 && due.getMinutes() === 0, '全天落在当天零点', data.todos[0].due);
}

/* 9.11 模型擅自补 09:00，但原文没提时刻 → 仍然算全天 */
{
  const reply = JSON.stringify({ todos: [{ text: '买猫粮', due: '2026-12-09T09:00:00' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, {
    text: '明天买猫粮',
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T10:00:00+08:00',
    local: '2026-12-08 10:00 周二 (UTC+08:00)',
  });
  check(data.todos[0].allDay === true, '原文没说时刻就按全天处理', String(data.todos[0].allDay));
  check(new Date(data.todos[0].due).getHours() === 0, '归一成当天零点', data.todos[0].due);
}

/* 9.12 原文说了时刻就不算全天 */
{
  const reply = JSON.stringify({ todos: [{ text: '买猫粮', due: '2026-12-09T09:00:00' }], notes: [] });
  const { captured } = makeCtx(reply);
  const data = await post(captured.handler, {
    text: '明天上午九点买猫粮',
    provider: 'fake',
    model: 'fake-model',
    now: '2026-12-08T10:00:00+08:00',
    local: '2026-12-08 10:00 周二 (UTC+08:00)',
  });
  check(data.todos[0].allDay === false, '说了“上午九点”就是具体时刻', String(data.todos[0].allDay));
  check(new Date(data.todos[0].due).getHours() === 9, '时刻保留', data.todos[0].due);
}

/* 10. 条目过多要截断 */
{
  const many = { todos: Array.from({ length: 40 }, (_, i) => ({ text: '事' + i, due: null })), notes: [] };
  const { captured } = makeCtx(JSON.stringify(many));
  const data = await post(captured.handler, { text: 'x', provider: 'fake', model: 'fake-model' });
  check(data.ok === true && data.todos.length === 30, '最多 30 条', String(data.todos.length));
}

/* 5. 便签贴图：图片存成 DSH 附件，再作为图片块发给模型 */
{
  const saved = [];
  const { captured } = makeCtx('{"todos":[{"text":"报销单","due":null}],"notes":[]}', {
    resolveModelInfo: async () => ({ inputModalities: ['text', 'image'] }),
    attachments: {
      saveImage: async (input) => {
        saved.push(input);
        return { attachmentId: 'att-' + saved.length, mediaType: input.mediaType, bytes: input.data.length, width: 10, height: 10 };
      },
    },
  });
  const data = await post(captured.handler, {
    text: '',
    provider: 'fake',
    model: 'fake-model',
    images: [{ mediaType: 'image/png', data: Buffer.from([137, 80, 78, 71]).toString('base64'), name: 'shot.png' }],
  });
  check(data.ok === true, '5 只有图片也能整理', JSON.stringify(data));
  check(saved.length === 1 && saved[0].mediaType === 'image/png', '图片交给 attachments 存成附件', JSON.stringify(saved.length));
  check(saved.length === 1 && saved[0].data instanceof Uint8Array, '传给 attachments 的是字节');
  check(saved.length === 1 && saved[0].name === 'shot.png', '附件保留原文件名');
  const content = captured.prompts[0].messages[0].content;
  check(content.length === 2 && content[1].type === 'image', '图片作为 image 块跟着发出去', JSON.stringify(content.map((c) => c.type)));
  check(content.length === 2 && content[1].attachment && content[1].attachment.attachmentId === 'att-1', 'image 块带的是附件引用');
  check(content[0].text.includes('1 张图片'), '提示词里说明附了图片', content[0].text.slice(-80));
  check(content[0].text.includes('只有图片'), '没有文字时说明只有图片', content[0].text);
}

/* 6. 模型不认图：直接说清楚，不去调模型 */
{
  const { captured } = makeCtx('{}', {
    resolveModelInfo: async () => ({ inputModalities: ['text'] }),
    attachments: { saveImage: async () => ({ attachmentId: 'x' }) },
  });
  const data = await post(captured.handler, {
    text: '看看这张图',
    provider: 'fake',
    model: 'fake-model',
    images: [{ mediaType: 'image/png', data: 'AAAA', name: 'a.png' }],
  });
  check(data.ok === false && data.reason === 'no-vision', '6 不认图的模型报 no-vision', JSON.stringify(data));
  check(captured.prompts.length === 0, '6 没把请求发给模型');
}

/* 7. 旧版 DSH 没有 attachments 服务 */
{
  const { captured } = makeCtx('{}', { resolveModelInfo: async () => ({ inputModalities: ['text', 'image'] }) });
  const data = await post(captured.handler, {
    text: '看看这张图',
    provider: 'fake',
    model: 'fake-model',
    images: [{ mediaType: 'image/png', data: 'AAAA' }],
  });
  check(data.ok === false && data.reason === 'no-attachments', '7 没有附件服务时报 no-attachments', JSON.stringify(data));
}

/* 8. 格式不支持 / 空图 */
{
  const { captured } = makeCtx('{}', {
    resolveModelInfo: async () => ({ inputModalities: ['text', 'image'] }),
    attachments: { saveImage: async () => ({ attachmentId: 'x' }) },
  });
  const bad = await post(captured.handler, {
    text: 'x',
    provider: 'fake',
    model: 'fake-model',
    images: [{ mediaType: 'image/tiff', data: 'AAAA' }],
  });
  check(bad.ok === false && bad.reason === 'bad-image', '8 不支持的图片格式报 bad-image', JSON.stringify(bad));
  const empty = await post(captured.handler, {
    text: 'x',
    provider: 'fake',
    model: 'fake-model',
    images: [{ mediaType: 'image/png', data: '' }],
  });
  check(empty.ok === false && empty.reason === 'bad-image', '8 空图报 bad-image', JSON.stringify(empty));
  const none = await post(captured.handler, { text: '', provider: 'fake', model: 'fake-model' });
  check(none.ok === false && none.reason === 'empty', '8 没文字也没图仍然报 empty', JSON.stringify(none));
}

const failed = results.filter((r) => !r.ok);
console.log('\n' + (failed.length ? 'FAILED ' + failed.length + ' / ' + results.length : 'ALL PASS  ' + results.length + ' 项'));
process.exit(failed.length ? 1 : 0);
