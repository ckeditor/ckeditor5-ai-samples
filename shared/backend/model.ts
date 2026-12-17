import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createXai } from '@ai-sdk/xai';
import type { LanguageModel } from 'ai';

const PROVIDERS = {
  openai: createOpenAI,
  anthropic: createAnthropic,
  xai: createXai,
  google: createGoogleGenerativeAI,
  'amazon-bedrock': createAmazonBedrock,
};

export function createModel(provider: string, modelId: string, apiKey: string): Exclude<LanguageModel, string> {
  if (!Object.hasOwn(PROVIDERS, provider)) {
    throw new Error(`Unsupported MODEL_PROVIDER "${provider}". Supported: ${Object.keys(PROVIDERS).join(', ')}.`);
  }

  return PROVIDERS[provider as keyof typeof PROVIDERS]({ apiKey })(modelId);
}
