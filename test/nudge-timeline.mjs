/* simulated timeline test: drives the real client.js through the nudge paths
   with a fake clock, so "90 秒" and "4 分钟" take milliseconds. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = fs.readFileSync(process.env.JUNIMO_CLIENT || path.join(HERE, '..', 'client.js'), 'utf8');

/* fully synchronous fake clock: no real waiting at all */
let nowMs = 1700000000000;
const RealDate = Date;
class FakeDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(nowMs);
    else super(...args);
  }
  static now() { return nowMs; }
}
const timers = [];
let timerId = 1;
const setTimeoutFake = (fn, ms) => { const id = timerId++; timers.push({ id, fn, at: nowMs + Math.max(0, Number(ms) || 0), interval: null }); return id; };
const setIntervalFake = (fn, ms) => { const id = timerId++; timers.push({ id, fn, at: nowMs + Math.max(1, Number(ms) || 1), interval: Math.max(1, Number(ms) || 1) }); return id; };
const clearFake = (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); };
const flushMicro = () => new Promise((r) => setImmediate(r));
async function advance(ms) {
  const target = nowMs + ms;
  let guard = 0;
  for (;;) {
    guard += 1;
    if (guard > 20000) throw new Error('timer runaway');
    timers.sort((a, b) => a.at - b.at);
    const next = timers[0];
    if (!next || next.at > target) break;
    nowMs = next.at;
    timers.shift();
    if (next.interval) timers.push(Object.assign({}, next, { at: nowMs + next.interval }));
    next.fn();
    await flushMicro();
    await flushMicro();
  }
  nowMs = target;
  await flushMicro();
  await flushMicro();
}

