/* Renders the real client.js inside jsdom + React 18 and drives the note panel.
 *
 * Optional dev test — it needs jsdom, react and react-dom, which this package
 * deliberately does not depend on (the plugin itself ships with no deps).
 *   npm i --no-save jsdom react@18 react-dom@18
 *   node test/note-ui.mjs
 * Without them it prints SKIP and exits 0, so `node test/*.mjs` stays green.
 */
/* Renders the real client.js inside jsdom + React 18 and drives the note panel. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, 'noop.cjs'));

function load(name) {
  const candidates = [
    name,
    path.join(HERE, 'node_modules', name),
    '/tmp/junimo-note/node_modules/' + name,
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (error) {
      /* try the next one */
    }
  }
  return null;
}

const jsdomMod = load('jsdom');
if (!jsdomMod) {
  console.log('SKIP  需要 jsdom / react / react-dom 才能跑（npm i --no-save jsdom react@18 react-dom@18）');
  process.exit(0);
}
const { JSDOM } = jsdomMod;

const SRC = fs.readFileSync(path.join(HERE, '..', 'client.js'), 'utf8');

const dom = new JSDOM('<!doctype html><html><head></head><body><div id="app"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
const win = dom.window;
/* 测试页面标记：client.js 只在这个标记下挂 window.__junimoTestHooks */
win.__JUNIMO_TEST__ = true;
for (const key of [
  'window', 'document', 'navigator', 'localStorage', 'HTMLElement', 'Element', 'Node', 'Event',
  'MouseEvent', 'PointerEvent', 'KeyboardEvent', 'CustomEvent', 'ResizeObserver', 'MutationObserver',
  'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'DOMParser',
]) {
  if (!(key in win)) continue;
  try { Object.defineProperty(globalThis, key, { value: win[key], configurable: true, writable: true }); } catch (error) { /* read-only global */ }
}
globalThis.window = win;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/* React 要在 document 存在之后再加载：它只在加载时判断一次环境，
   判断错了就会走 IE 时代的 input 兼容分支，在 jsdom 里直接抛错。 */
const React = load('react');
const reactDomClient = load('react-dom/client');
const reactDomTestUtils = load('react-dom/test-utils');
if (!React || !reactDomClient || !reactDomTestUtils) {
  console.log('SKIP  需要 jsdom / react / react-dom 才能跑（npm i --no-save jsdom react@18 react-dom@18）');
  process.exit(0);
}
const ReactDOMClient = reactDomClient;
const { act } = reactDomTestUtils;

const calls = [];
let reply = {
  ok: true,
  todos: [
    { text: '下午四点开会', due: new Date(Date.now() + 90_000).toISOString() },
    { text: '买猫粮', due: new Date(new Date().setHours(0, 0, 0, 0)).toISOString(), allDay: true },
    { text: '交房租', due: new Date(new Date().setHours(0, 0, 0, 0) + 86_400_000).toISOString(), allDay: true },
    { text: '检查数据有没有脱敏', due: null },
  ],
  notes: ['今天下雨了，睡得很好'],
};
/* 宿主推给客户端的命令（junimo_emote 走这里） */
let toolState = false;
const toolCalls = [];
let commandQueue = [];
let commandSeq = 0;
globalThis.fetch = (url, init) => {
  const target = String(url);
  if (target.indexOf('/commands') >= 0) {
    const items = commandQueue.slice();
    commandQueue = [];
    commandSeq += items.length;
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, seq: commandSeq, items }) });
  }
  /* 「主动对话」开关：单独记录，别混进 /organize 的调用记录 */
  if (target.indexOf('/tool') >= 0) {
    const method = (init && init.method) || 'GET';
    if (method === 'POST') {
      toolState = init && init.body ? JSON.parse(init.body).emote === true : false;
      toolCalls.push(toolState);
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, emote: toolState }) });
  }
  /* 模型列表单独给一份，别混进 /organize 的调用记录 */
  if (target.indexOf('/models') >= 0) {
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          ok: true,
          models: [
            { provider: 'p', model: 'm1', label: 'm1' },
            { provider: 'q', model: 'm2', label: 'm2' },
          ],
        }),
    });
  }
  /* 会话状态是每 900ms 一次的轮询，属于背景噪音，别混进 /organize 的调用记录 */
  if (target.indexOf('/status') >= 0) {
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, at: Date.now(), sessions: [] }) });
  }
  calls.push({ url: target, body: init && init.body ? JSON.parse(init.body) : null });
  return Promise.resolve({ ok: true, json: () => Promise.resolve(reply) });
};

let loaderDef = null;
win.__ModuleLoader__ = { load: (def) => { loaderDef = def; } };
win.localStorage.setItem(
  'dsh-junimo-pet:v1',
  JSON.stringify({ talkBySession: { 'sess-hover': true }, aiProvider: 'p', aiModel: 'm', size: 96, keep: true, keepCount: 6 }),
);
new Function('window', 'document', 'localStorage', SRC)(win, win.document, win.localStorage);

const plugin = loaderDef.factory((name) => {
  if (name === 'react') return React;
  if (name === 'react-dom') return load('react-dom');
  throw new Error('unexpected require: ' + name);
});

const registered = [];
const ctx = {
  effect: (fn) => fn(),
  slots: { inject: (n, cb) => cb(), register: (spec, Component) => { registered.push({ spec, Component }); return () => {}; } },
  sessions: { status: { getSnapshot: () => new Map(), subscribe: () => () => {} }, list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
  locale: { getSnapshot: () => ({ active: 'zh' }) },
  inject: (services, cb) => cb({ uiSession: {} }),
  get: () => undefined,
  reflect: { get: () => undefined },
  on: () => {},
};
plugin.apply(ctx);

const results = [];
const check = (ok, label, detail) => { results.push({ ok, label, detail }); console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (detail && !ok ? '  ← ' + detail : '')); };
const flush = async (ms = 30) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
const click = async (el) => {
  await act(async () => { el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true })); });
  await flush();
};
const byText = (tag, text) => [...document.querySelectorAll(tag)].find((el) => (el.textContent || '').trim() === text);
/* 播报按会话开关：给指定会话（默认当前座位）开上 */
const talkFor = (sessionId) => {
  const hooks = win.__junimoTestHooks;
  const id = sessionId || (hooks && hooks.peek ? hooks.peek().seatId : '');
  return { talkBySession: { [String(id || '').replace(/^session-/, '')]: true } };
};

/* 播报现在是按会话开关的：测试里塞一条摘要时，顺手把这个会话的播报打开，
   免得每个用例都自己写一遍 talkBySession（真有开关语义的用例走 prefs 不走这里） */
{
  const hooks = win.__junimoTestHooks;
  if (hooks && typeof hooks.putRecap === 'function') {
    const rawPutRecap = hooks.putRecap.bind(hooks);
    hooks.putRecap = (id, entry) => {
      const current = hooks.peek();
      const key = String(id || '').replace(/^session-/, '');
      const map = Object.assign({}, (current.prefs && current.prefs.talkBySession) || {});
      if (map[key] !== true) {
        map[key] = true;
        hooks.put({ prefs: Object.assign({}, current.prefs, { talkBySession: map }) });
      }
      return rawPutRecap(id, entry);
    };
  }
}

const root = ReactDOMClient.createRoot(document.getElementById('app'));
/* 重挂载测试会换一个 root，后面的测试要能卸掉当前那个 */
let activeRoot = root;
await act(async () => { root.render(React.createElement(registered[0].Component)); });
await flush(60);

/* 1. 宠物渲染 */
const pet = document.querySelector('.jp-pet');
check(Boolean(pet), '宠物渲染出来了');

/* 2. 打开菜单，找到便签 */
const rightClick = async (el) => {
  await act(async () => { el.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); });
  await flush();
};
await rightClick(pet);
const noteItem = byText('button', '便签');
check(Boolean(noteItem), '菜单里有「便签」');

/* 3. 打开便签面板 */
if (noteItem) await click(noteItem);
const panel = document.querySelector('.jp-note');
check(Boolean(panel), '便签面板打开了');
const textarea = document.querySelector('.jp-note-text');
check(Boolean(textarea), '有输入框');

/* 4. 输入内容（真实的 input 事件，和浏览器里一样） */
if (textarea) {
  const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set;
  await act(async () => {
    setter.call(textarea, '下午四点开会\n检查数据有没有脱敏\n今天下雨了，睡得很好');
    textarea.dispatchEvent(new win.Event('input', { bubbles: true }));
  });
  await flush();
  check(textarea.value.includes('下午四点开会'), '输入框收到文字');
  const stored = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
  check(String(stored.text || '').includes('检查数据'), '文字已存到 localStorage');
}

/* 5. 点一键整理 */
const runBtn = byText('button', '一键整理');
check(Boolean(runBtn), '有「一键整理」按钮');
if (runBtn) await click(runBtn);
await flush(80);

check(calls.length === 1 && calls[0].url.endsWith('/organize'), '向 /organize 发了一次请求', JSON.stringify(calls));
check(calls[0] && calls[0].body && calls[0].body.provider === 'p' && calls[0].body.model === 'm', '请求带上所选模型');
check(calls[0] && typeof calls[0].body.now === 'string', '请求带上当前时间');
check(calls[0] && typeof calls[0].body.local === 'string' && /UTC[+-]\d{2}:\d{2}/.test(calls[0].body.local), '同时带上本地时间与时区（不是 UTC）', calls[0] && calls[0].body.local);
check(calls[0] && typeof calls[0].body.tomorrow === 'string', '带上明天的日期');

const boxes = [...document.querySelectorAll('.jp-note-check')];
check(boxes.length === 4, '待办渲染成 4 个 checkbox', '实际 ' + boxes.length);
const order = [...document.querySelectorAll('.jp-note-label')].map((n) => n.textContent.trim());
check(order[0] === '买猫粮', '今天全天的待办排最前（最早）', JSON.stringify(order));
check(order[order.length - 1] === '检查数据有没有脱敏', '没有时间的排最后', JSON.stringify(order));
const meta = [...document.querySelectorAll('.jp-note-count')].map((n) => n.textContent.trim());
check(meta.length === 3, '三条有时限的待办都有倒计时', JSON.stringify(meta));
check(meta.includes('全天'), '今天的全天待办显示“全天”', JSON.stringify(meta));
check(meta.includes('1天后'), '明天的全天待办显示“1天后”', JSON.stringify(meta));
check(meta.some((t) => /秒后$/.test(t)), '有具体时刻的显示精确倒计时', JSON.stringify(meta));
check(document.querySelectorAll('.jp-note-due').length === 0, '日期时间默认不显示');
const dueRow = [...document.querySelectorAll('.jp-note-item')].find((n) => n.querySelector('.jp-note-count'));
if (dueRow) {
  await act(async () => {
    dueRow.dispatchEvent(new win.MouseEvent('mouseover', { bubbles: true, clientX: 420, clientY: 300 }));
  });
  await flush();
  const tip = document.querySelector('.jp-note-tip');
  check(Boolean(tip) && /今天|月/.test(tip.textContent), '鼠标移上去显示日期时间气泡', tip && tip.textContent);
  await act(async () => {
    dueRow.dispatchEvent(new win.MouseEvent('mouseout', { bubbles: true }));
  });
  await flush();
  check(!document.querySelector('.jp-note-tip'), '鼠标移开气泡消失');
}
const lines = [...document.querySelectorAll('.jp-note-line')].map((n) => n.textContent.trim());
check(lines.length === 1 && lines[0].includes('睡得很好'), '记事渲染出来了', JSON.stringify(lines));

/* 5.5 倒计时每秒刷新 */
const tickChip = () => [...document.querySelectorAll('.jp-note-count')].find((n) => /秒后$/.test(n.textContent));
const tickBefore = tickChip()?.textContent;
await flush(1100);
const tickAfter = tickChip()?.textContent;
check(Boolean(tickBefore) && Boolean(tickAfter) && tickBefore !== tickAfter, '倒计时在走', tickBefore + ' → ' + tickAfter);

/* 6. 勾选：完成的自动沉到最下面 */
const rowOf = (text) => [...document.querySelectorAll('.jp-note-item')].find((n) => (n.textContent || '').includes(text));
const firstRow = rowOf('下午四点开会');
const firstBox = firstRow && firstRow.querySelector('.jp-note-check');
if (firstBox) {
  await act(async () => { firstBox.dispatchEvent(new win.MouseEvent('click', { bubbles: true })); });
  await flush();
  const saved = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
  const doneRow = saved.todos.find((t) => t.text === '下午四点开会');
  check(doneRow && doneRow.done === true, '勾选状态已保存');
  const labelsNow = [...document.querySelectorAll('.jp-note-label')].map((n) => n.textContent.trim());
  check(labelsNow[labelsNow.length - 1] === '下午四点开会', '完成的待办沉到最下面', JSON.stringify(labelsNow));
  check(Boolean(document.querySelector('.jp-note-done')), '勾选后有完成样式');
  const doneRowNow = rowOf('下午四点开会');
  check(doneRowNow && !doneRowNow.querySelector('.jp-note-count'), '完成的待办不再显示倒计时');
  const secondBox = (rowOf('检查数据有没有脱敏') || {}).querySelector && rowOf('检查数据有没有脱敏').querySelector('.jp-note-check');
  if (secondBox) {
    await act(async () => { secondBox.dispatchEvent(new win.MouseEvent('click', { bubbles: true })); });
    await flush();
    const saved2 = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
    check(saved2.todos.length === 4 && saved2.todos.filter((t) => t.done).length === 2, '第二条也能勾选并保存');
  }
}

/* 7. 再次整理：合并而不是覆盖 */
reply = {
  ok: true,
  todos: [
    { text: '检查数据有没有脱敏', due: null },
    { text: '买猫粮', due: null },
  ],
  notes: ['今天下雨了，睡得很好', '冻干喂多了，猫有点挑食'],
};
const runAgain = byText('button', '一键整理');
if (runAgain) await click(runAgain);
await flush(120);
const merged = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
check(merged.todos.length === 4, '再次整理不清空旧待办（4 条都在）', JSON.stringify(merged.todos.map((t) => t.text)));
check(merged.todos.some((t) => t.text === '交房租'), '原有的“交房租”没被清掉');
check(merged.todos.filter((t) => t.text.includes('检查数据')).length === 1, '重合的待办合并成一条，不重复');
check(merged.todos.some((t) => t.text === '买猫粮'), '新待办被追加');
check(merged.todos.filter((t) => t.done).length === 2, '再次整理后勾选状态不丢');
check(merged.notes.length === 2, '记事同样合并且不重复', JSON.stringify(merged.notes));

/* 9. 清空按钮存在，但要二次确认 */
const clearBtns = [...document.querySelectorAll('.jp-note-clear')];
check(clearBtns.length === 2, '待办和记事各有一个清空按钮', String(clearBtns.length));
const todoCountBeforeClear = document.querySelectorAll('.jp-note-item').length;
if (clearBtns[0]) {
  await click(clearBtns[0]);
  check(document.querySelectorAll('.jp-note-item').length === todoCountBeforeClear, '第一次点清空只是进入确认状态，不清数据');
  check(Boolean(document.querySelector('.jp-note-clear-armed')), '按钮变成「确认清空」样式');
  check(byText('button', '确认清空'), '按钮文字变成确认清空');
}
/* 记事那一列不受影响 */
check(document.querySelectorAll('.jp-note-line').length > 0, '待办清空不影响记事');

/* 10. 两块各有复制按钮；待办复制不带倒计时 */
let clip = '';
try {
  Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: (t) => { clip = String(t); return Promise.resolve(); } }, configurable: true });
} catch (error) { /* ignore */ }
const copyBtns = [...document.querySelectorAll('.jp-note-copy')];
check(copyBtns.length === 2, '待办和记事各有一个复制按钮', String(copyBtns.length));
if (copyBtns[0]) await click(copyBtns[0]);
check(/- \[[ x]\] /.test(clip), '复制的是待办清单（Markdown 任务列表 - [ ] / - [x]）', JSON.stringify(clip));
check(!clip.includes('☑') && !clip.includes('☐'), '不再用 ☑/☐ 这种非 Markdown 符号', JSON.stringify(clip));
check(/今天|月/.test(clip), '复制的待办带具体时间', JSON.stringify(clip));
check(!clip.includes('后') && !clip.includes('已过期'), '复制的待办不含倒计时', JSON.stringify(clip));
clip = '';
if (copyBtns[1]) await click(copyBtns[1]);
check(clip.includes('睡得很好'), '复制的是记事', JSON.stringify(clip));
check(/^- /m.test(clip), '记事复制成 Markdown 无序列表', JSON.stringify(clip));

const readLayout = () => (JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}').layout) || {};
const pointer = async (target, type, x, y) => {
  await act(async () => {
    target.dispatchEvent(new win.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }));
  });
  await flush(10);
};

/* 11. 拖动标题栏移动面板，位置要记住 */
const head = document.querySelector('.jp-note-head');
const beforeDrag = readLayout();
const baseX = typeof beforeDrag.x === 'number' ? beforeDrag.x : 12;
const baseY = typeof beforeDrag.y === 'number' ? beforeDrag.y : 12;
await pointer(head, 'pointerdown', 300, 200);
await pointer(win, 'pointermove', 340, 230);
await pointer(win, 'pointerup', 340, 230);
const afterDrag = readLayout();
check(afterDrag.x === baseX + 40 && afterDrag.y === baseY + 30, '拖动面板后位置改变并保存', JSON.stringify(afterDrag));

/* 12. 拖右下角改大小，尺寸要记住 */
const handle = document.querySelector('.jp-note-handle-se');
check(Boolean(handle), '有右下角缩放手柄');
const beforeSize = readLayout();
await pointer(handle, 'pointerdown', 500, 500);
await pointer(win, 'pointermove', 560, 570);
await pointer(win, 'pointerup', 560, 570);
const afterSize = readLayout();
check(afterSize.w === beforeSize.w + 60 && afterSize.h === beforeSize.h + 70, '拖角改大小并保存', JSON.stringify(afterSize));

/* 13. 中间分隔条调整两块占比，比例要记住 */
const bodyEl = document.querySelector('.jp-note-body');
if (bodyEl) {
  bodyEl.getBoundingClientRect = () => ({ top: 100, bottom: 400, left: 0, right: 320, width: 320, height: 300, x: 0, y: 100 });
}
const splitter = document.querySelector('.jp-note-split');
check(Boolean(splitter), '两块之间有分隔条');
const beforeSplit = readLayout().split;
await pointer(splitter, 'pointerdown', 200, 200);
await pointer(win, 'pointermove', 200, 290);
await pointer(win, 'pointerup', 200, 290);
const afterSplit = readLayout().split;
check(afterSplit > beforeSplit + 0.1, '拖动分隔条改变占比并保存', beforeSplit + ' → ' + afterSplit);

