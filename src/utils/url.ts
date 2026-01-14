import type { InternalAxiosRequestConfig } from 'axios';

/** Removes trailing slashes from a URL. */
function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

/**
 * Rewrites the request config to use the target URL in baseURL mode.
 * Sets config.baseURL to the target URL.
 */
export function rewriteBaseURL(
  config: InternalAxiosRequestConfig,
  targetUrl: string
): InternalAxiosRequestConfig {
  config.baseURL = stripTrailingSlash(targetUrl);
  return config;
}

/**
 * Rewrites the request config to use the target URL in absolute mode.
 * Combines target URL with the request path.
 */
export function rewriteAbsoluteURL(
  config: InternalAxiosRequestConfig,
  targetUrl: string
): InternalAxiosRequestConfig {
  const normalizedTarget = stripTrailingSlash(targetUrl);
  const path = config.url || '';

  // Handle absolute URLs in config.url
  if (path.startsWith('http://') || path.startsWith('https://')) {
    // Replace the origin part, keeping the path
    try {
      const originalUrl = new URL(path);
      const targetParsed = new URL(normalizedTarget);
      config.url = `${targetParsed.origin}${originalUrl.pathname}${originalUrl.search}${originalUrl.hash}`;
    } catch {
      // If parsing fails, just use the path as-is
      config.url = joinPaths(normalizedTarget, path);
    }
  } else {
    // Relative path - join with target
    config.url = joinPaths(normalizedTarget, path);
  }

  // Clear baseURL to avoid conflicts
  config.baseURL = undefined;

  return config;
}

/**
 * Joins a base URL with a path, handling slashes correctly.
 * Preserves query strings and fragments.
 */
function joinPaths(base: string, path: string): string {
  if (!path) {
    return base;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${stripTrailingSlash(base)}${normalizedPath}`;
}

/**
 * Extracts path and query from a URL string.
 */
export function extractPathAndQuery(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    // Not a valid absolute URL, return as-is
    return url;
  }
}
