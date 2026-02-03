/**
 * Unit tests for URL Normalizer
 *
 * Tests the normalize() function against requirements:
 * - 5.1: Remove fragment identifier (hash)
 * - 5.2: Normalize trailing slashes consistently
 * - 5.3: Sort query parameters alphabetically by key
 * - 5.4: Convert scheme and domain to lowercase
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { normalize, urlNormalizer, UrlNormalizerImpl } from './url-normalizer';

describe('URL Normalizer', () => {
  describe('normalize function', () => {
    describe('Requirement 5.1: Remove fragment identifier (hash)', () => {
      it('should remove fragment from URL', () => {
        expect(normalize('https://example.com/page#section')).toBe(
          'https://example.com/page'
        );
      });

      it('should remove fragment with complex hash', () => {
        expect(normalize('https://example.com/page#section-1-2-3')).toBe(
          'https://example.com/page'
        );
      });

      it('should handle URL with only hash', () => {
        expect(normalize('https://example.com/#')).toBe('https://example.com/');
      });

      it('should handle URL with hash and query params', () => {
        expect(normalize('https://example.com/page?a=1#section')).toBe(
          'https://example.com/page?a=1'
        );
      });
    });

    describe('Requirement 5.2: Normalize trailing slashes', () => {
      it('should remove trailing slash from path', () => {
        expect(normalize('https://example.com/page/')).toBe(
          'https://example.com/page'
        );
      });

      it('should keep trailing slash for root path', () => {
        expect(normalize('https://example.com/')).toBe('https://example.com/');
      });

      it('should handle URL without trailing slash', () => {
        expect(normalize('https://example.com/page')).toBe(
          'https://example.com/page'
        );
      });

      it('should remove multiple trailing slashes', () => {
        // URL class normalizes multiple slashes in path
        expect(normalize('https://example.com/page//')).toBe(
          'https://example.com/page'
        );
      });

      it('should handle deep paths with trailing slash', () => {
        expect(normalize('https://example.com/a/b/c/')).toBe(
          'https://example.com/a/b/c'
        );
      });
    });

    describe('Requirement 5.3: Sort query parameters alphabetically', () => {
      it('should sort query parameters by key', () => {
        expect(normalize('https://example.com/page?z=1&a=2&m=3')).toBe(
          'https://example.com/page?a=2&m=3&z=1'
        );
      });

      it('should handle single query parameter', () => {
        expect(normalize('https://example.com/page?foo=bar')).toBe(
          'https://example.com/page?foo=bar'
        );
      });

      it('should handle empty query string', () => {
        expect(normalize('https://example.com/page?')).toBe(
          'https://example.com/page'
        );
      });

      it('should handle duplicate keys', () => {
        const result = normalize('https://example.com/page?b=2&a=1&b=3');
        // Both b values should be preserved, sorted by key
        expect(result).toBe('https://example.com/page?a=1&b=2&b=3');
      });

      it('should handle query params with special characters', () => {
        expect(normalize('https://example.com/page?name=John%20Doe&age=30')).toBe(
          'https://example.com/page?age=30&name=John+Doe'
        );
      });
    });

    describe('Requirement 5.4: Convert scheme and domain to lowercase', () => {
      it('should lowercase the scheme', () => {
        expect(normalize('HTTPS://example.com/page')).toBe(
          'https://example.com/page'
        );
      });

      it('should lowercase the domain', () => {
        expect(normalize('https://EXAMPLE.COM/page')).toBe(
          'https://example.com/page'
        );
      });

      it('should lowercase both scheme and domain', () => {
        expect(normalize('HTTP://WWW.EXAMPLE.COM/Page')).toBe(
          'http://www.example.com/Page'
        );
      });

      it('should preserve case in path', () => {
        expect(normalize('https://example.com/Page/SubPage')).toBe(
          'https://example.com/Page/SubPage'
        );
      });

      it('should preserve case in query values', () => {
        expect(normalize('https://example.com/page?Name=John')).toBe(
          'https://example.com/page?Name=John'
        );
      });
    });

    describe('Combined normalization', () => {
      it('should apply all normalization rules together', () => {
        expect(
          normalize('HTTPS://EXAMPLE.COM/page/?z=1&a=2#section')
        ).toBe('https://example.com/page?a=2&z=1');
      });

      it('should handle complex URLs', () => {
        expect(
          normalize(
            'HTTP://WWW.EXAMPLE.COM/path/to/page/?query=value&another=test#hash'
          )
        ).toBe('http://www.example.com/path/to/page?another=test&query=value');
      });
    });

    describe('Edge cases', () => {
      it('should throw error for empty string', () => {
        expect(() => normalize('')).toThrow('URL cannot be empty');
      });

      it('should throw error for whitespace-only string', () => {
        expect(() => normalize('   ')).toThrow('URL cannot be empty');
      });

      it('should throw error for invalid URL', () => {
        expect(() => normalize('not-a-url')).toThrow('Invalid URL');
      });

      it('should handle URL with port', () => {
        expect(normalize('https://example.com:8080/page')).toBe(
          'https://example.com:8080/page'
        );
      });

      it('should handle URL with username and password', () => {
        // Note: URL class includes auth info, but we don't include it in normalized output
        // This is intentional as auth info shouldn't be part of deduplication
        const result = normalize('https://user:pass@example.com/page');
        expect(result).toBe('https://example.com/page');
      });

      it('should handle URL with encoded characters in path', () => {
        expect(normalize('https://example.com/path%20with%20spaces')).toBe(
          'https://example.com/path%20with%20spaces'
        );
      });

      it('should handle localhost URLs', () => {
        expect(normalize('http://localhost:3000/api')).toBe(
          'http://localhost:3000/api'
        );
      });

      it('should handle IP address URLs', () => {
        expect(normalize('http://192.168.1.1/page')).toBe(
          'http://192.168.1.1/page'
        );
      });
    });
  });

  describe('UrlNormalizerImpl class', () => {
    it('should normalize URLs using the class instance', () => {
      const normalizer = new UrlNormalizerImpl();
      expect(normalizer.normalize('https://EXAMPLE.COM/page#hash')).toBe(
        'https://example.com/page'
      );
    });
  });

  describe('urlNormalizer singleton', () => {
    it('should normalize URLs using the singleton', () => {
      expect(urlNormalizer.normalize('https://EXAMPLE.COM/page#hash')).toBe(
        'https://example.com/page'
      );
    });
  });

  /**
   * Property-Based Tests for URL Normalizer
   *
   * **Property 3: URL normalization idempotence**
   * **Validates: Requirements 5.1, 5.2, 5.3, 5.4**
   *
   * For any URL, normalizing it twice SHALL produce the same result as
   * normalizing it once (removing fragments, lowercasing scheme/domain,
   * sorting query params, normalizing trailing slashes)
   */
  describe('Property-Based Tests', () => {
    /**
     * Custom arbitrary for generating valid URLs
     * Generates URLs with various combinations of:
     * - Schemes (http, https)
     * - Domains (with optional subdomains)
     * - Paths (with optional segments)
     * - Query parameters (with optional multiple params)
     * - Fragments (optional)
     */
    const validUrlArbitrary = fc
      .record({
        scheme: fc.constantFrom('http', 'https', 'HTTP', 'HTTPS', 'Http', 'Https'),
        subdomain: fc.option(
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), {
            minLength: 1,
            maxLength: 10,
          }),
          { nil: undefined }
        ),
        domain: fc.stringOf(
          fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')),
          { minLength: 3, maxLength: 15 }
        ),
        tld: fc.constantFrom('com', 'org', 'net', 'io', 'co', 'dev'),
        port: fc.option(fc.integer({ min: 1, max: 65535 }), { nil: undefined }),
        pathSegments: fc.array(
          fc.stringOf(
            fc.constantFrom(
              ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'.split(
                ''
              )
            ),
            { minLength: 1, maxLength: 20 }
          ),
          { minLength: 0, maxLength: 5 }
        ),
        trailingSlash: fc.boolean(),
        queryParams: fc.array(
          fc.record({
            key: fc.stringOf(
              fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')),
              { minLength: 1, maxLength: 10 }
            ),
            value: fc.stringOf(
              fc.constantFrom(
                ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(
                  ''
                )
              ),
              { minLength: 1, maxLength: 20 }
            ),
          }),
          { minLength: 0, maxLength: 5 }
        ),
        fragment: fc.option(
          fc.stringOf(
            fc.constantFrom(
              ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'.split(
                ''
              )
            ),
            { minLength: 1, maxLength: 20 }
          ),
          { nil: undefined }
        ),
      })
      .map((parts) => {
        // Build the URL from parts
        let url = `${parts.scheme}://`;

        // Add subdomain if present
        if (parts.subdomain) {
          url += `${parts.subdomain}.`;
        }

        // Add domain and TLD
        url += `${parts.domain}.${parts.tld}`;

        // Add port if present
        if (parts.port !== undefined) {
          url += `:${parts.port}`;
        }

        // Add path
        if (parts.pathSegments.length > 0) {
          url += '/' + parts.pathSegments.join('/');
        }

        // Add trailing slash if specified and there's a path
        if (parts.trailingSlash) {
          url += '/';
        } else if (parts.pathSegments.length === 0) {
          // Root path always needs a slash
          url += '/';
        }

        // Add query parameters
        if (parts.queryParams.length > 0) {
          const queryString = parts.queryParams
            .map((p) => `${p.key}=${p.value}`)
            .join('&');
          url += `?${queryString}`;
        }

        // Add fragment if present
        if (parts.fragment) {
          url += `#${parts.fragment}`;
        }

        return url;
      });

    describe('Property 3: URL normalization idempotence', () => {
      /**
       * **Validates: Requirements 5.1, 5.2, 5.3, 5.4**
       *
       * For any valid URL, normalizing it twice should produce the same
       * result as normalizing it once. This property ensures that the
       * normalize function is idempotent.
       */
      it('should be idempotent: normalize(normalize(url)) === normalize(url)', () => {
        fc.assert(
          fc.property(validUrlArbitrary, (url) => {
            const normalizedOnce = normalize(url);
            const normalizedTwice = normalize(normalizedOnce);

            // The key property: normalizing twice equals normalizing once
            expect(normalizedTwice).toBe(normalizedOnce);
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Additional idempotence test with real-world URL patterns
       * Tests URLs that are more representative of actual web URLs
       */
      it('should be idempotent for real-world URL patterns', () => {
        const realWorldUrls = [
          'https://example.com',
          'https://www.example.com/',
          'HTTPS://EXAMPLE.COM/page',
          'http://sub.domain.example.com/path/to/page/',
          'https://example.com/page?z=1&a=2&m=3',
          'https://example.com/page?query=value#section',
          'HTTP://WWW.EXAMPLE.COM/PATH/?B=2&A=1#HASH',
          'https://example.com:8080/api/v1/users',
          'https://example.com/search?q=hello+world&page=1',
          'https://example.com/path/to/resource/?foo=bar&baz=qux#anchor',
        ];

        for (const url of realWorldUrls) {
          const normalizedOnce = normalize(url);
          const normalizedTwice = normalize(normalizedOnce);
          expect(normalizedTwice).toBe(normalizedOnce);
        }
      });

      /**
       * Test that normalization is stable across multiple applications
       * Applying normalize N times should always equal applying it once
       */
      it('should be stable across multiple normalizations', () => {
        fc.assert(
          fc.property(validUrlArbitrary, fc.integer({ min: 2, max: 10 }), (url, times) => {
            let result = normalize(url);
            const firstNormalization = result;

            // Apply normalize multiple times
            for (let i = 1; i < times; i++) {
              result = normalize(result);
            }

            // All subsequent normalizations should equal the first
            expect(result).toBe(firstNormalization);
          }),
          { numRuns: 100 }
        );
      });
    });

    describe('Property 3 sub-properties: Individual normalization rules', () => {
      /**
       * **Validates: Requirement 5.1**
       * Fragments should always be removed after normalization
       */
      it('should always remove fragments (Requirement 5.1)', () => {
        fc.assert(
          fc.property(validUrlArbitrary, (url) => {
            const normalized = normalize(url);
            // Normalized URL should never contain a fragment
            expect(normalized).not.toContain('#');
          }),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirement 5.4**
       * Scheme and domain should always be lowercase after normalization
       */
      it('should always lowercase scheme and domain (Requirement 5.4)', () => {
        fc.assert(
          fc.property(validUrlArbitrary, (url) => {
            const normalized = normalize(url);
            const parsedUrl = new URL(normalized);

            // Protocol should be lowercase
            expect(parsedUrl.protocol).toBe(parsedUrl.protocol.toLowerCase());

            // Hostname should be lowercase
            expect(parsedUrl.hostname).toBe(parsedUrl.hostname.toLowerCase());
          }),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirement 5.3**
       * Query parameters should be sorted alphabetically by key
       */
      it('should always sort query parameters alphabetically (Requirement 5.3)', () => {
        fc.assert(
          fc.property(validUrlArbitrary, (url) => {
            const normalized = normalize(url);
            const parsedUrl = new URL(normalized);
            const params = Array.from(parsedUrl.searchParams.keys());

            // Check that keys are sorted
            const sortedParams = [...params].sort();
            expect(params).toEqual(sortedParams);
          }),
          { numRuns: 100 }
        );
      });

      /**
       * **Validates: Requirement 5.2**
       * Trailing slashes should be normalized consistently
       * (removed from paths except root)
       */
      it('should normalize trailing slashes consistently (Requirement 5.2)', () => {
        fc.assert(
          fc.property(validUrlArbitrary, (url) => {
            const normalized = normalize(url);
            const parsedUrl = new URL(normalized);
            const pathname = parsedUrl.pathname;

            // If pathname is just "/", it should stay as "/"
            // Otherwise, it should not end with "/"
            if (pathname !== '/') {
              expect(pathname.endsWith('/')).toBe(false);
            }
          }),
          { numRuns: 100 }
        );
      });
    });
  });
});