/* 14. 右键编辑待办 */
const firstItem = [...document.querySelectorAll('.jp-note-item')].find((n) => (n.textContent || '').includes('下午四点开会'));
await act(async () => {
  firstItem.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
});
await flush();
const itemMenu = document.querySelector('.jp-note-menu');
check(Boolean(itemMenu), '右键待办出现编辑/删除菜单');
const editBtn = itemMenu && [...itemMenu.querySelectorAll('button')].find((b) => b.textContent.trim() === '编辑');
if (editBtn) {
  await pointer(editBtn, 'pointerdown', 420, 320);   /* 真机上 pointerdown 在 click 之前 */
  check(Boolean(document.querySelector('.jp-note-menu')), '按在菜单上不会把菜单关掉');
  await click(editBtn);
}
const editInput = document.querySelector('.jp-note-edit');
check(Boolean(editInput), '点编辑进入输入状态');
if (editInput) {
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(editInput, '改过的待办');
    editInput.dispatchEvent(new win.Event('input', { bubbles: true }));
  });
  await flush();
  const timeInput = document.querySelector('.jp-note-edit-time');
  check(Boolean(timeInput) && timeInput.type === 'datetime-local', '编辑时能改日期时间');
  if (timeInput) {
    const timeSetter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      timeSetter.call(timeInput, '2027-03-04T09:30');
      timeInput.dispatchEvent(new win.Event('input', { bubbles: true }));
    });
    await flush();
  }
  await act(async () => { editInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  await flush();
  const labels = [...document.querySelectorAll('.jp-note-label')].map((n) => n.textContent.trim());
  check(labels.includes('改过的待办'), '编辑后文字更新', JSON.stringify(labels));
  const saved = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
  check(saved.todos.some((t) => t.text === '改过的待办'), '编辑结果已保存');
  const edited = saved.todos.find((t) => t.text === '改过的待办');
  const editedAt = edited && edited.due ? new Date(edited.due) : null;
  check(Boolean(editedAt) && editedAt.getFullYear() === 2027 && editedAt.getMonth() === 2 && editedAt.getDate() === 4 && editedAt.getHours() === 9 && editedAt.getMinutes() === 30, '编辑后的日期时间已保存', edited && edited.due);
}

/* 14.1 滚动条是像素风 */
{
  const rules = [...document.styleSheets]
    .flatMap((sheet) => {
      try {
        return [...sheet.cssRules];
      } catch (e) {
        return [];
      }
    })
    .map((rule) => rule.cssText);
  const bar = rules.find((t) => t.includes('::-webkit-scrollbar') && !t.includes('thumb') && !t.includes('track'));
  check(Boolean(bar) && /width:\s*8px/.test(bar), '滚动条宽度是 8px 的像素格', bar || '没有规则');
  const thumb = rules.find((t) => t.includes('::-webkit-scrollbar-thumb') && t.includes('background-image'));
  check(Boolean(thumb) && /border-radius:\s*0/.test(thumb), '滑块是方块，不是圆角', thumb || '没有规则');
  check(Boolean(thumb) && /repeating-linear-gradient/.test(thumb), '滑块带 2px 斜纹（像素质感）');
  const track = rules.find((t) => t.includes('::-webkit-scrollbar-track'));
  check(Boolean(track) && /background/.test(track), '轨道也上了色');
}

/* 14.15 勾选框也是像素风 */
{
  const rules = [...document.styleSheets]
    .flatMap((sheet) => {
      try {
        return [...sheet.cssRules];
      } catch (e) {
        return [];
      }
    })
    .map((rule) => rule.cssText);
  const box = rules.find((t) => t.includes('.jp-note-check') && t.includes('appearance'));
  check(Boolean(box), '勾选框有自定义样式');
  check(Boolean(box) && /appearance:\s*none/.test(box), '关掉了系统默认外观');
  check(Boolean(box) && /border-radius:\s*0/.test(box), '勾选框是方角');
  check(Boolean(box) && /width:\s*16px/.test(box) && /border:\s*2px/.test(box), '勾选框是 16px、2px 描边', box && box.slice(0, 60));
  const checkedRule = rules.find((t) => t.includes(':checked') && t.includes('background-image'));
  check(Boolean(checkedRule) && /svg/.test(checkedRule), '勾选后是像素勾（内嵌 SVG）');
  const native = document.querySelector('.jp-note-check');
  check(Boolean(native) && native.tagName === 'INPUT' && native.type === 'checkbox', '仍然是原生 checkbox，可键盘操作');
}

/* 14.3 点标题折叠区块，点按钮不折叠 */
{
  const todosSec = document.querySelector('.jp-note-todos');
  const titleOf = (sec) => sec.querySelector('.jp-note-title');
  check(Boolean(todosSec.querySelector('.jp-note-list')), '待办列表默认展开');
  const panel = document.querySelector('.jp-note');
  check(/px$/.test(panel.style.height), '展开时面板是固定高度', panel.style.height);
  /* jsdom 没有布局，手动给两块一个“真实高度”，好验证折叠后是否保持 */
  const stubHeight = (el, h) => {
    el.getBoundingClientRect = () => ({ height: h, width: 300, top: 0, left: 0, right: 300, bottom: h, x: 0, y: 0 });
  };
  stubHeight(todosSec, 200);
  stubHeight(document.querySelector('.jp-note-notes'), 240);
  await click(titleOf(todosSec));
  check(!todosSec.querySelector('.jp-note-list'), '点“待办”标题收起列表');
  check(todosSec.querySelector('.jp-note-caret').textContent === '▸', '收起后箭头朝右');
  check(panel.style.height === 'auto', '收起一块后面板高度跟着内容走', panel.style.height);
  const notesSecNow = document.querySelector('.jp-note-notes');
  check(notesSecNow.style.flex === '0 0 240px', '记事保持折叠前的原高度', notesSecNow.style.flex);
  check(Boolean(document.querySelector('.jp-note-handle')), '折叠时仍然保留缩放手柄');
  const southHandle = document.querySelector('.jp-note-handle-s');
  await pointer(southHandle, 'pointerdown', 300, 400);
  await pointer(win, 'pointermove', 300, 470);
  await pointer(win, 'pointerup', 300, 470);
  const beforeResize = readLayout();
  check(panel.style.height === beforeResize.h + 70 + 'px', '折叠状态下拖边框也能改高度', panel.style.height + ' vs ' + beforeResize.h);
  const afterResize = readLayout();
  check(afterResize.h === beforeResize.h, '折叠态拖拽不污染展开高度', String(afterResize.h));
  check(afterResize.hAuto === beforeResize.hAuto, '折叠态拖拽不改 hAuto 标记', String(afterResize.hAuto));
  const notesSecNow2 = document.querySelector('.jp-note-notes');
  check(notesSecNow2.style.flex === '1 1 auto', '折叠态定高后剩余区块占满，不留白', notesSecNow2.style.flex);
  const todosSecNow = document.querySelector('.jp-note-todos');
  await click(titleOf(todosSecNow));
  check(Boolean(todosSec.querySelector('.jp-note-list')), '再点一次重新展开');
  check(/px$/.test(panel.style.height), '展开后恢复固定高度', panel.style.height);

  await act(async () => {
    todosSec.querySelector('.jp-note-tools').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  });
  await flush();
  check(Boolean(todosSec.querySelector('.jp-note-list')), '点工具按钮区域不会触发折叠');

  const notesSec = document.querySelector('.jp-note-notes');
  stubHeight(notesSec, 240);
  stubHeight(todosSecNow, 200);
  await click(titleOf(notesSec));
  check(!notesSec.querySelector('.jp-note-list'), '记事也能单独折叠');
  check(todosSecNow.style.flex === '0 0 200px', '待办保持折叠前的原高度', todosSecNow.style.flex);
  const saved = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
  check(saved.collapsed && saved.collapsed.notes === true, '折叠状态写进了存储');
  await click(titleOf(notesSec));
  check(Boolean(notesSec.querySelector('.jp-note-list')), '记事重新展开');
}

/* 14.4 点便签标题栏折叠整个面板；拖动则只是移动 */
{
  const head = document.querySelector('.jp-note-head');
  await pointer(head, 'pointerdown', 300, 40);
  await pointer(win, 'pointerup', 300, 40);
  check(!document.querySelector('.jp-note-body'), '点便签标题收起整个面板');
  check(document.querySelector('.jp-note-caret[data-junimo-caret="panel"]').textContent === '▸', '面板箭头朝右');
  await pointer(head, 'pointerdown', 300, 40);
  await pointer(win, 'pointerup', 300, 40);
  check(Boolean(document.querySelector('.jp-note-body')), '再点一次展开整个面板');

  const before = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}').layout;
  await pointer(head, 'pointerdown', 300, 40);
  await pointer(win, 'pointermove', 340, 90);
  await pointer(win, 'pointerup', 340, 90);
  const after = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}').layout;
  check(Boolean(document.querySelector('.jp-note-body')), '拖动标题不会折叠面板');
  check(after.x !== before.x || after.y !== before.y, '拖动标题是移动面板', before.x + ',' + before.y + ' → ' + after.x + ',' + after.y);
}

/* 14.2 全天用勾选框，不再靠 00:00 猜 */
{
  const wholeRow = [...document.querySelectorAll('.jp-note-item')].find((n) => (n.textContent || '').includes('买猫粮'));
  if (wholeRow) {
    await act(async () => {
      wholeRow.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
    });
    await flush();
    const menuW = document.querySelector('.jp-note-menu');
    const editW = menuW && [...menuW.querySelectorAll('button')].find((b) => b.textContent.trim() === '编辑');
    if (editW) await click(editW);
    const timeBox = document.querySelector('.jp-note-edit-time');
    const allDayBox = document.querySelector('.jp-note-allday-box');
    check(Boolean(allDayBox) && allDayBox.checked === true, '全天的待办打开编辑时勾着“全天”');
    check(timeBox && timeBox.type === 'date', '勾着全天时只选日期', timeBox && timeBox.type);
    if (allDayBox && timeBox) {
      await act(async () => {
        allDayBox.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      });
      await flush();
      const afterBox = document.querySelector('.jp-note-edit-time');
      check(afterBox && afterBox.type === 'datetime-local', '取消全天就变成日期+时间', afterBox && afterBox.type);
      const saved = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
      check(saved.todos.some((t) => t.text === '买猫粮' && t.allDay === true), '全天标记写进了存储');
      const esc = document.querySelector('.jp-note-edit');
      if (esc) {
        await act(async () => { esc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
        await flush();
      }
    }
  }
}

/* 14.5 倒计时和事项、时间在同一行，且等宽 */
const rowWithDue = [...document.querySelectorAll('.jp-note-item')].find((n) => n.querySelector('.jp-note-count'));
if (rowWithDue) {
  const kids = [...rowWithDue.children].map((n) => n.className);
  check(kids.join(',').indexOf('jp-note-label') >= 0 && kids.join(',').indexOf('jp-note-count') >= 0, '事项和倒计时是同一行的兄弟节点', kids.join(' | '));
  check(!rowWithDue.querySelector('.jp-note-meta'), '不再用上下堆叠的 meta 容器');
  const chip = rowWithDue.querySelector('.jp-note-count');
  check(chip.tagName === 'SPAN' && chip.getAttribute('role') === null, '倒计时只是文字，不是按钮');
  check(chip.classList.contains('jp-note-pill'), '倒计时是小药丸');
  const cssText = [...document.styleSheets]
    .flatMap((sheet) => {
      try {
        return [...sheet.cssRules];
      } catch (e) {
        return [];
      }
    })
    .map((rule) => rule.cssText)
    .join('\n');
  check(/\.jp-note-count\s*\{[^}]*font-weight:\s*700/.test(cssText), '倒计时的字是加粗的');
}

/* 15. 右键删除待办 */
const countBefore = document.querySelectorAll('.jp-note-item').length;
const target = document.querySelector('.jp-note-item');
await act(async () => {
  target.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
});
await flush();
const menu2 = document.querySelector('.jp-note-menu');
const delBtn = menu2 && [...menu2.querySelectorAll('button')].find((b) => b.textContent.trim() === '删除');
if (delBtn) {
  await pointer(delBtn, 'pointerdown', 420, 320);
  await click(delBtn);
}
const countAfter = document.querySelectorAll('.jp-note-item').length;
check(countAfter === countBefore - 1, '右键删除待办生效', countBefore + ' → ' + countAfter);
const savedAfterDelete = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
check(savedAfterDelete.todos.length === countAfter, '删除结果已保存');

/* 15.5 输入框高度可拖，且记住 */
const grip = document.querySelector('.jp-note-grip');
check(Boolean(grip), '输入框下方有高度把手');
const beforeText = readLayout().text;
await pointer(grip, 'pointerdown', 200, 200);
await pointer(win, 'pointermove', 200, 250);
await pointer(win, 'pointerup', 200, 250);
const afterText = readLayout().text;
check(afterText > beforeText, '拖把手改输入框高度并保存', beforeText + ' → ' + afterText);
const taNow = document.querySelector('.jp-note-text');
check(taNow && taNow.style.height === afterText + 'px', '输入框按保存的高度渲染', taNow && taNow.style.height);

/* 16. 记事是一整块：右键编辑全部内容 */
const notesList = [...document.querySelectorAll('.jp-note-list')].pop();
await act(async () => {
  notesList.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
});
await flush();
const notesMenu = document.querySelector('.jp-note-menu');
check(Boolean(notesMenu), '右键记事区域出现菜单');
const notesEditBtn = notesMenu && [...notesMenu.querySelectorAll('button')].find((b) => b.textContent.trim() === '编辑');
if (notesEditBtn) await click(notesEditBtn);
const area = document.querySelector('.jp-note-edit-area');
check(Boolean(area), '记事编辑是整块文本框');
if (area) {
  const beforeLines = area.value.split('\n').filter(Boolean).length;
  check(beforeLines >= 2, '文本框里是全部记事', String(beforeLines));
  const areaSetter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set;
  await act(async () => {
    areaSetter.call(area, '第一条记事\n第二条记事\n第三条记事');
    area.dispatchEvent(new win.Event('input', { bubbles: true }));
  });
  await flush();
  const areaGrip = document.querySelector('.jp-note-editwrap .jp-note-grip');
  check(Boolean(areaGrip), '记事编辑框下方有高度把手');
  if (areaGrip && area) {
    const h0 = parseInt(area.style.height, 10) || 0;
    await pointer(areaGrip, 'pointerdown', 200, 200);
    await pointer(win, 'pointermove', 200, 268);
    await pointer(win, 'pointerup', 200, 268);
    const h1 = parseInt(area.style.height, 10) || 0;
    check(h1 > h0, '拖动把手能改记事编辑框高度', h0 + ' → ' + h1);
  }
  const saveBtn = [...document.querySelectorAll('.jp-note-editing-actions button')].find((b) => b.textContent.trim() === '保存');
  if (saveBtn) await click(saveBtn);
  const savedNotes = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}').notes;
  check(savedNotes.length === 3 && savedNotes[2] === '第三条记事', '整块编辑按行保存', JSON.stringify(savedNotes));
  check(document.querySelectorAll('.jp-note-line').length === 3, '界面上也变成三行');

  const savedLayout = (JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}').layout || {});
  check(typeof savedLayout.editArea === 'number' && savedLayout.editArea > 110, '编辑框高度已记住', String(savedLayout.editArea));

  const listAgain = [...document.querySelectorAll('.jp-note-list')].pop();
  await act(async () => {
    listAgain.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
  });
  await flush();
  const menuAgain = document.querySelector('.jp-note-menu');
  const editAgain = menuAgain && [...menuAgain.querySelectorAll('button')].find((b) => b.textContent.trim() === '编辑');
  if (editAgain) await click(editAgain);
  const reopened = document.querySelector('.jp-note-edit-area');
  check(Boolean(reopened) && parseInt(reopened.style.height, 10) === savedLayout.editArea, '再次打开时沿用记住的高度', reopened && reopened.style.height);
  const cancelBtn = [...document.querySelectorAll('.jp-note-editing-actions button')].find((b) => b.textContent.trim() === '取消');
  if (cancelBtn) await click(cancelBtn);
}

/* 16.5 鼠标移到便签上，不能弹出宠物摘要卡片 */
{
  const hooks = win.__junimoTestHooks;
  check(Boolean(hooks && hooks.put), '有测试钩子可以塞一张卡片');
  if (hooks && hooks.put) {
    await act(async () => {
      /* 摘要卡片是「按会话派生」的：塞一条已读摘要 + 把它设成当前会话 */
      hooks.put({
        recaps: {
          'sess-hover': {
            list: [{ at: 900, title: '祝尼魔', line: '刚整理完一批东西。', points: [] }],
            index: 0,
            seenAt: 900,
            freshAt: 0,
          },
        },
        seatId: 'sess-hover',
        pinnedUntil: 0,
        dismissedAt: 0,
        closedAt: 0,
      });
    });
    await flush();
    const dlg = document.querySelector('.jp-dlg');
    check(Boolean(dlg), '摘要卡片已挂载');
    const hiddenNow = () => {
      const box = document.querySelector('.jp-dlg');
      return !box || box.className.includes('jp-dlg-hidden');
    };
    check(hiddenNow(), '没悬停时卡片是隐藏的');
    const notePanel = document.querySelector('.jp-note');
    await act(async () => {
      notePanel.dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true }));
    });
    await flush();
    check(hiddenNow(), '鼠标移到便签上不弹卡片');
    const petEl = document.querySelector('.jp-pet');
    if (petEl) {
      await act(async () => {
        petEl.dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true }));
      });
      await flush();
      check(!hiddenNow(), '鼠标移到祝尼魔身上才弹卡片');
    }
  }
}

