import { describe, expect, it, vi } from 'vitest';
import { buildCriteria, createRateLimiter, handleJevRequest, mapJevResponse, sanitizeText } from './jev.ts';

const ok = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));

describe('Jev server adapter', () => {
  it('reports whether a key is configured without exposing it', async () => {
    expect(await handleJevRequest('GET', null, {})).toEqual({ status: 200, body: { enabled: false, model: 'jev-latest' } });
    const res = await handleJevRequest('GET', null, { apiKey: 'secret', model: 'jev-1' });
    expect(res.body).toEqual({ enabled: true, model: 'jev-1' });
    expect(JSON.stringify(res)).not.toContain('secret');
  });

  it('rejects bad methods, missing keys and bad input', async () => {
    expect((await handleJevRequest('PUT', null, { apiKey: 'k' })).status).toBe(405);
    expect((await handleJevRequest('POST', { text: 'hi' }, {})).status).toBe(503);
    expect((await handleJevRequest('POST', { text: '' }, { apiKey: 'k' })).status).toBe(400);
    expect((await handleJevRequest('POST', { text: 'x'.repeat(281) }, { apiKey: 'k' })).status).toBe(400);
  });

  it('asks a typed Choice over curated ids plus two Noul safety checks', async () => {
    const fetchImpl = ok({ model: 'jev-1', answers: { topic: { probabilities: { 'better-sleep': 0.8 }, confidence: 0.9 } } });
    const res = await handleJevRequest('POST', { text: "can't switch off at night" }, { apiKey: 'k', fetchImpl });
    expect(res.status).toBe(200);
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer k');
    const sent = JSON.parse(init.body as string);
    expect(sent.questions.topic.type).toBe('choice');
    expect(sent.questions.emergency.type).toBe('noul');
    expect(sent.questions.self_harm.type).toBe('noul');
    expect(Object.keys(sent.questions.topic.criteria)).toEqual(Object.keys(buildCriteria()));
  });

  it('maps probabilities to known topics and clamps safety scores', () => {
    const out = mapJevResponse(
      {
        model: 'jev-1',
        answers: {
          topic: { confidence: 0.7, probabilities: { 'better-sleep': 0.6, 'nutrient-magnesium': 0.25, invented: 0.9, none: 0.5, focus: 0.05 } },
          emergency: { noul: 3 },
          self_harm: { noul: -1 },
        },
      },
      120,
    );
    expect(out.topics).toEqual([
      { id: 'better-sleep', kind: 'concern', p: 0.6 },
      { id: 'magnesium', kind: 'nutrient', p: 0.25 },
    ]);
    expect(out.emergency).toBe(1);
    expect(out.selfHarm).toBe(0);
  });

  it('turns upstream failures and timeouts into clean errors', async () => {
    const down = vi.fn(async () => new Response('x', { status: 500 }));
    expect((await handleJevRequest('POST', { text: 'sleep' }, { apiKey: 'k', fetchImpl: down })).status).toBe(502);
    const hang: typeof fetch = (_u, init) =>
      new Promise((_r, reject) => init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    expect(await handleJevRequest('POST', { text: 'sleep' }, { apiKey: 'k', fetchImpl: hang, timeoutMs: 20 })).toEqual({
      status: 504,
      body: { error: 'Jev timed out' },
    });
  });

  it('sanitises text and rate-limits per client', () => {
    expect(sanitizeText('  hello\u0000\n world ')).toBe('hello world');
    expect(sanitizeText(42)).toBeNull();
    const allow = createRateLimiter(2, 1000);
    expect([allow('ip', 0), allow('ip', 1), allow('ip', 2), allow('other', 2), allow('ip', 1001)]).toEqual([true, true, false, true, true]);
  });
});
