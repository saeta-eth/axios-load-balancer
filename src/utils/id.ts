/**
 * Generates a deterministic ID from a URL.
 * Uses hostname:port format, with a hash suffix for uniqueness.
 */
export function generateTargetId(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    const port = parsed.port || getDefaultPort(parsed.protocol);
    const path = parsed.pathname !== '/' ? parsed.pathname : '';

    // Create a base identifier
    let id = `${host}:${port}`;

    // If there's a non-root path, include a hash of it for uniqueness
    if (path) {
      id += `-${simpleHash(path)}`;
    }

    return id;
  } catch {
    // Fallback for invalid URLs: use a hash of the entire string
    return `target-${simpleHash(url)}`;
  }
}

/**
 * Returns the default port for a protocol.
 */
function getDefaultPort(protocol: string): string {
  switch (protocol) {
    case 'https:':
      return '443';
    case 'http:':
      return '80';
    default:
      return '0';
  }
}

/**
 * Simple hash function for generating short unique suffixes.
 * Not cryptographic, just for ID uniqueness.
 */
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36).slice(0, 6);
}