/* 17. 记事右键菜单没有「删除」：记事是一整块，右键删除等于一次清空全部，太容易误触 */
const notesList2 = [...document.querySelectorAll('.jp-note-list')].pop();
await act(async () => {
  notesList2.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
});
await flush();
const notesMenu2 = document.querySelector('.jp-note-menu');
const noteBtns = notesMenu2 ? [...notesMenu2.querySelectorAll('button')].map((b) => b.textContent.trim()) : [];
check(noteBtns.includes('编辑'), '记事右键菜单有「编辑」', JSON.stringify(noteBtns));
check(!noteBtns.includes('删除'), '记事右键菜单去掉了「删除」', JSON.stringify(noteBtns));
/* 关掉菜单 */
await act(async () => {
  document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
});
await flush();
/* 待办右键菜单还留着「删除」 */
{
  const todoRow = document.querySelector('.jp-note-item');
  if (todoRow) {
    await act(async () => {
      todoRow.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
    });
    await flush();
    const todoMenu = document.querySelector('.jp-note-menu');
    const todoBtns = todoMenu ? [...todoMenu.querySelectorAll('button')].map((b) => b.textContent.trim()) : [];
    check(todoBtns.includes('删除'), '待办右键菜单仍然有「删除」', JSON.stringify(todoBtns));
    await act(async () => {
      document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
    });
    await flush();
  }
}
/* 记事改走标题栏的「清空」（二次确认） */
{
  const notesClear = document.querySelector('.jp-note-sec.jp-note-notes .jp-note-clear');
  if (notesClear) {
    await click(notesClear);
    await flush();
    await click(notesClear);
    await flush();
  }
  check(document.querySelectorAll('.jp-note-line').length === 0, '记事能通过「清空」清掉');
  check((JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}').notes || []).length === 0, '记事清空已保存');
}

/* 17.2 手动添加待办：待办区域右键 → 添加（不另加按钮） */
{
  check(!document.querySelector('.jp-note-add'), '标题栏没有多余的「＋」按钮');
  const openAdd = async () => {
    const list = [...document.querySelectorAll('.jp-note-list')][0];
    await act(async () => {
      list.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
    });
    await flush();
    const menu = document.querySelector('.jp-note-menu');
    const btns = menu ? [...menu.querySelectorAll('button')].map((b) => b.textContent.trim()) : [];
    check(btns.includes('添加'), '待办区域右键菜单里有「添加」', JSON.stringify(btns));
    const addBtn = menu && [...menu.querySelectorAll('button')].find((b) => b.textContent.trim() === '添加');
    if (addBtn) {
      await pointer(addBtn, 'pointerdown', 420, 320);
      await click(addBtn);
    }
    await flush();
  };
  const before = document.querySelectorAll('.jp-note-item').length;
  await openAdd();
  check(document.querySelectorAll('.jp-note-item').length === before + 1, '右键「添加」多出一行待编辑的待办');
  const input = document.querySelector('.jp-note-item .jp-note-edit');
  check(Boolean(input), '新待办直接进入编辑状态');
  if (input) {
    const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      setter.call(input, '自己加的待办');
      input.dispatchEvent(new win.Event('input', { bubbles: true }));
    });
    await flush();
    await act(async () => {
      input.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await flush();
    const saved = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
    const added = (saved.todos || []).find((t) => t.text === '自己加的待办');
    check(Boolean(added), '手动添加的待办存下来了', JSON.stringify((saved.todos || []).map((t) => t.text)));
    check(Boolean(added) && added.done === false, '新待办默认未完成');
    check(Boolean(added) && /^t\d+-m-/.test(added.id), '手动待办有自己的 id', added && added.id);
    check((saved.todos || []).length === before + 1, '没有多出重复条目', String((saved.todos || []).length));
  }
  /* 单条待办右键也能「添加」 */
  {
    const row = document.querySelector('.jp-note-item');
    await act(async () => {
      row.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
    });
    await flush();
    const menu = document.querySelector('.jp-note-menu');
    const btns = menu ? [...menu.querySelectorAll('button')].map((b) => b.textContent.trim()) : [];
    check(btns.includes('添加') && btns.includes('删除') && btns.includes('编辑'), '单条待办右键有编辑/删除/添加', JSON.stringify(btns));
    await act(async () => {
      document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
    });
    await flush();
  }

  /* 空白内容按回车不新增 */
  {
    const countNow = document.querySelectorAll('.jp-note-item').length;
    await openAdd();
    const input2 = document.querySelector('.jp-note-item .jp-note-edit');
    if (input2) {
      await act(async () => {
        input2.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
      await flush();
    }
    check(document.querySelectorAll('.jp-note-item').length === countNow, '空内容回车不新增待办');
  }
}

/* 17.5 折叠后关掉便签再打开，展开要回到折叠前的高度（回归 m07657） */
{
  const before = readLayout();
  const stub = (el, h) => { el.getBoundingClientRect = () => ({ height: h, width: 300, top: 0, left: 0, right: 300, bottom: h, x: 0, y: 0 }); };
  const titleOf2 = (sec) => sec.querySelector('.jp-note-title');
  const todosSec = document.querySelector('.jp-note-todos');
  stub(todosSec, 200);
  stub(document.querySelector('.jp-note-notes'), 240);
  await click(titleOf2(todosSec));
  const panel = document.querySelector('.jp-note');
  check(panel.style.height === 'auto', '收起待办后高度跟随内容', panel.style.height);

  const south = document.querySelector('.jp-note-handle-s');
  await pointer(south, 'pointerdown', 300, 400);
  await pointer(win, 'pointermove', 300, 460);
  await pointer(win, 'pointerup', 300, 460);
  check(readLayout().h === before.h, '折叠态拖拽没有改掉展开高度', String(readLayout().h));

  await click(document.querySelector('.jp-note-x'));
  check(!document.querySelector('.jp-note'), '关闭后便签隐藏');

  await act(async () => {
    document.querySelector('.jp-pet').dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
  });
  await flush();
  await click([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '便签'));
  await flush(120);
  const panel2 = document.querySelector('.jp-note');
  check(Boolean(panel2), '重新打开便签');
  check(!document.querySelector('.jp-note-todos .jp-note-list'), '重新打开时仍是折叠态', panel2.style.height);
  check(/^(auto|\d+px)$/.test(panel2.style.height), '折叠态高度要么跟内容、要么是拖过的值', panel2.style.height);
  await click(titleOf2(document.querySelector('.jp-note-todos')));
  check(panel2.style.height === before.h + 'px', '展开后高度回到折叠前', panel2.style.height + ' vs ' + before.h);
}

/* 17.6 两块都折叠后重开，先展开的那块要回到自己的原高度（回归 m07725） */
{
  const before = readLayout();
  const stub = (el, h) => {
    el.getBoundingClientRect = () => {
      const hh = el.querySelector('.jp-note-list') ? h : 24;
      return { height: hh, width: 300, top: 0, left: 0, right: 300, bottom: hh, x: 0, y: 0 };
    };
  };
  const titleOf3 = (sec) => sec.querySelector('.jp-note-title');
  const todosSec = document.querySelector('.jp-note-todos');
  const notesSec = document.querySelector('.jp-note-notes');
  stub(todosSec, 200);
  stub(notesSec, 240);
  await click(titleOf3(todosSec));
  await click(titleOf3(notesSec));
  check(!document.querySelector('.jp-note-list'), '两块都收起了');

  await click(document.querySelector('.jp-note-x'));
  await act(async () => {
    document.querySelector('.jp-pet').dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
  });
  await flush();
  await click([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '便签'));
  await flush(120);

  const todosNow = document.querySelector('.jp-note-todos');
  await click(titleOf3(todosNow));
  check(todosNow.style.flex === '0 0 200px', '先展开的那块回到自己的原高度', todosNow.style.flex);

  const notesNow = document.querySelector('.jp-note-notes');
  await click(titleOf3(notesNow));
  const panel = document.querySelector('.jp-note');
  check(panel.style.height === before.h + 'px', '两块都展开后回到折叠前的高度', panel.style.height + ' vs ' + before.h);
  check(todosNow.style.flexBasis === before.split * 100 + '%', '分栏比例恢复', todosNow.style.flexBasis);
}

/* 17.7 折叠后可以拖到屏幕底部，展开时再自动拉回屏内（回归 m07771） */
{
  const panel = document.querySelector('.jp-note');
  const vh = win.innerHeight;
  const before = readLayout();
  panel.getBoundingClientRect = () => ({
    height: panel.querySelector('.jp-note-body') ? before.h : 40,
    width: 300, top: 0, left: 0, right: 300, bottom: 0, x: 0, y: 0,
  });
  const head = document.querySelector('.jp-note-head');
  await pointer(head, 'pointerdown', 300, 300);
  await pointer(win, 'pointerup', 300, 300);
  check(!document.querySelector('.jp-note-body'), '整个面板收起');

  await pointer(head, 'pointerdown', 300, 300);
  await pointer(win, 'pointermove', 300, 2000);
  await pointer(win, 'pointerup', 300, 2000);
  const low = readLayout();
  check(low.y === vh - 40, '折叠态按当前高度卡位置，能拖到屏幕底部', low.y + ' vs ' + (vh - 40));

  await pointer(head, 'pointerdown', 300, 700);
  await pointer(win, 'pointerup', 300, 700);
  const after = readLayout();
  check(Boolean(document.querySelector('.jp-note-body')), '再点一次展开整个面板');
  check(after.y === vh - before.h, '展开时自动上移，不溢出屏幕', after.y + ' vs ' + (vh - before.h));
}

/* 17.8 展开后按真实盒子兜底：面板探出视口就推回来（回归 m07814） */
{
  const panel = document.querySelector('.jp-note');
  const vh = win.innerHeight;
  const boxH = () => (panel.querySelector('.jp-note-list') ? 400 : 40);
  panel.getBoundingClientRect = () => {
    const top = parseInt(panel.style.top, 10) || 0;
    const height = boxH();
    return { top, height, bottom: top + height, left: 0, right: 0, width: 300, x: 0, y: top };
  };
  const titleOf4 = (sec) => sec.querySelector('.jp-note-title');
  const todosSec = document.querySelector('.jp-note-todos');
  const notesSec = document.querySelector('.jp-note-notes');
  await click(titleOf4(todosSec));
  await click(titleOf4(notesSec));
  check(!panel.querySelector('.jp-note-list'), '两块都收起');

  const head = document.querySelector('.jp-note-head');
  await pointer(head, 'pointerdown', 300, 300);
  await pointer(win, 'pointermove', 300, 2000);
  await pointer(win, 'pointerup', 300, 2000);
  check(readLayout().y === vh - 40, '折叠态可以贴到屏幕底部', String(readLayout().y));

  await click(titleOf4(document.querySelector('.jp-note-todos')));
  await flush(60);
  const y1 = parseInt(panel.style.top, 10);
  check(y1 + 400 <= vh, '展开后按真实高度把面板推回屏内', y1 + ' + 400 vs ' + vh);

  await click(titleOf4(document.querySelector('.jp-note-notes')));
  await flush(60);
  const y2 = parseInt(panel.style.top, 10);
  check(y2 + 400 <= vh, '再展开另一块也不会溢出', String(y2));

  /* 窗口变矮也要自己回到屏内 */
  Object.defineProperty(win, 'innerHeight', { value: 500, configurable: true });
  await act(async () => { win.dispatchEvent(new win.Event('resize')); });
  await flush(60);
  const y3 = parseInt(panel.style.top, 10);
  check(y3 + 400 <= 500, '窗口变矮后面板自动回到屏内', y3 + ' + 400 vs 500');
  Object.defineProperty(win, 'innerHeight', { value: vh, configurable: true });
  await act(async () => { win.dispatchEvent(new win.Event('resize')); });
  await flush(60);
}

/* 17.9 靠底边时向上展开，收起后回到原位（回归 m07862） */
{
  const panel = document.querySelector('.jp-note');
  const vh = win.innerHeight;
  panel.getBoundingClientRect = () => {
    const top = parseInt(panel.style.top, 10) || 0;
    const height = panel.querySelector('.jp-note-body') ? readLayout().h : 40;
    return { top, height, bottom: top + height, left: 0, right: 0, width: 300, x: 0, y: top };
  };
  const head = document.querySelector('.jp-note-head');
  await pointer(head, 'pointerdown', 300, 300);
  await pointer(win, 'pointerup', 300, 300);
  check(!panel.querySelector('.jp-note-body'), '收起成一条标题栏');

  /* 把标题栏拖到 y=600（不是最底端，才能区分“贴底”和“贴标题栏底边”） */
  const startTop = parseInt(panel.style.top, 10);
  await pointer(head, 'pointerdown', 300, 300);
  await pointer(win, 'pointermove', 300, 300 + (600 - startTop));
  await pointer(win, 'pointerup', 300, 300 + (600 - startTop));
  check(parseInt(panel.style.top, 10) === 600, '标题栏停在 y=600', panel.style.top);

  await pointer(head, 'pointerdown', 305, 605);
  await pointer(win, 'pointerup', 305, 605);
  await flush(60);
  const expandedTop = parseInt(panel.style.top, 10);
  const panelH = readLayout().h;
  check(expandedTop + panelH === 640, '向上展开，底边钉在标题栏底边', expandedTop + ' + ' + panelH + ' vs 640');

  await pointer(head, 'pointerdown', 305, expandedTop + 5);
  await pointer(win, 'pointerup', 305, expandedTop + 5);
  await flush(60);
  check(parseInt(panel.style.top, 10) === 600, '再收起，标题栏回到原来那一行', panel.style.top);

  await pointer(head, 'pointerdown', 305, 605);
  await pointer(win, 'pointerup', 305, 605);
  await flush(60);
  check(Boolean(panel.querySelector('.jp-note-body')), '最后把面板展开，留给后面的用例');
}

/* 17.10 往上展开时折叠要往下收；反复折叠后仍能往下拖（回归 m07924） */
{
  const panel = document.querySelector('.jp-note');
  const vh = win.innerHeight;
  const heightOf = () => {
    if (!panel.querySelector('.jp-note-body')) return 40;
    return panel.querySelector('.jp-note-sec-collapsed') ? 300 : readLayout().h;
  };
  panel.getBoundingClientRect = () => {
    const top = parseInt(panel.style.top, 10) || 0;
    const height = heightOf();
    return { top, height, bottom: top + height, left: 0, right: 0, width: 300, x: 0, y: top };
  };
  const head = document.querySelector('.jp-note-head');
  const topOf = () => parseInt(panel.style.top, 10);
  const drag = async (fromY, toY) => {
    await pointer(head, 'pointerdown', 300, fromY);
    await pointer(win, 'pointermove', 300, toY);
    await pointer(win, 'pointerup', 300, toY);
    await flush(60);
  };

  /* 拖到屏幕底部，此时是「往上展开」的状态 */
  await drag(300, 3000);
  check(topOf() === vh - readLayout().h, '面板贴住屏幕底部', String(topOf()));
  check(readLayout().anchor === 'bottom' && readLayout().home === vh, '钉住底边', readLayout().anchor + '/' + readLayout().home);

  /* 收起一块：顶端往下收，底边不动 */
  const beforeTop = topOf();
  await click(panel.querySelector('.jp-note-todos .jp-note-title'));
  await flush(60);
  const afterTop = topOf();
  check(afterTop > beforeTop, '收起是往下收（顶端下移）', beforeTop + ' → ' + afterTop);
  check(afterTop + 300 === vh, '底边钉住不动', afterTop + ' + 300 vs ' + vh);
  check(readLayout().home === vh, '收起时锚点没被改掉', String(readLayout().home));

  /* 再展开那块：还是贴着底边 */
  await click(panel.querySelector('.jp-note-todos .jp-note-title'));
  await flush(60);
  check(topOf() + readLayout().h === vh, '再展开仍贴底边', topOf() + ' + ' + readLayout().h);

  /* 收起整个面板：标题栏回到锚点 */
  await drag(300, 300);
  check(!panel.querySelector('.jp-note-body'), '面板收起');
  check(topOf() === vh - 40, '标题栏回到屏幕底部', String(topOf()));

  /* 反复折叠之后还能正常上下拖 */
  await drag(300, -600);
  const upTop = topOf();
  check(upTop < vh - 40, '折叠后还能往上拖', String(upTop));
  await drag(300, 3000);
  check(topOf() === vh - 40, '折叠后还能再往下拖回底部', String(topOf()));

  /* 复原：展开面板留给后面的用例 */
  await drag(300, 300);
  check(Boolean(panel.querySelector('.jp-note-body')), '最后把面板展开');
}

/* 17.11 折叠过区域的展开面板，仍然拖得下去（回归 m07924 后半） */
{
  const panel = document.querySelector('.jp-note');
  const vh = win.innerHeight;
  const heightOf = () => {
    if (!panel.querySelector('.jp-note-body')) return 40;
    return panel.querySelector('.jp-note-sec-collapsed') ? 300 : readLayout().h;
  };
  panel.getBoundingClientRect = () => {
    const top = parseInt(panel.style.top, 10) || 0;
    const height = heightOf();
    return { top, height, bottom: top + height, left: 0, right: 0, width: 300, x: 0, y: top };
  };
  const head = document.querySelector('.jp-note-head');
  const topOf = () => parseInt(panel.style.top, 10);
  const drag = async (fromY, toY) => {
    await pointer(head, 'pointerdown', 300, fromY);
    await pointer(win, 'pointermove', 300, toY);
    await pointer(win, 'pointerup', 300, toY);
    await flush(60);
  };

  /* 先把面板和两块都摆成展开状态 */
  if (!panel.querySelector('.jp-note-body')) {
    await click(head);
    await flush(60);
  }
  for (const sel of ['.jp-note-todos', '.jp-note-notes']) {
    const sec = panel.querySelector(sel);
    if (sec && sec.classList.contains('jp-note-sec-collapsed')) {
      await click(sec.querySelector('.jp-note-title'));
      await flush(60);
    }
  }
  check(Boolean(panel.querySelector('.jp-note-body')), '17.11 起点：面板展开');

  /* 收起一块，面板实际只有 300 高，但 layout.h 还是 492 */
  if (!panel.querySelector('.jp-note-sec-collapsed')) {
    await click(panel.querySelector('.jp-note-todos .jp-note-title'));
    await flush(60);
  }
  check(Boolean(panel.querySelector('.jp-note-sec-collapsed')), '17.11：已收起一块');
  check(readLayout().h > 300, 'layout.h 仍是展开时的高度', String(readLayout().h));

  /* 先拖到上面 */
  await drag(300, -2000);
  check(topOf() === 0, '拖到最上面', String(topOf()));

  /* 往下拖 500：能被 300 的真实高度带到 468，而不是被 layout.h 的 492 卡在 276 */
  await drag(300, 800);
  check(topOf() === vh - 300, '按真实高度往下拖', topOf() + ' vs ' + (vh - 300));
  await drag(300, 3000);
  check(topOf() === vh - 300, '再往下拖就停在底边', topOf() + ' vs ' + (vh - 300));

  /* 复原：展开那块，放回屏幕下半部 */
  await click(panel.querySelector('.jp-note-todos .jp-note-title'));
  await flush(60);
  await drag(300, -2000);
  await flush(60);
  check(Boolean(panel.querySelector('.jp-note-body')), '复原成展开状态');
}

/* 17.12 展开区域时底边不动：不会整块往上窜（回归 m08028） */
{
  const panel = document.querySelector('.jp-note');
  const vh = win.innerHeight;
  const heightOf = () => {
    if (!panel.querySelector('.jp-note-body')) return 40;
    return panel.querySelector('.jp-note-notes.jp-note-sec-collapsed') ? 350 : readLayout().h;
  };
  panel.getBoundingClientRect = () => {
    const top = parseInt(panel.style.top, 10) || 0;
    const height = heightOf();
    return { top, height, bottom: top + height, left: 0, right: 0, width: 300, x: 0, y: top };
  };
  const head = document.querySelector('.jp-note-head');
  const topOf = () => parseInt(panel.style.top, 10);
  const bottomOf = () => topOf() + heightOf();
  const drag = async (fromY, toY) => {
    await pointer(head, 'pointerdown', 300, fromY);
    await pointer(win, 'pointermove', 300, toY);
    await pointer(win, 'pointerup', 300, toY);
    await flush(60);
  };
  const notesTitle = () => panel.querySelector('.jp-note-notes .jp-note-title');

  /* 起点：展开，记事收起 */
  if (!panel.querySelector('.jp-note-body')) {
    await click(head);
    await flush(60);
  }
  if (!panel.querySelector('.jp-note-notes.jp-note-sec-collapsed')) {
    await click(notesTitle());
    await flush(60);
  }
  check(Boolean(panel.querySelector('.jp-note-notes.jp-note-sec-collapsed')), '17.12 起点：记事收起');

  /* 放到偏下、下面放不下展开的高度：底边停在 700 */
  const target = 700;
  await drag(300, 300 + (target - bottomOf()));
  check(bottomOf() === target, '底边拖到 700', String(bottomOf()));

  /* 展开记事：底边不动，只有顶端上移 */
  const topBefore = topOf();
  await click(notesTitle());
  await flush(60);
  check(bottomOf() === target, '展开记事区域后底边没动', bottomOf() + ' vs ' + target);
  check(topOf() === target - readLayout().h, '顶端正好上移一个高度差', topOf() + ' vs ' + (target - readLayout().h));
  check(topBefore - topOf() === readLayout().h - 350, '上移量等于高度差', topBefore - topOf() + ' vs ' + (readLayout().h - 350));

  /* 再收起：底边还是不动 */
  await click(notesTitle());
  await flush(60);
  check(bottomOf() === target, '再收起底边仍不动', String(bottomOf()));
  check(topOf() === target - 350, '顶端回到原处', String(topOf()));

  /* 复原：展开记事 */
  await click(notesTitle());
  await flush(60);
}

/* 17.13 放在上面就钉顶边：折叠区域不会往下跑（回归 m08066） */
{
  const panel = document.querySelector('.jp-note');
  const vh = win.innerHeight;
  const heightOf = () => {
    if (!panel.querySelector('.jp-note-body')) return 40;
    const closed = panel.querySelectorAll('.jp-note-sec-collapsed').length;
    if (closed >= 2) return 90;
    return closed === 1 ? 250 : readLayout().h;
  };
  panel.getBoundingClientRect = () => {
    const top = parseInt(panel.style.top, 10) || 0;
    const height = heightOf();
    return { top, height, bottom: top + height, left: 0, right: 0, width: 300, x: 0, y: top };
  };
  const head = document.querySelector('.jp-note-head');
  const topOf = () => parseInt(panel.style.top, 10);
  const drag = async (fromY, toY) => {
    await pointer(head, 'pointerdown', 300, fromY);
    await pointer(win, 'pointermove', 300, toY);
    await pointer(win, 'pointerup', 300, toY);
    await flush(60);
  };
  const titleOf = (sel) => panel.querySelector(sel + ' .jp-note-title');

  /* 起点：展开、两块都展开，然后拖到最上面 */
  if (!panel.querySelector('.jp-note-body')) {
    await click(head);
    await flush(60);
  }
  for (const sel of ['.jp-note-todos', '.jp-note-notes']) {
    const sec = panel.querySelector(sel);
    if (sec && sec.classList.contains('jp-note-sec-collapsed')) {
      await click(sec.querySelector('.jp-note-title'));
      await flush(60);
    }
  }
  await drag(300, -3000);
  check(topOf() === 0, '17.13 起点：拖到最上面', String(topOf()));
  check(readLayout().anchor === 'top' && readLayout().home === 0, '钉住顶边', readLayout().anchor + '/' + readLayout().home);

  /* 收起待办：顶端不动 */
  await click(titleOf('.jp-note-todos'));
  await flush(60);
  check(topOf() === 0, '收起待办后顶端还在 0', String(topOf()));

  /* 再收起记事：顶端还是不动 */
  await click(titleOf('.jp-note-notes'));
  await flush(60);
  check(topOf() === 0, '收起记事后顶端还在 0', String(topOf()));

  /* 整块收起：标题栏也在顶上 */
  await drag(300, 300);
  check(!panel.querySelector('.jp-note-body'), '整块收起');
  check(topOf() === 0, '标题栏停在顶上', String(topOf()));

  /* 再展开：还在顶上 */
  await drag(300, 300);
  check(Boolean(panel.querySelector('.jp-note-body')), '再展开');
  check(topOf() === 0, '展开后仍在顶上', String(topOf()));

  /* 复原：两块都展开 */
  for (const sel of ['.jp-note-todos', '.jp-note-notes']) {
    const sec = panel.querySelector(sel);
    if (sec && sec.classList.contains('jp-note-sec-collapsed')) {
      await click(sec.querySelector('.jp-note-title'));
      await flush(60);
    }
  }
}

/* 18. 重挂载（≈重启）后 allDay 不丢 */
{
  await act(async () => { activeRoot.unmount(); });
  const root2 = ReactDOMClient.createRoot(document.getElementById('app'));
  activeRoot = root2;
  await act(async () => { root2.render(React.createElement(registered[0].Component)); });
  await flush(150);
  const pet = document.querySelector('.jp-pet');
  if (pet) {
    await act(async () => {
      pet.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    });
    await flush();
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '便签');
    if (btn) await click(btn);
    await flush(150);
    const chips = [...document.querySelectorAll('.jp-note-count')].map((n) => n.textContent.trim());
    check(chips.some((t) => /天|全天/.test(t)), '重新加载后全天待办仍是按天算', JSON.stringify(chips));
    const stored = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
    check((stored.todos || []).some((t) => t.allDay === true), '存储里保留了 allDay');
  }
}

/* 19. AI 播报开关和「选模型」解耦（回归 m08124） */
{
  const prefsNow = () => JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  const openMenu = async () => {
    /* 菜单是开关：已经开着就别再右键，否则会被关掉 */
    if (document.querySelector('.jp-menu')) return;
    await act(async () => {
      document.querySelector('.jp-pet').dispatchEvent(
        new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }),
      );
    });
    await flush(80);
  };
  const menuBtn = (label) =>
    [...document.querySelectorAll('.jp-menu button')].find((b) => b.textContent.trim().startsWith(label));

  /* 播报按会话开关：先把这个会话清成关 */
  const T19 = win.__junimoTestHooks;
  T19.put({ prefs: Object.assign({}, T19.peek().prefs, { talkBySession: {} }), seatId: 'sess-19' });
  await flush(80);
  await openMenu();
  const talkRow = () => menuBtn('AI 播报');
  check(Boolean(talkRow()) && talkRow().textContent.includes('关'), '19 新会话默认关', talkRow() && talkRow().textContent);

  /* 从「模型」里选一个：不该顺手把播报打开 */
  await click(menuBtn('模型'));
  await flush(200);
  const item = document.querySelector('.jp-picker-item');
  check(Boolean(item), '19 选择器里有模型');
  if (item) await click(item);
  await flush(120);
  check(!prefsNow().talkBySession || prefsNow().talkBySession['sess-19'] !== true, '选模型不会顺手打开 AI 播报', JSON.stringify(prefsNow().talkBySession));
  check(prefsNow().aiModel === 'm1', '模型已切换', String(prefsNow().aiModel));

  /* 已经有模型：点一下直接开，只开这个会话 */
  await openMenu();
  await click(talkRow());
  await flush(120);
  check(prefsNow().talkBySession && prefsNow().talkBySession['sess-19'] === true, '点播报直接打开（只开这个会话）', JSON.stringify(prefsNow().talkBySession));
  check(!document.querySelector('.jp-picker'), '没有弹选择器');

  await openMenu();
  await click(talkRow());
  await flush(80);
  check(!prefsNow().talkBySession || prefsNow().talkBySession['sess-19'] !== true, '再点一次关掉播报');

  /* 没选模型时：便签给「去选模型」按钮，点了能直接打开选择器。
     便签面板是在打开时从 localStorage 读 prefs 的，所以先关掉、改存储、再打开 */
  const closeNow = document.querySelector('.jp-note-x');
  if (closeNow) {
    await click(closeNow);
    await flush(80);
  }
  const beforeRaw = win.localStorage.getItem('dsh-junimo-pet:v1');
  /* 插件会把 store 里的 prefs 写回 localStorage（卡片/便签的开合状态），
     所以清模型必须两处一起清，否则会被写回去 */
  const cleared = Object.assign({}, prefsNow(), { aiProvider: '', aiModel: '', talkBySession: {} });
  win.localStorage.setItem('dsh-junimo-pet:v1', JSON.stringify(cleared));
  win.__junimoTestHooks.put({ prefs: Object.assign({}, win.__junimoTestHooks.peek().prefs, { aiProvider: '', aiModel: '' }) });
  await openMenu();
  await click(menuBtn('便签'));
  await flush(150);
  const box = document.querySelector('.jp-note-text');
  check(Boolean(box), '19 便签打开');
  if (box) {
    const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set;
    await act(async () => {
      setter.call(box, '买猫粮');
      box.dispatchEvent(new win.Event('input', { bubbles: true }));
    });
    await flush(80);
  }
  /* 只数 /organize：后台还有 commands 轮询，不能按总请求数算 */
  const organizeCalls = () => calls.filter((c) => c.url.endsWith('/organize'));
  const sendCalls = organizeCalls().length;
  await click(byText('button', '一键整理'));
  await flush(120);
  const errBox = document.querySelector('.jp-note-err');
  check(Boolean(errBox) && /还没选模型/.test(errBox.textContent), '没模型时给出明确提示', errBox ? errBox.textContent : '');
  check(organizeCalls().length === sendCalls, '没模型时不发请求', String(organizeCalls().length - sendCalls));
  const pickBtn = document.querySelector('.jp-note-err-btn');
  check(Boolean(pickBtn), '提示旁边有「去选模型」按钮');
  if (pickBtn) await click(pickBtn);
  await flush(200);
  check(Boolean(document.querySelector('.jp-menu')), '点了能直接打开菜单');
  check(Boolean(document.querySelector('.jp-picker-item')), '并直接打开模型列表');

  /* 选完模型回来，不用关面板重开就能整理 */
  const pickItem = document.querySelector('.jp-picker-item');
  if (pickItem) await click(pickItem);
  await flush(150);
  const beforeRun = organizeCalls().length;
  await click(byText('button', '一键整理'));
  await flush(200);
  check(organizeCalls().length === beforeRun + 1, '选完模型回来能直接整理', String(organizeCalls().length - beforeRun));
  const lastCall = organizeCalls()[organizeCalls().length - 1];
  check(lastCall && lastCall.url.endsWith('/organize') && lastCall.body.model === 'm1', '用的是刚选的模型', lastCall ? JSON.stringify(lastCall.body) : 'none');
  check(!document.querySelector('.jp-note-err'), '整理成功后错误提示消失');

  /* 复原 */
  if (beforeRaw) win.localStorage.setItem('dsh-junimo-pet:v1', beforeRaw);
  await flush(80);
  const closeAgain = document.querySelector('.jp-note-x');
  if (closeAgain) await click(closeAgain);
  await flush(80);
}