async function boot(prefs) {
  /* 每个场景都是一个新的应用实例：上一场的假定时器不该跑进这一场 */
  timers.length = 0;
  const notes = [];
  const plays = [];
  const styleNodes = [];
  class Param { constructor(r) { this.r = r; this.value = 0; } setValueAtTime(v) { this.value = v; if (this.r) this.r.start = v; } exponentialRampToValueAtTime(v) { this.value = v; if (this.r) (this.r.ramps = this.r.ramps || []).push(v); } }
  class AC {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createGain() { return { gain: new Param(null), connect() {}, disconnect() {} }; }
    createBufferSource() { const n = { buffer: null, playbackRate: { value: 1 }, connect() {}, disconnect() {}, start() { plays.push({ clip: n.buffer, rate: n.playbackRate.value }); } }; return n; }
    decodeAudioData(ab, ok) { ok({ uri: 'wav:' + ab.byteLength }); }
    createOscillator() { const r = {}; notes.push(r); return { type: '', frequency: new Param(r), connect() {}, start() {}, stop() {}, disconnect() {} }; }
  }
  const doc = {
    head: { appendChild: (n) => styleNodes.push(n) },
    body: { appendChild() {} },
    createElement: () => ({ id: '', textContent: '', remove() {} }),
    getElementById: () => null,
    addEventListener() {}, removeEventListener() {},
  };
  const storage = new Map();
  if (prefs) storage.set('dsh-junimo-pet:v1', JSON.stringify(prefs));
  let def = null;
  const sandbox = {
    console, setTimeout: setTimeoutFake, clearTimeout: clearFake, setInterval: setIntervalFake, clearInterval: clearFake, AbortController: class { constructor() { this.signal = {}; } abort() {} },
    Math, JSON, Date: FakeDate, Map, Set, Number, String, Object, Array, Boolean, Promise, isFinite, parseInt, parseFloat, Error, Symbol,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  /* 测试页面标记：client.js 只在这个标记下挂 window.__junimoTestHooks */
  sandbox.__JUNIMO_TEST__ = true;
  sandbox.document = doc;
  sandbox.localStorage = { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) };
  sandbox.AudioContext = AC;
  sandbox.atob = atob;
  sandbox.Uint8Array = Uint8Array;
  sandbox.ArrayBuffer = ArrayBuffer;
  const fetchCalls = [];
  /* computed at the moment the client reads it, like a real response body */
  const activityAnswer = () => {
    const out = {};
    for (const id of runningNow) {
      const since = lastActivitySeen[id];
      out[id] = since ? Math.max(0, nowMs - since) : 0;
    }
    return { ok: true, json: () => Promise.resolve({ ok: true, sessions: out }) };
  };
  sandbox.fetch = (uri, init) => {
    const url = String(uri);
    fetchCalls.push(url);
    if (url.indexOf('/activity') >= 0) {
      const answer = activityAnswer();
      lastActivityAnswer = answer;
      return Promise.resolve(answer);
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: false, reason: 'none' }) });
  };
  sandbox.AbortController = class { constructor() { this.signal = {}; } abort() {} };
  sandbox.__ModuleLoader__ = { load: (d) => { def = d; } };
  sandbox.innerWidth = 1400;
  sandbox.innerHeight = 900;
  const gestureHandlers = [];
  sandbox.addEventListener = (type, fn) => {
    if (type === 'pointerdown' || type === 'keydown') gestureHandlers.push(fn);
  };
  sandbox.removeEventListener = () => {};
  sandbox.fireGesture = () => gestureHandlers.forEach((fn) => fn({ type: 'pointerdown' }));
  sandbox.__dbg = (...a) => { if (process.env.DBG) console.log('DBG', ...a); };
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: 'client.js' });
  const seenDialogProps = [];
  const pendingEffects = [];
  let liveStore = null;
  const reactStub = {
    createElement: (type, props, ...kids) => {
      if (type && type.name === 'Dialog') seenDialogProps.push(props);
      return { type, props: Object.assign({}, props, kids.length ? { children: kids.length === 1 ? kids[0] : kids } : {}), kids };
    },
    useState: (v) => [v, () => {}],
    useEffect: (fn) => { try { const r = fn(); if (typeof r === 'function') pendingEffects.push(r); } catch (e) { /* hook stubs */ } },
    useLayoutEffect: (fn) => { try { const r = fn(); if (typeof r === 'function') pendingEffects.push(r); } catch (e) { /* hook stubs */ } },
    useRef: (v) => ({ current: v }),
    useMemo: (fn) => fn(),
    useRef: (v) => ({ current: v }),
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
  };
  const plugin = def.factory((name) => { if (name === 'react') return reactStub; throw new Error('require ' + name); });
  const makeStore = (init) => { let s = init; const subs = new Set(); const store = { getSnapshot: () => s, subscribe: (f) => { if (typeof f === 'function') liveStore = store; subs.add(f); return () => subs.delete(f); }, set(n) { s = n; subs.forEach((f) => f(n)); } }; return store; };
  const status = makeStore(new Map());
  const pending = makeStore(new Map());
  const list = makeStore({ ids: [], byId: {} });
  let lastActivitySeen = {};
  let lastActivityAnswer = null;
  const runningNow = [];
  const registered = [];
  const ctx = {
    effect: (fn) => fn(),
    slots: { inject: (n, cb) => cb(), register: (spec, C) => { registered.push({ spec, Component: C }); return () => {}; } },
    sessions: {
      status,
      list,
      /* the client reads this to tell "long" from "stuck" */

    },
    locale: { getSnapshot: () => ({ active: 'zh' }) },
    inject: (s, cb) => cb({ uiSession: { sessionStatus: status, pendingInteractions: pending } }),
    get: (name) => (name === 'tools' ? { register: () => () => {} } : undefined),
    reflect: { get: () => undefined }, on: () => {},
  };
  plugin.apply(ctx);
  await ctx.slots.inject ? null : null;
  /* let the embedded WAV decode, then freeze time again */
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  const walk = (n, out = [], top = true) => {
    /* 每次「渲染」先把上一轮 effect 的清理跑掉，不然假时钟里的定时器会越堆越多 */
    if (top && pendingEffects.length) {
      for (const off of pendingEffects.splice(0)) {
        try { off(); } catch (e) { /* ignore */ }
      }
    }
    if (!n) return out;
    if (Array.isArray(n)) { n.forEach((x) => walk(x, out, false)); return out; }
    if (typeof n !== 'object') return out;
    if (typeof n.type === 'function') { walk(n.type(n.props), out, false); return out; }
    out.push(n); if (n.kids) walk(n.kids, out, false); return out;
  };
  const emote = () => {
    const nodes = walk(registered[0].Component());
    const svg = nodes.find((n) => n.props && n.props.className === 'jp-bubble-svg');
    if (!svg) return null;
    /* 气泡现在按颜色合成 path 画 */
    const paths = nodes.filter((n) => n.type === 'path' && n.props && n.props.fill && String(n.props.d || '').indexOf('h1.04') >= 0);
    return paths.length ? paths.map((r) => r.props.fill).join(',') : null;
  };
  const snapState = () => (sandbox.__junimoTestHooks ? sandbox.__junimoTestHooks.peek() : (liveStore ? liveStore.getSnapshot() : null));
  const card = () => {
    /* 卡片可能是函数组件（副卡片 ExtraCard），要展开成宿主节点再找 */
    const flat = [];
    const visit = (n) => {
      if (!n) return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      if (typeof n !== 'object') return;
      if (typeof n.type === 'function') { visit(n.type(n.props)); return; }
      flat.push(n);
      if (n.kids) visit(n.kids);
      if (n.props && n.props.children) visit(n.props.children);
    };
    visit(registered[0].Component());
    const nodes = flat;
    const box = nodes.find((n) => n.props && n.props.className && String(n.props.className).indexOf('jp-dlg') === 0);
    if (!box) return null;
    const inner = (n, out = []) => {
      if (!n) return out;
      if (Array.isArray(n)) { n.forEach((x) => inner(x, out)); return out; }
      if (typeof n !== 'object') { if (typeof n === 'string' || typeof n === 'number') out.push(String(n)); return out; }
      if (typeof n.type === 'function') { inner(n.type(n.props), out); return out; }
      if (n.kids) inner(n.kids, out);
      return out;
    };
    const texts = inner(box.kids).filter((t) => t.trim() && t !== '×');
    /* the card renders an optional session title, then the line, then points */
    const hasTitle = texts.length > 1 && /^\S/.test(texts[0]) && texts[0].length <= 40 && box.kids && JSON.stringify(box.kids).includes('jp-dlg-title');
    return {
      cls: String(box.props.className),
      hidden: String(box.props.className).includes('jp-dlg-hidden'),
      title: hasTitle ? texts[0] : '',
      line: hasTitle ? (texts[1] || '') : (texts[0] || ''),
      points: texts.slice(hasTitle ? 2 : 1),
      all: texts,
    };
  };
  const slotState = () => walk(registered[0].Component());
  const cardPoints = () => {
    const nodes = walk(registered[0].Component());
    const box = nodes.find((n) => n.props && n.props.className && String(n.props.className).indexOf('jp-dlg') === 0);
    if (!box) return [];
    const list = box.kids;
    const ulOf = (n, depth = 0) => {
      if (!n || depth > 4) return null;
      if (Array.isArray(n)) { for (const x of n) { const r = ulOf(x, depth + 1); if (r) return r; } return null; }
      if (typeof n !== 'object') return null;
      if (n.type === 'ul') return n;
      if (n.kids || n.props) return ulOf(n.kids || n.props.children, depth + 1);
      return null;
    };
    const ul = ulOf(list);
    if (!ul) return [];
    const items = Array.isArray(ul.kids) ? ul.kids : [ul.kids];
    return items.map((li) => (li && li.props && li.props.children) || '').flat(3).filter((t) => typeof t === 'string');
  };
  const cardProps = () => {
    const nodes = walk(registered[0].Component());
    const box = nodes.find((n) => n.props && n.props.className && String(n.props.className).indexOf('jp-dlg') === 0);
    if (!box) return { points: [] };
    /* the Dialog renders the points only when expanded, so the element we get
       back is the <div>; recover the list from the pre-expanded props by
       walking the pet's raw element tree instead */
    return { points: (seenDialogProps.length ? seenDialogProps[seenDialogProps.length - 1].points : []) || [] };
  };
  /* React.useEffect(() => store.subscribe(setState), []) hands us the live store */
  /* 摘要卡片现在由「会话 + 摘要记忆」派生，所以种一张卡 = 往 s1 的记忆里放一条摘要 */
  const seedCard = (recap) => {
    const hooks = sandbox.__junimoTestHooks;
    if (!hooks || typeof hooks.putRecap !== 'function') return false;
    const now = Date.now();
    hooks.put({ seatId: 's1' });
    hooks.putRecap('s1', { at: recap.at || now, title: '祝尼魔插件', line: recap.line, points: recap.points || [] });
    hooks.put({ pinnedUntil: now + 12000, dismissedAt: now, closedAt: 0 });
    return true;
  };
  const summaryCalls = () => fetchCalls.filter((u) => String(u).indexOf('/summary') >= 0).length;
  const activity = (id) => { lastActivitySeen[id || 's1'] = nowMs; };
  const setRunning = (map) => {
    runningNow.length = 0;
    map.forEach((row, id) => { if (row && row.running) runningNow.push(String(id)); });
    status.set(map);
  };
  const activityAnswerNow = () => JSON.stringify(lastActivityAnswer && lastActivityAnswer.json ? null : null);
  const lastProbe = () => lastActivityAnswer;
  const showAlert = (line, kind) => { if (sandbox.__junimoTestHooks) sandbox.__junimoTestHooks.showAlert(line, kind); };
  const clearAlert = () => { if (sandbox.__junimoTestHooks) sandbox.__junimoTestHooks.clearAlert(); };
  const jumpTo = (t) => { nowMs = t; };
  const snapshot = () => (liveStore ? liveStore.getSnapshot() : null);
  const seen = () => lastActivitySeen;
  const pin = () => { if (!liveStore) return; const now = Date.now(); liveStore.set(Object.assign({}, liveStore.getSnapshot(), { pinnedUntil: now + 12000, dismissedAt: now - 1, closedAt: 0 })); };
  const tree = () => registered[0].Component();
  const forceRender = () => { if (liveStore) { const snap = liveStore.getSnapshot(); liveStore.set(Object.assign({}, snap)); } };
  return { status, pending, list, setRunning, jumpTo, forceRender, snapState, pin, showAlert, clearAlert, tree, seen, plays: plays, notes: notes, emote, timers, gesture: () => sandbox.fireGesture(), card, cardPoints, cardProps, seedCard, summaryCalls, activity };
}

