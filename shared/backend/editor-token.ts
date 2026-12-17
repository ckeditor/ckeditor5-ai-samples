import { SignJWT } from 'jose';

const TOKEN_LIFETIME_SECONDS = 60 * 60;

export function signEditorToken(
  { environmentId, accessKey }: { environmentId: string; accessKey: string },
  user: { id: string; name: string },
): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);

  return new SignJWT({ user: { name: user.name }, auth: { collaboration: { '*': { role: 'writer' } } } })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setAudience(environmentId)
    .setSubject(user.id)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + TOKEN_LIFETIME_SECONDS)
    .sign(new TextEncoder().encode(accessKey));
}