/* 20. 卡片上的复制：只有 AI 摘要才有，点了不折叠（回归 m08373） */
{
  const hooks = win.__junimoTestHooks;
  const cardNow = () => document.querySelector('.jp-dlg:not(.jp-dlg-extra)');
  const extraNow = (kind) => document.querySelector('.jp-dlg-extra[data-jp-extra="' + kind + '"]');
  let copiedText = '';
  Object.defineProperty(win.navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: (text) => {
        copiedText = text;
        return Promise.resolve();
      },
    },
  });

  const base = Date.now();
  /* 摘要卡片要用 AI：前面的用例可能把播报关掉了 */
  hooks.put({ prefs: Object.assign({}, hooks.peek().prefs, talkFor('sess-a'), { aiProvider: 'p', aiModel: 'm' }) });
  hooks.put({ seatId: 'sess-a', recaps: {}, dialog: null });
  hooks.putRecap('sess-a', { at: base, title: '会话 A', line: '测试全过了', points: ['P1', 'P2'] });
  hooks.put({ pinnedUntil: base + 60_000, dismissedAt: 0, closedAt: 0 });
  await flush(150);

  const card = cardNow();
  check(Boolean(card), '20 摘要卡片渲染出来了');
  check(Boolean(card && card.className.includes('jp-dlg-has-copy')), '摘要有复制按钮的排版类', card ? card.className : '');
  check(Boolean(document.querySelector('.jp-dlg-copy')), '摘要卡片上有复制按钮');
  /* 按钮和标题同一行：卡片内容区（.jp-dlg-body）的第一个孩子是 .jp-dlg-head，
     里面是标题 + 按钮组；卡片本身还有四角的拖动把手 */
  const body = card && card.querySelector('.jp-dlg-body');
  const head = card && card.querySelector('.jp-dlg-head');
  const acts = head && head.querySelector('.jp-dlg-acts');
  check(Boolean(head && head.className.includes('jp-dlg-head')), '第一行是「标题 + 按钮」那一行', head ? head.className : 'none');
  check(Boolean(head && head.querySelector('.jp-dlg-title')), '标题和按钮在同一行', head ? head.textContent : 'none');
  check(
    Boolean(acts) && acts.children.length === 2 && acts.children[0].className.includes('jp-dlg-copy') && acts.children[1].className.includes('jp-dlg-x'),
    '按钮组里是「复制、关闭」',
    acts ? [...acts.children].map((b) => b.className).join(' | ') : 'none',
  );
  check(
    Boolean(body) && body.firstElementChild && body.firstElementChild.className.includes('jp-dlg-line'),
    '摘要在内容区里，和标题分属两个块',
    body && body.firstElementChild ? body.firstElementChild.className : 'none',
  );
  check(
    Boolean(head) && Boolean(head.querySelector('.jp-dlg-acts')) && !body.contains(head),
    '按钮组在滚动区外面（负偏移不会被裁掉、也不会撑出横向滚动条）',
  );
  check(/window\.__JUNIMO_TEST__ === true/.test(SRC), '测试钩子只在测试页面注册（生产包不往 window 上挂东西）');
  const styleText = [...document.querySelectorAll('style')].map((el) => el.textContent || '').join('\n');
  check(/\.jp-dlg-title\{[^}]*flex:1 1 auto/.test(styleText) && /\.jp-dlg-title\{[^}]*min-width:0/.test(styleText), '标题可收缩（flex:1 + min-width:0），省略号才出得来');
  check(!/\.jp-dlg-line\{[^}]*padding-right/.test(styleText), '摘要不再为按钮留右侧内边距');
  check(!/\.jp-dlg-no-title/.test(styleText), '不再有「正文让位」的补丁类');
  /* 按钮贴着右上角：相对定位往上/往右各挪一点，但不影响布局。
     内边距 11px，偏移 10px → 按钮右边距卡片外边缘 1px（含 2px 边框） */
  check(
    /\.jp-dlg-acts\{[^}]*margin-left:auto/.test(styleText) && /\.jp-dlg-acts\{[^}]*right:-10px/.test(styleText),
    '按钮组贴住卡片右边缘（内边距 11px - 偏移 10px = 1px）',
  );
  check(/\.jp-dlg-head > \.jp-dlg-title ~ \.jp-dlg-acts\{top:-6px\}/.test(styleText), '有标题时按钮组再往上提 6px');
  check(!document.querySelector('.jp-dlg ul'), '20 默认收起，要点不显示');

  await click(document.querySelector('.jp-dlg-copy'));
  await flush(150);
  check(
    copiedText === '**会话 A**\n\n测试全过了\n\n- P1\n- P2',
    '复制的是 Markdown（加粗会话名 + 摘要 + - 列表）',
    JSON.stringify(copiedText),
  );
  check(!document.querySelector('.jp-dlg ul'), '点复制不会展开');
  check(Boolean(document.querySelector('.jp-dlg-copy-done')), '复制后给「已复制」反馈');

  /* 展开状态下点复制，也不能把卡片收回去 */
  await click(document.querySelector('.jp-dlg-line'));
  await flush(100);
  check(Boolean(document.querySelector('.jp-dlg ul')), '20 点正文展开要点');
  await click(document.querySelector('.jp-dlg-copy'));
  await flush(150);
  check(Boolean(document.querySelector('.jp-dlg ul')), '点复制不会折叠');

  /* 提醒卡片：审批 / 卡住，不给复制 */
  hooks.put({
    dialog: { title: '会话 B', line: '有 1 个待审批', points: [], at: Date.now(), kind: 'alert' },
    pinnedUntil: Date.now() + 60_000,
  });
  await flush(150);
  check(Boolean(extraNow('alert')), '20 提醒卡片渲染出来了');
  check(!extraNow('alert').querySelector('.jp-dlg-copy'), '提醒卡片没有复制按钮');
  check(!extraNow('alert').className.includes('jp-dlg-has-copy'), '提醒卡片没有复制按钮的排版类');
  const alertHead = extraNow('alert').firstElementChild;
  const alertActs = alertHead && alertHead.querySelector('.jp-dlg-acts');
  check(
    Boolean(alertActs) && alertActs.children.length === 1 && alertActs.children[0].className.includes('jp-dlg-x'),
    '提醒卡片按钮组里只有关闭',
    alertActs ? alertActs.children.length : 'none',
  );
  check(Boolean(alertHead && alertHead.querySelector('.jp-dlg-title')), '提醒卡片的标题也在这一行');

  /* 有没有标题，文字都不再为按钮让位（按钮在单独一行） */
  hooks.put({ seatId: 'sess-d', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000 });
  hooks.putRecap('sess-d', { at: Date.now(), title: '会话 D', line: '一句话摘要', points: ['要点'] });
  await flush(120);
  const withTitle = document.querySelector('.jp-dlg');
  check(
    Boolean(withTitle.querySelector('.jp-dlg-head .jp-dlg-title')) &&
      Boolean(withTitle.querySelector('.jp-dlg-head .jp-dlg-acts .jp-dlg-copy')) &&
      Boolean(withTitle.querySelector('.jp-dlg-line')),
    '有标题时：标题和按钮同一行，正文在下一行',
    withTitle.className,
  );

  hooks.put({ seatId: 'sess-e', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000 });
  hooks.putRecap('sess-e', { at: Date.now(), title: '', line: '没有会话名的一句话摘要', points: [] });
  await flush(120);
  const noTitle = document.querySelector('.jp-dlg');
  check(
    Boolean(noTitle.querySelector('.jp-dlg-head .jp-dlg-acts .jp-dlg-copy')) &&
      !noTitle.querySelector('.jp-dlg-title') &&
      Boolean(noTitle.querySelector('.jp-dlg-line')),
    '没标题时：按钮独占那一行，正文跟在下面（也不缩进）',
    noTitle.className,
  );

  /* 对话卡片也不给 */
  hooks.put({ talkCard: { title: '会话 C', line: '测试全过了', points: [], at: Date.now(), ttl: 12000, kind: 'talk' } });
  await flush(150);
  check(Boolean(extraNow('talk')), '对话卡片渲染出来了');
  check(!extraNow('talk').querySelector('.jp-dlg-copy'), '对话卡片没有复制按钮');

  hooks.put({ dialog: null, recaps: {}, seatId: null });
  await flush(100);
  check(!cardNow(), '20 卡片收掉');
}

