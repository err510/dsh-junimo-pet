/* 会话状态监视（宿主侧）测试：不需要 DSH，也不联网。
   0.3 起浏览器拿不到会话状态，插件改成「宿主听事件 + 浏览器轮询 /status」，
   这个文件盯的就是那层转发：谁在跑、谁在等我审批、标题对不对。 */
import assert from 'node:assert';
import { EventEmitter } from 'node:events';

const { createJunimoHost } = await import('../host.js');

const results = [];
const check = (ok, label, detail) => {
  results.push({ ok, label });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (ok || !detail ? '' : '  ← ' + detail));
};

const make = (agents, boundaryOf) => {
  const handlers = new Map();
  const ctx = {
    effect: (fn) => fn(),
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(fn);
      return () => {};
    },
    get(name) {
      if (name === 'agents') {
        return { list: () => agents || [], turnBoundaryOf: (session) => (boundaryOf ? boundaryOf(session) : { openTurnStartSeq: null }) };
      }
      return undefined;
    },
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  const emit = (name, ...args) => {
    for (const fn of handlers.get(name) || []) fn(...args);
  };
  return { host, emit, handlers };
};

const getStatus = async (host) => {
  const req = new EventEmitter();
  req.method = 'GET';
  req.url = '/api/junimo-pet/status';
  req.destroy = () => {};
  const out = { body: '' };
  const res = { setHeader() {}, end(text) { out.body = text; return Promise.resolve(); } };
  await host.route.handler(req, res);
  return JSON.parse(out.body || '{}');
};

const rowOf = (payload, id) => (payload.sessions || []).find((row) => row.id === id) || null;

const postActivity = async (host, ids) => {
  const req = new EventEmitter();
  req.method = 'POST';
  req.url = '/api/junimo-pet/activity';
  req.destroy = () => {};
  const out = { body: '' };
  const res = { setHeader() {}, end(text) { out.body = text; return Promise.resolve(); } };
  const pending = host.route.handler(req, res);
  process.nextTick(() => {
    req.emit('data', Buffer.from(JSON.stringify({ sessions: ids })));
    req.emit('end');
  });
  await pending;
  return JSON.parse(out.body || '{}').sessions || {};
};

/* 1. 空着启动：没有会话，也不报错 */
{
  const { host } = make();
  const got = await getStatus(host);
  check(got.ok === true && Array.isArray(got.sessions) && got.sessions.length === 0, '没会话时 GET /status 返回空表', JSON.stringify(got));
}

/* 2. 正在跑的会话 + 标题 */
{
  const { host, emit } = make();
  emit('api-session/added', { id: 'session-a', title: '迁移子域名' });
  emit('api-session/status', 'session-a', true);
  const row = rowOf(await getStatus(host), 'session-a');
  check(!!row && row.running === true, 'api-session/status 把会话标成在跑', JSON.stringify(row));
  check(!!row && row.title === '迁移子域名', 'api-session/added 带上标题', JSON.stringify(row));

  emit('agent/status', { agent: { id: 'session-a', session: { header: { title: '迁移子域名（改过）' } } }, status: 'idle' });
  const after = rowOf(await getStatus(host), 'session-a');
  check(!!after && after.running === false, 'agent/status idle 后不再是 running', JSON.stringify(after));
  check(!!after && after.title === '迁移子域名（改过）', 'agent 上的标题优先更新', JSON.stringify(after));
}

/* 3. 插件启动时已经在跑的会话：只有「还有一轮没结束」的才算在跑，idle 才算「回复完了」 */
{
  const live = { id: 'session-live', session: { header: { title: '在跑的' } } };
  const { host, emit } = make([live], (session) => ({ openTurnStartSeq: session === live.session ? 7 : null }));
  const row = rowOf(await getStatus(host), 'session-live');
  check(!!row && row.running === true, '启动时还有一轮没结束的 agent 视为在跑', JSON.stringify(row));
  emit('agent/status', { agent: { id: 'session-live' }, status: 'idle' });
  const after = rowOf(await getStatus(host), 'session-live');
  check(!!after && after.running === false, '随后 idle 正确翻转', JSON.stringify(after));
}

