import { createHmac } from 'node:crypto';

/** What the REST API of Cloud Services needs: the address, the environment, and the API secret that signs each call. */
export type CloudServicesApiConfig = {
  /** The address of Cloud Services, such as `https://your-organization.cke-cs.com`. */
  url: string;
  environmentId: string;
  apiSecret: string;
};

/**
 * Calls the REST API v5 of Cloud Services, signed with the API secret (`X-CS-Timestamp` and `X-CS-Signature`). `path`
 * comes after `/api/v5/<environment>`, such as `/collaborations`. Returns the response as it is, so the caller decides
 * which statuses are fine.
 */
export function callCloudServicesApi(
  { url, environmentId, apiSecret }: CloudServicesApiConfig,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<Response> {
  const fullPath = `/api/v5/${environmentId}${path}`;
  const payload = body === undefined ? '' : JSON.stringify(body);
  const timestamp = Date.now();

  return fetch(new URL(fullPath, url), {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-CS-Timestamp': String(timestamp),
      'X-CS-Signature': signCloudServicesRequest(apiSecret, method, fullPath, timestamp, payload),
    },
    // oxlint-disable-next-line unicorn/no-invalid-fetch-options -- a GET call passes no body, so `body` is null.
    body: payload || null,
  });
}

/** The signature of one call: an HMAC-SHA256 of the method, the path, the timestamp and the body, with the API secret. */
export function signCloudServicesRequest(apiSecret: string, method: string, path: string, timestamp: number, payload: string): string {
  return createHmac('sha256', apiSecret).update(`${method}${path}${timestamp}${payload}`).digest('hex');
}