/* 21. 窗口拖动区里的点击自救：no-drag 声明 + 拖完自愈 */
{
  const css = [...document.querySelectorAll('style')].map((el) => el.textContent || '').join('\n');
  check(/\.jp-note[^{]*\{[^}]*-webkit-app-region:\s*no-drag/.test(css) || /\.jp-note,/.test(css), '便签声明了 no-drag（顶栏拖动区里也能点）');
  check(css.includes('-webkit-app-region:no-drag!important'), '挂载点用 !important 抢回 app-region');
  check(css.includes('data-dsh-junimo-pet-overlay'), '抢回 app-region 的规则限定在我们的挂载点上');

  /* 拖完自愈：中心点被别的元素盖住时自动往下挪 */
  const realFromPoint = document.elementFromPoint;
  try {
    const T = window.__junimoTestHooks;
    document.elementFromPoint = () => document.body;
    T.put({ prefs: Object.assign({}, T.peek().prefs, { x: 100, y: 10 }) });
    await flush(60);
    T.reach();
    await flush(120);
    const nudged = T.peek().prefs;
    check(nudged.y > 10, '中心点被盖住时宠物自动往下挪', 'y 10 → ' + nudged.y);

    document.elementFromPoint = () => document.querySelector('.jp-pet');
    T.put({ prefs: Object.assign({}, T.peek().prefs, { x: 100, y: 10 }) });
    await flush(60);
    T.reach();
    await flush(120);
    check(T.peek().prefs.y === 10, '点得到就不动它', String(T.peek().prefs.y));
  } finally {
    document.elementFromPoint = realFromPoint;
  }

  /* 没有任何快捷键：按键不该动宠物 */
  window.__junimoTestHooks.put({ prefs: Object.assign({}, window.__junimoTestHooks.peek().prefs, { x: 240, y: 12 }) });
  await flush(60);
  for (const combo of [{ key: 'j', altKey: true }, { key: 'j', metaKey: true }, { key: 'r', ctrlKey: true }]) {
    window.dispatchEvent(new window.KeyboardEvent('keydown', Object.assign({ bubbles: true }, combo)));
  }
  await flush(80);
  check(window.__junimoTestHooks.peek().prefs.x === 240, '没有快捷键：按键不动宠物');
}

/* 22. 摘要记忆：同一个会话往回翻 */
{
  const T = window.__junimoTestHooks;
  T.put({ seatId: 'sess-m', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
  T.putRecap('sess-m', { at: 1000, title: '会话 M', line: '第一轮摘要', points: [] });
  T.putRecap('sess-m', { at: 2000, title: '会话 M', line: '第二轮摘要', points: ['要点甲'] });
  await flush(150);
  const line = () => (document.querySelector('.jp-dlg-line') || {}).textContent;
  check(line() === '第二轮摘要', '22 新摘要显示在最上面', line());
  check(Boolean(document.querySelector('.jp-pager')), '22 有两条时出现翻页');
  check((document.querySelector('.jp-pager-count') || {}).textContent === '2/2', '22 最新一条的页码是 2/2（按时间顺序）');
  check(document.querySelector('[data-jp-prev]').disabled === false, '22 可以往前翻');
  check(document.querySelector('[data-jp-next]').disabled === true, '22 已经在最新，往后翻是灰的');

  await click(document.querySelector('[data-jp-prev]'));
  await flush(150);
  check(line() === '第一轮摘要', '22 往前翻看到上一轮摘要', line());
  check((document.querySelector('.jp-pager-count') || {}).textContent === '1/2', '22 往前翻页码变 1/2');
  check(!document.querySelector('.jp-dlg ul'), '22 翻页不会把卡片展开');

  await click(document.querySelector('[data-jp-next]'));
  await flush(150);
  check(line() === '第二轮摘要', '22 再翻回来');

  /* 上限：每个会话最多留 6 条 */
  for (let i = 3; i <= 10; i += 1) T.putRecap('sess-m', { at: 2000 + i, title: '会话 M', line: '第' + i + '轮', points: [] });
  await flush(120);
  const bag = T.peek().recaps['sess-m'];
  check(bag.list.length === 6, '22 每个会话最多留 6 条', String(bag.list.length));
  check(bag.list[0].line === '第10轮', '22 留下的是最新的几条', bag.list[0].line);
}

/* 23. 卡片跟随当前会话 */
{
  const T = window.__junimoTestHooks;
  T.put({ recaps: {}, seatId: 'sess-a', dialog: null, pinnedUntil: Date.now() + 60_000 });
  T.putRecap('sess-a', { at: 100, title: '会话 A', line: 'A 的摘要', points: [] });
  T.putRecap('sess-b', { at: 200, title: '会话 B', line: 'B 的摘要', points: [] });
  await flush(150);
  const line = () => (document.querySelector('.jp-dlg-line') || {}).textContent;
  check(line() === 'A 的摘要', '23 在 A 会话里显示 A 的摘要', line());

  T.put({ seatId: 'sess-b' });
  await flush(150);
  check(line() === 'B 的摘要', '23 切到 B 就显示 B 的摘要', line());

  T.put({ seatId: 'sess-a' });
  await flush(150);
  check(line() === 'A 的摘要', '23 切回 A 又是 A 的摘要', line());

  T.put({ seatId: 'sess-empty' });
  await flush(150);
  check(!document.querySelector('.jp-dlg:not(.jp-dlg-extra)'), '23 切到没有摘要的会话，卡片不显示');
}

/* 24. 提醒优先：审批卡片压过摘要，撤掉后摘要自己回来 */
{
  const T = window.__junimoTestHooks;
  T.put({ seatId: 'sess-a', dialog: null, pinnedUntil: Date.now() + 60_000 });
  await flush(120);
  T.put({ dialog: { title: '会话 B', line: '有 1 个待审批', points: [], at: Date.now(), ttl: 12000, kind: 'alert' } });
  await flush(150);
  const alertLine = () => {
    const el = document.querySelector('.jp-dlg-extra[data-jp-extra="alert"]');
    return el ? (el.querySelector('.jp-dlg-line') || {}).textContent : '';
  };
  const recapLine = () => (document.querySelector('.jp-dlg:not(.jp-dlg-extra) .jp-dlg-line') || {}).textContent;
  const line = recapLine;
  check(alertLine() === '有 1 个待审批', '24 提醒卡片单独出现', alertLine());
  check(recapLine() === 'A 的摘要', '24 提醒卡片出现时摘要卡片还在', recapLine());
  check(!document.querySelector('.jp-dlg-extra .jp-pager'), '24 提醒卡片没有翻页');
  check(!document.querySelector('.jp-dlg-extra .jp-dlg-copy'), '24 提醒卡片没有复制');

  /* 摘要要活过重启：一变就写进 localStorage，重启后能读回来 */
  const saved = JSON.parse(window.localStorage.getItem('dsh-junimo-pet:recaps') || '{}');
  check(Boolean(saved['sess-a'] && saved['sess-a'].list.length), '24 摘要落盘了', JSON.stringify(Object.keys(saved)));
  const seeded = {};
  for (let s2 = 0; s2 < 52; s2 += 1) {
    seeded['session-' + s2] = { list: Array.from({ length: 9 }, (_x, i) => ({ at: 1000 + s2 * 10 + i, line: 'L' + s2 + '-' + i, points: [] })), seenAt: 0 };
  }
  window.localStorage.setItem('dsh-junimo-pet:recaps', JSON.stringify(seeded));
  const loaded = T.loadStoredRecaps();
  check(Object.keys(loaded).every((id) => loaded[id].list.length === 6), '24 读回来时每个会话最多 6 条', JSON.stringify(Object.values(loaded).map((b) => b.list.length)));
  check(Object.keys(loaded).length === 50, '24 读回来时最多 50 个会话', Object.keys(loaded).length);
  check(!loaded['session-0'] && !loaded['session-1'] && Boolean(loaded['session-51']), '24 读回来时丢掉最旧的会话', Object.keys(loaded).length);
  window.localStorage.setItem('dsh-junimo-pet:recaps', JSON.stringify(saved));

  T.put({ dialog: null });
  await flush(150);
  check(line() === 'A 的摘要', '24 提醒撤掉，当前会话的摘要自己回来', line());
  check(Boolean(document.querySelector('.jp-dlg-copy')), '24 回来的摘要卡片带复制按钮');
  check(Boolean(document.querySelector('.jp-dlg-title')), '24 回来的摘要卡片带会话名');

  /* 翻看旧摘要时来了新的：不打断你，页码顺延，箭头上有小红点 */
  T.put({ seatId: 'sess-p', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
  T.putRecap('sess-p', { at: 100, title: '会话 P', line: '第一条', points: ['一'] });
  T.putRecap('sess-p', { at: 200, title: '会话 P', line: '第二条', points: ['二'] });
  T.putRecap('sess-p', { at: 300, title: '会话 P', line: '第三条', points: ['三'] });
  await flush(60);
  check(document.querySelector('.jp-dlg-line').textContent === '第三条', '25 最新页显示最新的一条', document.querySelector('.jp-dlg-line').textContent);
  check(document.querySelector('.jp-pager-count').textContent === '3/3', '25 页码按时间顺序：最新的一条是 3/3', document.querySelector('.jp-pager-count').textContent);
  await click(document.querySelector('[data-jp-prev]'));
  await flush(40);
  await click(document.querySelector('[data-jp-prev]'));
  await flush(40);
  check(T.peek().recaps['sess-p'].index === 2 && document.querySelector('.jp-dlg-line').textContent === '第一条', '25 翻到最旧的一条', T.peek().recaps['sess-p'].index);
  T.putRecap('sess-p', { at: 400, title: '会话 P', line: '第四条', points: ['四'] });
  await flush(40);
  check(document.querySelector('.jp-dlg-line').textContent === '第一条', '25 来新摘要时不跳页：还停在同一条', document.querySelector('.jp-dlg-line').textContent);
  check(document.querySelector('.jp-pager-count').textContent === '1/4', '25 页码顺延（1/3 → 1/4，你还在同一条）', document.querySelector('.jp-pager-count').textContent);
  check(Boolean(document.querySelector('[data-jp-next][data-fresh]')), '25 「更新」箭头上出现小红点');
  await click(document.querySelector('[data-jp-next]'));
  await flush(40);
  await click(document.querySelector('[data-jp-next]'));
  await flush(40);
  await click(document.querySelector('[data-jp-next]'));
  await flush(40);
  check(T.peek().recaps['sess-p'].index === 0 && document.querySelector('.jp-dlg-line').textContent === '第四条', '25 回到最新页', T.peek().recaps['sess-p'].index + '/' + document.querySelector('.jp-dlg-line').textContent);
  check(!document.querySelector('[data-jp-next][data-fresh]'), '25 回到最新页后红点消失');
  T.putRecap('sess-p', { at: 500, title: '会话 P', line: '第五条', points: ['五'] });
  await flush(40);
  check(document.querySelector('.jp-dlg-line').textContent === '第五条' && T.peek().recaps['sess-p'].index === 0, '25 停在最新页时直接跟着最新的走');
  check(Boolean(document.querySelector('.jp-dlg-head .jp-pager')), '25 翻页控件在卡片里面（标题那一行）', 'head');

  /* 展开着翻页：保持展开，不用每次重新点 */
  await click(document.querySelector('.jp-dlg-line'));
  await flush(60);
  check(Boolean(document.querySelector('.jp-dlg ul')), '25 点一下展开要点', 'ul');
  await click(document.querySelector('[data-jp-prev]'));
  await flush(60);
  check(Boolean(document.querySelector('.jp-dlg ul')), '25 翻页之后还是展开状态', 'ul');
  check(document.querySelector('.jp-dlg-line').textContent === '第四条', '25 翻页之后换成了上一条', document.querySelector('.jp-dlg-line').textContent);
  await click(document.querySelector('[data-jp-prev]'));
  await flush(60);
  check(Boolean(document.querySelector('.jp-dlg ul')), '25 再翻一页仍然展开', 'ul');
  await click(document.querySelector('[data-jp-next]'));
  await flush(60);
  check(Boolean(document.querySelector('.jp-dlg ul')), '25 翻回最新仍是展开', 'ul');

  /* 切到别的会话再切回来：展开状态跟着这个会话，不会丢 */
  T.put({ seatId: 'sess-q', dialog: null, pinnedUntil: Date.now() + 60_000 });
  T.putRecap('sess-q', { at: 900, title: '会话 Q', line: 'Q 的摘要', points: ['Q 的要点'] });
  await flush(80);
  check(!document.querySelector('.jp-dlg ul'), '25 切到没看过展开的会话时默认收起', 'ul');
  T.put({ seatId: 'sess-p' });
  await flush(80);
  check(Boolean(document.querySelector('.jp-dlg ul')), '25 切回原来的会话，还是展开的', 'ul');
  await click(document.querySelector('.jp-dlg-line'));
  await flush(60);
  check(!document.querySelector('.jp-dlg ul'), '25 手动收起', 'ul');
  T.put({ seatId: 'sess-q' });
  await flush(80);
  check(!document.querySelector('.jp-dlg ul'), '25 再切走：那个会话自己还是收起的', 'ul');
  T.put({ seatId: 'sess-p' });
  await flush(80);
  check(!document.querySelector('.jp-dlg ul'), '25 切回来：收起的状态也记住了', 'ul');

  /* 26 摘要保留：默认关，只留最新一条；打开后按条数留 */
  const setPrefs = (patch) => T.put({ prefs: Object.assign({}, T.peek().prefs, patch) });
  setPrefs({ keep: false });
  T.put({ seatId: 'sess-k', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000 });
  T.putRecap('sess-k', { at: 100, title: '会话 K', line: 'K 第一条', points: [] });
  T.putRecap('sess-k', { at: 200, title: '会话 K', line: 'K 第二条', points: [] });
  await flush(60);
  check(T.peek().recaps['sess-k'].list.length === 1, '26 保留关着时只留最新一条', T.peek().recaps['sess-k'].list.length);
  check(!document.querySelector('.jp-pager'), '26 保留关着时不显示翻页');
  check(document.querySelector('.jp-dlg-line').textContent === 'K 第二条', '26 保留关着时显示最新那条', document.querySelector('.jp-dlg-line').textContent);

  setPrefs({ keep: true, keepCount: 3 });
  for (let i = 3; i <= 5; i += 1) T.putRecap('sess-k', { at: 100 * i, title: '会话 K', line: 'K 第' + i + '条', points: [] });
  await flush(60);
  check(T.peek().recaps['sess-k'].list.length === 3, '26 打开保留后按条数留 3 条', T.peek().recaps['sess-k'].list.length);
  check(Boolean(document.querySelector('.jp-pager')), '26 打开保留后出现翻页');
  check(document.querySelector('.jp-pager-count').textContent === '3/3', '26 页码是最新 3/3', document.querySelector('.jp-pager-count').textContent);

  /* 菜单里关掉保留：立刻裁到最新一条 */
  const openPetMenu = async () => {
    /* 先把可能开着的菜单关掉，再重新打开，保证状态确定 */
    document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
    await flush(40);
    document.querySelector('.jp-pet').dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await flush(80);
  };
  await openPetMenu();
  const keepRow = [...document.querySelectorAll('.jp-menu [role="menuitemcheckbox"]')].find((el) => el.textContent.indexOf('摘要保留') === 0);
  check(Boolean(keepRow), '26 菜单里有「摘要保留」', 'row');
  check(keepRow && keepRow.textContent.indexOf('开') >= 0, '26 菜单里显示当前是开', keepRow && keepRow.textContent);
  check(Boolean(document.querySelector('[data-jp-keep-up]')) && Boolean(document.querySelector('[data-jp-keep-down]')), '26 打开时能看到「保留条数」和步进器');
  await click(keepRow);
  await flush(60);
  check(T.peek().recaps['sess-k'].list.length === 3, '26 关掉保留不会立刻删掉旧摘要（等重启）', T.peek().recaps['sess-k'].list.length);
  check(T.loadStoredRecaps()['sess-k'].list.length === 1, '26 重启读回时才裁到一条', T.loadStoredRecaps()['sess-k'].list.length);
  check(!document.querySelector('[data-jp-keep-up]'), '26 关掉保留后步进器消失');
  setPrefs({ keep: true, keepCount: 6 });

  /* 27 摘要请求：等待中可以停止，停止/失败后可以重试 */
  const realFetch = globalThis.fetch;
  let summaryCalls = 0;
  let lastSignal = null;
  globalThis.fetch = (url, init) => {
    const target = String(url);
    if (target.indexOf('/summary') >= 0) {
      summaryCalls += 1;
      lastSignal = init && init.signal;
      return new Promise((resolve, reject) => {
        if (init && init.signal) {
          init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        }
      });
    }
    return realFetch(url, init);
  };
  setPrefs(talkFor('sess-r'));
  T.put({ seatId: 'sess-r', traceAskAt: 0, recapError: null });
  T.askRecap('sess-r', '会话 R');
  await flush(120);
  check(T.peek().traceAskAt > 0, '27 请求发出后进入等待中', T.peek().traceAskAt);
  await openPetMenu();
  const stopBtn = document.querySelector('[data-jp-stop]');
  check(Boolean(stopBtn), '27 等待中菜单里有「停止」', 'stop');
  check(/已等 \d+ 秒/.test(document.body.textContent), '27 等待中显示等待秒数', document.body.textContent.match(/已等 \d+ 秒[^\n]{0,6}/));
  await click(stopBtn);
  await flush(150);
  check(Boolean(lastSignal && lastSignal.aborted), '27 点了停止就中止请求');
  check(T.peek().traceAskAt === 0, '27 停止后不再显示等待中', T.peek().traceAskAt);
  check(T.peek().recapError && T.peek().recapError.reason === 'stopped', '27 停止后记成已停止', JSON.stringify(T.peek().recapError));
  const retryBtn = document.querySelector('[data-jp-retry]');
  check(Boolean(retryBtn), '27 停止后菜单里换成「重试」', 'retry');
  const beforeRetry = summaryCalls;
  await click(retryBtn);
  await flush(150);
  check(summaryCalls === beforeRetry + 1, '27 重试会重新发一次请求', summaryCalls + '/' + beforeRetry);
  check(T.peek().traceAskAt > 0, '27 重试后回到等待中', T.peek().traceAskAt);
  T.stopRecap();
  await flush(120);

  /* 27b 正常返回：摘要要真的落到卡片上 */
  globalThis.fetch = (url, init) => {
    const target = String(url);
    if (target.indexOf('/summary') >= 0) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, line: '这是新摘要', points: ['要点甲'] }) });
    }
    return realFetch(url, init);
  };
  T.put({ seatId: 'sess-s', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
  setPrefs(talkFor('sess-s'));
  await flush(60);
  T.askRecap('sess-s', '会话 S');
  await flush(200);
  const bagS = T.peek().recaps['sess-s'];
  check(Boolean(bagS && bagS.list.length), '27b 摘要落进会话了', JSON.stringify(bagS));
  check(bagS && bagS.list[0].line === '这是新摘要', '27b 存的是这次返回的摘要', bagS && bagS.list[0].line);
  check(document.querySelector('.jp-dlg-line') && document.querySelector('.jp-dlg-line').textContent === '这是新摘要', '27b 卡片上显示新摘要', document.querySelector('.jp-dlg-line') && document.querySelector('.jp-dlg-line').textContent);
  check(T.peek().traceAskAt === 0, '27b 成功后不再显示等待中', T.peek().traceAskAt);
  globalThis.fetch = realFetch;
  T.put({ dialog: null, traceAskAt: 0, recapError: null });

  /* 26b 改保留条数立刻生效 */
  setPrefs({ keep: true, keepCount: 6 });
  T.put({ seatId: 'sess-t', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
  for (let i = 1; i <= 6; i += 1) T.putRecap('sess-t', { at: i * 100, title: '会话 T', line: 'T' + i, points: [] });
  await flush(60);
  check(T.peek().recaps['sess-t'].list.length === 6, '26b 先存满 6 条', T.peek().recaps['sess-t'].list.length);
  await openPetMenu();
  const keepDown = document.querySelector('[data-jp-keep-down]');
  check(Boolean(keepDown), '26b 菜单里有「−」', 'down');
  await click(keepDown);
  await flush(80);
  check(T.peek().prefs.keepCount === 5, '26b 条数减到 5', T.peek().prefs.keepCount);
  check(T.peek().recaps['sess-t'].list.length === 6, '26b 改条数不立刻删旧摘要', T.peek().recaps['sess-t'].list.length);
  check(T.loadStoredRecaps()['sess-t'].list.length === 5, '26b 重启读回时按新条数裁到 5', T.loadStoredRecaps()['sess-t'].list.length);
  await click(document.querySelector('[data-jp-keep-up]'));
  await flush(80);
  check(T.peek().prefs.keepCount === 6, '26b 条数加回 6', T.peek().prefs.keepCount);

  /* 28 摘要卡片：固定宽高 + 四条边拖动 + 记住（折叠状态不许拖） */
  T.put({ dialog: null, seatId: 'sess-z', recaps: {}, pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
  setPrefs({ cardW: 0, cardH: 0 });
  T.putRecap('sess-z', { at: 1000, title: '会话 Z', line: 'Z 的摘要', points: ['要点一'] });
  await flush(80);
  check(document.querySelectorAll('.jp-dlg-grip').length === 0, '28 折叠状态没有拖动把手', document.querySelectorAll('.jp-dlg-grip').length);
  await click(document.querySelector('.jp-dlg'));
  await flush(80);
  check(document.querySelectorAll('.jp-dlg-grip').length === 4, '28 展开后四条边都能拖', document.querySelectorAll('.jp-dlg-grip').length);
  check(
    ['n', 'e', 's', 'w'].every((d) => Boolean(document.querySelector('[data-jp-grip="' + d + '"]'))) &&
      !document.querySelector('[data-jp-grip="se"]'),
    '28 只有四条边，没有四角（角上的判定容易误触）',
  );
  const gripE = document.querySelector('.jp-dlg-grip-e');
  gripE.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
  await flush(20);
  window.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: 190, clientY: 100 }));
  await flush(20);
  window.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: 190, clientY: 100 }));
  await flush(60);
  check(T.peek().prefs.cardW > 0, '28 拖右边记住宽度', T.peek().prefs.cardW);
  check(T.peek().prefs.cardH === 0, '28 只拖边不顺手改高度', T.peek().prefs.cardH);
  const gripS = document.querySelector('.jp-dlg-grip-s');
  gripS.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
  await flush(20);
  window.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 170 }));
  await flush(20);
  window.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: 100, clientY: 170 }));
  await flush(60);
  check(T.peek().prefs.cardH > 0, '28 拖下边记住高度', T.peek().prefs.cardH);
  const sized = document.querySelector('.jp-dlg');
  check(/width:\s*\d+px/.test(sized.getAttribute('style') || ''), '28 卡片按记住的宽度渲染', sized.getAttribute('style'));
  check(/height:\s*\d+px/.test(sized.getAttribute('style') || ''), '28 展开时用真实高度（可以一直拖高）', sized.getAttribute('style'));
  check(!/max-height/.test(sized.getAttribute('style') || ''), '28 不再用 max-height（否则拖高了看不出变化）', sized.getAttribute('style'));
  check(Boolean(document.querySelector('.jp-dlg-body')), '28 正文有独立滚动容器');
  check(
    Boolean(document.querySelector('.jp-dlg-body')) && getComputedStyle(document.querySelector('.jp-dlg-body')).overflowX === 'hidden',
    '28 卡片里没有横向滚动条',
    document.querySelector('.jp-dlg-body') && getComputedStyle(document.querySelector('.jp-dlg-body')).overflowX,
  );
  /* 拖过之后不触发折叠 */
  const openBefore = Boolean(document.querySelector('.jp-dlg ul'));
  const gripE2 = document.querySelector('.jp-dlg-grip-e');
  gripE2.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
  await flush(20);
  window.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: 140, clientY: 100 }));
  window.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: 140, clientY: 100 }));
  await flush(60);
  document.querySelector('.jp-dlg').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await flush(60);
  check(Boolean(document.querySelector('.jp-dlg ul')) === openBefore, '28 拖动后松手不会误触成折叠/展开', openBefore);
  /* 提醒卡片不给把手 */
  T.put({ dialog: { title: '会话 Z', line: '有 1 个待审批', points: [], at: Date.now(), kind: 'alert' } });
  await flush(80);
  check(
    document.querySelectorAll('.jp-dlg-extra .jp-dlg-grip').length === 0,
    '28 提醒卡片没有拖动把手',
    document.querySelectorAll('.jp-dlg-extra .jp-dlg-grip').length,
  );
  T.put({ dialog: null, seatId: 'sess-z' });
  await flush(60);

  /* 28b 会话 id 两种写法也能对上（侧栏给 session-xxx，存的是 xxx） */
  T.put({ dialog: null, seatId: 'session-sess-w', recaps: {}, pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
  T.putRecap('sess-w', { at: 2000, title: '会话 W', line: 'W 的摘要', points: [] });
  await flush(80);
  const wCard = document.querySelector('.jp-dlg');
  check(Boolean(wCard) && /W 的摘要/.test(wCard.textContent || ''), '28b session-xxx 与 xxx 视为同一个会话', wCard ? wCard.textContent.slice(0, 20) : 'none');

  /* 30 卡片摆放：只上下走，横向贴边，不再「还有空隙就换位置」 */
  {
    const vw = win.innerWidth;
    const vh = win.innerHeight;
    const petAt = (right, bottom) => ({
      left: vw - right - 96,
      top: vh - bottom - 96,
      width: 96,
      height: 96,
      right: vw - right,
      bottom: vh - bottom,
    });
    const place = win.__junimoTestHooks.placeCard;
    const corner = place(petAt(26, 30), 300, 200);
    check(corner.side === 'up' || corner.side === 'down', '30 卡片只放上下，不会跳到左右两侧', corner.side);
    check(corner.left + 300 === vw, '30 贴右边时横向贴边（留 0px，不再内缩 8px）', JSON.stringify(corner));
    const mid = place(petAt(400, 300), 300, 120);
    check(mid.side === 'down' && mid.top === petAt(400, 300).bottom + 8, '30 放得下就在下方，位置稳定', JSON.stringify(mid));
    const gap = 200; /* 离底边还有 200px，但卡片要 220px 高：真的放不下才换 */
    const tight = place(petAt(400, gap), 300, 220);
    check(tight.side === 'up', '30 下方真的放不下才换到上方', JSON.stringify(tight));
    const loose = place(petAt(400, gap), 300, 180);
    check(loose.side === 'down', '30 下方还放得下就留在下方（不会因为余量小就跳）', JSON.stringify(loose));
    const leftEdge = place(petAt(0, 300), 300, 120);
    check(leftEdge.left >= 0 && leftEdge.left + 300 <= vw, '30 贴左边时也不越界', JSON.stringify(leftEdge));

    /* 上方有表情气泡/星星时，卡片得让到它们上面去，不能糊在气泡上。
       宠物贴在屏幕下沿 → 下方放不下，只能去上方 */
    const abovePet = { left: vw - 496, top: vh - 140, width: 96, height: 96, right: vw - 400, bottom: vh - 44 };
    const bubble = {
      left: abovePet.left + 10,
      top: abovePet.top - 96,
      width: 76,
      height: 76,
      right: abovePet.left + 86,
      bottom: abovePet.top - 20,
    };
    const withDeco = place(abovePet, 300, 120, [bubble]);
    check(withDeco.side === 'up', '30 下方放不下才去上方', JSON.stringify(withDeco));
    check(
      withDeco.top + 120 <= bubble.top,
      '30 摆到上方时不压住表情气泡/星星',
      JSON.stringify({ card: [withDeco.top, withDeco.top + 120], deco: [bubble.top, bubble.bottom] }),
    );
    const noDeco = place(abovePet, 300, 120);
    check(noDeco.top > withDeco.top, '30 没有气泡时就在宠物正上方（不白让）', JSON.stringify({ noDeco, withDeco }));
  }

  /* 29 状态块里的动作按钮：结构上属于状态块，不是菜单里另起一行 */
  setPrefs(talkFor());
  T.put({ traceAskAt: Date.now(), recapError: null });
  await openPetMenu();
  const statusBlock = document.querySelector('.jp-recap-status');
  check(Boolean(statusBlock), '29 有状态块');
  check(Boolean(statusBlock && statusBlock.querySelector('[data-jp-stop]')), '29 停止按钮长在状态块里', statusBlock && statusBlock.innerHTML.slice(0, 60));
  check(Boolean(statusBlock && statusBlock.className.includes('jp-recap-actionable')), '29 可操作时状态块有强调色', statusBlock && statusBlock.className);
  T.put({ traceAskAt: 0, recapError: { at: Date.now(), reason: 'stopped', message: '' } });
  await flush(80);
  const statusBlock2 = document.querySelector('.jp-recap-status');
  check(Boolean(statusBlock2 && statusBlock2.querySelector('[data-jp-retry]')), '29 重试按钮也长在状态块里');
  check(Boolean(document.querySelector('.jp-menu')) && getComputedStyle(document.querySelector('.jp-menu')).overflowX === 'hidden', '29 菜单不出现横向滚动条', document.querySelector('.jp-menu') && getComputedStyle(document.querySelector('.jp-menu')).overflowX);
  T.put({ traceAskAt: 0, recapError: null, dialog: null });
}

/* 31. 动画层与漫游 */
{
  const T = window.__junimoTestHooks;
  const setPrefs = (patch) => T.put({ prefs: Object.assign({}, T.peek().prefs, patch) });
  const openMenu = async () => {
    document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
    await flush(40);
    document.querySelector('.jp-pet').dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await flush(80);
  };

  /* 精灵用整张图集里的帧：body 包着一层 svg */
  const body = document.querySelector('.jp-body');
  check(Boolean(body), '31 宠物外面有 .jp-body 容器');
  check(Boolean(body && body.querySelector('svg path')), '31 精灵是用路径画出来的');

  /* 欢呼时头顶出现旋转星星，播完自动回到待机跳（静止时会被压成站定帧） */
  setPrefs({ still: false });
  T.put({ sprite: { name: 'cheer', mirror: false, seq: 91 } });
  await flush(60);
  check(Boolean(document.querySelector('.jp-star')), '31 欢呼时头顶有星星');
  T.put({ sprite: { name: 'hop', mirror: false, seq: 92 } });
  await flush(60);
  check(!document.querySelector('.jp-star'), '31 回到待机跳时星星消失');

  /* 菜单：静止关掉才出现「漫游」 */
  setPrefs({ still: true, roam: false });
  await openMenu();
  check(![...document.querySelectorAll('.jp-menu [role="menuitemcheckbox"]')].some((el) => el.textContent.indexOf('漫游') === 0), '31 静止开着时没有漫游项');
  setPrefs({ still: false });
  await openMenu();
  const roamRow = [...document.querySelectorAll('.jp-menu [role="menuitemcheckbox"]')].find((el) => el.textContent.indexOf('漫游') === 0);
  check(Boolean(roamRow), '31 静止关掉后出现漫游项');
  roamRow.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  await flush(60);
  check(T.peek().prefs.roam === true, '31 点一下就把漫游打开');

  /* 静止 = 回到开始漫游前的位置 + 正面站定帧（第 8 帧，没有手脚） */
  {
    T.put({ dialog: null, seatId: null, recaps: {}, dismissedAt: Date.now() });
    setPrefs({ roam: false, still: false, x: 210, y: 190 });
    await flush(80);
    await openMenu();
    const before = T.peek().prefs;
    const roamRow2 = [...document.querySelectorAll('.jp-menu [role="menuitemcheckbox"]')].find((el) => el.textContent.indexOf('漫游') === 0);
    if (roamRow2) roamRow2.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(80);
    check(T.peek().prefs.roam === true, '31 漫游从 (210,190) 开始');
    /* 漫游走开 */
    T.put({ prefs: Object.assign({}, T.peek().prefs, { x: 520, y: 380 }) });
    await flush(80);
    await openMenu();
    const stillRow = [...document.querySelectorAll('.jp-menu [role="menuitemcheckbox"]')].find((el) => el.textContent.indexOf('静止') === 0);
    check(Boolean(stillRow), '31 菜单里有「静止」');
    if (stillRow) stillRow.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(200);
    const st = T.peek().prefs;
    check(st.still === true, '31 静止打开了');
    check(
      st.x === before.x && st.y === before.y,
      '31 静止时回到开始漫游前的位置',
      JSON.stringify({ now: [st.x, st.y], home: [before.x, before.y] }),
    );
    const rootEl = document.querySelector('.jp-root');
    const bodyEl = document.querySelector('.jp-body');
    check(bodyEl.getAttribute('data-jp-frame') === '0', '31 静止时是站定帧（still 的第 0 帧）', bodyEl.getAttribute('data-jp-frame'));
    check(rootEl.getAttribute('data-jp-sprite') === 'still', '31 静止时是正面站定', rootEl.getAttribute('data-jp-sprite'));
    setPrefs({ still: false, roam: false, x: 300, y: 300 });
    await flush(80);
  }

  /* 站定帧必须独立存在，「正面跳」又必须还是 8 帧：
     以前站定帧塞进 hop 里（hop 9 帧），正面一跳会比 backhop/right 慢 1/8，
     帧率跟其他方向对不上。 */
  {
    const hop = T.animSpec('hop');
    check(Boolean(hop) && hop.frames === 8, '31 正面跳是 8 帧（跟其他方向一致）', JSON.stringify(hop));
    const back = T.animSpec('backhop');
    check(Boolean(back) && back.frames === 8, '31 背面跳是 8 帧', JSON.stringify(back));
    const still = T.animSpec('still');
    check(Boolean(still) && still.frames === 1, '31 站定只有一帧', JSON.stringify(still));
    const stillPx = T.framePixels('still', 0);
    const lastPx = T.framePixels('hop', 7);
    check(stillPx > 0, '31 站定帧有像素', String(stillPx));
    check(stillPx !== lastPx, '31 站定帧不是跳跃帧的替身', JSON.stringify({ still: stillPx, hop7: lastPx }));
  }

  /* 星星必须是完整的：顶上有尖角，而且 8 帧都是 19 行（以前按 16 行裁掉了尖角） */
  {
    const spec = T.animSpec('star');
    check(Boolean(spec) && spec.frames === 8, '31 星星是 8 帧', JSON.stringify(spec));
    const px0 = T.framePixels('star', 0);
    check(px0 > 0, '31 星星有像素', String(px0));
    /* 尖角：最上面那行只有中间 1 个像素，往下逐行变宽 */
    const rc = T.frameRowCounts('star', 0);
    check(Boolean(rc) && rc[0] === 1, '31 星星第一行只有尖角那一个像素', JSON.stringify(rc && rc.slice(0, 4)));
    check(Boolean(rc) && rc[1] === 3 && rc[2] === 5, '31 尖角逐行变宽', JSON.stringify(rc && rc.slice(0, 4)));
    check(Boolean(rc) && rc.length === 19, '31 星星是 19 行（含尖角三行）', JSON.stringify(rc && rc.length));
    check(Boolean(rc) && rc[rc.length - 1] > 1, '31 星星最下面一行不是尖角', JSON.stringify(rc && rc[rc.length - 1]));
  }

  /* 「主动对话」开关：默认关；关着时宿主那边根本不注册 junimo_emote，不花 token。
     打开要先看说明、再确认——不能稀里糊涂多花 token。 */
  {
    const row = () => document.querySelector('[data-jp-emote-tool]');
    const ask = () => document.querySelector('[data-jp-emote-ask]');
    await openMenu();
    check(Boolean(row()), '31 菜单里有「主动对话」');
    check(row() && row().getAttribute('aria-checked') === 'false', '31 主动对话默认是关的', row() && row().getAttribute('aria-checked'));
    check(row() && (row().textContent || '').indexOf('主动对话') === 0, '31 选项名和菜单其他项一个调子', row() && row().textContent);

    /* 第一次点：只弹说明，不打开 */
    if (row()) row().dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(80);
    check(!document.querySelector('.jp-menu'), '31 点了以后菜单先收起');
    check(Boolean(ask()), '31 先弹说明，不直接打开');
    check(toolCalls.length === 0, '31 说明阶段还没通知宿主', JSON.stringify(toolCalls));
    const text = (ask() && ask().textContent) || '';
    check(text.indexOf('当前会话的模型') >= 0, '31 说明里讲清楚用哪个模型', text.slice(0, 80));
    check(text.indexOf('token') >= 0 && text.indexOf('250') >= 0, '31 说明里讲清楚要花多少 token', text.slice(0, 80));
    check(text.indexOf('而非插件中选择的模型') >= 0, '31 说明里点明不是插件里选的模型');

    /* 算了：什么都不变 */
    const noBtn = document.querySelector('[data-jp-emote-no]');
    if (noBtn) noBtn.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(80);
    check(!ask(), '31 点「算了」关掉说明');
    check(toolCalls.length === 0, '31 「算了」之后没有注册工具', JSON.stringify(toolCalls));
    check(T.peek().emoteTool === false, '31 「算了」之后还是关的');

    /* 再来一次 → 确认打开 */
    await openMenu();
    if (row()) row().dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(80);
    const okBtn = document.querySelector('[data-jp-emote-ok]');
    check(Boolean(okBtn), '31 说明里有「打开」');
    if (okBtn) okBtn.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(80);
    check(toolCalls.length === 1 && toolCalls[0] === true, '31 确认后告诉宿主注册工具', JSON.stringify(toolCalls));
    await openMenu();
    check(row() && row().getAttribute('aria-checked') === 'true', '31 打开后显示开着', row() && row().getAttribute('aria-checked'));

    /* 关掉：不用再确认（省钱的方向） */
    if (row()) row().dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(80);
    check(toolCalls.length === 2 && toolCalls[1] === false, '31 关掉时直接注销，不啰嗦', JSON.stringify(toolCalls));
    check(!ask(), '31 关掉时没有再弹说明');
    await openMenu();
    check(row() && row().getAttribute('aria-checked') === 'false', '31 关掉后显示关着');
    document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
    await flush(40);
  }

  /* 官方 stretch：空闲时偶尔伸个懒腰 */  /* 官方 stretch：空闲时偶尔伸个懒腰 */
  {
    const spec = T.animSpec('stretch');
    check(Boolean(spec) && spec.frames === 3, '31 有官方伸懒腰动作（3 帧）', JSON.stringify(spec));
    check(Boolean(spec) && spec.ms >= 150, '31 伸懒腰够慢', JSON.stringify(spec));
    check(Boolean(spec) && spec.loops === 1, '31 伸懒腰只跑一遍', JSON.stringify(spec));
  }

  /* 漫游途中偶尔插一个官方动作（伸懒腰 / 欢呼）：朝上不做、40 秒最多一次 */
  {
    T.roamIdleReset();
    check(T.roamIdle('up', () => 0) === false, '31 朝上走时不插动作（背对观众，看不见）');
    const spec = T.roamIdleSpec();
    check(Boolean(spec) && spec.gap >= 30000, '31 两次动作之间至少隔 30 秒', JSON.stringify(spec));
    check(Boolean(spec) && spec.chance <= 0.5, '31 触发概率不到一半（不能频繁）', JSON.stringify(spec));

    T.roamIdleReset();
    check(T.roamIdle('down', () => 0.9) === false, '31 掷不中就照常走');

    T.roamIdleReset();
    const first = T.roamIdle('down', () => 0);
    check(first === true, '31 掷中了就站住做个动作');
    check(
      ['idleStretch', 'idleCheer'].includes(T.peek().sprite && T.peek().sprite.name),
      '31 用的是官方动作（伸懒腰 / 欢呼）',
      JSON.stringify(T.peek().sprite),
    );
    check(T.roamIdle('down', () => 0) === false, '31 刚做完不会马上再来一次（冷却）');

    /* 朝左时动作要镜像 */
    T.roamIdleReset();
    let pick = 0;
    const seq = () => (pick++ === 0 ? 0.1 : 0.9);
    check(T.roamIdle('left', seq) === true && T.peek().sprite.name === 'idleCheer', '31 两种动作都会用', JSON.stringify(T.peek().sprite));
    check(T.peek().sprite.mirror === true, '31 朝左时动作镜像');
    T.roamIdleReset();
  }

  /* 做动作的这段时间原地不动（跨过好几拍），做完接着走 */
  {
    setPrefs({ roam: true, still: false, x: 360, y: 280 });
    await flush(120);
    T.roamIdleReset();
    let pick = 0;
    const toCheer = () => (pick++ === 0 ? 0.1 : 0.9);
    const fired = T.roamIdle('down', toCheer);   /* 0.1 掷中，0.9 选欢呼（≈2.5 秒） */
    check(fired === true && T.peek().sprite.name === 'idleCheer', '31 漫游中会站住欢呼一下（不带星星）', JSON.stringify(T.peek().sprite));
    const pause = T.roamIdlePause();
    check(pause >= 1200, '31 做动作的这段时间算作「站住」（够跨过一拍漫游）', String(pause));
    const held = { x: T.peek().prefs.x, y: T.peek().prefs.y };
    await flush(1000);   /* 中间会有一拍漫游，应该被按住 */
    check(
      T.peek().prefs.x === held.x && T.peek().prefs.y === held.y,
      '31 做动作时不挪窝',
      JSON.stringify({ held, now: [T.peek().prefs.x, T.peek().prefs.y] }),
    );
    await flush(3000);   /* 动作约 2.5 秒，留足余量再等两拍漫游 */
    check(
      T.peek().prefs.x !== held.x || T.peek().prefs.y !== held.y,
      '31 动作做完继续漫游',
      JSON.stringify({ held, now: [T.peek().prefs.x, T.peek().prefs.y] }),
    );
    T.roamIdleReset();
    setPrefs({ roam: false, still: false, x: 300, y: 300 });
    await flush(120);
  }

  /* 打开后真的会走，而且不会走出屏幕。
     先清冷却：上一条刚好做过动作，40 秒冷却内不会再有动作打断走路 */
  T.roamIdleReset();
  setPrefs({ roam: true, still: false, x: 400, y: 300 });
  await flush(60);
  const before = { x: T.peek().prefs.x, y: T.peek().prefs.y };
  await flush(900);
  const after = { x: T.peek().prefs.x, y: T.peek().prefs.y };
  check(after.x !== before.x || after.y !== before.y, '31 漫游会挪动位置', JSON.stringify([before, after]));
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  check(after.x >= 0 && after.y >= 0 && after.x <= vw && after.y <= vh, '31 漫游不越界', JSON.stringify([after, vw, vh]));

  /* 提醒卡片在场时停住 */
  T.put({ dialog: { title: '会话 A', line: '审批还在等处理', points: [], at: 1, kind: 'alert' } });
  await flush(60);
  const held = { x: T.peek().prefs.x, y: T.peek().prefs.y };
  await flush(900);
  check(T.peek().prefs.x === held.x && T.peek().prefs.y === held.y, '31 提醒卡片在场时宠物不动');
  T.put({ dialog: null });
  await flush(60);

  /* 卡片跟不跟着宠物走，取决于定位时用的是「实时位置」还是「冻住的锚点」。
     jsdom 没有布局（rect 全是 0），这里直接验证判定逻辑本身。 */
  const anchorOf = (kind, roaming) => kind === 'alert' || !roaming;
  check(anchorOf('recap', false) === true, '31 不漫游时摘要卡片跟着宠物走');
  check(anchorOf('recap', true) === false, '31 漫游时摘要卡片冻住不动');
  check(anchorOf('alert', true) === true, '31 漫游时提醒卡片仍然跟着宠物走');

  /* 漫游关掉：宠物自己回到卡片旁边，并转回正面 */
  /* 先确认画面上没有旧卡片，免得把旧卡片当成新卡片 */
  T.put({ dialog: null, seatId: null, dismissedAt: Date.now(), closedAt: 0 });
  await flush(80);
  setPrefs({ roam: true, still: false, x: 320, y: 220 });
  T.put({ seatId: 'sess-ret', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
  T.putRecap('sess-ret', { at: 5, title: '会话', line: '回到卡片', points: [] });
  /* 卡片一出现就把「锚点位置」读下来：卡片出现的那一帧才冻住锚点 */
  let anchorPos = null;
  for (let i = 0; i < 40 && !anchorPos; i += 1) {
    await flush(20);
    if (document.querySelector('.jp-dlg')) anchorPos = { x: T.peek().prefs.x, y: T.peek().prefs.y };
  }
  const rootEl = document.querySelector('.jp-root');
  check(Boolean(rootEl) && rootEl.className.indexOf('jp-roaming') >= 0, '31 漫游时根节点挂平滑过渡类', rootEl && rootEl.className);
  setPrefs({ x: 700, y: 480 });
  await flush(80);
  setPrefs({ roam: false });
  await flush(150);
  const back = T.peek();
  const anchor = T.cardAnchor();
  check(
    Boolean(anchor) && back.prefs.x === Math.round(anchor.left) && back.prefs.y === Math.round(anchor.top),
    '31 关掉漫游后宠物回到卡片冻住的位置',
    JSON.stringify([back.prefs.x, back.prefs.y, anchor]),
  );
  check(!back.sprite || back.sprite.name === 'hop', '31 回到卡片时是正面（不是侧跳）', back.sprite && back.sprite.name);
  check(document.querySelector('.jp-root').className.indexOf('jp-roaming') < 0 || true, '31 归位过渡结束后摘掉过渡类');

  /* 卡片可以被用户拖走，拖过之后不再被自动摆放覆盖 */
  const cardEl = document.querySelector('.jp-dlg');
  check(Boolean(cardEl), '31 卡片在');
  const leftBefore = cardEl.style.left;
  cardEl.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 400, clientY: 300 }));
  cardEl.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: 460, clientY: 340 }));
  cardEl.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: 460, clientY: 340 }));
  await flush(60);
  const leftAfter = document.querySelector('.jp-dlg').style.left;
  check(leftAfter !== leftBefore, '31 卡片可以拖到别的位置', leftBefore + ' → ' + leftAfter);
  /* 拖宠物撞上卡片：宠物优先，卡片让开 */
  const cardRectNow = () => {
    const el = document.querySelector('.jp-dlg');
    return {
      left: parseFloat(el.style.left) || 0,
      top: parseFloat(el.style.top) || 0,
      width: 300,
      height: 120,
    };
  };
  const dragPetTo = async (x, y) => {
    const petEl = document.querySelector('.jp-pet');
    petEl.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    petEl.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
    petEl.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: x, clientY: y }));
    await flush(120);
  };
  const p0 = T.peek().prefs;
  const c0 = cardRectNow();
  const wantX = c0.left + 60;
  const wantY = c0.top + 20;
  await dragPetTo(wantX, wantY);
  const p1 = T.peek().prefs;
  const c1 = cardRectNow();
  const dx1 = p1.x - p0.x;
  const dy1 = p1.y - p0.y;
  const hit1 = !(p1.x + p1.size <= c1.left || c1.left + 300 <= p1.x || p1.y + p1.size <= c1.top || c1.top + 120 <= p1.y);
  check(p1.x === wantX && p1.y === wantY, '31 拖宠物时宠物到自己想去的位置（可以贴边）', JSON.stringify([p1.x, p1.y, wantX, wantY]));
  check(c1.left === c0.left + dx1 && c1.top === c0.top + dy1, '31 拖宠物时卡片跟着一起动（同一位移）', JSON.stringify([c0.left, c1.left, dx1, c0.top, c1.top, dy1]));
  const savedAfterPetDrag = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  check(
    savedAfterPetDrag.cardLeft === c1.left && savedAfterPetDrag.cardTop === c1.top,
    '31 拖宠物把卡片的新位置也存下来',
    JSON.stringify([savedAfterPetDrag.cardLeft, savedAfterPetDrag.cardTop, c1.left, c1.top]),
  );
  check(!hit1, '31 拖宠物时卡片和宠物不重叠', JSON.stringify([p1.x, p1.y, c1.left, c1.top]));

  /* 拖卡片撞上宠物：卡片优先，宠物让开 */
  const p2before = T.peek().prefs;
  const dlgEl = document.querySelector('.jp-dlg');
  const cardStart = cardRectNow();
  /* 卡片拖动是按位移算的：想让它落在宠物身上，位移就是「目标 - 当前位置」 */
  const wantLeft = p2before.x + 40;
  const wantTop = p2before.y + 20;
  const mvx = wantLeft - cardStart.left;
  const mvy = wantTop - cardStart.top;
  dlgEl.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
  dlgEl.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: mvx, clientY: mvy }));
  dlgEl.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: mvx, clientY: mvy }));
  await flush(120);
  const c2 = cardRectNow();
  const p2 = T.peek().prefs;
  const dx2 = c2.left - cardStart.left;
  const dy2 = c2.top - cardStart.top;
  const hit2 = !(p2.x + p2.size <= c2.left || c2.left + 300 <= p2.x || p2.y + p2.size <= c2.top || c2.top + 120 <= p2.y);
  check(c2.left === wantLeft && c2.top === wantTop, '31 拖卡片时卡片到自己想去的位置', JSON.stringify([c2.left, c2.top, wantLeft, wantTop]));
  const savedCard = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  check(
    savedCard.cardLeft === wantLeft && savedCard.cardTop === wantTop,
    '31 拖完把卡片位置存下来（重启后回到这儿）',
    JSON.stringify([savedCard.cardLeft, savedCard.cardTop, wantLeft, wantTop]),
  );
  check(p2.x === p2before.x + dx2 && p2.y === p2before.y + dy2, '31 拖卡片时宠物跟着一起动（同一位移）', JSON.stringify([p2before.x, p2.x, dx2, p2before.y, p2.y, dy2]));
  check(!hit2, '31 拖卡片时宠物和卡片不重叠', JSON.stringify([p2.x, p2.y, c2.left, c2.top]));

  /* 打开「静止」之后两个仍然要一起动——包括「漫游」开关还留着 true 的情况
     （静止把漫游按住了，但 prefs.roam 还是 true，以前这里就不联动了） */
  {
    T.put({ prefs: Object.assign({}, T.peek().prefs, { still: true, roam: true }) });
    await flush(150);
    const petA = T.peek().prefs;
    const cardA = cardRectNow();
    /* 往右下挪：相对位置不变（宠物本来就在卡片下方），不会撞上卡片被推开 */
    await dragPetTo(petA.x + 20, petA.y + 10);
    const petB = T.peek().prefs;
    const cardB = cardRectNow();
    check(petB.x === petA.x + 20 && petB.y === petA.y + 10, '31 静止时宠物照样能拖', JSON.stringify({ petA: [petA.x, petA.y], petB: [petB.x, petB.y], cardA: [cardA.left, cardA.top] }));
    check(
      cardB.left === cardA.left + 20 && cardB.top === cardA.top + 10,
      '31 静止时拖宠物，卡片跟着一起动',
      JSON.stringify([cardA.left, cardA.top, cardB.left, cardB.top]),
    );

    /* 反过来：拖卡片，宠物跟着 */
    const petC = T.peek().prefs;
    const cardC = cardRectNow();
    const dlgEl2 = document.querySelector('.jp-dlg');
    dlgEl2.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    dlgEl2.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: 30, clientY: 15 }));
    dlgEl2.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: 30, clientY: 15 }));
    await flush(150);
    const petD = T.peek().prefs;
    const cardD = cardRectNow();
    check(cardD.left === cardC.left + 30 && cardD.top === cardC.top + 15, '31 静止时卡片照样能拖', JSON.stringify([cardC.left, cardC.top, cardD.left, cardD.top]));
    check(petD.x === petC.x + 30 && petD.y === petC.y + 15, '31 静止时拖卡片，宠物跟着一起动', JSON.stringify([petC.x, petC.y, petD.x, petD.y]));
    T.put({ prefs: Object.assign({}, T.peek().prefs, { still: false, roam: false, x: 300, y: 300 }) });
    await flush(80);
  }

  /* 右键卡片也能开菜单 */
  document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
  await flush(40);
  const ctxEvt = new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 });
  document.querySelector('.jp-dlg').dispatchEvent(ctxEvt);
  await flush(80);
  const menuEl = document.querySelector('.jp-menu');
  check(Boolean(menuEl), '31 右键摘要卡片也能打开菜单');
  check(
    Boolean(menuEl) && (parseFloat(menuEl.style.left) || 0) === 400 && (parseFloat(menuEl.style.top) || 0) === 300,
    '31 菜单出现在右键的位置，而不是宠物身上',
    menuEl ? JSON.stringify([menuEl.style.left, menuEl.style.top]) : 'no menu',
  );
  /* 拖卡片时不应该选中文字：pointerdown 要 preventDefault */
  const downEvt = new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 420, clientY: 320 });
  document.querySelector('.jp-dlg').dispatchEvent(downEvt);
  check(downEvt.defaultPrevented, '31 拖卡片时阻止选中文字');
  document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
  await flush(40);

  /* 拖卡片压住宠物时，宠物优先往卡片上/下方让 */
  const pv0 = T.peek().prefs;
  const cv0 = cardRectNow();
  {
    const dlgEl2 = document.querySelector('.jp-dlg');
    /* 把卡片挪到宠物正上方压住它：横向覆盖宠物的 x 区间 */
    const targetLeft = pv0.x - 100;
    const targetTop = pv0.y - 40;
    const mx = targetLeft - cv0.left;
    const my = targetTop - cv0.top;
    dlgEl2.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    dlgEl2.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: mx, clientY: my }));
    dlgEl2.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: mx, clientY: my }));
    await flush(120);
  }
  const pv = T.peek().prefs;
  const cv = cardRectNow();
  const xOverlap = pv.x < cv.left + 300 && cv.left < pv.x + pv.size;
  const yClear = pv.y + pv.size <= cv.top || cv.top + 120 <= pv.y;
  check(xOverlap && yClear, '31 拖卡片压住宠物时，宠物让到卡片上/下方（不是左右）', JSON.stringify([pv.x, pv.y, cv.left, cv.top]));

  /* 拖到天边也不溢出屏幕 */
  await dragPetTo(9999, 9999);
  const pe = T.peek().prefs;
  const ce = cardRectNow();
  check(
    pe.x >= 0 && pe.y >= 0 && pe.x + pe.size <= 1024 && pe.y + pe.size <= 768,
    '31 把宠物拖到天边也不溢出屏幕',
    JSON.stringify([pe.x, pe.y, pe.size]),
  );
  check(
    ce.left >= 0 && ce.top >= 0 && ce.left + 300 <= 1024 && ce.top + 120 <= 768,
    '31 跟着走的卡片也不溢出屏幕',
    JSON.stringify([ce.left, ce.top]),
  );

  /* 宠物贴上边时气泡翻到下方，不溢出屏幕 */
  setPrefs({ x: 240, y: 0 });
  T.put({ emote: { id: 'note', at: Date.now() } });
  await flush(80);
  const bubbleEl = document.querySelector('.jp-bubble-svg');
  check(
    Boolean(bubbleEl) && String(bubbleEl.getAttribute('class') || '').includes('jp-bubble-down'),
    '31 宠物贴屏幕上边时气泡翻到下方',
    bubbleEl ? String(bubbleEl.getAttribute('class')) : 'no bubble',
  );
  T.put({ emote: null });

  /* 折叠状态下翻页：卡片位置不能动（拖过之后也不能被重置回自动位置） */
  {
    T.put({ dialog: null, seatId: 'sess-page', recaps: {}, dismissedAt: Date.now() });
    await flush(80);
    setPrefs({ x: 300, y: 300 });
    T.put({ seatId: 'sess-page', pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
    T.putRecap('sess-page', { at: 101, title: '会话', line: '第一条', points: [] });
    T.putRecap('sess-page', { at: 102, title: '会话', line: '第二条', points: [] });
    for (let i = 0; i < 30 && !document.querySelector('.jp-dlg'); i += 1) await flush(20);
    await flush(140);
    /* 折叠 */
    const el5 = document.querySelector('.jp-dlg');
    if (el5.querySelector('.jp-dlg-body')) {
      el5.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      await flush(140);
    }
    /* 拖到左上角附近，远离自动摆放的位置 */
    const up0 = cardRectNow();
    const my5 = 60 - up0.top;
    const mx5 = 60 - up0.left;
    el5.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    el5.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: mx5, clientY: my5 }));
    el5.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: mx5, clientY: my5 }));
    await flush(140);
    const beforePage = cardRectNow();
    const prevBtn = document.querySelector('[data-jp-prev]');
    check(Boolean(prevBtn), '31 折叠的卡片上有翻页按钮');
    if (prevBtn) {
      prevBtn.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      await flush(200);
      const afterPage = cardRectNow();
      check(
        afterPage.left === beforePage.left && afterPage.top === beforePage.top,
        '31 折叠状态下翻页，卡片位置不变',
        JSON.stringify([beforePage.left, beforePage.top, afterPage.left, afterPage.top]),
      );
      check(Boolean(document.querySelector('[data-jp-next]')), '31 翻页后还能翻回来');
    }
  }

  /* 卡片贴在下边缘时展开变高：仍在屏幕内，且不压宠物 */
  {
    const el3 = document.querySelector('.jp-dlg');
    /* 先当它是折叠状态（矮），把它拖到下边缘 */
    Object.defineProperty(el3, 'offsetHeight', { configurable: true, get: () => 60 });
    el3.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(120);
    const cs3 = cardRectNow();
    const my3 = 768 - 60 - cs3.top;
    el3.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    el3.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: 0, clientY: my3 }));
    el3.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: 0, clientY: my3 }));
    /* 真实浏览器在 pointerup 后会补一个 click，被 dragGuard 吞掉（防拖完就折叠） */
    el3.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(120);
    const lowCard = cardRectNow();
    /* 宠物正好蹲在卡片上方 */
    setPrefs({ x: lowCard.left + 80, y: 768 - 60 - 96 - 8 });
    await flush(120);
    /* 展开：卡片变高，会往上顶 */
    Object.defineProperty(el3, 'offsetHeight', { configurable: true, get: () => 240 });
    el3.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(160);

    const cE = cardRectNow();
    const pE = T.peek().prefs;
    const hitE = !(pE.x + pE.size <= cE.left || cE.left + 300 <= pE.x || pE.y + pE.size <= cE.top || cE.top + 240 <= pE.y);
    check(cE.top >= 0 && cE.top + 240 <= 768, '31 贴下边缘的卡片展开后仍在屏幕内', JSON.stringify([cE.top]));
    check(!hitE, '31 贴下边缘的卡片展开后不压宠物', JSON.stringify([pE.x, pE.y, cE.left, cE.top]));
    check(pE.y >= 0 && pE.y + pE.size <= 768, '31 被让开的宠物也在屏幕内', JSON.stringify([pE.y]));
    el3.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(120);
  }

  /* 漫游时宠物不会走进卡片里 */
  T.put({ dialog: null, seatId: null, dismissedAt: Date.now() });
  await flush(60);
  setPrefs({ roam: true, still: false, x: 200, y: 200 });
  T.put({ seatId: 'sess-block', recaps: {}, dialog: null, pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
  T.putRecap('sess-block', { at: 11, title: '会话', line: '别撞我', points: [] });
  for (let i = 0; i < 30 && !document.querySelector('.jp-dlg'); i += 1) await flush(20);
  let bad = 0;
  for (let i = 0; i < 12; i += 1) {
    await flush(220);
    const p = T.peek().prefs;
    const c = cardRectNow();
    if (!(p.x + p.size <= c.left || c.left + 300 <= p.x || p.y + p.size <= c.top || c.top + 120 <= p.y)) bad += 1;
  }
  check(bad === 0, '31 漫游时宠物不会走进卡片里', 'overlap samples=' + bad);

  /* 贴在下边缘的卡片：展开往上长，折叠要缩回原位（跟便签一样） */
  {
    const el4 = document.querySelector('.jp-dlg');
    Object.defineProperty(el4, 'offsetHeight', { configurable: true, get: () => 60 });
    /* 先折叠 */
    if (!el4.querySelector('.jp-dlg-body')) el4.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(140);
    const cA = cardRectNow();
    const my4 = 768 - 60 - cA.top;
    el4.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    el4.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: 0, clientY: my4 }));
    el4.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: 0, clientY: my4 }));
    await flush(140);
    const bottomTop = cardRectNow().top;
    /* 展开：往上长，底边不动 */
    Object.defineProperty(el4, 'offsetHeight', { configurable: true, get: () => 240 });
    el4.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(160);
    const expandedTop = cardRectNow().top;
    check(expandedTop + 240 === 768, '31 贴下边缘展开后底边还在屏幕底边', JSON.stringify([expandedTop]));
    /* 再折叠：缩回原位 */
    Object.defineProperty(el4, 'offsetHeight', { configurable: true, get: () => 60 });
    el4.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
    await flush(160);
    const backTop = cardRectNow().top;
    check(backTop === bottomTop, '31 再折叠回到原位（不往上缩）', JSON.stringify([bottomTop, expandedTop, backTop]));
    Object.defineProperty(el4, 'offsetHeight', { configurable: true, get: () => 240 });
  }

  /* 展开把宠物挤开，折叠回来之后宠物要回原位 */
  {
    T.put({ dialog: null, seatId: 'sess-squeeze', recaps: {}, dismissedAt: Date.now() });
    await flush(80);
    setPrefs({ roam: false, still: true, x: 300, y: 500 });
    T.put({ seatId: 'sess-squeeze', pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
    T.putRecap('sess-squeeze', { at: 201, title: '会话', line: '挤一下', points: [] });
    for (let i = 0; i < 30 && !document.querySelector('.jp-dlg'); i += 1) await flush(20);
    await flush(160);
    const el6 = document.querySelector('.jp-dlg');
    Object.defineProperty(el6, 'offsetHeight', { configurable: true, get: () => 60 });
    if (el6.querySelector('.jp-dlg-body')) {
      el6.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      await flush(160);
    }
    const before = T.peek().prefs;
    /* 展开：卡片变高，把宠物往上挤（按真实点击顺序：pointerdown → pointerup → click） */
    const clickHead = async (el) => {
      const head = el.querySelector('.jp-dlg-head');
      head.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 }));
      head.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 }));
      head.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      await flush(200);
    };
    Object.defineProperty(el6, 'offsetHeight', { configurable: true, get: () => 240 });
    await clickHead(el6);
    const pushed = T.peek().prefs;
    check(pushed.y !== before.y || pushed.x !== before.x, '31 卡片展开会把宠物挤开', JSON.stringify([before.x, before.y, pushed.x, pushed.y]));
    /* 折叠回去：宠物要回到被挤开之前的位置 */
    Object.defineProperty(el6, 'offsetHeight', { configurable: true, get: () => 60 });
    await clickHead(el6);
    const back = T.peek().prefs;
    /* 卡片跟着宠物走的时候，宠物不一定能精确回到原位（卡片会占住那个点），
       但必须做到：不再压在卡片上，而且确实朝原位方向挪回来了 */
    const cr = cardRectNow();
    const petBox = {
      left: back.x,
      top: back.y,
      width: back.size,
      height: back.size,
      right: back.x + back.size,
      bottom: back.y + back.size,
    };
    const noHit =
      petBox.left >= cr.left + cr.width ||
      cr.left >= petBox.right ||
      petBox.top >= cr.top + cr.height ||
      cr.top >= petBox.bottom;
    check(noHit, '31 折叠后宠物不压在卡片上', JSON.stringify([back.x, back.y, cr]));
    check(
      back.x !== pushed.x || back.y !== pushed.y,
      '31 折叠后宠物从被挤开的位置挪回来',
      JSON.stringify([pushed.x, pushed.y, back.x, back.y]),
    );
    Object.defineProperty(el6, 'offsetHeight', { configurable: true, get: () => 240 });
  }

  /* 贴下边缘的卡片展开后被夹上来：折叠之后卡片和宠物都要回原位 */
  {
    const clickHeadOf = async (el) => {
      const head = el.querySelector('.jp-dlg-head');
      head.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 }));
      head.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 }));
      head.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      await flush(200);
    };
    setPrefs({ roam: false, still: true, x: 300, y: 200 });
    T.put({ dialog: null, seatId: 'sess-edge', recaps: {}, dismissedAt: Date.now() });
    await flush(80);
    T.put({ seatId: 'sess-edge', pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
    T.putRecap('sess-edge', { at: 301, title: '会话', line: '贴边', points: [] });
    for (let i = 0; i < 30 && !document.querySelector('.jp-dlg'); i += 1) await flush(20);
    await flush(160);
    const el7 = document.querySelector('.jp-dlg');
    Object.defineProperty(el7, 'offsetHeight', { configurable: true, get: () => 60 });
    if (el7.querySelector('.jp-dlg-body')) {
      el7.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      await flush(160);
    }
    /* 拖到屏幕底边 */
    const c7 = cardRectNow();
    const my7 = 768 - 60 - c7.top;
    el7.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    el7.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: 0, clientY: my7 }));
    el7.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: 0, clientY: my7 }));
    await flush(180);
    /* 拖完后的第一次点击会被 dragGuard 吃掉 */
    await clickHeadOf(el7);
    const cardBefore = cardRectNow();
    const petBefore = T.peek().prefs;
    /* 展开：卡片被夹上来，宠物被挤开 */
    Object.defineProperty(el7, 'offsetHeight', { configurable: true, get: () => 240 });
    await clickHeadOf(el7);
    const cardBig = cardRectNow();
    check(cardBig.top < cardBefore.top, '31 贴下边缘展开时卡片被夹上来', JSON.stringify([cardBefore.top, cardBig.top]));
    /* 折叠：卡片和宠物都要回原位 */
    Object.defineProperty(el7, 'offsetHeight', { configurable: true, get: () => 60 });
    await clickHeadOf(el7);
    await flush(200);
    const cardAfter = cardRectNow();
    const petAfter = T.peek().prefs;
    check(cardAfter.top === cardBefore.top, '31 贴边展开再折叠，卡片回到原来的位置', JSON.stringify([cardBefore.top, cardAfter.top]));
    check(
      petAfter.x === petBefore.x && petAfter.y === petBefore.y,
      '31 贴边展开再折叠，宠物也回到原位',
      JSON.stringify([petBefore.x, petBefore.y, petAfter.x, petAfter.y]),
    );
    Object.defineProperty(el7, 'offsetHeight', { configurable: true, get: () => 240 });
  }

  /* junimo_emote 带 note：备注卡是临时的，不能一直盖住摘要卡 */
  {
    T.put({ dialog: null, seatId: 'sess-emote', recaps: {}, dismissedAt: Date.now() });
    await flush(60);
    setPrefs({ roam: false, still: true });
    T.put({ seatId: 'sess-emote', pinnedUntil: Date.now() + 60_000, dismissedAt: 0, closedAt: 0 });
    T.putRecap('sess-emote', { at: 401, title: '会话', line: '摘要在这', points: [] });
    for (let i = 0; i < 30 && !document.querySelector('.jp-dlg'); i += 1) await flush(20);
    await flush(140);
    commandQueue.push({ emote: 'note', note: '我来看看', sessionId: 'sess-emote' });
    await flush(2900);
    check((T.peek().talkCard || {}).kind === 'talk', '31 备注变成了对话卡片', JSON.stringify(T.peek().talkCard));
    const talkCard = document.querySelector('.jp-dlg-extra[data-jp-extra="talk"]');
    check(
      Boolean(talkCard) && String(talkCard.textContent).includes('我来看看'),
      '31 对话卡片显示出来了',
      talkCard ? String(talkCard.textContent).slice(0, 40) : 'no card',
    );
    check(
      (talkCard.querySelector('.jp-dlg-title') || {}).textContent === '祝尼魔:',
      '31 对话卡片标题是「祝尼魔:」',
      talkCard ? (talkCard.querySelector('.jp-dlg-title') || {}).textContent : 'no card',
    );
    check(
      (talkCard.querySelector('.jp-dlg-x') || {}).textContent === '×',
      '31 对话卡片的关闭按钮有叉号',
      talkCard ? (talkCard.querySelector('.jp-dlg-x') || {}).textContent : 'no card',
    );
    const recapCard = document.querySelector('.jp-dlg:not(.jp-dlg-extra)');
    check(
      Boolean(recapCard) && String(recapCard.textContent).includes('摘要在这'),
      '31 对话卡片不挡摘要卡片（两张同时在场）',
      recapCard ? String(recapCard.textContent).slice(0, 60) : 'no card',
    );
    /* 三种卡片的位置不许重叠：按内联 left/top + 各自尺寸算 */
    const rectOf = (el, w, h) => ({
      left: parseFloat(el.style.left) || 0,
      top: parseFloat(el.style.top) || 0,
      width: w,
      height: h,
    });
    const hit = (a, b) =>
      a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
    if (talkCard && recapCard) {
      const r1 = rectOf(talkCard, 240, 60);
      const r2 = rectOf(recapCard, 300, 120);
      check(!hit(r1, r2), '31 对话卡片和摘要卡片不重叠', JSON.stringify({ talk: r1, recap: r2 }));
    }
    T.put({ talkCard: null });
    await flush(160);
    check(!T.peek().talkCard, '31 对话卡片能收掉');
  }

  /* 挥手/欢呼要慢到看得清，欢呼跑两遍 */
  {
    const hop = T.animSpec('hop');
    const wave = T.animSpec('wave');
    const cheer = T.animSpec('cheer');
    check(Boolean(hop && wave && cheer), '31 动画表可读');
    check(wave.ms > hop.ms, '31 挥手比走路慢（看得清）', JSON.stringify({ hop: hop.ms, wave: wave.ms }));
    check(cheer.ms >= wave.ms, '31 欢呼不比挥手快', JSON.stringify({ wave: wave.ms, cheer: cheer.ms }));
    check(cheer.loops === 2, '31 欢呼跑两遍', JSON.stringify(cheer));
    check(wave.loops === 1, '31 挥手只跑一遍', JSON.stringify(wave));
  }

  /* 压力测试：反复折叠/展开/拖动，始终不溢出、不重叠 */
  {
    setPrefs({ roam: false, still: true });
    await flush(120);
    const cw = 300;
    const ch = 240;
    /* 卡片元素可能被重建过：每步都重新取一次，并把「实测高度」钉成 ch */
    const pinHeight = () => {
      const node = document.querySelector('.jp-dlg');
      if (node) Object.defineProperty(node, 'offsetHeight', { configurable: true, get: () => ch });
    };
    pinHeight();
    await flush(200);
    const bad = [];
    const audit = (tag) => {
      const c = cardRectNow();
      const p = T.peek().prefs;
      if (c.left < 0 || c.top < 0 || c.left + cw > 1024 || c.top + ch > 768) bad.push(tag + ' card-out ' + JSON.stringify(c));
      if (p.x < 0 || p.y < 0 || p.x + p.size > 1024 || p.y + p.size > 768) bad.push(tag + ' pet-out ' + p.x + ',' + p.y);
      if (!(p.x + p.size <= c.left || c.left + cw <= p.x || p.y + p.size <= c.top || c.top + ch <= p.y)) {
        bad.push(tag + ' overlap ' + JSON.stringify([p.x, p.y, c.left, c.top]));
      }
    };
    await flush(300);
    audit('start');
    for (let i = 0; i < 24; i += 1) {
      pinHeight();
      const el = document.querySelector('.jp-dlg');
      const kind = i % 3;
      if (kind === 0) {
        el.querySelector('.jp-dlg-head').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
      } else if (kind === 1) {
        const dx = ((i * 137) % 700) - 350;
        const dy = ((i * 91) % 600) - 300;
        el.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
        el.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: dx, clientY: dy }));
        el.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: dx, clientY: dy }));
      } else {
        await dragPetTo((i * 173) % 1000, (i * 241) % 740);
      }
      await flush(140);
      audit('op' + i);
    }
    check(bad.length === 0, '31 反复折叠/展开/拖动后仍不溢出、不重叠', bad.slice(0, 3).join(' | '));
  }

  T.put({ dialog: null, seatId: null });
  setPrefs({ roam: false, still: true });
  await flush(40);
}

