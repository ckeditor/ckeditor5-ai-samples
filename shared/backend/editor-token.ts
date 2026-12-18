import { SignJWT } from 'jose';

type Environment = { environmentId: string; accessKey: string };
type User = { id: string; name: string };

const TOKEN_LIFETIME_SECONDS = 60 * 60;

export function signEditorToken(environment: Environment, user: User, aiPermissions: readonly string[] = []): Promise<string> {
  const ai = aiPermissions.length ? { ai: { permissions: [...aiPermissions] } } : {};

  return signToken(environment, user, { collaboration: { '*': { role: 'writer' } }, ...ai });
}

export function signAiToken(environment: Environment, user: User, permissions: readonly string[]): Promise<string> {
  return signToken(environment, user, { ai: { permissions: [...permissions] } });
}

function signToken({ environmentId, accessKey }: Environment, user: User, auth: Record<string, unknown>): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);

  return new SignJWT({ user: { name: user.name }, auth })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setAudience(environmentId)
    .setSubject(user.id)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + TOKEN_LIFETIME_SECONDS)
    .sign(new TextEncoder().encode(accessKey));
}