/* the client plays the embedded meep at a fixed playbackRate per phrase:
   1 = approval, 1.09 = hello, 1.12/1.26 = done, 1.02 = the new call */
const PHRASE_LABEL = (rate) => {
  if (typeof rate !== 'number') return 'other';
  if (Math.abs(rate - 1.02) < 0.001) return 'call';
  if (Math.abs(rate - 1) < 0.001) return 'approval';
  if (Math.abs(rate - 1.09) < 0.02) return 'hello';
  return 'other';
};

/* collapse the flat list of notes into phrases: a call is 4 notes, the rest 1-3 */
const phrasesOf = (app) => {
  const labels = app.plays.map((p) => PHRASE_LABEL(p.rate)).filter((l) => l !== 'other');
  const out = [];
  for (const label of labels) {
    const last = out[out.length - 1];
    if (last && last.kind === label) last.notes += 1;
    else out.push({ kind: label, notes: 1 });
  }
  return out;
};
const callsOf = (app) => phrasesOf(app).filter((p) => p.kind === 'call');

let failures = 0;

const check = (name, cond, detail) => { console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!cond) failures += 1; };

/* ---- scenario 1: an approval sits unanswered ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.status.set(new Map([['s1', { running: true, completionUnread: false }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '祝尼魔插件' } } });
  app.gesture();
  await advance(1500);
  await flushMicro();
  app.plays.length = 0;
  /* the approval appears */
  app.pending.set(new Map([['s1', { kind: 'tool', key: 'approval:1', sessionId: 's1' }]]));
  await advance(1000);
  check('审批刚出现的那一秒先不出声（可能马上就被答掉了）', phrasesOf(app).length === 0, JSON.stringify(phrasesOf(app)));
  await advance(1500);
  const first = phrasesOf(app);
  check('两秒后还在等，才啾两声（approval）', first.length === 1 && first[0].kind === 'approval' && first[0].notes === 2, JSON.stringify(first));
  app.plays.length = 0;
  await advance(60000);
  check('60 秒时还没有催', callsOf(app).length === 0, 'calls=' + callsOf(app).length);
  app.plays.length = 0;
  await advance(48000);
  const want = nowMs + 95000;
  while (nowMs < want) { await advance(15000); if (callsOf(app).length) break; }
  const c90 = callsOf(app);
  check('90 秒后催一次「啾啾、啾啾」', c90.length === 1 && c90[0].notes === 4, JSON.stringify(c90));
  check('催的时候冒的是 "!" 气泡', app.emote() !== null);
  const cardA = app.card();
  check('催的同时冒出对话框提醒', cardA !== null && !cardA.hidden && cardA.line.includes('审批'), cardA && JSON.stringify(cardA));
  const pointsA = app.cardPoints();
  /* the points list is collapsed until the card is clicked, so read the props the
     Dialog component actually receives */
  check('会话名单独一行', app.card().title === '祝尼魔插件', app.card().title);
  check('提醒文字是固定的一句话', app.card().line === '审批还在等处理', app.card().line);
  check('会话名没有走 AI（没有 /summary 请求）', app.summaryCalls() === 0, 'calls=' + app.summaryCalls());
  /* the process moves on: a reply lands */
  app.status.set(new Map([['s1', { running: false, completionUnread: true }]]));
  await advance(1500);
  /* 审批卡收起，换成「对话回复结束了!」提醒卡（m18814 ⑤） */
  const cardB = app.card();
  check(
    '审批撤掉后显示「对话回复结束了!」提醒卡',
    Boolean(cardB) && String(cardB.line).includes('对话回复结束了!'),
    cardB ? JSON.stringify(cardB) : 'no card',
  );
  check('回复完成卡片带会话名', Boolean(cardB) && String(cardB.title).includes('祝尼魔插件'), cardB && cardB.title);
  /* 回复完成本身会啾一声（done），先让它落地再清空计数 */
  await advance(200);
  app.plays.length = 0;
  await advance(60000);
  check('90 秒内不重复催', callsOf(app).length === 0, 'calls=' + callsOf(app).length);
  await advance(40000);
  check('再过 90 秒再催一次', callsOf(app).length === 1);
}