/* 4. 审批与提问的 pending 生命周期 */
{
  const handlers = new Map();
  const ctx = {
    effect: (fn) => fn(),
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(fn);
      return () => {};
    },
    get: () => undefined,
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  const fire = (name, ...args) => {
    const list = handlers.get(name) || [];
    return list.map((fn) => fn(...args));
  };

  const approval = handlers.get('approval/request') || [];
  check(approval.length === 1, '注册了 approval/request 监听', String(approval.length));
  const questions = handlers.get('user-questions/request') || [];
  check(questions.length === 1, '注册了 user-questions/request 监听', String(questions.length));

  /* 审批：next() 还没结算时，pending 在 */
  let settle;
  const gate = new Promise((resolve) => {
    settle = resolve;
  });
  const outcome = approval[0](
    { agent: { id: 'session-c' }, toolName: 'bash', callId: 'call-1', reason: '要写文件' },
    () => gate.then(() => 'allowed-once'),
  );
  const during = rowOf(await getStatus(host), 'session-c');
  check(!!during && during.pending && during.pending.key === 'call-1', '等审批时 pending 有 key', JSON.stringify(during));
  check(!!during && during.pending.toolName === 'bash', 'pending 带工具名', JSON.stringify(during));
  settle();
  const decided = await outcome;
  check(decided === 'allowed-once', 'next() 的结果原样返回', String(decided));
  const after = rowOf(await getStatus(host), 'session-c');
  check(!!after && after.pending === null, '处理完 pending 清空', JSON.stringify(after));

  /* 提问：key 用 callId，reason 用第一问 */
  let settleAsk;
  const askGate = new Promise((resolve) => {
    settleAsk = resolve;
  });
  const asked = questions[0](
    { agent: { id: 'session-d' }, questions: [{ id: 'q1', question: '用哪个分支？' }], wait: { callId: 'ask-9' } },
    () => askGate.then(() => ({ answers: [] })),
  );
  const askRow = rowOf(await getStatus(host), 'session-d');
  check(!!askRow && askRow.pending && askRow.pending.key === 'ask-9', '提问的 pending key 用 callId', JSON.stringify(askRow));
  check(!!askRow && askRow.pending.reason === '用哪个分支？', '提问的 pending 带问题文本', JSON.stringify(askRow));
  settleAsk();
  await asked;
  const askAfter = rowOf(await getStatus(host), 'session-d');
  check(!!askAfter && askAfter.pending === null, '回答后 pending 清空', JSON.stringify(askAfter));

  /* next() 抛错也要清 pending，别把宠物永远卡在「等你」 */
  const boom = handlers.get('approval/request')[0];
  const failed = boom({ agent: { id: 'session-e' }, toolName: 'edit', callId: 'call-2' }, () => Promise.reject(new Error('nope')));
  await failed.catch(() => {});
  const boomRow = rowOf(await getStatus(host), 'session-e');
  check(!!boomRow && boomRow.pending === null, 'next() 失败也清 pending', JSON.stringify(boomRow));
}

/* 6. 会话被移除 */
{
  const { host, emit } = make();
  emit('api-session/added', { id: 'session-f', title: '临时' });
  check(!!rowOf(await getStatus(host), 'session-f'), '加入后能看到');
  emit('api-session/removed', 'session-f');
  check(!rowOf(await getStatus(host), 'session-f'), '移除后不再返回');
}

/* 7. 旧版 DSH（0.2.x）：agents 服务不在，也要能起来，只是表空着 */
{
  const handlers = new Map();
  const ctx = {
    effect: (fn) => fn(),
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(fn);
      return () => {};
    },
    get() {
      return undefined;
    },
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  const got = await getStatus(host);
  check(got.ok === true && got.sessions.length === 0, '没有 agents 服务时照样能起来', JSON.stringify(got));
}

/* 8. 旧版 DSH：审批事件不是 waterfall（不给 next），只记「在等我」，不许抛错打断审批 */
{
  const { host, emit } = make();
  emit('api-session/added', { id: 'session-g', title: '旧版会话' });
  let threw = null;
  try {
    emit('approval/request', { agent: { id: 'session-g' }, toolName: 'Bash', reason: '要跑命令' });
  } catch (error) {
    threw = error;
  }
  check(!threw, '审批事件没有 next 也不抛错', threw && threw.message);
  const row = rowOf(await getStatus(host), 'session-g');
  check(Boolean(row && row.pending && row.pending.toolName === 'Bash'), '没有 next 也记下了在等我审批', JSON.stringify(row));
}

/* 9. 旧版 DSH：提问事件同理 */
{
  const { host, emit } = make();
  emit('api-session/added', { id: 'session-h', title: '旧版会话' });
  let threw = null;
  try {
    emit('user-questions/request', { agent: { id: 'session-h' }, questions: [{ id: 'q1', question: '选哪个？' }] });
  } catch (error) {
    threw = error;
  }
  check(!threw, '提问事件没有 next 也不抛错', threw && threw.message);
  const row = rowOf(await getStatus(host), 'session-h');
  check(Boolean(row && row.pending && row.pending.reason === '选哪个？'), '没有 next 也记下了在等我回答', JSON.stringify(row));
}

