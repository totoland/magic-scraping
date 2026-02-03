/**
 * Unit tests for Domain Policy Validator
 *
 * Tests the domain validation logic for URL filtering during discovery.
 *
 * Requirements tested:
 * - 4.1: Compute Registrable_Domain using the tldts library
 * - 4.2: When allowSubdomains is true, allow URLs with matching registrable domain
 * - 4.3: When allowSubdomains is false, require exact domain match
 * - 4.4: Reject URLs with different registrable domain than baseUrl
 * - 4.5: Reject non-http or non-https schemes
 * - 4.7: Reject binary file extensions
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  isAllowed,
  getRegistrableDomain,
  domainValidator,
  DomainPolicyValidatorImpl,
} from './domain-validator';

describe('Domain Policy Validator', () => {
  describe('getRegistrableDomain', () => {
    it('should extract registrable domain from simple URL', () => {
      expect(getRegistrableDomain('https://example.com')).toBe('example.com');
    });

    it('should extract registrable domain from URL with subdomain', () => {
      expect(getRegistrableDomain('https://docs.example.com')).toBe('example.com');
    });

    it('should extract registrable domain from URL with multiple subdomains', () => {
      expect(getRegistrableDomain('https://api.docs.example.com/path')).toBe('example.com');
    });

    it('should extract registrable domain from URL with path', () => {
      expect(getRegistrableDomain('https://example.com/path/to/page')).toBe('example.com');
    });

    it('should extract registrable domain from URL with query params', () => {
      expect(getRegistrableDomain('https://example.com?foo=bar')).toBe('example.com');
    });

    it('should handle .co.uk TLD correctly', () => {
      expect(getRegistrableDomain('https://www.example.co.uk')).toBe('example.co.uk');
    });

    it('should handle .com.au TLD correctly', () => {
      expect(getRegistrableDomain('https://shop.example.com.au')).toBe('example.com.au');
    });

    it('should return null for empty string', () => {
      expect(getRegistrableDomain('')).toBeNull();
    });

    it('should return null for whitespace-only string', () => {
      expect(getRegistrableDomain('   ')).toBeNull();
    });

    it('should return null for invalid URL', () => {
      expect(getRegistrableDomain('not-a-url')).toBeNull();
    });

    it('should return null for localhost', () => {
      // localhost doesn't have a registrable domain
      expect(getRegistrableDomain('http://localhost:3000')).toBeNull();
    });

    it('should return null for IP address', () => {
      // IP addresses don't have registrable domains
      expect(getRegistrableDomain('http://192.168.1.1')).toBeNull();
    });
  });

  describe('isAllowed - Scheme validation (Requirement 4.5)', () => {
    const baseUrl = 'https://example.com';

    it('should allow http scheme', () => {
      expect(isAllowed('http://example.com/page', baseUrl, true)).toBe(true);
    });

    it('should allow https scheme', () => {
      expect(isAllowed('https://example.com/page', baseUrl, true)).toBe(true);
    });

    it('should reject mailto scheme', () => {
      expect(isAllowed('mailto:user@example.com', baseUrl, true)).toBe(false);
    });

    it('should reject tel scheme', () => {
      expect(isAllowed('tel:+1234567890', baseUrl, true)).toBe(false);
    });

    it('should reject javascript scheme', () => {
      expect(isAllowed('javascript:void(0)', baseUrl, true)).toBe(false);
    });

    it('should reject ftp scheme', () => {
      expect(isAllowed('ftp://example.com/file', baseUrl, true)).toBe(false);
    });

    it('should reject file scheme', () => {
      expect(isAllowed('file:///path/to/file', baseUrl, true)).toBe(false);
    });

    it('should reject data scheme', () => {
      expect(isAllowed('data:text/html,<h1>Hello</h1>', baseUrl, true)).toBe(false);
    });
  });

  describe('isAllowed - Binary extension validation (Requirement 4.7)', () => {
    const baseUrl = 'https://example.com';

    // Image extensions
    it('should reject .jpg files', () => {
      expect(isAllowed('https://example.com/image.jpg', baseUrl, true)).toBe(false);
    });

    it('should reject .jpeg files', () => {
      expect(isAllowed('https://example.com/image.jpeg', baseUrl, true)).toBe(false);
    });

    it('should reject .png files', () => {
      expect(isAllowed('https://example.com/image.png', baseUrl, true)).toBe(false);
    });

    it('should reject .gif files', () => {
      expect(isAllowed('https://example.com/image.gif', baseUrl, true)).toBe(false);
    });

    it('should reject .svg files', () => {
      expect(isAllowed('https://example.com/image.svg', baseUrl, true)).toBe(false);
    });

    // Document extensions
    it('should reject .pdf files', () => {
      expect(isAllowed('https://example.com/document.pdf', baseUrl, true)).toBe(false);
    });

    it('should reject .doc files', () => {
      expect(isAllowed('https://example.com/document.doc', baseUrl, true)).toBe(false);
    });

    it('should reject .docx files', () => {
      expect(isAllowed('https://example.com/document.docx', baseUrl, true)).toBe(false);
    });

    it('should reject .xls files', () => {
      expect(isAllowed('https://example.com/spreadsheet.xls', baseUrl, true)).toBe(false);
    });

    it('should reject .xlsx files', () => {
      expect(isAllowed('https://example.com/spreadsheet.xlsx', baseUrl, true)).toBe(false);
    });

    // Archive extensions
    it('should reject .zip files', () => {
      expect(isAllowed('https://example.com/archive.zip', baseUrl, true)).toBe(false);
    });

    it('should reject .tar files', () => {
      expect(isAllowed('https://example.com/archive.tar', baseUrl, true)).toBe(false);
    });

    it('should reject .gz files', () => {
      expect(isAllowed('https://example.com/archive.gz', baseUrl, true)).toBe(false);
    });

    // Executable extensions
    it('should reject .exe files', () => {
      expect(isAllowed('https://example.com/program.exe', baseUrl, true)).toBe(false);
    });

    it('should reject .dmg files', () => {
      expect(isAllowed('https://example.com/installer.dmg', baseUrl, true)).toBe(false);
    });

    // Media extensions
    it('should reject .mp4 files', () => {
      expect(isAllowed('https://example.com/video.mp4', baseUrl, true)).toBe(false);
    });

    it('should reject .mp3 files', () => {
      expect(isAllowed('https://example.com/audio.mp3', baseUrl, true)).toBe(false);
    });

    it('should reject .avi files', () => {
      expect(isAllowed('https://example.com/video.avi', baseUrl, true)).toBe(false);
    });

    it('should reject .mov files', () => {
      expect(isAllowed('https://example.com/video.mov', baseUrl, true)).toBe(false);
    });

    // Should allow non-binary extensions
    it('should allow .html files', () => {
      expect(isAllowed('https://example.com/page.html', baseUrl, true)).toBe(true);
    });

    it('should allow .htm files', () => {
      expect(isAllowed('https://example.com/page.htm', baseUrl, true)).toBe(true);
    });

    it('should allow URLs without extensions', () => {
      expect(isAllowed('https://example.com/page', baseUrl, true)).toBe(true);
    });

    it('should allow URLs with trailing slash', () => {
      expect(isAllowed('https://example.com/page/', baseUrl, true)).toBe(true);
    });

    // Case insensitivity
    it('should reject binary extensions case-insensitively', () => {
      expect(isAllowed('https://example.com/image.JPG', baseUrl, true)).toBe(false);
      expect(isAllowed('https://example.com/image.PNG', baseUrl, true)).toBe(false);
      expect(isAllowed('https://example.com/document.PDF', baseUrl, true)).toBe(false);
    });
  });

  describe('isAllowed - Domain matching with allowSubdomains=true (Requirements 4.2, 4.4)', () => {
    const baseUrl = 'https://example.com';

    it('should allow same domain', () => {
      expect(isAllowed('https://example.com/page', baseUrl, true)).toBe(true);
    });

    it('should allow subdomain of same registrable domain', () => {
      expect(isAllowed('https://docs.example.com/page', baseUrl, true)).toBe(true);
    });

    it('should allow multiple levels of subdomains', () => {
      expect(isAllowed('https://api.docs.example.com/page', baseUrl, true)).toBe(true);
    });

    it('should allow www subdomain', () => {
      expect(isAllowed('https://www.example.com/page', baseUrl, true)).toBe(true);
    });

    it('should reject different registrable domain', () => {
      expect(isAllowed('https://other-site.com/page', baseUrl, true)).toBe(false);
    });

    it('should reject similar but different domain', () => {
      expect(isAllowed('https://example.org/page', baseUrl, true)).toBe(false);
    });

    it('should reject domain that contains base domain as substring', () => {
      expect(isAllowed('https://notexample.com/page', baseUrl, true)).toBe(false);
    });

    it('should reject domain that is substring of base domain', () => {
      expect(isAllowed('https://ample.com/page', baseUrl, true)).toBe(false);
    });
  });

  describe('isAllowed - Domain matching with allowSubdomains=false (Requirement 4.3)', () => {
    const baseUrl = 'https://example.com';

    it('should allow exact domain match', () => {
      expect(isAllowed('https://example.com/page', baseUrl, false)).toBe(true);
    });

    it('should reject subdomain when allowSubdomains is false', () => {
      expect(isAllowed('https://docs.example.com/page', baseUrl, false)).toBe(false);
    });

    it('should reject www subdomain when allowSubdomains is false', () => {
      expect(isAllowed('https://www.example.com/page', baseUrl, false)).toBe(false);
    });

    it('should reject different domain', () => {
      expect(isAllowed('https://other-site.com/page', baseUrl, false)).toBe(false);
    });

    it('should allow exact match with different path', () => {
      expect(isAllowed('https://example.com/different/path', baseUrl, false)).toBe(true);
    });

    it('should allow exact match with query params', () => {
      expect(isAllowed('https://example.com/page?foo=bar', baseUrl, false)).toBe(true);
    });
  });

  describe('isAllowed - Subdomain base URL scenarios', () => {
    const baseUrl = 'https://docs.example.com';

    it('should allow same subdomain', () => {
      expect(isAllowed('https://docs.example.com/page', baseUrl, true)).toBe(true);
    });

    it('should allow different subdomain with allowSubdomains=true', () => {
      expect(isAllowed('https://api.example.com/page', baseUrl, true)).toBe(true);
    });

    it('should allow root domain with allowSubdomains=true', () => {
      expect(isAllowed('https://example.com/page', baseUrl, true)).toBe(true);
    });

    it('should reject different subdomain with allowSubdomains=false', () => {
      expect(isAllowed('https://api.example.com/page', baseUrl, false)).toBe(false);
    });

    it('should reject root domain with allowSubdomains=false', () => {
      expect(isAllowed('https://example.com/page', baseUrl, false)).toBe(false);
    });
  });

  describe('isAllowed - Edge cases', () => {
    const baseUrl = 'https://example.com';

    it('should return false for empty URL', () => {
      expect(isAllowed('', baseUrl, true)).toBe(false);
    });

    it('should return false for whitespace-only URL', () => {
      expect(isAllowed('   ', baseUrl, true)).toBe(false);
    });

    it('should return false for empty baseUrl', () => {
      expect(isAllowed('https://example.com', '', true)).toBe(false);
    });

    it('should return false for invalid URL', () => {
      expect(isAllowed('not-a-url', baseUrl, true)).toBe(false);
    });

    it('should return false for invalid baseUrl', () => {
      expect(isAllowed('https://example.com', 'not-a-url', true)).toBe(false);
    });

    it('should handle URLs with ports', () => {
      expect(isAllowed('https://example.com:8080/page', baseUrl, true)).toBe(true);
    });

    it('should handle URLs with authentication', () => {
      expect(isAllowed('https://user:pass@example.com/page', baseUrl, true)).toBe(true);
    });

    it('should handle URLs with fragments (hash)', () => {
      expect(isAllowed('https://example.com/page#section', baseUrl, true)).toBe(true);
    });

    it('should handle URLs with complex query strings', () => {
      expect(isAllowed('https://example.com/page?a=1&b=2&c=3', baseUrl, true)).toBe(true);
    });
  });

  describe('isAllowed - Special TLDs', () => {
    it('should handle .co.uk domains correctly', () => {
      const baseUrl = 'https://example.co.uk';
      expect(isAllowed('https://example.co.uk/page', baseUrl, true)).toBe(true);
      expect(isAllowed('https://www.example.co.uk/page', baseUrl, true)).toBe(true);
      expect(isAllowed('https://other.co.uk/page', baseUrl, true)).toBe(false);
    });

    it('should handle .com.au domains correctly', () => {
      const baseUrl = 'https://example.com.au';
      expect(isAllowed('https://example.com.au/page', baseUrl, true)).toBe(true);
      expect(isAllowed('https://shop.example.com.au/page', baseUrl, true)).toBe(true);
      expect(isAllowed('https://other.com.au/page', baseUrl, true)).toBe(false);
    });

    it('should handle .gov.uk domains correctly', () => {
      const baseUrl = 'https://service.gov.uk';
      expect(isAllowed('https://service.gov.uk/page', baseUrl, true)).toBe(true);
      expect(isAllowed('https://other.gov.uk/page', baseUrl, true)).toBe(false);
    });
  });

  describe('DomainPolicyValidatorImpl class', () => {
    const validator = new DomainPolicyValidatorImpl();

    it('should implement isAllowed correctly', () => {
      expect(validator.isAllowed('https://example.com/page', 'https://example.com', true)).toBe(
        true
      );
      expect(validator.isAllowed('https://other.com/page', 'https://example.com', true)).toBe(
        false
      );
    });

    it('should implement getRegistrableDomain correctly', () => {
      expect(validator.getRegistrableDomain('https://docs.example.com')).toBe('example.com');
      expect(validator.getRegistrableDomain('invalid')).toBeNull();
    });
  });

  describe('domainValidator default instance', () => {
    it('should be a valid DomainPolicyValidator instance', () => {
      expect(domainValidator).toBeDefined();
      expect(typeof domainValidator.isAllowed).toBe('function');
      expect(typeof domainValidator.getRegistrableDomain).toBe('function');
    });

    it('should work correctly', () => {
      expect(domainValidator.isAllowed('https://example.com/page', 'https://example.com', true)).toBe(
        true
      );
      expect(domainValidator.getRegistrableDomain('https://docs.example.com')).toBe('example.com');
    });
  });

  /**
   * Property-Based Tests for Domain Policy Validator
   *
   * **Property 4: Domain policy enforcement**
   * **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.7**
   *
   * For any discovered URL and source configuration, the URL SHALL be included
   * if and only if it matches the domain policy (registrable domain match with
   * subdomain rules, http/https scheme only, no binary extensions)
   */
  describe('Property-Based Tests', () => {
    /**
     * Binary file extensions that should always be rejected
     */
    const BINARY_EXTENSIONS = [
      'jpg', 'jpeg', 'png', 'gif', 'svg', 'webp', 'ico', 'bmp', 'tiff', 'tif',
      'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
      'zip', 'tar', 'gz', 'rar', '7z',
      'exe', 'dmg', 'msi', 'app',
      'mp4', 'mp3', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'wav', 'ogg', 'webm',
    ];

    /**
     * Non-http/https schemes that should always be rejected
     */
    const INVALID_SCHEMES = ['mailto', 'tel', 'javascript', 'ftp', 'file', 'data', 'ws', 'wss'];

    /**
     * Valid TLDs for generating realistic URLs
     */
    const VALID_TLDS = ['com', 'org', 'net', 'io', 'co', 'dev', 'co.uk', 'com.au', 'gov.uk'];

    /**
     * Arbitrary for generating valid domain names (lowercase letters only)
     */
    const domainNameArb = fc.stringOf(
      fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')),
      { minLength: 3, maxLength: 12 }
    );

    /**
     * Arbitrary for generating optional subdomains
     */
    const subdomainArb = fc.option(
      fc.stringOf(
        fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')),
        { minLength: 2, maxLength: 8 }
      ),
      { nil: undefined }
    );

    /**
     * Arbitrary for generating path segments
     */
    const pathSegmentArb = fc.stringOf(
      fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'.split('')),
      { minLength: 1, maxLength: 15 }
    );

    /**
     * Arbitrary for generating valid HTTP/HTTPS URLs with matching registrable domain
     */
    const validUrlWithMatchingDomainArb = fc.record({
      scheme: fc.constantFrom('http', 'https'),
      subdomain: subdomainArb,
      domain: domainNameArb,
      tld: fc.constantFrom(...VALID_TLDS),
      pathSegments: fc.array(pathSegmentArb, { minLength: 0, maxLength: 4 }),
      queryParams: fc.array(
        fc.record({
          key: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 1, maxLength: 8 }),
          value: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 1, maxLength: 10 }),
        }),
        { minLength: 0, maxLength: 3 }
      ),
    }).map(parts => {
      let url = `${parts.scheme}://`;
      if (parts.subdomain) {
        url += `${parts.subdomain}.`;
      }
      url += `${parts.domain}.${parts.tld}`;
      if (parts.pathSegments.length > 0) {
        url += '/' + parts.pathSegments.join('/');
      }
      if (parts.queryParams.length > 0) {
        url += '?' + parts.queryParams.map(p => `${p.key}=${p.value}`).join('&');
      }
      return {
        url,
        domain: parts.domain,
        tld: parts.tld,
        subdomain: parts.subdomain,
        scheme: parts.scheme,
      };
    });

    /**
     * Arbitrary for generating URLs with non-http/https schemes
     */
    const invalidSchemeUrlArb = fc.record({
      scheme: fc.constantFrom(...INVALID_SCHEMES),
      domain: domainNameArb,
      tld: fc.constantFrom(...VALID_TLDS),
    }).map(parts => {
      if (parts.scheme === 'mailto') {
        return `mailto:user@${parts.domain}.${parts.tld}`;
      } else if (parts.scheme === 'tel') {
        return `tel:+1234567890`;
      } else if (parts.scheme === 'javascript') {
        return `javascript:void(0)`;
      } else if (parts.scheme === 'data') {
        return `data:text/html,<h1>Hello</h1>`;
      } else {
        return `${parts.scheme}://${parts.domain}.${parts.tld}/path`;
      }
    });

    /**
     * Arbitrary for generating URLs with binary file extensions
     */
    const binaryExtensionUrlArb = fc.record({
      scheme: fc.constantFrom('http', 'https'),
      subdomain: subdomainArb,
      domain: domainNameArb,
      tld: fc.constantFrom(...VALID_TLDS),
      filename: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 3, maxLength: 10 }),
      extension: fc.constantFrom(...BINARY_EXTENSIONS),
    }).map(parts => {
      let url = `${parts.scheme}://`;
      if (parts.subdomain) {
        url += `${parts.subdomain}.`;
      }
      url += `${parts.domain}.${parts.tld}/${parts.filename}.${parts.extension}`;
      return {
        url,
        domain: parts.domain,
        tld: parts.tld,
      };
    });

    /**
     * Arbitrary for generating URLs with different registrable domains
     */
    const differentDomainUrlArb = fc.record({
      scheme: fc.constantFrom('http', 'https'),
      subdomain: subdomainArb,
      domain1: domainNameArb,
      domain2: domainNameArb,
      tld: fc.constantFrom(...VALID_TLDS),
      pathSegments: fc.array(pathSegmentArb, { minLength: 0, maxLength: 3 }),
    }).filter(parts => parts.domain1 !== parts.domain2) // Ensure domains are different
    .map(parts => {
      let url = `${parts.scheme}://`;
      if (parts.subdomain) {
        url += `${parts.subdomain}.`;
      }
      url += `${parts.domain1}.${parts.tld}`;
      if (parts.pathSegments.length > 0) {
        url += '/' + parts.pathSegments.join('/');
      }
      return {
        url,
        urlDomain: parts.domain1,
        baseDomain: parts.domain2,
        tld: parts.tld,
      };
    });

    describe('Property 4: Domain policy enforcement', () => {
      /**
       * **Validates: Requirements 4.5**
       *
       * URLs with non-http/https schemes should ALWAYS be rejected,
       * regardless of domain matching or subdomain settings.
       */
      it('should always reject URLs with non-http/https schemes', () => {
        fc.assert(
          fc.property(
            invalidSchemeUrlArb,
            domainNameArb,
            fc.constantFrom(...VALID_TLDS),
            fc.boolean(),
            (invalidUrl, domain, tld, allowSubdomains) => {
              const baseUrl = `https://${domain}.${tld}`;
              
              // Non-http/https schemes should always be rejected
              expect(isAllowed(invalidUrl, baseUrl, allowSubdomains)).toBe(false);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirements 4.7**
       *
       * URLs with binary file extensions should ALWAYS be rejected,
       * regardless of domain matching or subdomain settings.
       */
      it('should always reject URLs with binary file extensions', () => {
        fc.assert(
          fc.property(
            binaryExtensionUrlArb,
            fc.boolean(),
            (urlData, allowSubdomains) => {
              // Use the same domain for base URL to ensure domain matches
              const baseUrl = `https://${urlData.domain}.${urlData.tld}`;
              
              // Binary extensions should always be rejected even with matching domain
              expect(isAllowed(urlData.url, baseUrl, allowSubdomains)).toBe(false);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirements 4.4**
       *
       * URLs with different registrable domains should ALWAYS be rejected,
       * regardless of subdomain settings.
       */
      it('should always reject URLs with different registrable domains', () => {
        fc.assert(
          fc.property(
            differentDomainUrlArb,
            fc.boolean(),
            (urlData, allowSubdomains) => {
              const baseUrl = `https://${urlData.baseDomain}.${urlData.tld}`;
              
              // Different registrable domains should always be rejected
              expect(isAllowed(urlData.url, baseUrl, allowSubdomains)).toBe(false);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirements 4.3**
       *
       * When allowSubdomains=false, only exact hostname matches should be allowed.
       * Any subdomain (even www) should be rejected.
       */
      it('should reject subdomains when allowSubdomains=false', () => {
        fc.assert(
          fc.property(
            validUrlWithMatchingDomainArb.filter(data => data.subdomain !== undefined),
            (urlData) => {
              // Base URL without subdomain
              const baseUrl = `https://${urlData.domain}.${urlData.tld}`;
              
              // When allowSubdomains is false, URLs with subdomains should be rejected
              expect(isAllowed(urlData.url, baseUrl, false)).toBe(false);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirements 4.2**
       *
       * When allowSubdomains=true, any subdomain of the same registrable domain
       * should be allowed.
       */
      it('should allow subdomains when allowSubdomains=true', () => {
        fc.assert(
          fc.property(
            validUrlWithMatchingDomainArb,
            (urlData) => {
              // Base URL (may or may not have subdomain)
              const baseUrl = `https://${urlData.domain}.${urlData.tld}`;
              
              // When allowSubdomains is true, any subdomain should be allowed
              expect(isAllowed(urlData.url, baseUrl, true)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirements 4.2, 4.3**
       *
       * When allowSubdomains=false, exact hostname matches should be allowed.
       */
      it('should allow exact hostname match when allowSubdomains=false', () => {
        fc.assert(
          fc.property(
            validUrlWithMatchingDomainArb.filter(data => data.subdomain === undefined),
            (urlData) => {
              // Base URL matches exactly (no subdomain)
              const baseUrl = `https://${urlData.domain}.${urlData.tld}`;
              
              // Exact hostname match should be allowed even with allowSubdomains=false
              expect(isAllowed(urlData.url, baseUrl, false)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.7**
       *
       * Comprehensive property: A URL is allowed if and only if:
       * 1. It has http or https scheme
       * 2. It does not have a binary file extension
       * 3. Its registrable domain matches the base URL's registrable domain
       * 4. If allowSubdomains=false, the hostname must match exactly
       */
      it('should correctly enforce all domain policy rules together', () => {
        fc.assert(
          fc.property(
            validUrlWithMatchingDomainArb,
            fc.boolean(),
            (urlData, allowSubdomains) => {
              const baseUrl = `https://${urlData.domain}.${urlData.tld}`;
              const result = isAllowed(urlData.url, baseUrl, allowSubdomains);
              
              // URL has valid scheme (http/https) - checked by generator
              // URL has no binary extension - checked by generator
              // Registrable domain matches - checked by generator
              
              // The only variable is subdomain matching
              if (!allowSubdomains && urlData.subdomain !== undefined) {
                // Subdomain present but not allowed
                expect(result).toBe(false);
              } else {
                // Either subdomains allowed, or no subdomain present
                expect(result).toBe(true);
              }
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Property 4 sub-properties: Edge cases and special scenarios', () => {
      /**
       * Test that http and https are both valid schemes
       */
      it('should accept both http and https schemes for valid URLs', () => {
        fc.assert(
          fc.property(
            domainNameArb,
            fc.constantFrom(...VALID_TLDS),
            fc.constantFrom('http', 'https'),
            fc.boolean(),
            (domain, tld, scheme, allowSubdomains) => {
              const url = `${scheme}://${domain}.${tld}/page`;
              const baseUrl = `https://${domain}.${tld}`;
              
              expect(isAllowed(url, baseUrl, allowSubdomains)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test case insensitivity of binary extensions
       */
      it('should reject binary extensions case-insensitively', () => {
        fc.assert(
          fc.property(
            domainNameArb,
            fc.constantFrom(...VALID_TLDS),
            fc.constantFrom(...BINARY_EXTENSIONS),
            fc.constantFrom('lowercase', 'uppercase', 'mixed'),
            fc.boolean(),
            (domain, tld, ext, caseType, allowSubdomains) => {
              let extension: string;
              if (caseType === 'lowercase') {
                extension = ext.toLowerCase();
              } else if (caseType === 'uppercase') {
                extension = ext.toUpperCase();
              } else {
                // Mixed case
                extension = ext.split('').map((c, i) => i % 2 === 0 ? c.toUpperCase() : c.toLowerCase()).join('');
              }
              
              const url = `https://${domain}.${tld}/file.${extension}`;
              const baseUrl = `https://${domain}.${tld}`;
              
              expect(isAllowed(url, baseUrl, allowSubdomains)).toBe(false);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test URLs with ports - should still work correctly
       */
      it('should handle URLs with ports correctly', () => {
        fc.assert(
          fc.property(
            domainNameArb,
            fc.constantFrom(...VALID_TLDS),
            fc.integer({ min: 1, max: 65535 }),
            fc.boolean(),
            (domain, tld, port, allowSubdomains) => {
              const url = `https://${domain}.${tld}:${port}/page`;
              const baseUrl = `https://${domain}.${tld}`;
              
              expect(isAllowed(url, baseUrl, allowSubdomains)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test that URLs without file extensions are allowed
       */
      it('should allow URLs without file extensions', () => {
        fc.assert(
          fc.property(
            domainNameArb,
            fc.constantFrom(...VALID_TLDS),
            fc.array(pathSegmentArb, { minLength: 1, maxLength: 4 }),
            fc.boolean(),
            (domain, tld, pathSegments, allowSubdomains) => {
              const url = `https://${domain}.${tld}/${pathSegments.join('/')}`;
              const baseUrl = `https://${domain}.${tld}`;
              
              expect(isAllowed(url, baseUrl, allowSubdomains)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test that .html and .htm extensions are allowed (not binary)
       */
      it('should allow .html and .htm extensions', () => {
        fc.assert(
          fc.property(
            domainNameArb,
            fc.constantFrom(...VALID_TLDS),
            fc.constantFrom('html', 'htm', 'HTML', 'HTM'),
            fc.boolean(),
            (domain, tld, ext, allowSubdomains) => {
              const url = `https://${domain}.${tld}/page.${ext}`;
              const baseUrl = `https://${domain}.${tld}`;
              
              expect(isAllowed(url, baseUrl, allowSubdomains)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });
});