/* ---- scenario 1b: an approval answered within a second stays silent ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.status.set(new Map([['s1', { running: true, completionUnread: false }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '祝尼魔插件' } } });
  app.gesture();
  await advance(1500);
  await flushMicro();
  app.plays.length = 0;
  app.pending.set(new Map([['s1', { kind: 'tool', key: 'approval:auto', sessionId: 's1' }]]));
  await advance(400);
  app.pending.set(new Map());
  await advance(4000);
  check('自己就被答掉的审批不叫（不吵）', phrasesOf(app).length === 0, JSON.stringify(phrasesOf(app)));
}

/* ---- scenario 2: a session that keeps running with no state change ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.setRunning(new Map([['s1', { running: true, completionUnread: false }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '祝尼魔插件' } } });
  app.activity('s1');
  app.gesture();
  await advance(1500);
  app.plays.length = 0;
  await advance(180000);
  check('跑了 3 分钟还不催', callsOf(app).length === 0, 'calls=' + callsOf(app).length);
  app.plays.length = 0;
  let sawQuestion = false;
  const want4 = nowMs + 260000;
  while (nowMs < want4) {
    const before = app.plays.length;
    await advance(15000);
    if (app.plays.length > before) {
      sawQuestion = app.emote() !== null;
      break;
    }
  }
  const c4 = callsOf(app);
  check('4 分钟后催一次「啾啾、啾啾」', c4.length === 1 && c4[0].notes === 4, JSON.stringify(c4));
  check('催的时候冒的是 "?" 气泡', sawQuestion);
  const cardC = app.card();
  check('卡住提醒也有对话框', cardC !== null && !cardC.hidden && cardC.line === '会话好像卡住了', cardC && cardC.line);
  check('卡住提醒的会话名也单独一行', cardC !== null && cardC.title === '祝尼魔插件', cardC && cardC.title);
}

/* ---- scenario 3: any state change resets the 4-minute clock ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.status.set(new Map([['s1', { running: true }]]));
  app.gesture();
  await advance(1500);
  app.plays.length = 0;
  await advance(170000);
  app.setRunning(new Map([['s1', { running: true }], ['s2', { running: true }]]));
  app.activity('s2');
  await advance(170000);
  check('有状态变化时 4 分钟被重置', callsOf(app).length === 0, 'calls=' + callsOf(app).length);
  await advance(80000);
  check('重置后重新计满 4 分钟才催', callsOf(app).length === 1);
}

/* ---- scenario 6: a long turn that keeps producing output is not stuck ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.setRunning(new Map([['s1', { running: true }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '祝尼魔插件' } } });
  app.activity('s1');
  app.gesture();
  await advance(1500);
  app.plays.length = 0;
  /* the turn keeps writing to its transcript the whole time */
  for (let i = 0; i < 40; i += 1) {
    app.activity();
    await advance(15000);
  }
  check('turn 一直有输出就不算卡住', callsOf(app).length === 0, 'calls=' + callsOf(app).length);
  /* now it truly goes quiet */
  let want = nowMs + 270000;
  while (nowMs < want) { await advance(15000); if (callsOf(app).length) break; }
  const c = callsOf(app);
  check('真的安静 4 分钟后才提示卡住', c.length === 1 && c[0].notes === 4, JSON.stringify(c));
}

