/**
 * Reads the values in `.env` and stops with a clear message when one is missing.
 */
export function readEnv<const Name extends string>(names: readonly Name[]): Record<Name, string> {
  try {
    process.loadEnvFile();
  } catch {
    exit('There is no .env file. Copy .env.example to .env and fill in your values.');
  }

  const missing = names.filter(name => !process.env[name]);

  if (missing.length) {
    exit(`Fill in ${missing.join(', ')} in .env. .env.example says where to find each value.`);
  }

  return Object.fromEntries(names.map(name => [name, process.env[name]!])) as Record<Name, string>;
}

/**
 * The address of Cloud Services, from the WebSocket URL of the environment: `wss://…/ws` becomes `https://…`.
 * Coauthor and the editor bundle API run on the same host.
 */
export function cloudServicesOrigin(webSocketUrl: string): string {
  const { protocol, host } = new URL(webSocketUrl);

  return `${protocol === 'ws:' ? 'http:' : 'https:'}//${host}`;
}

export function toolkitUrl({ url, environmentId }: { url: string; environmentId: string }): string {
  return new URL(`/toolkit/v1/environments/${environmentId}`, url).href;
}

function exit(message: string): never {
  console.error(message);
  process.exit(1);
}
