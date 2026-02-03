/**
 * Domain Policy Validator
 *
 * Validates URLs against domain policies using registrable domain matching.
 *
 * Requirements:
 * - 4.1: Compute Registrable_Domain using the tldts library
 * - 4.2: When allowSubdomains is true, allow URLs with matching registrable domain
 * - 4.3: When allowSubdomains is false, require exact domain match
 * - 4.4: Reject URLs with different registrable domain than baseUrl
 * - 4.5: Reject non-http or non-https schemes
 * - 4.7: Reject binary file extensions
 */

import { parse, ParsedResult } from 'tldts';

/**
 * Interface for Domain Policy Validator
 */
export interface DomainPolicyValidator {
  isAllowed(url: string, baseUrl: string, allowSubdomains: boolean): boolean;
  getRegistrableDomain(url: string): string | null;
}

/**
 * Binary file extensions that should be rejected
 * Based on requirements 4.7 and design document
 */
const BINARY_EXTENSIONS: Set<string> = new Set([
  // Images
  'jpg',
  'jpeg',
  'png',
  'gif',
  'svg',
  'webp',
  'ico',
  'bmp',
  'tiff',
  'tif',
  // Documents
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  // Archives
  'zip',
  'tar',
  'gz',
  'rar',
  '7z',
  // Executables
  'exe',
  'dmg',
  'msi',
  'app',
  // Media
  'mp4',
  'mp3',
  'avi',
  'mov',
  'wmv',
  'flv',
  'mkv',
  'wav',
  'ogg',
  'webm',
]);

/**
 * Allowed URL schemes
 */
const ALLOWED_SCHEMES: Set<string> = new Set(['http:', 'https:']);

/**
 * Extracts the registrable domain from a URL using tldts library.
 *
 * The registrable domain is the effective top-level domain plus one label.
 * Example: docs.example.com → example.com
 *
 * @param url - The URL to extract the registrable domain from
 * @returns The registrable domain, or null if it cannot be determined
 */
export function getRegistrableDomain(url: string): string | null {
  if (!url || !url.trim()) {
    return null;
  }

  try {
    const parsedUrl = new URL(url);
    const hostname = parsedUrl.hostname;

    // Use tldts to parse the hostname
    const result: ParsedResult = parse(hostname);

    // Return the domain (registrable domain)
    // tldts returns the domain property which is the registrable domain
    return result.domain || null;
  } catch {
    return null;
  }
}

/**
 * Extracts the full hostname from a URL.
 *
 * @param url - The URL to extract the hostname from
 * @returns The hostname, or null if it cannot be determined
 */
function getHostname(url: string): string | null {
  if (!url || !url.trim()) {
    return null;
  }

  try {
    const parsedUrl = new URL(url);
    return parsedUrl.hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Extracts the scheme (protocol) from a URL.
 *
 * @param url - The URL to extract the scheme from
 * @returns The scheme (e.g., 'http:', 'https:'), or null if invalid
 */
function getScheme(url: string): string | null {
  if (!url || !url.trim()) {
    return null;
  }

  try {
    const parsedUrl = new URL(url);
    return parsedUrl.protocol.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Checks if a URL has a binary file extension.
 *
 * @param url - The URL to check
 * @returns true if the URL has a binary file extension, false otherwise
 */
function hasBinaryExtension(url: string): boolean {
  if (!url || !url.trim()) {
    return false;
  }

  try {
    const parsedUrl = new URL(url);
    const pathname = parsedUrl.pathname.toLowerCase();

    // Extract the file extension from the pathname
    const lastDotIndex = pathname.lastIndexOf('.');
    if (lastDotIndex === -1 || lastDotIndex === pathname.length - 1) {
      return false;
    }

    // Get the extension (without the dot)
    const extension = pathname.slice(lastDotIndex + 1);

    // Check if it's a binary extension
    return BINARY_EXTENSIONS.has(extension);
  } catch {
    return false;
  }
}

/**
 * Validates if a URL is allowed based on domain policy.
 *
 * Validation rules:
 * 1. URL must have http or https scheme (Requirement 4.5)
 * 2. URL must not have a binary file extension (Requirement 4.7)
 * 3. URL's registrable domain must match baseUrl's registrable domain (Requirement 4.4)
 * 4. If allowSubdomains is false, exact hostname match is required (Requirement 4.3)
 * 5. If allowSubdomains is true, any subdomain of the same registrable domain is allowed (Requirement 4.2)
 *
 * @param url - The URL to validate
 * @param baseUrl - The base URL to compare against
 * @param allowSubdomains - Whether to allow subdomains of the base URL
 * @returns true if the URL is allowed, false otherwise
 */
export function isAllowed(url: string, baseUrl: string, allowSubdomains: boolean): boolean {
  // Validate inputs
  if (!url || !url.trim() || !baseUrl || !baseUrl.trim()) {
    return false;
  }

  // Requirement 4.5: Check scheme - only http and https are allowed
  const scheme = getScheme(url);
  if (!scheme || !ALLOWED_SCHEMES.has(scheme)) {
    return false;
  }

  // Requirement 4.7: Check for binary file extensions
  if (hasBinaryExtension(url)) {
    return false;
  }

  // Requirement 4.1: Get registrable domains using tldts
  const urlRegistrableDomain = getRegistrableDomain(url);
  const baseRegistrableDomain = getRegistrableDomain(baseUrl);

  // If we can't determine registrable domains, reject
  if (!urlRegistrableDomain || !baseRegistrableDomain) {
    return false;
  }

  // Requirement 4.4: Registrable domains must match
  if (urlRegistrableDomain.toLowerCase() !== baseRegistrableDomain.toLowerCase()) {
    return false;
  }

  // Requirement 4.3: If allowSubdomains is false, require exact hostname match
  if (!allowSubdomains) {
    const urlHostname = getHostname(url);
    const baseHostname = getHostname(baseUrl);

    if (!urlHostname || !baseHostname) {
      return false;
    }

    return urlHostname === baseHostname;
  }

  // Requirement 4.2: If allowSubdomains is true, any subdomain is allowed
  // (registrable domain already matches at this point)
  return true;
}

/**
 * Domain Policy Validator class implementation
 */
export class DomainPolicyValidatorImpl implements DomainPolicyValidator {
  isAllowed(url: string, baseUrl: string, allowSubdomains: boolean): boolean {
    return isAllowed(url, baseUrl, allowSubdomains);
  }

  getRegistrableDomain(url: string): string | null {
    return getRegistrableDomain(url);
  }
}

/**
 * Default domain policy validator instance
 */
export const domainValidator: DomainPolicyValidator = new DomainPolicyValidatorImpl();
