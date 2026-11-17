import { SignJWT } from 'jose';

const TOKEN_LIFETIME_SECONDS = 60 * 60;

/**
 * The token of the editor in the browser, for real-time collaboration. The editor fetches it from `/token`. It names the
 * person, who becomes a user of the document, and lets them write in every document of the environment.
 *
 * @see https://ckeditor.com/docs/cs/latest/developer-resources/security/token-endpoint.html
 */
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