/* ---- scenario 7: a reminder hands the recap back when progress arrives ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.setRunning(new Map([['s1', { running: true }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '祝尼魔插件' } } });
  app.activity('s1');
  app.gesture();
  await advance(1500);
  const recapped = { line: '刚才把图标换成了游戏原图', points: ['换了 icon.svg'], at: Date.now() };
  const seeded = app.seedCard(recapped);
  check('seedCard 可用（测试自身的前提）', seeded === true, String(seeded));
  /* the watchdog speaks: it must adopt the recap, not wipe it */
  app.showAlert('祝尼魔插件', '会话好像卡住了', 'stall');
  const shown = app.snapState().dialog;
  check('提醒替换了屏幕上的卡片', Boolean(shown) && shown.line.indexOf('卡住了') > 0, JSON.stringify(shown && shown.line));
  const keptBag = app.snapState().recaps && app.snapState().recaps.s1 ? app.snapState().recaps.s1 : null;
  const kept = keptBag && keptBag.list ? keptBag.list[0] : null;
  check('提醒不动摘要记忆', Boolean(kept) && kept.line === recapped.line, JSON.stringify(kept && kept.line));
  /* the transcript moves again */
  app.clearAlert();
  const after = app.snapState().dialog;
  check('提醒撤掉后 dialog 清空（摘要由会话记忆重新派生）', after === null, JSON.stringify(after));
  const back = app.snapState().recaps.s1.list[0];
  check('卡片回到上一轮的总结摘要', Boolean(back) && back.line === recapped.line, JSON.stringify(back && back.line));
}

