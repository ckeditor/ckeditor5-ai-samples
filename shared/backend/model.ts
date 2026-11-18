import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createXai } from '@ai-sdk/xai';
import type { LanguageModel } from 'ai';

// The providers the agent can run on. Each is given the API key explicitly (`MODEL_API_KEY`), rather than reading its
// own environment variable. For Amazon Bedrock that is a Bedrock API key; its region comes from the standard
// `AWS_REGION` variable. To add a provider, install its AI SDK provider package and add an entry here.
const PROVIDERS = {
  openai: createOpenAI,
  anthropic: createAnthropic,
  xai: createXai,
  google: createGoogleGenerativeAI,
  'amazon-bedrock': createAmazonBedrock,
};

/** The model of the agent, from `MODEL_PROVIDER`, `MODEL` and `MODEL_API_KEY` in `.env`. */
export function createModel(provider: string, modelId: string, apiKey: string): Exclude<LanguageModel, string> {
  if (!Object.hasOwn(PROVIDERS, provider)) {
    throw new Error(`Unsupported MODEL_PROVIDER "${provider}". Supported: ${Object.keys(PROVIDERS).join(', ')}.`);
  }

  return PROVIDERS[provider as keyof typeof PROVIDERS]({ apiKey })(modelId);
}
