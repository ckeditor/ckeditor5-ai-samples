import { SignJWT, type JWTPayload } from 'jose';

export type CoauthorEnvironment = {
  url: string;
  environmentId: string;
  accessKey: string;
};

export type CoauthorActor = { id: string; name: string };

export type WorkingCopy = {
  html: string;
  workingCopyVersion: number;
};

export type CoauthorRequest = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => Promise<T>;

export const COAUTHOR_DOCUMENT_TOOLS = [
  'getEditorGuidance',
  'readDocument',
  'readComments',
  'readSuggestions',
  'searchDocument',
  'validateHtml',
  'editDocument',
  'moveBlocks',
  'removeBlocks',
  'replaceBlocks',
  'rewriteBlocks',
  'insertBlocks',
] as const;

const TOKEN_LIFETIME_SECONDS = 60 * 60;
const DEFAULT_MAX_APPLY_ATTEMPTS = 20;

export function toolkitUrl({ url, environmentId }: CoauthorEnvironment): string {
  return new URL(`/toolkit/v1/environments/${environmentId}`, url).href;
}

export function signToolkitToken(
  { environmentId, accessKey }: CoauthorEnvironment,
  claims: JWTPayload,
  subject?: string,
): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const token = new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setAudience(environmentId)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + TOKEN_LIFETIME_SECONDS);

  return (subject ? token.setSubject(subject) : token).sign(new TextEncoder().encode(accessKey));
}

export function createCoauthorRequest(environment: CoauthorEnvironment, getToken: () => Promise<string>): CoauthorRequest {
  const baseUrl = toolkitUrl(environment);

  return async <T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' },
      body: body === undefined ? null : JSON.stringify(body),
    }).catch((error: Error) => {
      throw unreachableCoauthor(baseUrl, error);
    });

    if (!response.ok) {
      throw new Error(`Coauthor ${method} ${path} failed (HTTP ${response.status}): ${await response.text()}`);
    }

    return response.status === 204 ? undefined as T : await response.json() as T;
  };
}

export async function applySession(
  send: CoauthorRequest,
  sessionId: string,
  { endpoint = 'apply', maxAttempts = DEFAULT_MAX_APPLY_ATTEMPTS }: { endpoint?: 'apply' | 'tools/finish'; maxAttempts?: number } = {},
): Promise<void> {
  const path = `/sessions/${sessionId}/${endpoint}`;
  const body = endpoint === 'tools/finish' ? {} : undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await send<unknown>('POST', path, body);

      return;
    } catch (error) {
      if (attempt === maxAttempts || !(error instanceof Error && error.message.includes('apply-unfinished'))) {
        throw error;
      }
    }
  }
}

export function unreachableCoauthor(baseUrl: string, error: Error): Error {
  return new Error(`Could not reach Coauthor at ${baseUrl}: ${(error.cause as Error | undefined)?.message ?? error.message}`);
}