/* ---- scenario 8: no second indicator next to the emote bubble ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.setRunning(new Map([['s1', { running: true }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '祝尼魔插件' } } });
  app.gesture();
  await advance(1500);
  app.pending.set(new Map([['s1', { kind: 'tool', key: 'approval:9', sessionId: 's1' }]]));
  await advance(1000);
  const html = JSON.stringify(app.tree());
  check('审批时没有黄色角标', html.indexOf('jp-badge') < 0);
  check('审批时只有 "!" 气泡', (app.snapState().emote && app.snapState().emote.id) === 'alert', JSON.stringify(app.snapState().emote));
  /* a reply landing while the approval is still waiting must not replace it */
  app.pending.set(new Map([['s1', { kind: 'tool', key: 'approval:9', sessionId: 's1' }]]));
  app.setRunning(new Map([['s1', { running: false, completionUnread: true, pendingInteraction: { key: 'approval:9' } }]]));
  await advance(1000);
  check('审批还在时回复完成也不换成笑脸', (app.snapState().emote && app.snapState().emote.id) === 'alert', JSON.stringify(app.snapState().emote));
}

/* ---- 场景 9：关了 AI 播报就不发请求，哪怕模型还留着 ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false, aiProvider: 'qqq-wb', aiModel: 'cn:hy4flash-free' });
  app.setRunning(new Map([['s1', { running: true }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '祝尼魔插件' } } });
  app.gesture();
  await advance(1500);
  app.setRunning(new Map([['s1', { running: false, completionUnread: true }]]));
  await advance(3000);
  check('关掉播报后即使选了模型也不请求摘要', app.summaryCalls() === 0, 'calls=' + app.summaryCalls());
}

/* ---- 场景 10：开了播报且选了模型才会请求 ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talkBySession: { s1: true }, aiProvider: 'qqq-wb', aiModel: 'cn:hy4flash-free' });
  app.setRunning(new Map([['s1', { running: true }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '祝尼魔插件' } } });
  app.gesture();
  await advance(1500);
  app.setRunning(new Map([['s1', { running: false, completionUnread: true }]]));
  await advance(3000);
  check('开着播报才会请求摘要', app.summaryCalls() > 0, 'calls=' + app.summaryCalls());
}

/* ---- scenario 11: 早就聊完的会话不该因为上一轮的静默被报「卡住」 ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.setRunning(new Map([['s1', { running: true }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '拿快过期 token 做点有趣的事' } } });
  app.activity('s1');
  app.gesture();
  await advance(1500);
  /* s1 一直没动静，4 分钟后确实该报一次 */
  let want = nowMs + 270000;
  while (nowMs < want) { await advance(15000); if (callsOf(app).length) break; }
  check('11 前提：s1 安静 4 分钟后报了卡住', callsOf(app).length === 1, 'calls=' + callsOf(app).length);

  /* s1 结束（回复完成），换成 s2 在跑、s2 有输出 */
  app.plays.length = 0;
  app.setRunning(new Map([['s1', { running: false }], ['s2', { running: true }]]));
  app.list.set({ ids: ['s1', 's2'], byId: { s1: { title: '拿快过期 token 做点有趣的事' }, s2: { title: '当前会话' } } });
  app.activity('s2');
  await advance(1500);
  /* 再跑 5 分钟，s2 一直在写；这段时间 s1 的旧静默时长不能变成新的卡住提醒 */
  for (let i = 0; i < 20; i += 1) {
    app.activity('s2');
    await advance(15000);
  }
  const stale = callsOf(app).filter((p) => p.notes === 4);
  check('11 已经结束的会话不再报卡住', stale.length === 0, 'calls=' + stale.length);
  const cardNow = app.card();
  check('11 卡片也不是那个旧会话的卡住提醒', !cardNow || String(cardNow.title || '').indexOf('拿快过期') < 0, JSON.stringify(cardNow && cardNow.title));
}

