/**
 * URL Normalizer
 *
 * Normalizes URLs for consistent comparison and deduplication.
 *
 * Requirements:
 * - 5.1: Remove fragment identifier (hash)
 * - 5.2: Normalize trailing slashes consistently
 * - 5.3: Sort query parameters alphabetically by key
 * - 5.4: Convert scheme and domain to lowercase
 */

/**
 * Interface for URL normalization
 */
export interface UrlNormalizer {
  normalize(url: string): string;
}

/**
 * Normalizes a URL for consistent comparison and deduplication.
 *
 * Normalization rules:
 * 1. Remove fragment identifier (everything after #)
 * 2. Convert scheme and domain to lowercase
 * 3. Sort query parameters alphabetically by key
 * 4. Normalize trailing slashes (remove trailing slash from paths, except for root)
 * 5. Decode percent-encoded characters where safe
 *
 * @param url - The URL to normalize
 * @returns The normalized URL string
 * @throws Error if the URL is invalid
 */
export function normalize(url: string): string {
  // Handle empty or whitespace-only strings
  if (!url || !url.trim()) {
    throw new Error('URL cannot be empty');
  }

  // Parse the URL using Node.js URL class
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(`Invalid URL: ${url}`);
  }

  // 5.4: Convert scheme and domain to lowercase
  // The URL class already lowercases the protocol and hostname
  const protocol = parsedUrl.protocol.toLowerCase();
  const hostname = parsedUrl.hostname.toLowerCase();

  // Get port (only include if non-default)
  const port = parsedUrl.port;

  // 5.3: Sort query parameters alphabetically by key
  const searchParams = new URLSearchParams(parsedUrl.search);
  const sortedParams = new URLSearchParams();

  // Get unique keys, sort them, and rebuild the params
  const keys = Array.from(new Set(searchParams.keys())).sort();
  for (const key of keys) {
    // Get all values for this key (handles duplicate keys)
    const values = searchParams.getAll(key);
    for (const value of values) {
      sortedParams.append(key, value);
    }
  }

  // 5.2: Normalize trailing slashes
  // Rule: Remove trailing slash from paths, except for root path "/"
  let pathname = parsedUrl.pathname;

  // Decode percent-encoded characters in pathname where safe
  try {
    pathname = decodeURIComponent(pathname);
    // Re-encode to ensure consistent encoding
    pathname = encodeURIComponent(pathname)
      // Restore path separators
      .replace(/%2F/g, '/')
      // Restore common safe characters
      .replace(/%40/g, '@')
      .replace(/%3A/g, ':')
      .replace(/%24/g, '$')
      .replace(/%2C/g, ',')
      .replace(/%3B/g, ';')
      .replace(/%2B/g, '+')
      .replace(/%21/g, '!')
      .replace(/%2A/g, '*')
      .replace(/%27/g, "'")
      .replace(/%28/g, '(')
      .replace(/%29/g, ')');
  } catch {
    // If decoding fails, use the original pathname
    pathname = parsedUrl.pathname;
  }

  // Remove all trailing slashes unless it's the root path
  while (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }

  // 5.1: Remove fragment identifier (hash)
  // We simply don't include the hash in the reconstructed URL

  // Reconstruct the URL
  let normalizedUrl = `${protocol}//${hostname}`;

  // Add port if present
  if (port) {
    normalizedUrl += `:${port}`;
  }

  // Add pathname
  normalizedUrl += pathname;

  // Add sorted query string if present
  const sortedSearch = sortedParams.toString();
  if (sortedSearch) {
    normalizedUrl += `?${sortedSearch}`;
  }

  return normalizedUrl;
}

/**
 * URL Normalizer class implementation
 */
export class UrlNormalizerImpl implements UrlNormalizer {
  normalize(url: string): string {
    return normalize(url);
  }
}

/**
 * Default URL normalizer instance
 */
export const urlNormalizer: UrlNormalizer = new UrlNormalizerImpl();
