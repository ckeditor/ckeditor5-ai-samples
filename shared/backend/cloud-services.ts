import { createHmac } from 'node:crypto';

export type CloudServicesApiConfig = {
  url: string;
  environmentId: string;
  apiSecret: string;
};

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
    body: payload || null,
  });
}

export function signCloudServicesRequest(apiSecret: string, method: string, path: string, timestamp: number, payload: string): string {
  return createHmac('sha256', apiSecret).update(`${method}${path}${timestamp}${payload}`).digest('hex');
}