/* ---- scenario 12: 在跑的会话静默后，别的会话动起来也不该把它冲掉成误报 ---- */
{
  const app = await boot({ muted: false, size: 96, x: null, y: null, mood: false, talk: false });
  app.setRunning(new Map([['s1', { running: true }]]));
  app.list.set({ ids: ['s1'], byId: { s1: { title: '一直跑着的会话' } } });
  app.activity('s1');
  app.gesture();
  await advance(1500);
  /* s1 安静，s2 这时候才开跑并且一直有输出 */
  app.setRunning(new Map([['s1', { running: true }], ['s2', { running: true }]]));
  app.list.set({ ids: ['s1', 's2'], byId: { s1: { title: '一直跑着的会话' }, s2: { title: '新会话' } } });
  app.activity('s2');
  let want = nowMs + 300000;
  while (nowMs < want) { app.activity('s2'); await advance(15000); }
  const c = callsOf(app);
  check('12 s1 一直没动静，仍然会报一次卡住', c.length === 1, 'calls=' + c.length);
  const cardNow = app.card();
  check('12 报的是 s1 而不是在动的 s2', Boolean(cardNow) && String(cardNow.title || '') === '一直跑着的会话', JSON.stringify(cardNow && cardNow.title));
}

console.log(failures ? 'FAILED ' + failures : 'OK  模拟测试全部通过');
process.exit(failures ? 1 : 0);