/* 10. 卡住检测：主会话在等子代理时，自己一直没有新消息，不能算卡住；
       但要顺着子代理树往下看，叶子子代理真的静默了才报卡住 */
{
  const handlers = new Map();
  const old = Date.now() - 5 * 60 * 1000;
  const fresh = () => Date.now() - 10 * 1000;
  const stamps = {};
  const query = {
    readSurface: async (id) => ({ events: [{ at: stamps[id] || old, type: 'turn/start' }] }),
  };
  const ctx = {
    effect: (fn) => fn(),
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(fn);
      return () => {};
    },
    get(name) {
      if (name === 'sessionQuery') return query;
      return undefined;
    },
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  const emit = (name, ...args) => {
    for (const fn of handlers.get(name) || []) fn(...args);
  };
  const activity = (ids) => postActivity(host, ids);

  const quiet = await activity(['session-p']);
  check(typeof quiet['session-p'] === 'number' && quiet['session-p'] >= 240000, '没有子代理时静默 5 分钟照常报卡住', JSON.stringify(quiet));

  stamps['child-1'] = fresh();
  emit('subagent/start', { runId: 'r1', provider: 'main', parentSessionId: 'session-p', id: 'child-1', local: true });
  const busy = await activity(['session-p']);
  check(busy['session-p'] === 0, '子代理在跑且自己有动静时父会话报 0，不算卡住', JSON.stringify(busy));

  /* 子代理自己静默 5 分钟了：它才是真正卡住的那个，父会话不能报 0 */
  stamps['child-1'] = old;
  const childStuck = await activity(['session-p']);
  check(typeof childStuck['session-p'] === 'number' && childStuck['session-p'] >= 240000, '子代理自己静默 5 分钟时父会话要报卡住', JSON.stringify(childStuck));

  /* 子代理又动了 */
  stamps['child-1'] = fresh();
  check((await activity(['session-p']))['session-p'] === 0, '子代理恢复活动后不再报卡住', JSON.stringify(await activity(['session-p'])));

  /* 孙子代理在动、儿子代理自己静默：整棵树还活着 */
  stamps['child-1'] = old;
  stamps['child-2'] = fresh();
  emit('subagent/start', { runId: 'r2', provider: 'main', parentSessionId: 'child-1', id: 'child-2', local: true });
  const nestedAlive = await activity(['session-p']);
  check(nestedAlive['session-p'] === 0, '孙子代理在动时整棵树不算卡住', JSON.stringify(nestedAlive));

  /* 孙子代理也静默了：整棵活跃子树都没动静 → 报卡住 */
  stamps['child-2'] = old;
  const nestedStuck = await activity(['session-p']);
  check(typeof nestedStuck['session-p'] === 'number' && nestedStuck['session-p'] >= 240000, '孙子代理也静默时整棵树报卡住', JSON.stringify(nestedStuck));

  /* 子代理的兄弟会话（另一个父会话）不受影响 */
  emit('subagent/start', { runId: 'r3', provider: 'main', parentSessionId: 'session-other', id: 'child-3', local: true });
  const mixed = await activity(['session-p', 'session-q']);
  check(typeof mixed['session-q'] === 'number' && mixed['session-q'] >= 240000, '别的会话没有子代理仍照常报卡住', JSON.stringify(mixed));

  /* 子代理结束：回到只看自己 */
  emit('subagent/end', { runId: 'r1', provider: 'main', parentSessionId: 'session-p', id: 'child-1', local: true, stopReason: 'completed' });
  const after = await activity(['session-p']);
  check(typeof after['session-p'] === 'number' && after['session-p'] >= 240000, '子代理结束后按父会话自己的静默计时', JSON.stringify(after));
}

