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
const React = load('react');
const reactDomClient = load('react-dom/client');
const reactDomTestUtils = load('react-dom/test-utils');
if (!jsdomMod || !React || !reactDomClient || !reactDomTestUtils) {
  console.log('SKIP  需要 jsdom / react / react-dom 才能跑（npm i --no-save jsdom react@18 react-dom@18）');
  process.exit(0);
}
const { JSDOM } = jsdomMod;
const ReactDOMClient = reactDomClient;
const { act } = reactDomTestUtils;

const SRC = fs.readFileSync(path.join(HERE, '..', 'client.js'), 'utf8');

const dom = new JSDOM('<!doctype html><html><head></head><body><div id="app"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
const win = dom.window;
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

const calls = [];
globalThis.fetch = (url, init) => {
  calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null });
  return Promise.resolve({
    ok: true,
    json: () =>
      Promise.resolve({
        ok: true,
        todos: [
          { text: '下午四点开会', due: new Date(Date.now() + 90_000).toISOString() },
          { text: '检查数据有没有脱敏', due: null },
        ],
        notes: ['今天下雨了，睡得很好'],
      }),
  });
};

let loaderDef = null;
win.__ModuleLoader__ = { load: (def) => { loaderDef = def; } };
win.localStorage.setItem('dsh-junimo-pet:v1', JSON.stringify({ aiProvider: 'p', aiModel: 'm', size: 96 }));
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

const root = ReactDOMClient.createRoot(document.getElementById('app'));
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

/* 4. 输入内容（jsdom 不投递 input 事件给 React 的合成系统，这里直接调用
   组件挂上的 onChange —— 走的仍是应用自己的那条更新链路） */
if (textarea) {
  const propKey = Object.keys(textarea).find((k) => k.startsWith('__reactProps'));
  const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set;
  await act(async () => {
    setter.call(textarea, '下午四点开会\n检查数据有没有脱敏\n今天下雨了，睡得很好');
    textarea[propKey].onChange({ target: { value: '下午四点开会\n检查数据有没有脱敏\n今天下雨了，睡得很好' } });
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

const boxes = [...document.querySelectorAll('.jp-note-check')];
check(boxes.length === 2, '待办渲染成 2 个 checkbox', '实际 ' + boxes.length);
const meta = [...document.querySelectorAll('.jp-note-count')].map((n) => n.textContent.trim());
check(meta.length === 1 && /后$/.test(meta[0]), '有时间的待办显示倒计时', JSON.stringify(meta));
const due = [...document.querySelectorAll('.jp-note-due')].map((n) => n.textContent.trim());
check(due.length === 1 && /今天|月/.test(due[0]), '显示具体日期时间', JSON.stringify(due));
const lines = [...document.querySelectorAll('.jp-note-line')].map((n) => n.textContent.trim());
check(lines.length === 1 && lines[0].includes('睡得很好'), '记事渲染出来了', JSON.stringify(lines));

/* 5.5 倒计时每秒刷新 */
const tickBefore = document.querySelector('.jp-note-count')?.textContent;
await flush(1100);
const tickAfter = document.querySelector('.jp-note-count')?.textContent;
check(Boolean(tickBefore) && Boolean(tickAfter) && tickBefore !== tickAfter, '倒计时在走', tickBefore + ' → ' + tickAfter);

/* 6. 勾选 */
if (boxes[0]) {
  await act(async () => { boxes[0].dispatchEvent(new win.MouseEvent('click', { bubbles: true })); });
  await flush();
  const after = [...document.querySelectorAll('.jp-note-check')];
  check(after[0].checked === true, 'checkbox 可以勾选');
  check(Boolean(document.querySelector('.jp-note-done')), '勾选后有完成样式');
  const saved = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
  check(saved.todos && saved.todos[0] && saved.todos[0].done === true, '勾选状态已保存');
  check(!document.querySelector('.jp-note-count'), '完成的待办不再显示倒计时');
  const second = [...document.querySelectorAll('.jp-note-check')][1];
  await act(async () => { second.dispatchEvent(new win.MouseEvent('click', { bubbles: true })); });
  await flush();
  const saved2 = JSON.parse(win.localStorage.getItem('dsh-junimo-pet:note:v1') || '{}');
  check(saved2.todos.length === 2 && saved2.todos[1].done === true, '第二条也能勾选并保存');
}

/* 8. 关掉再开，内容还在 */
const closeBtn = document.querySelector('.jp-note-x');
if (closeBtn) await click(closeBtn);
check(!document.querySelector('.jp-note'), '可以关闭面板');
await rightClick(pet);
const again = byText('button', '便签');
if (again) await click(again);
const reopened = document.querySelector('.jp-note-text');
check(reopened && reopened.value.includes('下午四点开会'), '重新打开内容还在');

const failed = results.filter((r) => !r.ok);
console.log('\n' + (failed.length ? 'FAILED ' + failed.length + ' / ' + results.length : 'ALL PASS  ' + results.length + ' 项'));
process.exit(failed.length ? 1 : 0);
