/**
 * Approval Manager Tests
 *
 * Unit tests and property-based tests for the Approval Manager module.
 *
 * Requirements tested:
 * - 7.2: Store approved URL list in approvals.json file
 * - 7.5: Store approvals.json in the path ./storage/sources/{sourceId}/approvals.json
 * - 7.6: Return the list of approved URLs from approvals.json
 * - 7.7: Return an empty list when no approvals exist
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import {
  setApprovals,
  getApprovals,
  clearApprovals,
  hasApprovals,
  getApprovalSet,
  approvalManager,
} from './approval-manager';
import { deleteDirectory, directoryExists, fileExists } from './storage';
import { normalize } from './url-normalizer';

// Test directory path for approval tests
const TEST_SOURCE_ID = '__test_approval_source__';

describe('Approval Manager', () => {
  // Clean up test directory before and after each test
  beforeEach(async () => {
    await deleteDirectory(`sources/${TEST_SOURCE_ID}`);
  });

  afterEach(async () => {
    await deleteDirectory(`sources/${TEST_SOURCE_ID}`);
  });

  describe('setApprovals', () => {
    it('should store approved URLs', async () => {
      const urls = ['https://example.com/page1', 'https://example.com/page2'];

      await setApprovals(TEST_SOURCE_ID, urls);

      const result = await getApprovals(TEST_SOURCE_ID);
      expect(result).toHaveLength(2);
    });

    it('should normalize URLs before storing', async () => {
      const urls = ['HTTPS://EXAMPLE.COM/page', 'https://example.com/page?b=2&a=1'];

      await setApprovals(TEST_SOURCE_ID, urls);

      const result = await getApprovals(TEST_SOURCE_ID);
      expect(result).toContain('https://example.com/page');
      expect(result).toContain('https://example.com/page?a=1&b=2');
    });

    it('should remove duplicate URLs after normalization', async () => {
      const urls = [
        'https://example.com/page',
        'HTTPS://EXAMPLE.COM/page', // Same URL, different case
        'https://example.com/page#section', // Same URL with fragment
      ];

      await setApprovals(TEST_SOURCE_ID, urls);

      const result = await getApprovals(TEST_SOURCE_ID);
      expect(result).toHaveLength(1);
      expect(result[0]).toBe('https://example.com/page');
    });

    it('should overwrite existing approvals', async () => {
      await setApprovals(TEST_SOURCE_ID, ['https://example.com/old']);
      await setApprovals(TEST_SOURCE_ID, ['https://example.com/new']);

      const result = await getApprovals(TEST_SOURCE_ID);
      expect(result).toHaveLength(1);
      expect(result[0]).toBe('https://example.com/new');
    });

    it('should handle empty URL array', async () => {
      await setApprovals(TEST_SOURCE_ID, []);

      const result = await getApprovals(TEST_SOURCE_ID);
      expect(result).toEqual([]);
    });
  });

  describe('getApprovals', () => {
    it('should return empty array when no approvals exist (Requirement 7.7)', async () => {
      const result = await getApprovals(TEST_SOURCE_ID);
      expect(result).toEqual([]);
    });

    it('should return stored approvals', async () => {
      const urls = ['https://example.com/page1', 'https://example.com/page2'];
      await setApprovals(TEST_SOURCE_ID, urls);

      const result = await getApprovals(TEST_SOURCE_ID);
      expect(result).toHaveLength(2);
    });
  });

  describe('clearApprovals', () => {
    it('should remove approvals file', async () => {
      await setApprovals(TEST_SOURCE_ID, ['https://example.com/page']);
      expect(await hasApprovals(TEST_SOURCE_ID)).toBe(true);

      await clearApprovals(TEST_SOURCE_ID);

      expect(await hasApprovals(TEST_SOURCE_ID)).toBe(false);
    });

    it('should not throw error when no approvals exist', async () => {
      await expect(clearApprovals(TEST_SOURCE_ID)).resolves.not.toThrow();
    });
  });

  describe('hasApprovals', () => {
    it('should return false when no approvals exist', async () => {
      const result = await hasApprovals(TEST_SOURCE_ID);
      expect(result).toBe(false);
    });

    it('should return true when approvals exist', async () => {
      await setApprovals(TEST_SOURCE_ID, ['https://example.com/page']);

      const result = await hasApprovals(TEST_SOURCE_ID);
      expect(result).toBe(true);
    });
  });

  describe('getApprovalSet', () => {
    it('should return null when no approvals exist', async () => {
      const result = await getApprovalSet(TEST_SOURCE_ID);
      expect(result).toBeNull();
    });

    it('should return full approval set with metadata', async () => {
      const urls = ['https://example.com/page'];
      await setApprovals(TEST_SOURCE_ID, urls);

      const result = await getApprovalSet(TEST_SOURCE_ID);
      expect(result).not.toBeNull();
      expect(result?.sourceId).toBe(TEST_SOURCE_ID);
      expect(result?.approvedUrls).toHaveLength(1);
      expect(result?.approvedAt).toBeDefined();
    });
  });

  describe('ApprovalManagerImpl class', () => {
    it('should implement ApprovalManager interface', async () => {
      const urls = ['https://example.com/page'];

      await approvalManager.setApprovals(TEST_SOURCE_ID, urls);
      const result = await approvalManager.getApprovals(TEST_SOURCE_ID);

      expect(result).toHaveLength(1);
    });

    it('should support all interface methods', async () => {
      // Test setApprovals
      await approvalManager.setApprovals(TEST_SOURCE_ID, ['https://example.com/page']);

      // Test getApprovals
      const approvals = await approvalManager.getApprovals(TEST_SOURCE_ID);
      expect(approvals).toHaveLength(1);

      // Test clearApprovals
      await approvalManager.clearApprovals(TEST_SOURCE_ID);
      const clearedApprovals = await approvalManager.getApprovals(TEST_SOURCE_ID);
      expect(clearedApprovals).toEqual([]);
    });
  });
});

/**
 * Property-Based Tests for Approval Manager
 *
 * **Property 24: Approval persistence round-trip**
 * **Validates: Requirements 7.2, 7.6**
 *
 * For any set of approved URLs, storing then retrieving the approvals
 * SHALL return the same set of URLs (accounting for normalization and deduplication).
 */