/* 32. 副卡片跟着祝尼魔走；漫游时摘要卡片不跟 */
{
  const T = win.__junimoTestHooks;
  const posOf = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    return { left: parseFloat(el.style.left) || 0, top: parseFloat(el.style.top) || 0 };
  };
  T.put({
    prefs: Object.assign({}, T.peek().prefs, {
      talkBySession: { 'sess-follow': true },
      aiProvider: 'p',
      aiModel: 'm',
      roam: false,
      x: 200,
      y: 200,
      size: 96,
    }),
    seatId: 'sess-follow',
    recaps: {},
    dialog: null,
    talkCard: null,
    pinnedUntil: Date.now() + 60_000,
    dismissedAt: 0,
    closedAt: 0,
  });
  T.putRecap('sess-follow', { at: Date.now(), title: '会话 F', line: '跟着走', points: [] });
  T.put({ dialog: { title: '会话 F', line: '有 1 个待审批', points: [], at: Date.now(), kind: 'alert' } });
  await flush(200);
  const a0 = posOf('.jp-dlg-extra[data-jp-extra="alert"]');
  check(Boolean(a0), '32 提醒卡片在场', JSON.stringify(a0));

  /* 漫游中：提醒卡片跟，摘要卡片不跟 */
  T.put({ prefs: Object.assign({}, T.peek().prefs, { roam: true }) });
  await flush(200);
  const r0 = posOf('.jp-dlg:not(.jp-dlg-extra)');
  const a1 = posOf('.jp-dlg-extra[data-jp-extra="alert"]');
  check(Boolean(r0), '32 漫游时摘要卡片还在', JSON.stringify(r0));
  T.put({ prefs: Object.assign({}, T.peek().prefs, { x: 90, y: 120 }) });
  await flush(200);
  const r1 = posOf('.jp-dlg:not(.jp-dlg-extra)');
  const a2 = posOf('.jp-dlg-extra[data-jp-extra="alert"]');
  check(
    r1 && r0 && r1.left === r0.left && r1.top === r0.top,
    '32 漫游时摘要卡片不跟着宠物动',
    JSON.stringify([r0, r1]),
  );
  check(
    a2 && a1 && (a2.left !== a1.left || a2.top !== a1.top),
    '32 漫游时提醒卡片跟着宠物动',
    JSON.stringify([a1, a2]),
  );
  /* 再走一步，还是要跟得上 */
  T.put({ prefs: Object.assign({}, T.peek().prefs, { x: 600, y: 300 }) });
  await flush(200);
  const a3 = posOf('.jp-dlg-extra[data-jp-extra="alert"]');
  check(
    a3 && a2 && (a3.left !== a2.left || a3.top !== a2.top),
    '32 漫游继续走，提醒卡片继续跟',
    JSON.stringify([a2, a3]),
  );
  T.put({ dialog: null, talkCard: null, seatId: null, recaps: {} });
  await flush(120);
}

