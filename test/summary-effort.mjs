/* 摘要那次模型调用（宿主侧）：不连 DSH、不联网。
   盯的是三件事：摘要额度是用户定的 800；推理模型能关思考就关掉，免得额度被思考用光；
   关不掉（或适配器不认这个档位）时退回去照常调用，并且失败要把原因说清楚。 */
import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import { createJunimoHost, SUMMARY_MAX_TOKENS } from '../host.js';

const results = [];
const check = (ok, label, detail) => {
  results.push({ ok, label });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + label + (ok || !detail ? '' : '  ← ' + detail));
};

const makeCtx = (options) => {
  const opts = options || {};
  const calls = [];
  const ctx = {
    effect: (fn) => fn(),
    on: () => {},
    get(name) {
      if (name === 'llm') {
        const llm = {
          stream: (request) => {
            calls.push(request);
            return (async function* () {
              if (opts.rejectEffort && request.reasoningEffort !== undefined) {
                throw new Error('unsupported reasoningEffort for this model');
              }
              if (opts.thinkingOnly) {
                yield { type: 'finish', reason: { kind: 'max-tokens' } };
                return;
              }
              yield { type: 'text-delta', text: '{"line":"改了摘要额度","points":["只关思考"]}' };
              yield { type: 'finish', reason: { kind: 'stop' } };
            })();
          },
        };
        if (opts.efforts !== undefined) {
          llm.resolveModelInfo = async () => ({ reasoning: { efforts: opts.efforts } });
        }
        return llm;
      }
      if (name === 'sessionQuery') {
        return {
          readSurface: async () => ({
            events: [{ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '我把额度调成了 220。' }] } } }],
          }),
        };
      }
      return undefined;
    },
    webServer: { register: () => () => {} },
  };
  const host = createJunimoHost(ctx, {});
  return { host, calls };
};

const postSummary = async (host) => {
  const req = new EventEmitter();
  req.method = 'POST';
  req.url = '/api/junimo-pet/summary';
  req.destroy = () => {};
  const out = { body: '' };
  const res = { setHeader() {}, end(text) { out.body = text; return Promise.resolve(); } };
  const pending = host.route.handler(req, res);
  process.nextTick(() => {
    req.emit('data', Buffer.from(JSON.stringify({ sessionId: 'session-x', provider: 'fake', model: 'thinker' })));
    req.emit('end');
  });
  await pending;
  return JSON.parse(out.body || '{}');
};

/* 1. 声明了思考档位：挑最省的一档（off 优先），额度仍然是 220 */
{
  const { host, calls } = makeCtx({ efforts: [{ id: 'high' }, { id: 'low' }, { id: 'off' }] });
  const answer = await postSummary(host);
  check(answer.ok === true && answer.line === '改了摘要额度', '带思考档位的模型照常出摘要', JSON.stringify(answer));
  check(calls.length === 1 && calls[0].reasoningEffort === 'off', '挑最省的一档（off）传进去', JSON.stringify(calls.map((c) => c.reasoningEffort)));
  check(calls[0].maxTokens === SUMMARY_MAX_TOKENS && SUMMARY_MAX_TOKENS >= 800, '摘要额度够推理模型把思考写完', String(calls[0].maxTokens));
}

/* 2. 没有 off：退而求其次挑第一档，仍然能出摘要 */
{
  const { host, calls } = makeCtx({ efforts: [{ id: 'minimal' }, { id: 'high' }] });
  const answer = await postSummary(host);
  check(answer.ok === true, '没有 off 时也能出摘要', JSON.stringify(answer));
  check(calls.length === 1 && calls[0].reasoningEffort === 'minimal', '挑 minimal 这一档', JSON.stringify(calls.map((c) => c.reasoningEffort)));
}

/* 3. 适配器不认这个档位：去掉档位再试一次，不要因为这事让摘要失败 */
{
  const { host, calls } = makeCtx({ efforts: [{ id: 'off' }], rejectEffort: true });
  const answer = await postSummary(host);
  check(answer.ok === true, '档位被拒时自动退回不带档位', JSON.stringify(answer));
  check(calls.length === 2 && calls[0].reasoningEffort === 'off' && calls[1].reasoningEffort === undefined, '第一次带档位、第二次不带', JSON.stringify(calls.map((c) => c.reasoningEffort)));
}

/* 4. 老版本 DSH 没有 resolveModelInfo：什么都不传，照旧调用 */
{
  const { host, calls } = makeCtx({});
  const answer = await postSummary(host);
  check(answer.ok === true, '问不到模型信息时照旧出摘要', JSON.stringify(answer));
  check(calls.length === 1 && calls[0].reasoningEffort === undefined, '没有档位信息就不传', JSON.stringify(calls.map((c) => c.reasoningEffort)));
}

/* 5. 思考还是把额度吃光了：失败原因要说清楚，别静默 */
{
  const { host, calls } = makeCtx({ efforts: [{ id: 'high' }], thinkingOnly: true });
  const answer = await postSummary(host);
  check(answer.ok === false && answer.reason === 'error', '思考吃光额度时报失败', JSON.stringify(answer));
  check(String(answer.message || '').indexOf('max-tokens') >= 0, '失败原因里写清是额度被思考用完了', JSON.stringify(answer.message));
  check(calls.length === 1, '这种错误不重试，别多打一次请求', String(calls.length));
}

const failed = results.filter((r) => !r.ok);
console.log(failed.length ? 'FAILED ' + failed.length + ' / ' + results.length : 'OK  摘要调用的思考档位与额度全部通过');
process.exit(failed.length ? 1 : 0);
