import assert from 'node:assert/strict';
import test from 'node:test';
import { createModel } from '../backend/model.js';

test('each supported provider creates a model', () => {
  const cases = [
    ['openai', 'gpt-5.6-terra'],
    ['anthropic', 'claude-sonnet-5'],
    ['xai', 'grok-model'],
    ['google', 'gemini-model'],
    ['amazon-bedrock', 'bedrock-model'],
  ] as const;

  for (const [provider, modelId] of cases) {
    const model = createModel(provider, modelId, 'test-key');

    assert.ok(model.provider.startsWith(provider), `${provider}: ${model.provider}`);
    assert.equal(model.modelId, modelId);
  }
});

test("requests carry the given API key, not the provider's own environment variable", async t => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.ANTHROPIC_API_KEY;
  let sentKey: string | null = null;

  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = originalKey;
  });

  process.env.ANTHROPIC_API_KEY = 'provider-variable-key';
  globalThis.fetch = async (_input, init) => {
    sentKey = new Headers(init?.headers).get('x-api-key');
    throw new Error('Request captured');
  };

  await assert.rejects(async () => {
    await createModel('anthropic', 'claude-sonnet-5', 'model-key').doGenerate({
      prompt: [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }],
    });
  });

  assert.equal(sentKey, 'model-key');
});

test('Amazon Bedrock uses the given API key as a Bedrock API key, in the AWS_REGION region', async t => {
  const originalFetch = globalThis.fetch;
  const originalRegion = process.env.AWS_REGION;
  let request: { url: string; authorization: string | null } | null = null;

  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalRegion === undefined) delete process.env.AWS_REGION;
    else process.env.AWS_REGION = originalRegion;
  });

  process.env.AWS_REGION = 'eu-west-1';
  globalThis.fetch = async (input, init) => {
    request = { url: String(input), authorization: new Headers(init?.headers).get('authorization') };
    throw new Error('Request captured');
  };

  await assert.rejects(async () => {
    await createModel('amazon-bedrock', 'bedrock-model', 'model-key').doGenerate({
      prompt: [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }],
    });
  });

  assert.equal(request!.authorization, 'Bearer model-key');
  assert.ok(request!.url.includes('eu-west-1'), request!.url);
});

test('an unknown provider names the supported ones', () => {
  assert.throws(
    () => createModel('mistral', 'some-model', 'key'),
    /Unsupported MODEL_PROVIDER "mistral"\. Supported: openai, anthropic, xai, google, amazon-bedrock\./,
  );
});