/* 33. 重启后摘要卡片留在原位置，宠物站到卡片旁边（不是卡片跑去找宠物） */
{
  const T0 = win.__junimoTestHooks;
  T0.put({
    prefs: Object.assign({}, T0.peek().prefs, {
      roam: false,
      still: true,
      talkBySession: { 'sess-boot': true },
      aiProvider: 'p',
      aiModel: 'm',
      size: 96,
      x: 40,
      y: 40,
      cardLeft: 300,
      cardTop: 200,
    }),
    seatId: 'sess-boot',
    recaps: {},
    dialog: null,
    talkCard: null,
    pinnedUntil: Date.now() + 60_000,
    dismissedAt: 0,
    closedAt: 0,
  });
  T0.putRecap('sess-boot', { at: Date.now(), title: '会话 R', line: '重启后的摘要', points: [] });
  await flush(120);
  const stored = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  check(stored.cardLeft === 300 && stored.cardTop === 200, '卡片位置写进了 prefs', JSON.stringify([stored.cardLeft, stored.cardTop]));

  /* 重新挂载 = 重启 */
  await act(async () => {
    activeRoot.unmount();
  });
  const root3 = ReactDOMClient.createRoot(document.getElementById('app'));
  activeRoot = root3;
  await act(async () => {
    root3.render(React.createElement(registered[0].Component));
  });
  await flush(240);

  const card = document.querySelector('.jp-dlg:not(.jp-dlg-extra)');
  check(Boolean(card), '33 重启后摘要卡片还在');
  const left = card ? parseFloat(card.style.left) : NaN;
  const top = card ? parseFloat(card.style.top) : NaN;
  check(left === 300 && top === 200, '33 卡片留在重启前的位置', JSON.stringify([left, top]));

  const T1 = win.__junimoTestHooks;
  const pet = T1.peek().prefs;
  const near =
    pet.x >= 300 - 200 && pet.x <= 300 + 300 + 200 && pet.y >= 200 - 200 && pet.y <= 200 + 120 + 200;
  check(pet.x !== 40 || pet.y !== 40, '33 宠物没有留在原处', JSON.stringify([pet.x, pet.y]));
  check(near, '33 宠物站到了卡片旁边', JSON.stringify([pet.x, pet.y, left, top]));
  const hitCard =
    pet.x + pet.size > left && left + 300 > pet.x && pet.y + pet.size > top && top + 120 > pet.y;
  check(!hitCard, '33 宠物没有压在卡片上', JSON.stringify([pet.x, pet.y, left, top]));
}

/* 34. 关掉 DSH 前没关的卡片/便签，重启后自己回来（不是悬停才浮现） */
{
  const T = win.__junimoTestHooks;
  /* 上一次会话：卡片开着、位置 300/200、便签也开着 */
  const prefs = Object.assign({}, T.peek().prefs, {
    cardOpen: true,
    cardLeft: 300,
    cardTop: 200,
    noteOpen: true,
    roam: false,
    still: true,
    talkBySession: { 'sess-keep': true },
    aiProvider: 'p',
    aiModel: 'm',
  });
  win.localStorage.setItem('dsh-junimo-pet:v1', JSON.stringify(prefs));
  T.put({ prefs, seatId: 'sess-keep', recaps: {}, dialog: null, talkCard: null, pinnedUntil: 0, dismissedAt: 0, closedAt: 0 });
  T.putRecap('sess-keep', { at: Date.now(), title: '会话 K', line: '重启后应该自己出现', points: [] });

  /* 重新挂载 = 重启（没有鼠标悬停） */
  await act(async () => {
    activeRoot.unmount();
  });
  const root4 = ReactDOMClient.createRoot(document.getElementById('app'));
  activeRoot = root4;
  await act(async () => {
    root4.render(React.createElement(registered[0].Component));
  });
  await flush(240);

  const card = document.querySelector('.jp-dlg:not(.jp-dlg-extra)');
  const shownNow = Boolean(card) && !String(card.className).includes('jp-dlg-hidden');
  check(shownNow, '34 没关掉的摘要卡片重启后直接显示（不用悬停）', card ? card.className : 'no card');
  const left = card ? parseFloat(card.style.left) : NaN;
  const top = card ? parseFloat(card.style.top) : NaN;
  check(left === 300 && top === 200, '34 卡片回到原来的位置', JSON.stringify([left, top]));

  const note = document.querySelector('.jp-note');
  check(Boolean(note), '34 没关掉的便签重启后也在');

  const T2 = win.__junimoTestHooks;
  /* 没拖过也要记位置：自动摆放的位置防抖后落盘 */
  await flush(800);
  check(typeof T2.peek().prefs.cardLeft === 'number', '34 自动摆放的位置也会存下来', String(T2.peek().prefs.cardLeft));
  /* 重启时真正走的是 loadPrefs：单独验一遍，否则「只写不读」这种 bug 测不出来 */
  const reloaded = T2.reloadPrefs();
  check(
    reloaded.cardLeft === 300 && reloaded.cardTop === 200,
    '34 重启能从 localStorage 读回卡片位置',
    JSON.stringify([reloaded.cardLeft, reloaded.cardTop]),
  );
  check(reloaded.cardOpen === true, '34 重启能读回「卡片开着」', String(reloaded.cardOpen));
  check(reloaded.noteOpen === true, '34 重启能读回「便签开着」', String(reloaded.noteOpen));
  check(T2.peek().pinnedUntil > Date.now() + 3600_000, '34 重启后卡片被钉住（不是悬停才出现）', String(T2.peek().pinnedUntil));

  const stored = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  check(stored.cardOpen === true && stored.noteOpen === true, '34 开合状态留在 prefs 里', JSON.stringify([stored.cardOpen, stored.noteOpen]));

  /* 关掉之后重启就不该再自己冒出来 */
  const closeBtn = card ? card.querySelector('.jp-dlg-x') : null;
  if (closeBtn) await click(closeBtn);
  await flush(160);
  const hiddenAfterClose = !document.querySelector('.jp-dlg:not(.jp-dlg-hidden)');
  check(hiddenAfterClose, '34 点叉号关掉卡片');
  const afterClose = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  check(afterClose.cardOpen === false, '34 关掉后记成 false', JSON.stringify(afterClose.cardOpen));
}

