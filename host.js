/* Junimo Pet — host half.
 *
 * Three jobs:
 *  1. answer "what just happened?" for a session (reads the transcript, asks the
 *     model the user already selected, returns one line + a few points)
 *  2. carry commands from the `junimo_emote` tool to the resident pet
 *  3. stay completely quiet when the model or the session store is unavailable
 *
 * The pet itself lives in the browser; this file is the only part that may talk
 * to `ctx.llm`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const API_PREFIX = '/api/junimo-pet';

/* 摘要那一次调用的额度。推理模型会把思考也算在里面：实测 global:hy4flash-free
   在 800 时还在想（1230 字思考、0 字正文），所以给够；摘要的长短由提示词管，
   不靠砍额度。 */
export const SUMMARY_MAX_TOKENS = 4000;

/* 「主动对话」（junimo_emote 工具）的开关存在宿主这边，不放在浏览器的 localStorage：
   工具注册是宿主的事，浏览器关着的时候也要维持上一回的状态。
   两个候选位置，按顺序找一个能写的：DSH_HOME 下最干净；插件目录兜底（本地装的包一定可写） */
const STATE_NAME = 'emote-tool.json';
const STATE_DIRS = [
  path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'junimo-pet'),
  path.join(path.dirname(new URL(import.meta.url).pathname), '.state'),
];
function stateFiles() {
  /* 测试可以指到别处：指了就只认它，不去读真机上的状态 */
  if (process.env.JUNIMO_PET_TOOL_STATE) return [process.env.JUNIMO_PET_TOOL_STATE];
  return STATE_DIRS.map((dir) => path.join(dir, STATE_NAME));
}

function readEmoteTool() {
  for (const file of stateFiles()) {
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      return data && data.emote === true;
    } catch (error) {
      /* 换下一个位置 */
    }
  }
  return false;
}

function writeEmoteTool(on) {
  for (const file of stateFiles()) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ emote: Boolean(on) }), 'utf8');
      return true;
    } catch (error) {
      /* 换下一个位置：写不了也不能让开关失效，内存里的状态还算数 */
    }
  }
  return false;
}

const MAX_QUEUE = 24;
/* The whole excerpt is budgeted once, in characters. Every turn is clipped and
   the tail wins, so a long boring turn can never eat the budget of the short
   interesting ones behind it. */
const EXCERPT_MAX_CHARS = 2400;
const TURN_MAX_CHARS = 700;
const MAX_TURNS = 6;
const LEDGER_MAX = 8;
const MODEL_PROVIDER_LIMIT = 12;
const MODEL_CATALOG_LIMIT = 40;

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  try {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(body);
  } catch (error) {
    /* the socket is already gone — nothing useful to do */
  }
}

function readJson(req, limit) {
  const max = typeof limit === 'number' && limit > 0 ? limit : 200_000;
  return new Promise((resolve) => {
    if (!req || typeof req.on !== 'function') {
      resolve({});
      return;
    }
    let raw = '';
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > max) {
        raw = raw.slice(0, max);
        try {
          req.destroy();
        } catch (error) {
          /* ignore */
        }
        finish({});
      }
    });
    req.on('end', () => {
      try {
        finish(raw ? JSON.parse(raw) : {});
      } catch (error) {
        finish({});
      }
    });
    req.on('error', () => finish({}));
    setTimeout(() => finish({}), 5000).unref?.();
  });
}

/* ------------------------------------------------------------------ *
 * transcript reading
 * ------------------------------------------------------------------ */

/* What a turn actually DID is in its tool calls, not in its prose. A compact
   ledger of "which tool touched what" is a few hundred characters and carries
   far more of the answer than the same budget spent on words. */
function toolsOfBlocks(content) {
  if (!Array.isArray(content)) return [];
  const out = [];
  for (const block of content) {
    if (!block || typeof block !== 'object') continue;
    if (block.type !== 'tool-call' && block.type !== 'tool_use') continue;
    const name = block.name || block.toolName || 'tool';
    const input = block.input || block.arguments || {};
    /* 只留文件名，不留路径；命令、查询词、URL 一律不带出去 */
    const rawPath = typeof input.file_path === 'string' ? input.file_path : typeof input.path === 'string' ? input.path : '';
    const base = rawPath ? rawPath.split(/[\\/]/).filter(Boolean).pop() || '' : '';
    out.push({ name: String(name), args: clip(base.replace(/\s+/g, ' '), 40) });
  }
  return out;
}

function textOfBlocks(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts = [];
  for (const block of content) {
    if (!block || typeof block !== 'object') continue;
    if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text);
  }
  return parts.join('\n');
}

/* 明显是凭据的东西不该离开这台机器。这里只做保守的高置信匹配：
   宁可漏掉一些，也不要误伤正常文本。 */
const SECRET_PATTERNS = [
  /* 常见平台的 token 前缀 */
  /\b(sk|pk|rk)-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /* Authorization: Bearer xxx */
  /\b[Bb]earer\s+[A-Za-z0-9._-]{16,}/g,
  /* key=value 形式的凭据 */
  /\b(api[_-]?key|secret|token|password|passwd|pwd|access[_-]?key)\b\s*[:=]\s*["']?[^\s"',;]{8,}/gi,
  /* PEM 私钥块 */
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];

function redactSecrets(text) {
  let out = String(text || '');
  /* 本机绝对路径只留最后两级：/Users/xxx/a/b/c.ts → …/b/c.ts */
  out = out.replace(/\/(?:Users|home)\/[^\s/]+((?:\/[^\s/:]+){1,2})/g, '…$1');
  out = out.replace(/\/Volumes\/[^\s/]+((?:\/[^\s/:]+){1,2})/g, '…$1');
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, (match) => {
      /* 保留键名，只抹掉值：key=*** 比 *** 更有信息量 */
      const head = match.match(/^[^:=]*[:=]/);
      return head ? head[0] + '***' : '***';
    });
  }
  return out;
}

function clip(text, max) {
  const value = String(text || '').trim();
  if (value.length <= max) return value;
  return value.slice(0, max - 1).trimEnd() + '…';
}

