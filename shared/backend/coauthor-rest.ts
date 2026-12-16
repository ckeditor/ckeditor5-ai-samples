import { SignJWT, type JWTPayload } from 'jose';

/** Your environment in Cloud Services, from `.env`. */
export type CoauthorEnvironment = {
  /** The address of Cloud Services, such as `https://your-organization.cke-cs.com`. */
  url: string;
  environmentId: string;
  accessKey: string;
};

/** Who works in a Coauthor session. Its edits, comments and suggestions carry this name. */
export type CoauthorActor = { id: string; name: string };

/** The working copy of a session: its HTML, and how many writes it has had. */
export type WorkingCopy = {
  html: string;
  workingCopyVersion: number;
};

/** A REST call to Coauthor. It returns the parsed JSON answer, and throws on an HTTP error. */
export type CoauthorRequest = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => Promise<T>;

/** The standard Coauthor tools for reading, checking and editing a document (without `apply`, `finish`, or comment writes). */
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

/** The address of Coauthor in your environment. The REST paths and `/mcp` come after it. */
export function toolkitUrl({ url, environmentId }: CoauthorEnvironment): string {
  return new URL(`/toolkit/v1/environments/${environmentId}`, url).href;
}

/**
 * Signs a backend token with the access key of the environment. `claims` says what the token allows, for example
 * `{ auth: { toolkit: { permissions, documents } } }`.
 */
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

/** Returns the function that calls the REST API of Coauthor with the token that `getToken` gives. */
export function createCoauthorRequest(environment: CoauthorEnvironment, getToken: () => Promise<string>): CoauthorRequest {
  const baseUrl = toolkitUrl(environment);

  return async <T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' },
      // oxlint-disable-next-line unicorn/no-invalid-fetch-options -- a GET call passes no body, so `body` is null.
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

/**
 * Applies a Coauthor session, retrying when Coauthor writes a large change in chunks (`409 apply-unfinished`).
 */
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