/* 11. 事件错过（插件启动前就开跑的子代理）：问子代理服务兜底，同样沿树判断 */
{
  const old = Date.now() - 5 * 60 * 1000;
  const stamps = {};
  const query = { readSurface: async (id) => ({ events: [{ at: stamps[id] || old, type: 'turn/start' }] }) };
  let running = true;
  const child = { id: 'child-9', parentId: 'session-s', depth: 1, kind: 'child', hasChildren: false, mode: 'one-shot' };
  const subagents = {
    listDescendants: async (root) => {
      if (String(root) !== 'session-s') return [];
      return [{ ...child, activity: running ? 'running' : 'inactive' }];
    },
  };
  const ctx = {
    effect: (fn) => fn(),
    on: () => () => {},
    get(name) {
      if (name === 'sessionQuery') return query;
      if (name === 'subagents') return subagents;
      return undefined;
    },
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  const activity = (ids) => postActivity(host, ids);

  stamps['child-9'] = Date.now() - 10 * 1000;
  const busy = await activity(['session-s']);
  check(busy['session-s'] === 0, 'listDescendants 查到在动的新子代理不算卡住', JSON.stringify(busy));

  stamps['child-9'] = old;
  const stuck = await activity(['session-s']);
  check(typeof stuck['session-s'] === 'number' && stuck['session-s'] >= 240000, 'listDescendants 里的子代理自己也静默时报卡住', JSON.stringify(stuck));

  running = false;
  const done = await activity(['session-s']);
  check(typeof done['session-s'] === 'number' && done['session-s'] >= 240000, '子代理不再 running 后按父会话自己的静默计时', JSON.stringify(done));
}

/* 12. 密钥输入（Composer Plus 的 request_secret）：它不走审批事件，
       工具执行期间一直等着用户填卡片，要在 /status 里也算「在等我」 */
{
  const handlers = new Map();
  const ctx = {
    effect: (fn) => fn(),
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(fn);
      return () => {};
    },
    get() {
      return undefined;
    },
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  const runPre = async (exec) => {
    const list = handlers.get('tools/pre-execute') || [];
    let chain = async () => ({ kind: 'allow' });
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const fn = list[i];
      const next = chain;
      chain = () => fn(exec, next);
    }
    return chain();
  };
  const runPost = async (exec) => {
    const list = handlers.get('tools/post-execute') || [];
    let chain = async () => ({ kind: 'accept' });
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const fn = list[i];
      const next = chain;
      chain = () => fn(exec, { isError: false, value: null, content: [] }, next);
    }
    return chain();
  };

  const exec = {
    name: 'request_secret',
    callId: 'call-secret-1',
    arguments: { label: 'GitHub token', purpose: '用它读私有仓库' },
    agent: { id: 'session-k' },
  };
  const decision = await runPre(exec);
  check(decision && decision.kind === 'allow', 'pre-execute 的决定原样传回去', JSON.stringify(decision));
  const during = rowOf(await getStatus(host), 'session-k');
  check(!!during && !!during.pending && during.pending.toolName === 'request_secret', 'request_secret 执行期间算「在等我」', JSON.stringify(during));
  check(!!during && during.pending.kind === 'secret', 'pending 标出这是密钥输入', JSON.stringify(during && during.pending));
  check(!!during && during.pending.reason.indexOf('GitHub token') >= 0, 'pending 带上要输入的东西的名字', JSON.stringify(during && during.pending));

  await runPost(exec);
  const after = rowOf(await getStatus(host), 'session-k');
  check(!!after && after.pending === null, '用户填完（工具结束）就摘掉 pending', JSON.stringify(after));

  /* 别的工具不该被当成在等我 */
  await runPre({ name: 'bash', callId: 'call-2', arguments: { command: 'ls' }, agent: { id: 'session-k' } });
  const other = rowOf(await getStatus(host), 'session-k');
  check(!!other && other.pending === null, '普通工具不算在等我', JSON.stringify(other));
}

/* 12. 启动时 agents.list() 里的「活着的 agent」不等于「在跑的 agent」
       早就聊完、只是停在内存里的会话不能记成 running，否则 4 分钟后会被当成卡住 */
{
  const handlers = new Map();
  const idle = { id: 'session-idle', session: { header: { title: '早就聊完的会话' } } };
  const busy = { id: 'session-busy', session: { header: { title: '正在跑的会话' } } };
  const ctx = {
    effect: (fn) => fn(),
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(fn);
      return () => {};
    },
    get(name) {
      if (name === 'agents') {
        return {
          list: () => [idle, busy],
          turnBoundaryOf: (session) => ({ openTurnStartSeq: session === busy.session ? 5 : null }),
        };
      }
      return undefined;
    },
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  const payload = await getStatus(host);
  const idleRow = rowOf(payload, 'session-idle');
  const busyRow = rowOf(payload, 'session-busy');
  check(Boolean(idleRow) && idleRow.running === false, '12 早就聊完的会话启动时不算在跑', JSON.stringify(idleRow));
  check(Boolean(busyRow) && busyRow.running === true, '12 真的还有一轮没结束的会话算在跑', JSON.stringify(busyRow));
  check(Boolean(idleRow) && idleRow.title === '早就聊完的会话', '12 启动时也记下了标题', JSON.stringify(idleRow));
}

const failed = results.filter((r) => !r.ok);
console.log(failed.length ? 'FAILED ' + failed.length + ' / ' + results.length : 'OK  会话状态监视（宿主侧）全部通过');
process.exit(failed.length ? 1 : 0);