function turnsFromEvents(events) {
  const turns = [];
  for (const event of Array.isArray(events) ? events : []) {
    if (!event || typeof event !== 'object') continue;
    if (event.type === 'assistant/message') {
      const message = event.data && event.data.message;
      const text = textOfBlocks(message && message.content).trim();
      if (text) turns.push({ role: 'assistant', text, tools: toolsOfBlocks(message.content) });
    } else if (event.type === 'user/message') {
      const data = event.data || {};
      if (data.source && data.source.kind && data.source.kind !== 'user') continue;
      const text = textOfBlocks(data.content).trim();
      if (text) turns.push({ role: 'user', text, tools: toolsOfBlocks(data.content) });
    }
  }
  return turns;
}

/* "Write x, Bash y, Read z" is dense: one token per real action */
function ledgerOf(tools) {
  if (!Array.isArray(tools) || !tools.length) return '';
  return tools
    .slice(0, LEDGER_MAX)
    .map((tool) => {
      const label = tool.args ? tool.name + ' ' + tool.args : tool.name;
      return redactSecrets(label);
    })
    .join(', ');
}

function excerptOf(turns) {
  const picked = [];
  let total = 0;
  /* newest first, and a turn is only kept whole: half a turn reads worse than
     none, and the budget is what keeps the bill predictable */
  for (let i = turns.length - 1; i >= 0 && picked.length < MAX_TURNS; i -= 1) {
    const turn = turns[i];
    const ledger = ledgerOf(turn.tools);
    const prose = clip(redactSecrets(turn.text.replace(/\s+/g, ' ')), TURN_MAX_CHARS);
    const line = (turn.role === 'assistant' ? '助手: ' : '用户: ') + prose + (ledger ? '\n  [动作] ' + ledger : '');
    if (picked.length > 0 && total + line.length > EXCERPT_MAX_CHARS) break;
    if (line.length > EXCERPT_MAX_CHARS) {
      picked.push(line.slice(0, EXCERPT_MAX_CHARS));
      break;
    }
    picked.push(line);
    total += line.length;
  }
  picked.reverse();
  return picked.join('\n\n');
}

function sessionIdVariants(sessionId) {
  const raw = String(sessionId || '').trim();
  if (!raw) return [];
  const out = [raw];
  if (raw.startsWith('session-')) out.push(raw.slice('session-'.length));
  else out.push('session-' + raw);
  return out;
}

async function readSessionTurns(ctx, sessionId) {
  if (!sessionId || typeof ctx.get !== 'function') return [];
  const variants = sessionIdVariants(sessionId);
  for (const candidate of variants) {
    const turns = await readSessionTurnsOnce(ctx, candidate);
    if (turns.length) return turns;
  }
  return [];
}

async function readSessionTurnsOnce(ctx, sessionId) {
  try {
    const sessionQuery = ctx.get('sessionQuery');
    if (sessionQuery && typeof sessionQuery.readSurface === 'function') {
      const surface = await sessionQuery.readSurface(sessionId);
      const turns = turnsFromEvents(surface && surface.events);
      if (turns.length) return turns;
    }
  } catch (error) {
    /* fall through */
  }
  try {
    const sessions = ctx.get('sessions');
    if (sessions && typeof sessions.get === 'function') {
      const session = await sessions.get(sessionId);
      if (session && Array.isArray(session.messages)) {
        const turns = [];
        for (const message of session.messages) {
          if (!message || typeof message !== 'object') continue;
          if (message.role !== 'assistant' && message.role !== 'user') continue;
          const text = textOfBlocks(message.content).trim();
          if (text) turns.push({ role: message.role, text });
        }
        if (turns.length) return turns;
      }
    }
  } catch (error) {
    /* ignore */
  }
  return [];
}

/* How long the session's transcript has been sitting still, in milliseconds.
   Returns null when it cannot be measured, and the caller then claims nothing:
   a missing number must never turn into a false "stuck" alarm. */
async function quietFor(ctx, sessionId) {
  let events = null;
  try {
    const sessionQuery = ctx.get('sessionQuery');
    if (sessionQuery && typeof sessionQuery.readSurface === 'function') {
      const surface = await sessionQuery.readSurface(sessionId);
      events = surface && Array.isArray(surface.events) ? surface.events : null;
    }
  } catch (error) {
    events = null;
  }
  if (!events) {
    try {
      const sessions = ctx.get('sessions');
      if (sessions && typeof sessions.get === 'function') {
        const session = await sessions.get(sessionId);
        events = session && Array.isArray(session.events) ? session.events : null;
      }
    } catch (error) {
      events = null;
    }
  }
  if (!events || !events.length) return null;
  /* the newest stamp we can find wins: events carry it under a few names */
  let newest = 0;
  for (let i = events.length - 1; i >= 0 && i > events.length - 400; i -= 1) {
    const stamp = stampOf(events[i]);
    if (stamp) {
      newest = stamp;
      break;
    }
  }
  if (!newest) return null;
  return Date.now() - newest;
}

function stampOf(event) {
  if (!event || typeof event !== 'object') return 0;
  for (const key of ['at', 'time', 'timestamp', 'ts', 'createdAt', 'updatedAt', 'recordedAt']) {
    const value = event[key];
    if (typeof value === 'number' && value > 0) return value < 1e11 ? value * 1000 : value;
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      if (isFinite(parsed)) return parsed;
    }
  }
  for (const key of ['data', 'meta', 'payload']) {
    const inner = event[key];
    if (inner && typeof inner === 'object') {
      const found = stampOf(inner);
      if (found) return found;
    }
  }
  return 0;
}

/* ------------------------------------------------------------------ *
 * model call
 * ------------------------------------------------------------------ */

function currentRoute(ctx) {
  try {
    const svc = ctx.get('agentDefaultModel');
    const selection = svc && typeof svc.currentSelection === 'function' ? svc.currentSelection() : null;
    if (selection && selection.provider && selection.model) {
      return { provider: selection.provider, model: selection.model };
    }
  } catch (error) {
    /* ignore */
  }
  return null;
}

/* The pet never borrows the chat tab's model: the user picks a provider/model
   once in the menu and that exact route is used until they change it. */
/* The catalogue comes straight from the llm service: listProviders() then
   listModels(provider) per provider, exactly how the sidebar builds its model
   picker. Entries are read tolerantly because adapters name fields differently. */
function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value) return value;
  }
  return '';
}

/* Providers this profile is known to speak. Used when the adapter does not
   advertise a catalogue (some builds only expose the current route). */
