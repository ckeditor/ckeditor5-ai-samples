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

export function cloudServicesOrigin(webSocketUrl: string): string {
  const { protocol, host } = new URL(webSocketUrl);

  return `${protocol === 'ws:' ? 'http:' : 'https:'}//${host}`;
}

function exit(message: string): never {
  console.error(message);
  process.exit(1);
}