describe('Property-Based Tests', () => {
  // Test directory path for property tests
  const PBT_TEST_DIR = '__pbt_approval_test__';

  // Clean up test directory before and after each test
  beforeEach(async () => {
    await deleteDirectory(`sources/${PBT_TEST_DIR}`);
  });

  afterEach(async () => {
    await deleteDirectory(`sources/${PBT_TEST_DIR}`);
  });

  /**
   * Custom arbitrary for generating valid URLs.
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

  /**
   * Custom arbitrary for generating unique source IDs for each test iteration.
   * This prevents race conditions between test iterations.
   */
  const uniqueSourceIdArbitrary = fc
    .stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
      minLength: 8,
      maxLength: 12,
    })
    .map((id) => `${PBT_TEST_DIR}_${id}`);

  /**
   * Helper function to compute expected URLs after normalization and deduplication.
   * This mirrors the behavior of the Approval Manager.
   */
  function computeExpectedUrls(urls: string[]): string[] {
    // Normalize all URLs
    const normalizedUrls = urls.map((url) => {
      try {
        return normalize(url);
      } catch {
        return url;
      }
    });

    // Remove duplicates while preserving order
    return [...new Set(normalizedUrls)];
  }

  describe('Property 24: Approval persistence round-trip', () => {
    /**
     * **Validates: Requirements 7.2, 7.6**
     *
     * For any set of approved URLs, storing then retrieving the approvals
     * SHALL return the same set of URLs (accounting for normalization and deduplication).
     */
    it('should persist and retrieve the same set of URLs after normalization and deduplication', async () => {
      await fc.assert(
        fc.asyncProperty(
          uniqueSourceIdArbitrary,
          fc.array(validUrlArbitrary, { minLength: 1, maxLength: 20 }),
          async (sourceId, urls) => {
            // Compute expected URLs after normalization and deduplication
            const expectedUrls = computeExpectedUrls(urls);

            // Store the approvals
            await setApprovals(sourceId, urls);

            // Retrieve the approvals
            const retrievedUrls = await getApprovals(sourceId);

            // Verify the retrieved URLs match the expected normalized and deduplicated URLs
            expect(retrievedUrls).toHaveLength(expectedUrls.length);
            expect(new Set(retrievedUrls)).toEqual(new Set(expectedUrls));

            // Clean up
            await clearApprovals(sourceId);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Additional property: Empty URL arrays should round-trip correctly.
     */
    it('should handle empty URL arrays correctly', async () => {
      await fc.assert(
        fc.asyncProperty(uniqueSourceIdArbitrary, async (sourceId) => {
          // Store empty approvals
          await setApprovals(sourceId, []);

          // Retrieve the approvals
          const retrievedUrls = await getApprovals(sourceId);

          // Verify empty array is returned
          expect(retrievedUrls).toEqual([]);

          // Clean up
          await clearApprovals(sourceId);
        }),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Duplicate URLs should be deduplicated after normalization.
     * URLs that normalize to the same value should result in only one entry.
     */
    it('should deduplicate URLs that normalize to the same value', async () => {
      await fc.assert(
        fc.asyncProperty(
          uniqueSourceIdArbitrary,
          validUrlArbitrary,
          fc.integer({ min: 2, max: 5 }),
          async (sourceId, baseUrl, duplicateCount) => {
            // Create an array with the same URL repeated
            const urls = Array(duplicateCount).fill(baseUrl);

            // Store the approvals
            await setApprovals(sourceId, urls);

            // Retrieve the approvals
            const retrievedUrls = await getApprovals(sourceId);

            // Verify only one URL is stored (after deduplication)
            expect(retrievedUrls).toHaveLength(1);

            // Clean up
            await clearApprovals(sourceId);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: URLs with different cases should normalize to the same URL.
     * The scheme and domain should be lowercased.
     */
    it('should normalize URL case consistently', async () => {
      await fc.assert(
        fc.asyncProperty(
          uniqueSourceIdArbitrary,
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), {
            minLength: 3,
            maxLength: 10,
          }),
          fc.constantFrom('com', 'org', 'net'),
          fc.stringOf(
            fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')),
            { minLength: 1, maxLength: 10 }
          ),
          async (sourceId, domain, tld, path) => {
            // Create URLs with different cases
            const urls = [
              `https://${domain}.${tld}/${path}`,
              `HTTPS://${domain.toUpperCase()}.${tld.toUpperCase()}/${path}`,
              `Https://${domain}.${tld}/${path}`,
            ];

            // Store the approvals
            await setApprovals(sourceId, urls);

            // Retrieve the approvals
            const retrievedUrls = await getApprovals(sourceId);

            // Verify only one URL is stored (all should normalize to the same)
            expect(retrievedUrls).toHaveLength(1);
            expect(retrievedUrls[0]).toBe(`https://${domain}.${tld}/${path}`);

            // Clean up
            await clearApprovals(sourceId);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: URLs with fragments should have fragments removed.
     */
    it('should remove fragments from URLs during normalization', async () => {
      await fc.assert(
        fc.asyncProperty(
          uniqueSourceIdArbitrary,
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), {
            minLength: 3,
            maxLength: 10,
          }),
          fc.constantFrom('com', 'org', 'net'),
          fc.stringOf(
            fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')),
            { minLength: 1, maxLength: 10 }
          ),
          fc.stringOf(
            fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')),
            { minLength: 1, maxLength: 10 }
          ),
          async (sourceId, domain, tld, path, fragment) => {
            // Create URLs with and without fragments
            const urlWithFragment = `https://${domain}.${tld}/${path}#${fragment}`;
            const urlWithoutFragment = `https://${domain}.${tld}/${path}`;

            // Store both URLs
            await setApprovals(sourceId, [urlWithFragment, urlWithoutFragment]);

            // Retrieve the approvals
            const retrievedUrls = await getApprovals(sourceId);

            // Verify only one URL is stored (fragment should be removed)
            expect(retrievedUrls).toHaveLength(1);
            expect(retrievedUrls[0]).not.toContain('#');

            // Clean up
            await clearApprovals(sourceId);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Query parameters should be sorted alphabetically.
     */
    it('should sort query parameters alphabetically', async () => {
      await fc.assert(
        fc.asyncProperty(
          uniqueSourceIdArbitrary,
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), {
            minLength: 3,
            maxLength: 10,
          }),
          fc.constantFrom('com', 'org', 'net'),
          async (sourceId, domain, tld) => {
            // Create URLs with query params in different orders
            const urls = [
              `https://${domain}.${tld}/?z=1&a=2&m=3`,
              `https://${domain}.${tld}/?a=2&z=1&m=3`,
              `https://${domain}.${tld}/?m=3&z=1&a=2`,
            ];

            // Store the approvals
            await setApprovals(sourceId, urls);

            // Retrieve the approvals
            const retrievedUrls = await getApprovals(sourceId);

            // Verify only one URL is stored (all should normalize to the same)
            expect(retrievedUrls).toHaveLength(1);
            // Query params should be sorted alphabetically
            expect(retrievedUrls[0]).toBe(`https://${domain}.${tld}/?a=2&m=3&z=1`);

            // Clean up
            await clearApprovals(sourceId);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Overwriting approvals should replace the entire set.
     */
    it('should completely replace approvals when setting new ones', async () => {
      await fc.assert(
        fc.asyncProperty(
          uniqueSourceIdArbitrary,
          fc.array(validUrlArbitrary, { minLength: 1, maxLength: 10 }),
          fc.array(validUrlArbitrary, { minLength: 1, maxLength: 10 }),
          async (sourceId, firstUrls, secondUrls) => {
            // Store first set of approvals
            await setApprovals(sourceId, firstUrls);

            // Store second set of approvals (should overwrite)
            await setApprovals(sourceId, secondUrls);

            // Retrieve the approvals
            const retrievedUrls = await getApprovals(sourceId);

            // Compute expected URLs from second set only
            const expectedUrls = computeExpectedUrls(secondUrls);

            // Verify only second set is stored
            expect(retrievedUrls).toHaveLength(expectedUrls.length);
            expect(new Set(retrievedUrls)).toEqual(new Set(expectedUrls));

            // Clean up
            await clearApprovals(sourceId);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: Clearing approvals should result in empty array on retrieval.
     */
    it('should return empty array after clearing approvals', async () => {
      await fc.assert(
        fc.asyncProperty(
          uniqueSourceIdArbitrary,
          fc.array(validUrlArbitrary, { minLength: 1, maxLength: 10 }),
          async (sourceId, urls) => {
            // Store approvals
            await setApprovals(sourceId, urls);

            // Clear approvals
            await clearApprovals(sourceId);

            // Retrieve the approvals
            const retrievedUrls = await getApprovals(sourceId);

            // Verify empty array is returned
            expect(retrievedUrls).toEqual([]);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