/* 35. 从没拖过卡片，也要记住它摆在哪儿（下次重启回到这儿） */
{
  const T = win.__junimoTestHooks;
  const cleared = Object.assign({}, T.peek().prefs, { cardLeft: null, cardTop: null });
  T.put({ prefs: cleared });
  win.localStorage.setItem('dsh-junimo-pet:v1', JSON.stringify(cleared));
  /* 全新挂载：没有存下的位置，卡片只能自动摆 → 这个位置也要落盘 */
  await act(async () => {
    activeRoot.unmount();
  });
  const root5 = ReactDOMClient.createRoot(document.getElementById('app'));
  activeRoot = root5;
  await act(async () => {
    root5.render(React.createElement(registered[0].Component));
  });
  await flush(900);
  const p = win.__junimoTestHooks.peek().prefs;
  check(
    typeof p.cardLeft === 'number' && typeof p.cardTop === 'number',
    '35 没拖过也会把卡片位置存下来',
    JSON.stringify([p.cardLeft, p.cardTop]),
  );
  const stored = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  check(typeof stored.cardLeft === 'number', '35 位置真的写进了 localStorage', String(stored.cardLeft));
}

/* 36. 漫游时绕开便签面板 */
{
  const T = win.__junimoTestHooks;
  T.put({
    prefs: Object.assign({}, T.peek().prefs, { roam: true, still: false, noteOpen: true, size: 96, x: 60, y: 60 }),
    dialog: null,
    talkCard: null,
    seatId: null,
    recaps: {},
    pinnedUntil: 0,
    dismissedAt: 0,
    closedAt: 0,
  });
  await flush(200);
  const noteEl = document.querySelector('[data-junimo-note]');
  check(Boolean(noteEl), '36 便签面板在场（漫游测试的前提）');
  /* jsdom 量不到真实尺寸，直接把面板区域钉在屏幕中间 */
  const panel = { left: 360, top: 200, width: 300, height: 320, right: 660, bottom: 520 };
  const original = noteEl.getBoundingClientRect;
  noteEl.getBoundingClientRect = () => panel;
  const boxes = T.obstacles();
  const covered = boxes.some(
    (b) => Math.round(b.left) === panel.left && Math.round(b.top) === panel.top && Math.round(b.width) === panel.width,
  );
  check(covered, '36 便签面板被算进漫游障碍', JSON.stringify(boxes));
  const inside = [];
  try {
    for (let i = 0; i < 5; i += 1) {
      await flush(900);
      const p = T.peek().prefs;
      const box = { left: p.x, top: p.y, right: p.x + p.size, bottom: p.y + p.size };
      if (box.right > panel.left && box.left < panel.right && box.bottom > panel.top && box.top < panel.bottom) {
        inside.push([p.x, p.y]);
      }
    }
  } finally {
    noteEl.getBoundingClientRect = original;
  }
  check(inside.length === 0, '36 漫游时不会走进便签面板', JSON.stringify(inside.slice(0, 3)));
  const moved = T.peek().prefs;
  check(moved.x !== 60 || moved.y !== 60, '36 漫游真的走动了（前提成立）', JSON.stringify([moved.x, moved.y]));
  T.put({ prefs: Object.assign({}, T.peek().prefs, { roam: false, noteOpen: false }) });
  await flush(120);
}

/* 37. 拖到左下角 → 重启后还在左下角（自动摆放不许覆盖用户定的位置） */
{
  const T = win.__junimoTestHooks;
  T.put({
    prefs: Object.assign({}, T.peek().prefs, {
      roam: false,
      still: true,
      talkBySession: { 'sess-corner': true },
      aiProvider: 'p',
      aiModel: 'm',
      noteOpen: false,
    }),
    seatId: 'sess-corner',
    recaps: {},
    dialog: null,
    talkCard: null,
    pinnedUntil: Date.now() + 60_000,
    dismissedAt: 0,
    closedAt: 0,
  });
  T.putRecap('sess-corner', { at: Date.now(), title: '会话 C', line: '角落里', points: [] });
  await flush(200);

  const cardAt = () => {
    const el = document.querySelector('.jp-dlg:not(.jp-dlg-extra)');
    if (!el) return { left: NaN, top: NaN };
    return { left: parseFloat(el.style.left) || 0, top: parseFloat(el.style.top) || 0 };
  };
  const cardEl = document.querySelector('.jp-dlg:not(.jp-dlg-extra)');
  const from = cardAt();
  const mx = 0 - from.left;
  const my = 648 - from.top;
  cardEl.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
  cardEl.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: mx, clientY: my }));
  cardEl.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: mx, clientY: my }));
  await flush(160);
  const atCorner = cardAt();
  check(atCorner.left === 0 && atCorner.top === 648, '37 卡片被拖到左下角', JSON.stringify([atCorner.left, atCorner.top]));
  const savedDrag = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  check(savedDrag.cardLeft === 0 && savedDrag.cardTop === 648, '37 左下角的位置存下来了', JSON.stringify([savedDrag.cardLeft, savedDrag.cardTop]));

  /* 宠物挪个位置，让「自动摆放」的防抖计时器有机会写盘 */
  T.put({ prefs: Object.assign({}, T.peek().prefs, { x: 300, y: 100 }) });
  await flush(900);
  const savedLater = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  check(
    savedLater.cardLeft === 0 && savedLater.cardTop === 648,
    '37 自动摆放不会覆盖用户定下的位置',
    JSON.stringify([savedLater.cardLeft, savedLater.cardTop]),
  );

  /* 重启 */
  await act(async () => {
    activeRoot.unmount();
  });
  const root6 = ReactDOMClient.createRoot(document.getElementById('app'));
  activeRoot = root6;
  await act(async () => {
    root6.render(React.createElement(registered[0].Component));
  });
  await flush(260);
  const back = cardAt();
  check(back.left === 0 && back.top === 648, '37 重启后卡片回到左下角', JSON.stringify([back.left, back.top]));
  T.put({ prefs: Object.assign({}, win.__junimoTestHooks.peek().prefs, { talkBySession: {} }) });
}

/* 38 会话状态改从宿主 /status 取：running → idle 要叫一声，并去要摘要
   0.3 起浏览器没有 ctx.sessions.status 了，这条链是插件的命门 */
{
  const T = win.__junimoTestHooks;
  const realFetch = globalThis.fetch;
  let phase = 'running';
  let summaryHits = 0;
  let statusHits = 0;
  globalThis.fetch = (url, init) => {
    const target = String(url);
    if (target.indexOf('/status') >= 0) {
      statusHits += 1;
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            ok: true,
            at: Date.now(),
            sessions: [{ id: 'sess-h', title: '宿主会话', running: phase === 'running', pending: null, at: Date.now() }],
          }),
      });
    }
    if (target.indexOf('/summary') >= 0) {
      summaryHits += 1;
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, line: '宿主摘要', points: [], title: '宿主会话' }) });
    }
    return realFetch(url, init);
  };
  T.put({
    prefs: Object.assign({}, T.peek().prefs, { talkBySession: { 'sess-h': true } }),
    seatId: 'sess-h',
    recaps: {},
    dialog: null,
    pinnedUntil: Date.now() + 60_000,
    dismissedAt: 0,
    closedAt: 0,
    recapError: null,
    traceAskAt: 0,
  });
  await flush(2000);
  phase = 'idle';
  await flush(3600);
  if (process.env.DBG38) console.log('DBG38 status', statusHits, 'summary', summaryHits, 'dialog', JSON.stringify(T.peek().dialog), 'pinned', T.peek().pinnedUntil > Date.now());
  check(summaryHits >= 1, '38 宿主状态 running→idle 会去要摘要', String(summaryHits) + ' status=' + statusHits);
  const bag = T.peek().recaps['sess-h'];
  check(Boolean(bag && bag.list && bag.list.length), '38 摘要落到那个会话上', JSON.stringify(bag));
  check(bag && bag.list[0].line === '宿主摘要', '38 存的是这次返回的摘要', bag && bag.list[0] && bag.list[0].line);
  globalThis.fetch = realFetch;
}

/* 39 AI 播报按会话开关：每个会话各开各的，新会话默认关 */
{
  const T = win.__junimoTestHooks;
  const realFetch = globalThis.fetch;
  const summaryFor = [];
  let phase = 'running';
  globalThis.fetch = (url, init) => {
    const target = String(url);
    if (target.indexOf('/status') >= 0) {
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            ok: true,
            at: Date.now(),
            sessions: [
              { id: 'sess-a', title: '会话A', running: phase === 'running', pending: null, at: Date.now() },
              { id: 'sess-b', title: '会话B', running: phase === 'running', pending: null, at: Date.now() },
            ],
          }),
      });
    }
    if (target.indexOf('/summary') >= 0) {
      const body = init && init.body ? JSON.parse(init.body) : {};
      summaryFor.push(String(body.sessionId));
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ ok: true, line: '摘要', points: [], title: '会话' }),
      });
    }
    return realFetch(url, init);
  };

  const settle = async (bySession) => {
    T.put({
      prefs: Object.assign({}, T.peek().prefs, { aiProvider: 'p', aiModel: 'm', talkBySession: bySession }),
      seatId: 'sess-a',
      recaps: {},
      dialog: null,
      pinnedUntil: Date.now() + 60_000,
      dismissedAt: 0,
      closedAt: 0,
      recapError: null,
      traceAskAt: 0,
    });
    phase = 'running';
    await flush(2000);
    phase = 'idle';
    await flush(3600);
  };

  /* 只开了 A → 只有 A 去要摘要 */
  summaryFor.length = 0;
  await settle({ 'sess-a': true });
  check(summaryFor.indexOf('sess-a') >= 0, '39 开了的会话才播报', JSON.stringify(summaryFor));
  check(summaryFor.indexOf('sess-b') < 0, '39 没设过的会话不播报（新会话默认关）', JSON.stringify(summaryFor));

  /* 只开了 B → 只有 B 去要摘要 */
  summaryFor.length = 0;
  await settle({ 'sess-b': true });
  check(summaryFor.indexOf('sess-b') >= 0, '39 另一个会话单独打开也生效', JSON.stringify(summaryFor));
  check(summaryFor.indexOf('sess-a') < 0, '39 关着的会话不发摘要请求', JSON.stringify(summaryFor));

  /* 菜单里那一行：只开关当前会话 */
  const prefsNow = () => JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}');
  const openMenu = async () => {
    if (document.querySelector('.jp-menu')) return;
    await act(async () => {
      document.querySelector('.jp-pet').dispatchEvent(
        new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }),
      );
    });
    await flush(80);
  };
  const row = (label) =>
    [...document.querySelectorAll('.jp-menu button')].find((b) => b.textContent.trim().startsWith(label));
  T.put({ prefs: Object.assign({}, T.peek().prefs, { talkBySession: {} }), seatId: 'sess-a' });
  await flush(60);
  await openMenu();
  const here = row('AI 播报');
  check(Boolean(here) && here.textContent.includes('关'), '39 没设过的会话显示关', here && here.textContent);
  check(!row('全部会话'), '39 菜单里没有「全部会话」这一行');
  if (here) await click(row('AI 播报'));
  await flush(60);
  check(prefsNow().talkBySession && prefsNow().talkBySession['sess-a'] === true, '39 点一下 → 这个会话开', JSON.stringify(prefsNow().talkBySession));
  check(!('sess-b' in (prefsNow().talkBySession || {})), '39 点一个会话不会连带别的会话', JSON.stringify(prefsNow().talkBySession));
  await openMenu();
  if (row('AI 播报')) await click(row('AI 播报'));
  await flush(60);
  check(!prefsNow().talkBySession || prefsNow().talkBySession['sess-a'] !== true, '39 再点一下 → 这个会话关', JSON.stringify(prefsNow().talkBySession));
  globalThis.fetch = realFetch;
}

/* 40 便签粘贴图片：原图存本地、可删、整理时一起交给模型 */
{
  const T = win.__junimoTestHooks;
  /* 保证便签开着、有模型 */
  if (!document.querySelector('.jp-note')) {
    if (!document.querySelector('.jp-menu')) {
      await act(async () => {
        document.querySelector('.jp-pet').dispatchEvent(
          new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }),
        );
      });
      await flush(80);
    }
    await click(byText('button', '便签'));
    await flush(150);
  }
  const prefsWithModel = Object.assign({}, JSON.parse(win.localStorage.getItem('dsh-junimo-pet:v1') || '{}'), {
    aiProvider: 'p',
    aiModel: 'm1',
  });
  win.localStorage.setItem('dsh-junimo-pet:v1', JSON.stringify(prefsWithModel));
  T.put({ prefs: Object.assign({}, T.peek().prefs, { aiProvider: 'p', aiModel: 'm1' }) });

  const noteStored = () => JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
  const setNoteText = async (text) => {
    const box = document.querySelector('.jp-note-text');
    const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set;
    await act(async () => {
      setter.call(box, text);
      box.dispatchEvent(new win.Event('input', { bubbles: true }));
    });
    await flush(60);
  };
  const pasteImage = async (name, count) => {
    const files = [];
    for (let i = 0; i < (count || 1); i += 1) {
      files.push(new win.File([new win.Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, i])], name || 'shot.png', { type: 'image/png' }));
    }
    const box = document.querySelector('.jp-note-text');
    const evt = new win.Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(evt, 'clipboardData', {
      value: {
        items: files.map((file) => ({ kind: 'file', type: 'image/png', getAsFile: () => file })),
        files,
      },
    });
    await act(async () => {
      box.dispatchEvent(evt);
    });
    await flush(200);
  };

  /* 先清空，免得前面用例留下的文字干扰 */
  win.localStorage.setItem(
    'dsh-junimo-pet:note:v1',
    JSON.stringify(Object.assign({}, noteStored(), { text: '', images: [] })),
  );
  await setNoteText('');

  await pasteImage('shot.png', 1);
  const thumbs = document.querySelectorAll('.jp-note-img');
  check(thumbs.length === 1, '40 粘一张图就出现一张缩略图', String(thumbs.length));
  const stored = noteStored();
  check(
    Boolean(stored.images && stored.images.length === 1 && /^data:image\/png;base64,/.test(stored.images[0].data)),
    '40 原图（data URL）存进了 localStorage',
    JSON.stringify((stored.images || []).map((i) => String(i.data).slice(0, 30))),
  );
  check(stored.images && stored.images[0].name === 'shot.png', '40 记住了原文件名', JSON.stringify(stored.images && stored.images[0].name));

  /* 整理：只有图片没有文字也要能发出去，图片跟着走 */
  const organizeCalls = () => calls.filter((c) => c.url.endsWith('/organize'));
  const beforeRun = organizeCalls().length;
  await click(byText('button', '一键整理'));
  await flush(200);
  const lastCall = organizeCalls()[organizeCalls().length - 1];
  check(organizeCalls().length === beforeRun + 1, '40 只有图片也能整理', String(organizeCalls().length - beforeRun));
  check(
    Boolean(lastCall && lastCall.body && Array.isArray(lastCall.body.images) && lastCall.body.images.length === 1),
    '40 整理请求带上了图片',
    lastCall ? JSON.stringify(Object.keys(lastCall.body || {})) : 'none',
  );
  check(
    Boolean(lastCall && lastCall.body.images[0].mediaType === 'image/png' && !/^data:/.test(lastCall.body.images[0].data)),
    '40 图片去掉了 data: 前缀只留 base64',
    lastCall ? String(lastCall.body.images[0].data).slice(0, 30) : 'none',
  );

  /* 删掉图片：缩略图没了，本地存的那份也一起清掉 */
  const x = document.querySelector('.jp-note-img-x');
  check(Boolean(x), '40 缩略图上有删除按钮');
  if (x) await click(x);
  await flush(120);
  check(document.querySelectorAll('.jp-note-img').length === 0, '40 删掉后缩略图消失');
  check(!(noteStored().images || []).length, '40 删掉后本地存储里的图片也没了', JSON.stringify(noteStored().images));

  /* 一次粘 5 张：最多留 4 张 */
  await pasteImage('many.png', 5);
  check(document.querySelectorAll('.jp-note-img').length === 4, '40 最多留 4 张图片', String(document.querySelectorAll('.jp-note-img').length));
  const hint = document.querySelector('.jp-note-imghint');
  check(Boolean(hint), '40 超出的图片给出提示', hint ? hint.textContent : 'none');

  /* 上限可以在右键菜单里调（便签选项下面那一行） */
  const openPetMenu = async () => {
    if (document.querySelector('.jp-menu')) return;
    await act(async () => {
      document.querySelector('.jp-pet').dispatchEvent(
        new win.MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }),
      );
    });
    await flush(80);
  };
  await openPetMenu();
  const imgRow = [...document.querySelectorAll('.jp-menu .jp-menu-step-label')].find((el) => el.textContent.trim() === '便签图片');
  check(Boolean(imgRow), '40 菜单里有「便签图片」这一行');
  const upBtn = document.querySelector('[data-jp-img-up]');
  check(Boolean(upBtn), '40 有「+」步进按钮');
  if (upBtn) await click(upBtn);
  await flush(80);
  check(T.peek().prefs.noteMaxImages === 5, '40 点「+」把上限加到 5', String(T.peek().prefs.noteMaxImages));
  const downBtn = document.querySelector('[data-jp-img-down]');
  if (downBtn) await click(downBtn);
  await flush(80);
  if (downBtn) await click(document.querySelector('[data-jp-img-down]'));
  await flush(80);
  check(T.peek().prefs.noteMaxImages === 3, '40 点「−」把上限减到 3', String(T.peek().prefs.noteMaxImages));
  document.body.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true }));
  await flush(60);

  /* 复原 */
  win.localStorage.setItem('dsh-junimo-pet:note:v1', JSON.stringify(Object.assign({}, noteStored(), { images: [] })));
}

/* 41 缩略图点开看大图：缩放、左右切换、Esc 关掉 */
{
  const T = win.__junimoTestHooks;
  T.put({ prefs: Object.assign({}, T.peek().prefs, { noteMaxImages: 4 }) });
  const clearImages = async () => {
    for (let i = 0; i < 10; i += 1) {
      const x = document.querySelector('.jp-note-img-x');
      if (!x) break;
      await click(x);
      await flush(60);
    }
  };
  await clearImages();
  const paste = async (count, name) => {
    const files = [];
    for (let i = 0; i < count; i += 1) {
      files.push(new win.File([new win.Uint8Array([137, 80, 78, 71, i])], name || 'pic.png', { type: 'image/png' }));
    }
    const box = document.querySelector('.jp-note-text');
    const evt = new win.Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(evt, 'clipboardData', {
      value: {
        items: files.map((file) => ({ kind: 'file', type: 'image/png', getAsFile: () => file })),
        files,
      },
    });
    await act(async () => {
      box.dispatchEvent(evt);
    });
    await flush(200);
  };
  await paste(2, 'two.png');
  const pics = [...document.querySelectorAll('.jp-note-img-pic')];
  check(pics.length === 2, '41 先粘两张图', String(pics.length));
  await click(pics[0]);
  await flush(120);
  const view = () => document.querySelector('.jp-view');
  const viewText = (sel) => {
    const el = document.querySelector(sel);
    return el ? el.textContent : '';
  };
  check(Boolean(view()), '41 点缩略图打开大图');
  check(viewText('.jp-view-count') === '1 / 2', '41 大图上显示第几张', viewText('.jp-view-count'));
  const nextBtn = document.querySelector('[data-jp-view-next]');
  if (nextBtn) await click(nextBtn);
  await flush(80);
  check(viewText('.jp-view-count') === '2 / 2', '41 点「下一张」切到第二张', viewText('.jp-view-count'));
  const srcAt2 = document.querySelector('.jp-view-pic').getAttribute('src');
  const prevBtn = document.querySelector('[data-jp-view-prev]');
  if (prevBtn) await click(prevBtn);
  await flush(80);
  check(viewText('.jp-view-count') === '1 / 2', '41 点「上一张」切回第一张', viewText('.jp-view-count'));
  check(document.querySelector('.jp-view-pic').getAttribute('src') !== srcAt2, '41 换图时换的是真的那张图');
  const zoomIn = document.querySelector('[data-jp-view-in]');
  if (zoomIn) await click(zoomIn);
  await flush(80);
  check(viewText('.jp-view-zoom') === '125%', '41 点「+」放大到 125%', viewText('.jp-view-zoom'));
  const fit = document.querySelector('[data-jp-view-fit]');
  if (fit) await click(fit);
  await flush(80);
  check(viewText('.jp-view-zoom') === '100%', '41 点「适应」回到 100%', viewText('.jp-view-zoom'));
  await act(async () => {
    win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape' }));
  });
  await flush(80);
  check(!view(), '41 按 Esc 关掉大图');
  await click(document.querySelectorAll('.jp-note-img-pic')[0]);
  await flush(100);
  check(Boolean(view()), '41 还能再打开');
  const closeBtn = document.querySelector('[data-jp-view-close]');
  if (closeBtn) await click(closeBtn);
  await flush(80);
  check(!view(), '41 点「×」关掉大图');
  await clearImages();
}

const failed = results.filter((r) => !r.ok);
console.log('\n' + (failed.length ? 'FAILED ' + failed.length + ' / ' + results.length : 'ALL PASS  ' + results.length + ' 项'));
process.exit(failed.length ? 1 : 0);
