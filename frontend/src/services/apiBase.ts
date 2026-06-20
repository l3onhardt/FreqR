export function apiUrl(path: string): string {
  if (!path.startsWith('/')) {
    throw new Error('apiUrl path must start with /');
  }

  return `${apiOrigin()}${path}`;
}

export function wsUrl(path: string): string {
  if (!path.startsWith('/')) {
    throw new Error('wsUrl path must start with /');
  }

  const origin = apiOrigin();
  const url = new URL(path, origin || window.location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';

  return url.toString();
}

function apiOrigin(): string {
  return import.meta.env.DEV ? 'http://127.0.0.1:3000' : '';
}