const FALLBACK_MODELS = [
  { provider: 'deepseek', model: 'deepseek-chat', label: 'deepseek-chat', providerLabel: 'DeepSeek', fallback: true },
  { provider: 'deepseek', model: 'deepseek-reasoner', label: 'deepseek-reasoner', providerLabel: 'DeepSeek', fallback: true },
  { provider: 'deepseek', model: 'deepseek-v4.1-flash-sg', label: 'deepseek-v4.1-flash-sg', providerLabel: 'DeepSeek', fallback: true },
];

async function listModels(ctx) {
  const llm = typeof ctx.get === 'function' ? ctx.get('llm') : null;
  if (!llm || typeof llm.listProviders !== 'function') return [];
  let providers = [];
  try {
    providers = await Promise.resolve(llm.listProviders());
  } catch (error) {
    return [];
  }
  if (!Array.isArray(providers) || !providers.length) {
    providers = [{ provider: 'deepseek', name: 'DeepSeek' }];
  }
  const out = [];
  for (const entry of providers.slice(0, MODEL_PROVIDER_LIMIT)) {
    if (!entry || typeof entry !== 'object') continue;
    const provider = firstString(entry.provider, entry.route, entry.id);
    if (!provider) continue;
    const providerLabel = firstString(entry.name, entry.displayName, entry.label, provider);
    let models = [];
    try {
      if (typeof llm.listModels === 'function') models = await Promise.resolve(llm.listModels(provider));
    } catch (error) {
      models = [];
    }
    if (!Array.isArray(models)) models = [];
    for (const item of models.slice(0, MODEL_CATALOG_LIMIT)) {
      const record = item && typeof item === 'object' ? item : { id: item };
      const id = firstString(record.id, record.model, record.name);
      if (!id) continue;
      out.push({
        provider,
        model: id,
        label: firstString(record.name, record.displayName, record.label, id),
        providerLabel,
      });
    }
  }
  /* a real catalogue is authoritative: the fallback only fills an empty one */
  if (!out.length) return FALLBACK_MODELS.slice();
  return out;
}

/* 摘要只要一两句话，额度固定很小（220 token，用户定的：摘要就是要简明扼要）。
   推理模型会把这点额度全花在思考上、正文一个字都没有，所以这里先问模型声明了哪些
   思考档位，挑最省的一档传进去（off/none/minimal/low 优先，没有就取第一档）。
   问不到、或者适配器不认这个档位，就退回不传——老版本 DSH 上没有这个字段。 */
async function quietEffort(llm, provider, model) {
  try {
    if (typeof llm.resolveModelInfo !== 'function') return undefined;
    const info = await llm.resolveModelInfo(provider, model);
    const efforts = info && info.reasoning && Array.isArray(info.reasoning.efforts) ? info.reasoning.efforts : null;
    if (!efforts || !efforts.length) return undefined;
    const cheap = ['off', 'none', 'minimal', 'low'];
    let pick = null;
    for (const want of cheap) {
      pick = efforts.find((e) => e && String(e.id).toLowerCase() === want) || null;
      if (pick) break;
    }
    if (!pick) pick = efforts[0];
    return pick && pick.id ? pick.id : undefined;
  } catch (error) {
    return undefined;
  }
}

/* 文字块后面跟上图片块（DSH 的附件引用），模型自己决定怎么读 */
function contentWithImages(prompt, images) {
  const content = [{ type: 'text', text: prompt }];
  for (const ref of Array.isArray(images) ? images : []) {
    if (ref && typeof ref === 'object') content.push({ type: 'image', attachment: ref });
  }
  return content;
}

async function complete(ctx, { provider, model, system, prompt, maxTokens, timeoutMs, images }) {
  const llm = typeof ctx.get === 'function' ? ctx.get('llm') : null;
  if (!llm || typeof llm.stream !== 'function') throw new Error('llm service unavailable');
  if (!provider || !model) throw new Error('no model chosen for the pet');
  const route = { provider, model };
  const effort = await quietEffort(llm, provider, model);

  const call = async (reasoningEffort) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 30_000);
    timer.unref?.();
    const options = {
      provider: route.provider,
      model: route.model,
      system,
      messages: [{ role: 'user', content: contentWithImages(prompt, images) }],
      temperature: 0.3,
      maxTokens: maxTokens || 260,
      purpose: 'junimo-pet',
      signal: controller.signal,
    };
    if (reasoningEffort !== undefined) options.reasoningEffort = reasoningEffort;
    try {
      const iterable = llm.stream(options);
      let text = '';
      let truncated = false;
      for await (const chunk of iterable) {
        if (!chunk || typeof chunk !== 'object') continue;
        if (chunk.type === 'text-delta' && chunk.text) text += chunk.text;
        else if (chunk.type === 'finish') {
          const reason = chunk.reason || {};
          if (reason.kind === 'error') {
            const error = new Error((reason.failure && reason.failure.message) || 'model call failed');
            error.code = reason.failure && reason.failure.code;
            throw error;
          }
          if (reason.kind === 'aborted') throw new Error('model call aborted');
          if (reason.kind === 'max-tokens') truncated = true;
        }
      }
      /* 一个字都没有时要说清楚是为什么：推理模型把额度烧在思考上，正文就是空的，
         这种情况以前会静默地变成「没结果」，卡片上什么都看不到 */
      if (!text.trim()) {
        throw new Error(truncated ? '模型的输出额度被思考过程用完了（max-tokens），没有正文' : '模型没有输出正文');
      }
      return text.trim();
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await call(effort);
  } catch (error) {
    /* 档位不被这个适配器认（或不支持显式指定）→ 不带档位再来一次；
       其它错误（额度、网络）原样抛出，别白白多打一次请求 */
    const message = String((error && error.message) || '');
    if (effort === undefined || !/effort|reasoning|unsupported/i.test(message)) throw error;
    return call(undefined);
  }
}

function parseSummary(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const fenced = text.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(fenced.slice(start, end + 1));
      const line = typeof parsed.line === 'string' ? parsed.line.trim() : '';
      const points = Array.isArray(parsed.points)
        ? parsed.points.filter((p) => typeof p === 'string' && p.trim()).slice(0, 4).map((p) => p.trim())
        : [];
      if (line) return { line, points };
    } catch (error) {
      /* fall through to the plain-text shape */
    }
  }
  const firstLine = fenced.split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
  return firstLine ? { line: clip(firstLine, 120), points: [] } : null;
}

/* ------------------------------------------------------------------ *
 * organise a free-form note into todos + notes
 * ------------------------------------------------------------------ */
const ORGANIZE_PROMPT = [
  '你是整理助手。用户随手记下一些碎片内容，你把它整理成结构化的结果。',
  '规则：',
  '- todos：只放需要动手做的事。每条一句话，动词开头，不超过 24 个汉字。',
  '- due：只说到了日期（明天、周三、12月9日、下周一）→ 写 "YYYY-MM-DD"，不要编时刻；',
  '  说到了具体时刻（下午四点、9:30）→ 写 "YYYY-MM-DDTHH:mm"；完全没提日期和时间 → null。',
  '- 同一件事不要拆成两条，也不要把一句寒暄变成待办。',
  '- notes：不需要动手、但值得记住的内容，整理成简明的句子，最多 3 条，每条不超过 30 个汉字。',
  '- 不要编造原文没有的信息，不要输出任何解释或客套话。',
  '- 只输出 JSON：{"todos":[{"text":"...","due":"2026-01-01T09:00:00"}],"notes":["..."]}',
  '',
  '关于时间，务必遵守：',
  '- 下面给出的“当前时间”就是用户的本地时间，所有日期都以它为准，不要换算成 UTC。',
  '- due 一律写本地时间，不要带 Z、不要带时区偏移。',
  '- 原文没提几点，就不要写时刻（写 2026-12-09，而不是 2026-12-09T09:00）；写了时刻反而会变成“上午九点”。',
  '- “下午四点”“四点”指今天的 16:00；如果今天的这个时刻已经过去，就用明天。',
  '- “明天”“后天”“周三”“下周一”按下面给出的日期换算。',
  '- 只有原文明确写了“昨天”或更早的日期，才使用过去的日期。',
].join('\n');

function localStampOf(date) {
  const d = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
  const pad = (n) => (n < 10 ? '0' + n : String(n));
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const oh = pad(Math.floor(Math.abs(offset) / 60));
  const om = pad(Math.abs(offset) % 60);
  return (
    d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) +
    ' ' + week + ' (UTC' + sign + oh + ':' + om + ')'
  );
}

/* 模型偶尔会把“今天”算成 UTC 的今天（本地凌晨时，UTC 还停在昨天），
   于是“下午四点开会”被写成昨天的 16:00——一个已经过去的待办。
   只在这个很窄的窗口里把日期补回一天，并且原文提到“昨天/前天”时不动。 */
const PAST_HINTS = ['昨天', '前天', '上周', '上月', '去年'];

function fixDue(raw, nowMs, noteText) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text || text === 'null') return null;
  const at = Date.parse(text);
  if (!isFinite(at)) return null;

  const pad = (n) => (n < 10 ? '0' + n : String(n));
  const dayOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const now = new Date(typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : Date.now());
  const written = dayOf(new Date(at));
  const utcDay = now.toISOString().slice(0, 10);
  const localDay = dayOf(now);
  const saysPast = PAST_HINTS.some((word) => String(noteText || '').indexOf(word) >= 0);

  if (!saysPast && at < now.getTime() && written === utcDay && utcDay !== localDay) {
    return new Date(at + 86_400_000).toISOString();
  }
  return new Date(at).toISOString();
}

const TIME_WORDS = /(点|时|分|上午|下午|中午|早上|早晨|凌晨|晚上|傍晚|夜里|点半|点整|AM|PM)/i;

/* due 有三种形态：只有日期（全天）、日期+时刻、空。
   模型偶尔会把“只有日期”写成当天 09:00，这里把它识别回全天。 */
function parseDue(raw, nowMs, noteText) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text || text === 'null') return { due: null, allDay: false };

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (dateOnly) {
    const local = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 0, 0, 0, 0);
    if (isNaN(local.getTime())) return { due: null, allDay: false };
    return { due: local.toISOString(), allDay: true };
  }

  const due = fixDue(text, nowMs, noteText);
  if (!due) return { due: null, allDay: false };
  const at = new Date(due);
  const midnight = at.getHours() === 0 && at.getMinutes() === 0;
  const nineSharp = at.getHours() === 9 && at.getMinutes() === 0;
  const saidTime = TIME_WORDS.test(String(noteText || ''));
  if (midnight || (nineSharp && !saidTime)) {
    const local = new Date(at.getFullYear(), at.getMonth(), at.getDate(), 0, 0, 0, 0);
    return { due: local.toISOString(), allDay: true };
  }
  return { due, allDay: false };
}

function parseOrganized(raw, nowMs, noteText) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const fenced = text.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let parsed = null;
  try {
    parsed = JSON.parse(fenced.slice(start, end + 1));
  } catch (error) {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const todos = (Array.isArray(parsed.todos) ? parsed.todos : [])
    .map((item) => {
      if (typeof item === 'string') return { text: item.trim(), due: null };
      if (!item || typeof item !== 'object') return null;
      const text = typeof item.text === 'string' ? item.text.trim() : '';
      if (!text) return null;
      const parsed = parseDue(item.due, nowMs, noteText);
      return { text: clip(text, 60), due: parsed.due, allDay: parsed.allDay };
    })
    .filter(Boolean)
    .slice(0, 30);
  const notes = (Array.isArray(parsed.notes) ? parsed.notes : [])
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .map((item) => clip(item, 80))
    .slice(0, 10);
  if (!todos.length && !notes.length) return null;
  return { todos, notes };
}

const SYSTEM_PROMPT = [
  '你是星露谷的祝尼魔，住在用户界面角落。看下面最近的对话，用一句话说清【最后一轮】干了什么。',
  '输入格式：每轮是「用户: …」或「助手: …」，后面的「[动作]」是这一轮调用过的工具和参数。',
  '要求：',
  '- line：≤30 汉字，一句话说清结果或进展，说人话。',
  '- points：≤3 条，每条 ≤24 汉字，补细节（改了哪些文件/发现了什么/还剩什么）。',
  '- 只写实际发生的事，不编造、不评价、不提问，不出现"我"。',
  '- 只输出 JSON：{"line":"...","points":["..."]}',
].join('\n');

/* ------------------------------------------------------------------ *
 * host
 * ------------------------------------------------------------------ */

export function createJunimoHost(ctx, config) {
  const queue = [];
  let seq = 0;
  /* 主动对话：默认关。关着的时候这个工具根本不注册——它不出现在工具列表里，
     模型的上下文里就没有它，也就不会为它花任何一个 token */
  let emoteToolOn = readEmoteTool();
  let toolOff = null;

  const push = (command) => {
    seq += 1;
    queue.push({ id: seq, at: Date.now(), ...command });
    while (queue.length > MAX_QUEUE) queue.shift();
    return seq;
  };

  /* 会话监视：0.3 起浏览器那边拿不到「谁在跑、谁在等我审批」了
     （`ctx.sessions.status` / `uiSession.pendingInteractions` 都没了），
     所以改在宿主这边听事件，浏览器轮询 /status 取走。
     监听都挂在 apply 的 context 上，插件卸载时自动摘掉。 */
  /* 子代理台账：主会话派了子代理之后，自己只会等结果，不再往自己的会话记录里写东西。
     只看主会话的静默时长，会把「子代理还在跑」误判成卡住。
     宿主这边记下每个父会话名下正在跑的子代理；事件漏了再问子代理服务兜底。 */
  const activeSubagents = new Map(); /* parentSessionId -> Set<childId> */
  const subagentStart = (info) => {
    const parent = info && info.parentSessionId ? String(info.parentSessionId) : '';
    const child = info && info.id ? String(info.id) : '';
    if (!parent || !child) return;
    let set = activeSubagents.get(parent);
    if (!set) {
      set = new Set();
      activeSubagents.set(parent, set);
    }
    set.add(child);
  };
  const subagentEnd = (info) => {
    const parent = info && info.parentSessionId ? String(info.parentSessionId) : '';
    const child = info && info.id ? String(info.id) : '';
    const set = parent ? activeSubagents.get(parent) : null;
    if (!set) return;
    set.delete(child);
    if (!set.size) activeSubagents.delete(parent);
  };
  const trackedChildren = (sessionId) => Array.from(activeSubagents.get(String(sessionId)) || []);
  /* 事件可能在插件装上之前就发过了：问了子代理服务才知道。
     返回直接子代理里还在跑的那些 id；这事要多读一次存储，只在会话安静到快被判卡住时才问。 */
  const runningChildrenInService = async (sessionId) => {
    try {
      const subagents = ctx.get('subagents');
      if (subagents && typeof subagents.listDescendants === 'function') {
        const list = await subagents.listDescendants(sessionId);
        if (Array.isArray(list)) {
          return list
            .filter(
              (entry) =>
                entry &&
                entry.kind === 'child' &&
                entry.activity === 'running' &&
                String(entry.parentId) === String(sessionId),
            )
            .map((entry) => String(entry.id));
        }
      }
    } catch (error) {
      /* 问不到就只信事件台账 */
    }
    return [];
  };
  /* 会话树的「静默时长」：
     - 自己还在动（静默 < stallMs）→ 0，不算卡住；
     - 自己在等子代理 → 沿子代理树往下看，只要还有一个叶子在动，整棵树就不算卡住；
     - 所有活跃叶子都静默 >= stallMs → 返回最久的那个静默时长（父会话报出来，浏览器就会弹「卡住」）；
     - 量不到的节点按「不证明它卡住」处理，绝不凭缺失的数据报警。 */
  const stallAgeOfTree = async (sessionId, ownAge, stallMs, visited) => {
    const key = String(sessionId);
    if (visited.has(key)) return 0;
    visited.add(key);
    if (typeof ownAge === 'number' && isFinite(ownAge) && ownAge < stallMs) return 0;
    let children = trackedChildren(key);
    if (!children.length) children = await runningChildrenInService(key);
    if (!children.length) {
      if (typeof ownAge === 'number' && isFinite(ownAge)) return ownAge;
      return null;
    }
    let worst = 0;
    for (const child of children) {
      if (visited.has(child)) continue;
      const childAge = await quietFor(ctx, child);
      const result = await stallAgeOfTree(child, childAge, stallMs, visited);
      if (result === 0 || result === null) return 0; /* 有叶子在动（或量不到）→ 不报卡住 */
      if (result > worst) worst = result;
    }
    if (worst > 0) return worst;
    if (typeof ownAge === 'number' && isFinite(ownAge)) return ownAge;
    return null;
  };

  const feedRows = new Map();
  const feedRow = (id) => {
    const key = String(id == null ? '' : id);
    if (!key) return null;
    let row = feedRows.get(key);
    if (!row) {
      row = { id: key, title: '', running: false, pending: null, at: 0 };
      feedRows.set(key, row);
    }
    return row;
  };
  const titleOfAgent = (agent) => {
    try {
      const title = agent && agent.session && agent.session.header ? agent.session.header.title : '';
      return typeof title === 'string' ? title : '';
    } catch (error) {
      return '';
    }
  };
  const touchRow = (row) => {
    if (row) row.at = Date.now();
  };
  /* 一个审批/提问从开始到有结果算一次「等我」：key 变了才提醒，同一个 key 不重复叫 */
  const watchPending = (eventName, readKey, readTool, readReason) => {
    if (typeof ctx.on !== 'function') return;
    ctx.on(eventName, (request, next) => {
      const row = feedRow(request && request.agent ? request.agent.id : '');
      if (row) {
        row.pending = {
          key: String(readKey(request) || 'pending'),
          toolName: String(readTool(request) || ''),
          reason: String(readReason(request) || ''),
        };
        touchRow(row);
      }
      /* 老版本 DSH 里这个事件可能不是 waterfall：没有结算回调就只记「在等我」，
         别在这里抛错，否则会把审批链路一起打断 */
      if (typeof next !== 'function') return undefined;
      const settle = () => {
        if (row && row.pending) {
          row.pending = null;
          touchRow(row);
        }
      };
      let outcome;
      try {
        outcome = next();
      } catch (error) {
        settle();
        throw error;
      }
      if (outcome && typeof outcome.then === 'function') {
        return outcome.then(
          (value) => {
            settle();
            return value;
          },
          (error) => {
            settle();
            throw error;
          },
        );
      }
      settle();
      return outcome;
    });
  };

  /* 「等人」不只审批和提问：Composer Plus 的 request_secret 让模型向你要一个密钥，
     用户要在卡片里输入，工具就一直等着。它不走 approval/request，也不是
     user-questions，所以在这里按工具名认一下：pre-execute 挂上、post-execute 摘掉。 */
  const WAITING_TOOLS = { request_secret: 'secret' };
  const pendingOfTool = (exec) => {
    const name = exec && exec.name ? String(exec.name) : '';
    const kind = WAITING_TOOLS[name];
    if (!kind) return null;
    const args = exec && exec.arguments && typeof exec.arguments === 'object' ? exec.arguments : {};
    const label = typeof args.label === 'string' ? args.label.trim() : '';
    const purpose = typeof args.purpose === 'string' ? args.purpose.trim() : '';
    const reason = label ? (purpose ? label + ' · ' + purpose : label) : '';
    return {
      key: 'tool:' + String((exec && exec.callId) || name) + ':' + label,
      toolName: name,
      reason,
      kind,
    };
  };
  const markToolPending = (exec, on) => {
    const pending = pendingOfTool(exec);
    if (!pending) return;
    const row = feedRow(exec && exec.agent ? exec.agent.id : '');
    if (!row) return;
    if (on) {
      row.pending = pending;
    } else if (row.pending && row.pending.key === pending.key) {
      row.pending = null;
    }
    touchRow(row);
  };

  /* 一个活着的 agent 是不是「在跑」：看它有没有一轮还没结束。
     agents.list() 给的是所有活着的 agent——只是停在内存里、早就聊完的也在里面，
     一律当 running 会让它们永远回不到 false（agent/status 只在状态切换时才发），
     4 分钟后就被当成「卡住了」。 */
  const hasOpenTurn = (agents, agent) => {
    try {
      const session = agent && agent.session;
      if (!session) return false;
      const boundary = agents && typeof agents.turnBoundaryOf === 'function' ? agents.turnBoundaryOf(session) : null;
      return Boolean(boundary && boundary.openTurnStartSeq != null);
    } catch (error) {
      return false;
    }
  };
  try {
    const agents = ctx.get('agents');
    if (agents && typeof agents.list === 'function') {
      for (const agent of agents.list() || []) {
        const row = feedRow(agent && agent.id);
        if (!row) continue;
        row.running = hasOpenTurn(agents, agent);
        const title = titleOfAgent(agent);
        if (title) row.title = title;
        touchRow(row);
      }
    }
  } catch (error) {
    /* 没有 agents 服务就只靠事件 */
  }

  if (typeof ctx.on === 'function') {
    ctx.on('api-session/added', (summary) => {
      const row = feedRow(summary && (summary.id || summary.sessionId));
      if (!row) return;
      const title = summary && (summary.title || summary.displayTitle || summary.name);
      if (title) row.title = String(title);
      if (summary && typeof summary.running === 'boolean') row.running = summary.running;
      touchRow(row);
    });
    ctx.on('api-session/removed', (sessionId) => {
      feedRows.delete(String(sessionId));
    });
    ctx.on('api-session/status', (sessionId, running) => {
      const row = feedRow(sessionId);
      if (!row) return;
      row.running = running === true;
      touchRow(row);
    });
    ctx.on('agent/status', (payload) => {
      const agent = payload && payload.agent;
      const row = feedRow(agent && agent.id);
      if (!row) return;
      row.running = payload.status === 'running';
      const title = titleOfAgent(agent);
      if (title) row.title = title;
      touchRow(row);
    });
    ctx.on('agent/disposed', (payload) => {
      const row = feedRow(payload && payload.agent ? payload.agent.id : '');
      if (!row) return;
      row.running = false;
      touchRow(row);
    });
    ctx.on('tools/pre-execute', (exec, next) => {
      markToolPending(exec, true);
      return next();
    });
    ctx.on('tools/post-execute', (exec, result, next) => {
      markToolPending(exec, false);
      return next();
    });
    ctx.on('subagent/start', subagentStart);
    ctx.on('subagent/end', subagentEnd);
    /* 审批：key 用 callId（同一次请求只提醒一次），没有就退回工具名 */
    watchPending(
      'approval/request',
      (request) => (request && (request.callId || request.toolName)) || '',
      (request) => (request && request.toolName) || '',
      (request) => (request && (request.reason || '')) || '',
    );
    /* 提问：一次 ask_user_question 里可能有几问，key 用第一问的 id */
    watchPending(
      'user-questions/request',
      (request) => {
        const first = request && Array.isArray(request.questions) ? request.questions[0] : null;
        return (request && request.wait && request.wait.callId) || (first && first.id) || '';
      },
      () => 'ask_user_question',
      (request) => {
        const first = request && Array.isArray(request.questions) ? request.questions[0] : null;
        return (first && (first.question || first.header)) || '';
      },
    );
  }

  const feedSnapshot = () =>
    Array.from(feedRows.values()).map((row) => ({
      id: row.id,
      title: row.title,
      running: row.running === true,
      pending: row.pending,
      at: row.at,
    }));

  /* 会话标题：浏览器的会话列表字段各家不一样，宿主这边再兜一层 */
  const sessionTitleOf = async (sessionId) => {
    const sessions = ctx.get('sessions');
    if (!sessions || typeof sessions.get !== 'function') return '';
    const variants = sessionIdVariants(sessionId);
    for (const id of variants) {
      try {
        const session = await sessions.get(id);
        if (!session) continue;
        const name = session.title || session.displayTitle || session.name || '';
        if (name) return String(name);
      } catch (error) {
        /* try the next shape */
      }
    }
    return '';
  };

  const summarize = async (route, sessionId, hintTitle) => {
    const title = hintTitle || (await sessionTitleOf(sessionId));
    const turns = await readSessionTurns(ctx, sessionId);
    const excerpt = excerptOf(turns);
    if (!excerpt) {
      return { ok: false, reason: 'no-transcript', line: '', points: [], title };
    }
    const prompt = [
      title ? `会话标题：${title}` : '',
      '最近的对话（从旧到新）：',
      excerpt,
      '',
      '请按要求输出 JSON。',
    ]
      .filter(Boolean)
      .join('\n');
    const raw = await complete(ctx, {
      provider: route && route.provider,
      model: route && route.model,
      system: SYSTEM_PROMPT,
      prompt,
      /* 用户定的：额度给 800。推理模型会把思考也算在里面，220 常常连正文都没开始；
         摘要仍然要求「一句话 + 最多三条要点」，长短由提示词管，不靠砍额度 */
      maxTokens: SUMMARY_MAX_TOKENS,
      /* 本地小模型（llama.cpp 之类）首 token 可能要几十秒，30 秒不够 */
      timeoutMs: 120_000,
    });
    const parsed = parseSummary(raw);
    if (!parsed) return { ok: false, reason: 'unparsed', line: '', points: [], title };
    return { ok: true, line: parsed.line, points: parsed.points, title };
  };

  /* one model call: free-form text in, todos + notes out */
  /* 便签里粘的图片：浏览器传上来的是 base64，模型要的是 DSH 的附件引用。
     先看模型认不认图，再交给 attachments 服务存成附件；旧版 DSH 没有这个服务就说清楚。 */
  const ORGANIZE_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const MAX_ORGANIZE_IMAGES = 4;
  const MAX_ORGANIZE_IMAGE_BYTES = 8 * 1024 * 1024;
  const prepareImages = async (provider, model, raw) => {
    const list = (Array.isArray(raw) ? raw : []).slice(0, MAX_ORGANIZE_IMAGES);
    if (!list.length) return { ok: true, refs: [] };
    let info = null;
    try {
      const llm = typeof ctx.get === 'function' ? ctx.get('llm') : null;
      if (llm && typeof llm.resolveModelInfo === 'function') info = await llm.resolveModelInfo(provider, model);
    } catch (error) {
      info = null;
    }
    const modalities = info && Array.isArray(info.inputModalities) ? info.inputModalities : null;
    if (modalities && modalities.indexOf('image') < 0) {
      return { ok: false, reason: 'no-vision', message: '这个模型看不了图片' };
    }
    const attachments = typeof ctx.get === 'function' ? ctx.get('attachments') : null;
    if (!attachments || typeof attachments.saveImage !== 'function') {
      return { ok: false, reason: 'no-attachments', message: '这个版本的 DSH 还不能把图片发给模型' };
    }
    const refs = [];
    let total = 0;
    for (const item of list) {
      const mediaType = String((item && item.mediaType) || '');
      const data = String((item && item.data) || '');
      if (ORGANIZE_IMAGE_TYPES.indexOf(mediaType) < 0 || !data) {
        return { ok: false, reason: 'bad-image', message: '图片格式不支持（PNG / JPEG / WebP / GIF）' };
      }
      let bytes;
      try {
        bytes = Buffer.from(data, 'base64');
      } catch (error) {
        bytes = null;
      }
      if (!bytes || !bytes.length) return { ok: false, reason: 'bad-image', message: '图片是空的' };
      total += bytes.length;
      if (bytes.length > MAX_ORGANIZE_IMAGE_BYTES || total > MAX_ORGANIZE_IMAGE_BYTES * 2) {
        return { ok: false, reason: 'too-big', message: '图片太大了' };
      }
      try {
        const ref = await attachments.saveImage({
          data: new Uint8Array(bytes),
          mediaType,
          name: String((item && item.name) || '') || undefined,
        });
        refs.push(ref);
      } catch (error) {
        return { ok: false, reason: 'bad-image', message: String((error && error.message) || error) };
      }
    }
    return { ok: true, refs };
  };

  const organize = async (route, text, when, images) => {
    const stamp = when || {};
    const nowIso = typeof stamp.nowIso === 'string' && stamp.nowIso ? stamp.nowIso : new Date().toISOString();
    const local = typeof stamp.local === 'string' && stamp.local ? stamp.local : localStampOf(new Date(nowIso));
    const tomorrow = typeof stamp.tomorrow === 'string' && stamp.tomorrow ? stamp.tomorrow : localStampOf(new Date(Date.parse(nowIso) + 86_400_000));
    const raw = await complete(ctx, {
      provider: route && route.provider,
      model: route && route.model,
      system: ORGANIZE_PROMPT,
      prompt: [
        '当前本地时间：' + local,
        '今天：' + local.slice(0, 10),
        '明天：' + tomorrow.slice(0, 10),
        '',
        '便签内容：',
        text && text.trim() ? text : '（只有图片，没有文字）',
      ]
        .concat(
          Array.isArray(images) && images.length
            ? ['', '便签里还附了 ' + images.length + ' 张图片，请把图片里的待办和事情也一起整理进来。']
            : [],
        )
        .concat(['', '请按要求输出 JSON。'])
        .join('\n'),
      images,
      maxTokens: 700,
      timeoutMs: 120_000,
    });
    const parsed = parseOrganized(raw, Date.parse(nowIso), text);
    if (!parsed) return { ok: false, reason: 'unparsed', todos: [], notes: [] };
    return { ok: true, todos: parsed.todos, notes: parsed.notes };
  };

  const handler = async (req, res) => {
    let url = null;
    try {
      url = new URL((req && req.url) || '/', 'http://dsh.internal');
    } catch (error) {
      url = new URL('http://dsh.internal/');
    }
    const pathname = url.pathname || '';
    const tail = pathname.startsWith(API_PREFIX) ? pathname.slice(API_PREFIX.length) : pathname;
    const method = (req && req.method) || 'GET';

    try {
      if (method === 'GET' && (tail === '/commands' || tail === '/commands/')) {
        const since = Number(url.searchParams.get('since') || 0) || 0;
        const items = queue.filter((item) => item.id > since);
        return sendJson(res, 200, { ok: true, seq, items });
      }
      if (method === 'GET' && (tail === '/status' || tail === '/status/')) {
        return sendJson(res, 200, { ok: true, at: Date.now(), sessions: feedSnapshot() });
      }
      if (method === 'POST' && (tail === '/summary' || tail === '/summary/')) {
        const body = await readJson(req);
        const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
        if (!sessionId) return sendJson(res, 200, { ok: false, reason: 'no-session', line: '', points: [] });
        const provider = typeof body.provider === 'string' ? body.provider : '';
        const model = typeof body.model === 'string' ? body.model : '';
        if (!provider || !model) {
          return sendJson(res, 200, { ok: false, reason: 'no-model', line: '', points: [] });
        }
        const result = await summarize({ provider, model }, sessionId, typeof body.title === 'string' ? body.title : '');
        return sendJson(res, 200, result);
      }
      if (method === 'POST' && (tail === '/organize' || tail === '/organize/')) {
        /* 图片是 base64，body 比平时大得多，单独放宽读取上限 */
        const body = await readJson(req, 40_000_000);
        const text = typeof body.text === 'string' ? body.text : '';
        const rawImages = Array.isArray(body.images) ? body.images : [];
        if (!text.trim() && !rawImages.length) return sendJson(res, 200, { ok: false, reason: 'empty', todos: [], notes: [] });
        const provider = typeof body.provider === 'string' ? body.provider : '';
        const model = typeof body.model === 'string' ? body.model : '';
        if (!provider || !model) return sendJson(res, 200, { ok: false, reason: 'no-model', todos: [], notes: [] });
        try {
          const prepared = await prepareImages(provider, model, rawImages);
          if (!prepared.ok) {
            return sendJson(res, 200, { ok: false, reason: prepared.reason, message: prepared.message || '', todos: [], notes: [] });
          }
          const result = await organize({ provider, model }, clip(text, 4000), {
            nowIso: typeof body.now === 'string' ? body.now : '',
            local: typeof body.local === 'string' ? body.local : '',
            tomorrow: typeof body.tomorrow === 'string' ? body.tomorrow : '',
          }, prepared.refs);
          return sendJson(res, 200, result);
        } catch (error) {
          return sendJson(res, 200, { ok: false, reason: 'error', message: String((error && error.message) || error), todos: [], notes: [] });
        }
      }
      if (method === 'GET' && (tail === '/diag' || tail === '/diag/')) {
        const llm = typeof ctx.get === 'function' ? ctx.get('llm') : null;
        const keys = llm ? Object.keys(llm).filter((k) => typeof llm[k] === 'function') : [];
        const proto = llm ? Object.getOwnPropertyNames(Object.getPrototypeOf(llm) || {}).filter((k) => typeof llm[k] === 'function') : [];
        let providers = null;
        try {
          providers = await Promise.resolve(llm && llm.listProviders && llm.listProviders());
        } catch (error) {
          providers = String(error && error.message);
        }
        return sendJson(res, 200, { ok: true, keys, proto, providers });
      }
      if (method === 'POST' && (tail === '/activity' || tail === '/activity/')) {
        const body = await readJson(req);
        const ids = Array.isArray(body.sessions) ? body.sessions.slice(0, 12) : [];
        /* 浏览器自己的「多久算卡住」阈值（默认 4 分钟），跟着请求带过来 */
        const stallMs =
          typeof body.stallMs === 'number' && isFinite(body.stallMs) && body.stallMs > 0 ? body.stallMs : 240000;
        const sessions = {};
        await Promise.all(
          ids.map(async (id) => {
            const key = String(id);
            const age = await quietFor(ctx, key);
            const result = await stallAgeOfTree(key, age, stallMs, new Set());
            if (typeof result === 'number' && isFinite(result)) sessions[key] = Math.max(0, Math.round(result));
          }),
        );
        return sendJson(res, 200, { ok: true, sessions });
      }
      if (method === 'GET' && (tail === '/models' || tail === '/models/')) {
        const models = await listModels(ctx);
        return sendJson(res, 200, { ok: true, models });
      }
      if (method === 'GET' && (tail === '/tool' || tail === '/tool/')) {
        return sendJson(res, 200, { ok: true, emote: emoteToolOn });
      }
      if (method === 'POST' && (tail === '/tool' || tail === '/tool/')) {
        const body = await readJson(req);
        const next = body && body.emote === true;
        emoteToolOn = next;
        writeEmoteTool(next);
        applyEmoteTool();
        return sendJson(res, 200, { ok: true, emote: emoteToolOn });
      }
      if (method === 'GET' && (tail === '/health' || tail === '/health/')) {
        return sendJson(res, 200, { ok: true, llm: Boolean(currentRoute(ctx)) });
      }
      return sendJson(res, 404, { ok: false, reason: 'not-found' });
    } catch (error) {
      return sendJson(res, 200, {
        ok: false,
        reason: 'error',
        message: String((error && error.message) || error),
        line: '',
        points: [],
      });
    }
  };

  const dropTool = () => {
    if (!toolOff) return;
    const off = toolOff;
    toolOff = null;
    try {
      off();
    } catch (error) {
      /* ignore */
    }
  };

  const registerEmoteTool = (tools) =>
    tools.register(
      {
        name: 'junimo_emote',
        description:
          'Make the Stardew Valley Junimo pet in the corner react. Reach for it when it genuinely helps: the user seems tired or frustrated (comfort them), a todo in the note is about to come due (nudge them), a task just finished, something surprising happened. Not after every message — once per meaningful moment at most. The pet shows the emote bubble and may chirp; `note` leaves a one-line caption beside it.',
        parameters: {
          type: 'object',
          properties: {
            emote: {
              type: 'string',
              enum: ['alert', 'question', 'heart', 'sleep', 'happy', 'x', 'note', 'angry', 'blush', 'pause', 'sad', 'game'],
              description: 'Which emote bubble to show.',
            },
            sound: {
              type: 'string',
              enum: ['none', 'alert', 'done', 'hello', 'error'],
              description: 'Which chirp to play. Defaults to none.',
            },
            note: {
              type: 'string',
              description: 'Optional one-line caption shown next to the pet (<= 40 chars).',
            },
          },
          required: ['emote'],
          additionalProperties: false,
        },
        output: {
          schema: {
            type: 'object',
            properties: { ok: { type: 'boolean' }, emote: { type: 'string' } },
            required: ['ok'],
            additionalProperties: true,
          },
          render(_args, value) {
            return [{ type: 'text', text: value && value.ok ? `祝尼魔做了个 ${value.emote} 的表情。` : '祝尼魔没反应。' }];
          },
        },
        async execute(args) {
          const emote = typeof args.emote === 'string' ? args.emote : 'note';
          const sound = typeof args.sound === 'string' ? args.sound : 'none';
          const note = typeof args.note === 'string' ? clip(args.note, 60) : '';
          push({ kind: 'emote', emote, sound, note });
          return { ok: true, emote };
        },
      },
      {},
    );

  /* 开关变了就立刻生效：开 → 注册；关 → 注销（工具列表里没有它 = 不占 token） */
  const applyEmoteTool = () => {
    const tools = typeof ctx.get === 'function' ? ctx.get('tools') : null;
    if (!tools || typeof tools.register !== 'function') {
      dropTool();
      return false;
    }
    if (emoteToolOn && !toolOff) {
      try {
        const off = registerEmoteTool(tools);
        toolOff = typeof off === 'function' ? off : null;
      } catch (error) {
        toolOff = null;
        return false;
      }
    } else if (!emoteToolOn) {
      dropTool();
    }
    return emoteToolOn;
  };

  return {
    route: { kind: 'prefix', path: API_PREFIX, handler },
    /* index.js 在 apply 里调一次；返回的是「插件卸载时把工具摘掉」 */
    registerTools: () => {
      applyEmoteTool();
      return dropTool;
    },
    push,
    /* 给测试用：直接看/改开关 */
    emoteToolOn: () => emoteToolOn,
    /* 给测试用：当前监视到的会话状态 */
    status: feedSnapshot,
  };
}
