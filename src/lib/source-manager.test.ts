/**
 * Unit tests for Source Manager
 *
 * Tests CRUD operations, validation, and error handling for source management.
 *
 * Requirements tested:
 * - 1.1: Store source configuration as JSON file
 * - 1.2: Return list of all stored source configurations
 * - 1.3: Return specific source configuration by sourceId
 * - 1.4: Modify corresponding JSON file with new configuration
 * - 1.5: Remove source's JSON file and all associated job artifacts
 * - 1.6: Validate required fields
 * - 1.7: Reject invalid baseUrl format
 * - 1.8: Reject duplicate sourceId
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import {
  createSource,
  getSource,
  listSources,
  updateSource,
  deleteSource,
  ValidationError,
  ConflictError,
  NotFoundError,
} from './source-manager';
import { deleteDirectory, ensureDirectory, writeJson, directoryExists } from './storage';
import { CreateSourceInput } from './types';

// Helper to create a valid source input
function createValidSourceInput(overrides: Partial<CreateSourceInput> = {}): CreateSourceInput {
  return {
    sourceId: 'test-source',
    baseUrl: 'https://example.com',
    includePatterns: ['/**'],
    excludePatterns: [],
    rateLimitMs: 1000,
    respectRobotsTxt: true,
    allowSubdomains: true,
    ...overrides,
  };
}

describe('Source Manager', () => {
  // Clean up storage before and after each test
  beforeEach(async () => {
    await deleteDirectory('sources');
    await ensureDirectory('sources');
  });

  afterEach(async () => {
    await deleteDirectory('sources');
  });

  describe('createSource', () => {
    it('should create a source with valid configuration', async () => {
      const input = createValidSourceInput();
      const result = await createSource(input);

      expect(result.sourceId).toBe(input.sourceId);
      expect(result.baseUrl).toBe(input.baseUrl);
      expect(result.includePatterns).toEqual(input.includePatterns);
      expect(result.excludePatterns).toEqual(input.excludePatterns);
      expect(result.rateLimitMs).toBe(input.rateLimitMs);
      expect(result.respectRobotsTxt).toBe(input.respectRobotsTxt);
      expect(result.allowSubdomains).toBe(input.allowSubdomains);
      expect(result.createdAt).toBeDefined();
      expect(result.updatedAt).toBeDefined();
    });

    it('should create a source with optional fields', async () => {
      const input = createValidSourceInput({
        sitemapUrl: 'https://example.com/sitemap.xml',
        maxPages: 100,
        maxDepth: 5,
      });
      const result = await createSource(input);

      expect(result.sitemapUrl).toBe(input.sitemapUrl);
      expect(result.maxPages).toBe(input.maxPages);
      expect(result.maxDepth).toBe(input.maxDepth);
    });

    it('should store the source configuration as a JSON file', async () => {
      const input = createValidSourceInput();
      await createSource(input);

      // Verify the source can be retrieved
      const stored = await getSource(input.sourceId);
      expect(stored).not.toBeNull();
      expect(stored?.sourceId).toBe(input.sourceId);
    });

    it('should reject duplicate sourceId (Requirement 1.8)', async () => {
      const input = createValidSourceInput();
      await createSource(input);

      await expect(createSource(input)).rejects.toThrow(ConflictError);
      await expect(createSource(input)).rejects.toThrow(/already exists/);
    });

    it('should reject invalid baseUrl format (Requirement 1.7)', async () => {
      const input = createValidSourceInput({ baseUrl: 'not-a-valid-url' });

      await expect(createSource(input)).rejects.toThrow(ValidationError);
      
      // Verify the error details contain baseUrl validation message
      try {
        await createSource(input);
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        expect((error as ValidationError).details).toContain('baseUrl must be a valid HTTP or HTTPS URL');
      }
    });

    it('should reject non-HTTP/HTTPS baseUrl', async () => {
      const input = createValidSourceInput({ baseUrl: 'ftp://example.com' });

      await expect(createSource(input)).rejects.toThrow(ValidationError);
    });

    it('should reject missing required fields (Requirement 1.6)', async () => {
      // Missing sourceId
      await expect(
        createSource({ ...createValidSourceInput(), sourceId: '' } as CreateSourceInput)
      ).rejects.toThrow(ValidationError);

      // Missing baseUrl
      await expect(
        createSource({ ...createValidSourceInput(), baseUrl: '' } as CreateSourceInput)
      ).rejects.toThrow(ValidationError);

      // Missing includePatterns
      await expect(
        createSource({
          ...createValidSourceInput(),
          includePatterns: undefined as unknown as string[],
        })
      ).rejects.toThrow(ValidationError);

      // Missing excludePatterns
      await expect(
        createSource({
          ...createValidSourceInput(),
          excludePatterns: undefined as unknown as string[],
        })
      ).rejects.toThrow(ValidationError);

      // Missing rateLimitMs
      await expect(
        createSource({
          ...createValidSourceInput(),
          rateLimitMs: undefined as unknown as number,
        })
      ).rejects.toThrow(ValidationError);

      // Missing respectRobotsTxt
      await expect(
        createSource({
          ...createValidSourceInput(),
          respectRobotsTxt: undefined as unknown as boolean,
        })
      ).rejects.toThrow(ValidationError);

      // Missing allowSubdomains
      await expect(
        createSource({
          ...createValidSourceInput(),
          allowSubdomains: undefined as unknown as boolean,
        })
      ).rejects.toThrow(ValidationError);
    });

    it('should reject invalid sourceId format', async () => {
      // Contains uppercase
      await expect(
        createSource(createValidSourceInput({ sourceId: 'Test-Source' }))
      ).rejects.toThrow(ValidationError);

      // Contains spaces
      await expect(
        createSource(createValidSourceInput({ sourceId: 'test source' }))
      ).rejects.toThrow(ValidationError);

      // Starts with hyphen
      await expect(
        createSource(createValidSourceInput({ sourceId: '-test-source' }))
      ).rejects.toThrow(ValidationError);

      // Ends with hyphen
      await expect(
        createSource(createValidSourceInput({ sourceId: 'test-source-' }))
      ).rejects.toThrow(ValidationError);
    });

    it('should accept valid kebab-case sourceIds', async () => {
      const validIds = ['test', 'test-source', 'my-test-source-123', 'source1'];

      for (const sourceId of validIds) {
        await deleteDirectory('sources');
        await ensureDirectory('sources');
        const result = await createSource(createValidSourceInput({ sourceId }));
        expect(result.sourceId).toBe(sourceId);
      }
    });

    it('should reject invalid maxPages values', async () => {
      await expect(
        createSource(createValidSourceInput({ maxPages: 0 }))
      ).rejects.toThrow(ValidationError);

      await expect(
        createSource(createValidSourceInput({ maxPages: -1 }))
      ).rejects.toThrow(ValidationError);

      await expect(
        createSource(createValidSourceInput({ maxPages: 1.5 }))
      ).rejects.toThrow(ValidationError);
    });

    it('should reject invalid maxDepth values', async () => {
      await expect(
        createSource(createValidSourceInput({ maxDepth: -1 }))
      ).rejects.toThrow(ValidationError);

      await expect(
        createSource(createValidSourceInput({ maxDepth: 1.5 }))
      ).rejects.toThrow(ValidationError);
    });

    it('should accept maxDepth of 0', async () => {
      const result = await createSource(createValidSourceInput({ maxDepth: 0 }));
      expect(result.maxDepth).toBe(0);
    });

    it('should reject negative rateLimitMs', async () => {
      await expect(
        createSource(createValidSourceInput({ rateLimitMs: -1 }))
      ).rejects.toThrow(ValidationError);
    });

    it('should accept rateLimitMs of 0', async () => {
      const result = await createSource(createValidSourceInput({ rateLimitMs: 0 }));
      expect(result.rateLimitMs).toBe(0);
    });
  });

  describe('getSource', () => {
    it('should return the source configuration by sourceId (Requirement 1.3)', async () => {
      const input = createValidSourceInput();
      await createSource(input);

      const result = await getSource(input.sourceId);

      expect(result).not.toBeNull();
      expect(result?.sourceId).toBe(input.sourceId);
      expect(result?.baseUrl).toBe(input.baseUrl);
    });

    it('should return null for non-existent sourceId', async () => {
      const result = await getSource('non-existent-source');
      expect(result).toBeNull();
    });
  });

  describe('listSources', () => {
    it('should return empty array when no sources exist', async () => {
      const result = await listSources();
      expect(result).toEqual([]);
    });

    it('should return all stored source configurations (Requirement 1.2)', async () => {
      const input1 = createValidSourceInput({ sourceId: 'source-1' });
      const input2 = createValidSourceInput({ sourceId: 'source-2' });
      const input3 = createValidSourceInput({ sourceId: 'source-3' });

      await createSource(input1);
      await createSource(input2);
      await createSource(input3);

      const result = await listSources();

      expect(result).toHaveLength(3);
      const sourceIds = result.map((s) => s.sourceId);
      expect(sourceIds).toContain('source-1');
      expect(sourceIds).toContain('source-2');
      expect(sourceIds).toContain('source-3');
    });
  });

  describe('updateSource', () => {
    it('should update source configuration (Requirement 1.4)', async () => {
      const input = createValidSourceInput();
      await createSource(input);

      const updates = {
        baseUrl: 'https://updated-example.com',
        maxPages: 200,
      };

      const result = await updateSource(input.sourceId, updates);

      expect(result.baseUrl).toBe(updates.baseUrl);
      expect(result.maxPages).toBe(updates.maxPages);
      expect(result.sourceId).toBe(input.sourceId); // sourceId should not change
    });

    it('should update the updatedAt timestamp', async () => {
      const input = createValidSourceInput();
      const created = await createSource(input);

      // Wait a bit to ensure timestamp difference
      await new Promise((resolve) => setTimeout(resolve, 10));

      const result = await updateSource(input.sourceId, { maxPages: 100 });

      expect(result.updatedAt).not.toBe(created.updatedAt);
      expect(new Date(result.updatedAt).getTime()).toBeGreaterThan(
        new Date(created.updatedAt).getTime()
      );
    });

    it('should preserve createdAt timestamp', async () => {
      const input = createValidSourceInput();
      const created = await createSource(input);

      const result = await updateSource(input.sourceId, { maxPages: 100 });

      expect(result.createdAt).toBe(created.createdAt);
    });

    it('should throw NotFoundError for non-existent source', async () => {
      await expect(
        updateSource('non-existent-source', { maxPages: 100 })
      ).rejects.toThrow(NotFoundError);
    });

    it('should validate update fields', async () => {
      const input = createValidSourceInput();
      await createSource(input);

      await expect(
        updateSource(input.sourceId, { baseUrl: 'invalid-url' })
      ).rejects.toThrow(ValidationError);

      await expect(
        updateSource(input.sourceId, { maxPages: -1 })
      ).rejects.toThrow(ValidationError);
    });

    it('should persist updates to storage', async () => {
      const input = createValidSourceInput();
      await createSource(input);

      await updateSource(input.sourceId, { maxPages: 500 });

      const stored = await getSource(input.sourceId);
      expect(stored?.maxPages).toBe(500);
    });
  });

  describe('deleteSource', () => {
    it('should delete source and all associated data (Requirement 1.5)', async () => {
      const input = createValidSourceInput();
      await createSource(input);

      // Create some associated data (simulating job artifacts)
      await writeJson(`sources/${input.sourceId}/jobs/job-1/job.json`, { jobId: 'job-1' });
      await writeJson(`sources/${input.sourceId}/approvals.json`, { approvedUrls: [] });

      await deleteSource(input.sourceId);

      // Verify source is deleted
      const result = await getSource(input.sourceId);
      expect(result).toBeNull();
    });

    it('should throw NotFoundError for non-existent source', async () => {
      await expect(deleteSource('non-existent-source')).rejects.toThrow(NotFoundError);
    });
  });

  describe('CRUD round-trip consistency', () => {
    it('should return equivalent configuration after create and retrieve', async () => {
      const input = createValidSourceInput({
        sitemapUrl: 'https://example.com/sitemap.xml',
        maxPages: 100,
        maxDepth: 5,
      });

      const created = await createSource(input);
      const retrieved = await getSource(input.sourceId);

      expect(retrieved).not.toBeNull();
      expect(retrieved?.sourceId).toBe(input.sourceId);
      expect(retrieved?.baseUrl).toBe(input.baseUrl);
      expect(retrieved?.sitemapUrl).toBe(input.sitemapUrl);
      expect(retrieved?.includePatterns).toEqual(input.includePatterns);
      expect(retrieved?.excludePatterns).toEqual(input.excludePatterns);
      expect(retrieved?.maxPages).toBe(input.maxPages);
      expect(retrieved?.maxDepth).toBe(input.maxDepth);
      expect(retrieved?.rateLimitMs).toBe(input.rateLimitMs);
      expect(retrieved?.respectRobotsTxt).toBe(input.respectRobotsTxt);
      expect(retrieved?.allowSubdomains).toBe(input.allowSubdomains);
      expect(retrieved?.createdAt).toBe(created.createdAt);
      expect(retrieved?.updatedAt).toBe(created.updatedAt);
    });
  });

  /**
   * Property-Based Tests for Source Manager
   *
   * **Property 2: CRUD round-trip consistency**
   * **Validates: Requirements 1.1, 1.3**
   *
   * For any valid source configuration, creating then retrieving the source
   * SHALL return an equivalent configuration with only timestamps added.
   */
  describe('Property-Based Tests', () => {
    /**
     * Custom arbitrary for generating valid kebab-case sourceIds
     * Generates strings like: "test", "my-source", "source-123", "a-b-c-1"
     */
    const kebabCaseSourceIdArbitrary = fc
      .array(
        fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
          minLength: 1,
          maxLength: 10,
        }),
        { minLength: 1, maxLength: 4 }
      )
      .map((parts) => parts.join('-'));

    /**
     * Custom arbitrary for generating valid HTTP/HTTPS URLs
     * Generates URLs like: "https://example.com", "http://sub.domain.org/path"
     */
    const validHttpUrlArbitrary = fc
      .record({
        scheme: fc.constantFrom('http', 'https'),
        subdomain: fc.option(
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), {
            minLength: 1,
            maxLength: 8,
          }),
          { nil: undefined }
        ),
        domain: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), {
          minLength: 3,
          maxLength: 12,
        }),
        tld: fc.constantFrom('com', 'org', 'net', 'io', 'dev'),
        path: fc.option(
          fc.array(
            fc.stringOf(
              fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')),
              { minLength: 1, maxLength: 10 }
            ),
            { minLength: 1, maxLength: 3 }
          ),
          { nil: undefined }
        ),
      })
      .map((parts) => {
        let url = `${parts.scheme}://`;
        if (parts.subdomain) {
          url += `${parts.subdomain}.`;
        }
        url += `${parts.domain}.${parts.tld}`;
        if (parts.path) {
          url += '/' + parts.path.join('/');
        }
        return url;
      });

    /**
     * Custom arbitrary for generating valid source configuration inputs
     * Generates complete CreateSourceInput objects with all required fields
     */
    const validSourceInputArbitrary = fc
      .record({
        sourceId: kebabCaseSourceIdArbitrary,
        baseUrl: validHttpUrlArbitrary,
        sitemapUrl: fc.option(validHttpUrlArbitrary, { nil: undefined }),
        includePatterns: fc.array(fc.constantFrom('/**', '/docs/**', '/blog/**', '*.html'), {
          minLength: 0,
          maxLength: 3,
        }),
        excludePatterns: fc.array(fc.constantFrom('/admin/**', '/private/**', '*.pdf'), {
          minLength: 0,
          maxLength: 3,
        }),
        maxPages: fc.option(fc.integer({ min: 1, max: 10000 }), { nil: undefined }),
        maxDepth: fc.option(fc.integer({ min: 0, max: 100 }), { nil: undefined }),
        rateLimitMs: fc.integer({ min: 0, max: 10000 }),
        respectRobotsTxt: fc.boolean(),
        allowSubdomains: fc.boolean(),
      })
      .map((input) => ({
        ...input,
        // Ensure sitemapUrl is undefined if not set (not null)
        sitemapUrl: input.sitemapUrl || undefined,
        maxPages: input.maxPages || undefined,
        maxDepth: input.maxDepth !== undefined && input.maxDepth !== null ? input.maxDepth : undefined,
      }));

    /**
     * **Property 22: Validation error responses**
     * **Validates: Requirements 1.6, 1.7, 1.8**
     *
     * For any invalid API request (missing required fields, invalid formats, duplicate IDs),
     * the system SHALL return a 4xx status code with a descriptive error message.
     *
     * In the Source Manager context, this translates to:
     * - ValidationError for invalid inputs (missing fields, invalid formats)
     * - ConflictError for duplicate sourceIds
     */
    describe('Property 22: Validation error responses', () => {
      /**
       * Custom arbitrary for generating invalid baseUrl formats (non-HTTP/HTTPS URLs)
       * Generates URLs with invalid schemes like: "ftp://example.com", "mailto:test@example.com",
       * "javascript:alert(1)", "file:///path", or completely invalid strings
       * 
       * Note: JavaScript's URL class is lenient and auto-corrects some malformed URLs
       * (e.g., "http:/example.com" becomes "http://example.com/"), so we only include
       * URLs that are truly invalid or have non-HTTP/HTTPS schemes.
       */
      const invalidBaseUrlArbitrary = fc.oneof(
        // Invalid schemes (valid URLs but not HTTP/HTTPS)
        fc.constantFrom(
          'ftp://example.com',
          'mailto:test@example.com',
          'tel:+1234567890',
          'javascript:alert(1)',
          'file:///path/to/file',
          'data:text/html,<h1>Hello</h1>',
          'ws://example.com',
          'wss://example.com',
          'ssh://user@host.com',
          'git://github.com/repo'
        ),
        // Completely invalid URL strings that throw when parsed
        fc.constantFrom(
          'not-a-url',
          'example.com', // Missing scheme - throws Invalid URL
          '://missing-scheme.com',
          '',
          '   ',
          'invalid url with spaces',
          'http://', // Empty host
          'https://', // Empty host
          '//no-scheme.com'
        ),
        // Random strings that are not URLs (no scheme prefix)
        fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789-_'.split('')), {
          minLength: 1,
          maxLength: 20,
        }).filter(s => !s.startsWith('http') && !s.startsWith('ftp') && !s.includes('://'))
      );

      /**
       * Custom arbitrary for generating invalid sourceId formats (not kebab-case)
       * Generates strings that violate kebab-case rules:
       * - Contains uppercase letters
       * - Contains spaces or special characters
       * - Starts or ends with hyphen
       * - Contains consecutive hyphens
       * - Empty string
       */
      const invalidSourceIdArbitrary = fc.oneof(
        // Contains uppercase letters
        fc.constantFrom(
          'Test-Source',
          'TEST-SOURCE',
          'testSource',
          'MySource',
          'SOURCE123'
        ),
        // Contains spaces
        fc.constantFrom(
          'test source',
          ' test-source',
          'test-source ',
          'test source name'
        ),
        // Contains special characters
        fc.constantFrom(
          'test_source',
          'test.source',
          'test@source',
          'test#source',
          'test$source',
          'test!source',
          'test&source',
          'test*source'
        ),
        // Starts or ends with hyphen
        fc.constantFrom(
          '-test-source',
          'test-source-',
          '-test-',
          '-',
          '--test'
        ),
        // Contains consecutive hyphens
        fc.constantFrom(
          'test--source',
          'my---source',
          'a--b--c'
        ),
        // Empty or whitespace only
        fc.constantFrom('', '   ', '\t', '\n')
      );

      /**
       * Helper to create a base valid source input for testing
       */
      const createBaseValidInput = (): CreateSourceInput => ({
        sourceId: 'valid-source-id',
        baseUrl: 'https://example.com',
        includePatterns: ['/**'],
        excludePatterns: [],
        rateLimitMs: 1000,
        respectRobotsTxt: true,
        allowSubdomains: true,
      });

      /**
       * Test: Invalid baseUrl formats should throw ValidationError
       * **Validates: Requirement 1.7**
       */
      it('should throw ValidationError for invalid baseUrl formats (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(invalidBaseUrlArbitrary, async (invalidBaseUrl) => {
            const input = {
              ...createBaseValidInput(),
              sourceId: `test-invalid-url-${iterationCount++}`,
              baseUrl: invalidBaseUrl,
            };

            // Clean up before test
            await deleteDirectory(`sources/${input.sourceId}`);

            try {
              // Should throw ValidationError for invalid baseUrl
              await expect(createSource(input)).rejects.toThrow(ValidationError);

              // Verify the error message mentions baseUrl
              try {
                await createSource(input);
              } catch (error) {
                expect(error).toBeInstanceOf(ValidationError);
                const validationError = error as ValidationError;
                // The error details should contain information about baseUrl validation
                expect(
                  validationError.message.toLowerCase().includes('validation') ||
                  (Array.isArray(validationError.details) && 
                   validationError.details.some((d: string) => d.toLowerCase().includes('baseurl')))
                ).toBe(true);
              }
            } finally {
              await deleteDirectory(`sources/${input.sourceId}`);
            }
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Invalid sourceId formats should throw ValidationError
       * **Validates: Requirement 1.6 (sourceId validation)**
       */
      it('should throw ValidationError for invalid sourceId formats (100 iterations)', async () => {
        await fc.assert(
          fc.asyncProperty(invalidSourceIdArbitrary, async (invalidSourceId) => {
            const input = {
              ...createBaseValidInput(),
              sourceId: invalidSourceId,
            };

            // Should throw ValidationError for invalid sourceId
            await expect(createSource(input)).rejects.toThrow(ValidationError);

            // Verify the error is specifically about sourceId
            try {
              await createSource(input);
            } catch (error) {
              expect(error).toBeInstanceOf(ValidationError);
              const validationError = error as ValidationError;
              // The error details should contain information about sourceId validation
              expect(
                validationError.message.toLowerCase().includes('validation') ||
                (Array.isArray(validationError.details) && 
                 validationError.details.some((d: string) => d.toLowerCase().includes('sourceid')))
              ).toBe(true);
            }
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Custom arbitrary for generating inputs with missing required fields
       * Each generated input is missing one or more required fields
       */
      const missingRequiredFieldArbitrary = fc.constantFrom(
        // Missing sourceId
        { field: 'sourceId', input: { ...createBaseValidInput(), sourceId: undefined as unknown as string } },
        // Missing baseUrl
        { field: 'baseUrl', input: { ...createBaseValidInput(), baseUrl: undefined as unknown as string } },
        // Missing includePatterns
        { field: 'includePatterns', input: { ...createBaseValidInput(), includePatterns: undefined as unknown as string[] } },
        // Missing excludePatterns
        { field: 'excludePatterns', input: { ...createBaseValidInput(), excludePatterns: undefined as unknown as string[] } },
        // Missing rateLimitMs
        { field: 'rateLimitMs', input: { ...createBaseValidInput(), rateLimitMs: undefined as unknown as number } },
        // Missing respectRobotsTxt
        { field: 'respectRobotsTxt', input: { ...createBaseValidInput(), respectRobotsTxt: undefined as unknown as boolean } },
        // Missing allowSubdomains
        { field: 'allowSubdomains', input: { ...createBaseValidInput(), allowSubdomains: undefined as unknown as boolean } },
        // Null values for required fields
        { field: 'sourceId (null)', input: { ...createBaseValidInput(), sourceId: null as unknown as string } },
        { field: 'baseUrl (null)', input: { ...createBaseValidInput(), baseUrl: null as unknown as string } },
        { field: 'includePatterns (null)', input: { ...createBaseValidInput(), includePatterns: null as unknown as string[] } },
        { field: 'excludePatterns (null)', input: { ...createBaseValidInput(), excludePatterns: null as unknown as string[] } },
        { field: 'rateLimitMs (null)', input: { ...createBaseValidInput(), rateLimitMs: null as unknown as number } },
        { field: 'respectRobotsTxt (null)', input: { ...createBaseValidInput(), respectRobotsTxt: null as unknown as boolean } },
        { field: 'allowSubdomains (null)', input: { ...createBaseValidInput(), allowSubdomains: null as unknown as boolean } }
      );

      /**
       * Test: Missing required fields should throw ValidationError
       * **Validates: Requirement 1.6**
       */
      it('should throw ValidationError for missing required fields (100 iterations)', async () => {
        await fc.assert(
          fc.asyncProperty(missingRequiredFieldArbitrary, async ({ field, input }) => {
            // Should throw ValidationError for missing required field
            await expect(createSource(input)).rejects.toThrow(ValidationError);

            // Verify the error message is descriptive
            try {
              await createSource(input);
            } catch (error) {
              expect(error).toBeInstanceOf(ValidationError);
              const validationError = error as ValidationError;
              expect(validationError.message.toLowerCase()).toContain('validation');
            }
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Duplicate sourceId should throw ConflictError
       * **Validates: Requirement 1.8**
       */
      it('should throw ConflictError for duplicate sourceIds (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(kebabCaseSourceIdArbitrary, async (sourceId) => {
            const uniqueSourceId = `dup-test-${sourceId}-${iterationCount++}`;
            const input = {
              ...createBaseValidInput(),
              sourceId: uniqueSourceId,
            };

            // Clean up before test
            await deleteDirectory(`sources/${uniqueSourceId}`);

            try {
              // First creation should succeed
              await createSource(input);

              // Second creation with same sourceId should throw ConflictError
              await expect(createSource(input)).rejects.toThrow(ConflictError);

              // Verify the error message mentions the duplicate
              try {
                await createSource(input);
              } catch (error) {
                expect(error).toBeInstanceOf(ConflictError);
                const conflictError = error as ConflictError;
                expect(conflictError.message.toLowerCase()).toContain('already exists');
              }
            } finally {
              await deleteDirectory(`sources/${uniqueSourceId}`);
            }
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Custom arbitrary for generating invalid field values (wrong types)
       */
      const invalidFieldTypeArbitrary = fc.constantFrom(
        // Wrong type for includePatterns (not an array)
        { field: 'includePatterns', input: { ...createBaseValidInput(), includePatterns: 'not-an-array' as unknown as string[] } },
        // Wrong type for excludePatterns (not an array)
        { field: 'excludePatterns', input: { ...createBaseValidInput(), excludePatterns: 'not-an-array' as unknown as string[] } },
        // Wrong type for rateLimitMs (not a number)
        { field: 'rateLimitMs', input: { ...createBaseValidInput(), rateLimitMs: 'not-a-number' as unknown as number } },
        // Wrong type for respectRobotsTxt (not a boolean)
        { field: 'respectRobotsTxt', input: { ...createBaseValidInput(), respectRobotsTxt: 'true' as unknown as boolean } },
        // Wrong type for allowSubdomains (not a boolean)
        { field: 'allowSubdomains', input: { ...createBaseValidInput(), allowSubdomains: 'false' as unknown as boolean } },
        // Invalid maxPages (negative)
        { field: 'maxPages (negative)', input: { ...createBaseValidInput(), maxPages: -1 } },
        // Invalid maxPages (zero)
        { field: 'maxPages (zero)', input: { ...createBaseValidInput(), maxPages: 0 } },
        // Invalid maxPages (float)
        { field: 'maxPages (float)', input: { ...createBaseValidInput(), maxPages: 1.5 } },
        // Invalid maxDepth (negative)
        { field: 'maxDepth (negative)', input: { ...createBaseValidInput(), maxDepth: -1 } },
        // Invalid maxDepth (float)
        { field: 'maxDepth (float)', input: { ...createBaseValidInput(), maxDepth: 1.5 } },
        // Invalid rateLimitMs (negative)
        { field: 'rateLimitMs (negative)', input: { ...createBaseValidInput(), rateLimitMs: -1 } }
      );

      /**
       * Test: Invalid field types should throw ValidationError
       * **Validates: Requirement 1.6**
       */
      it('should throw ValidationError for invalid field types (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(invalidFieldTypeArbitrary, async ({ field, input }) => {
            // Make sourceId unique for each iteration
            const uniqueInput = {
              ...input,
              sourceId: `type-test-${iterationCount++}`,
            };

            // Clean up before test
            await deleteDirectory(`sources/${uniqueInput.sourceId}`);

            try {
              // Should throw ValidationError for invalid field type
              await expect(createSource(uniqueInput as CreateSourceInput)).rejects.toThrow(ValidationError);
            } finally {
              await deleteDirectory(`sources/${uniqueInput.sourceId}`);
            }
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Invalid sitemapUrl formats should throw ValidationError
       * **Validates: Requirement 1.6 (sitemapUrl validation)**
       */
      it('should throw ValidationError for invalid sitemapUrl formats (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(invalidBaseUrlArbitrary, async (invalidSitemapUrl) => {
            // Skip empty strings as they are allowed for sitemapUrl (optional field)
            if (invalidSitemapUrl === '' || invalidSitemapUrl.trim() === '') {
              return;
            }

            const input = {
              ...createBaseValidInput(),
              sourceId: `sitemap-test-${iterationCount++}`,
              sitemapUrl: invalidSitemapUrl,
            };

            // Clean up before test
            await deleteDirectory(`sources/${input.sourceId}`);

            try {
              // Should throw ValidationError for invalid sitemapUrl
              await expect(createSource(input)).rejects.toThrow(ValidationError);
            } finally {
              await deleteDirectory(`sources/${input.sourceId}`);
            }
          }),
          { numRuns: 100 }
        );
      });
    });

    describe('Property 2: CRUD round-trip consistency', () => {
      /**
       * **Validates: Requirements 1.1, 1.3**
       *
       * For any valid source configuration, creating then retrieving the source
       * SHALL return an equivalent configuration with only timestamps added.
       *
       * This property ensures that:
       * 1. All input fields are preserved exactly as provided
       * 2. Only createdAt and updatedAt timestamps are added
       * 3. No data is lost or corrupted during storage and retrieval
       */
      it('should preserve all input fields after create and retrieve (100 iterations)', async () => {
        // Track used sourceIds to ensure uniqueness across iterations
        const usedSourceIds = new Set<string>();
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(validSourceInputArbitrary, async (input) => {
            // Generate a unique sourceId by appending iteration count
            const uniqueSourceId = `${input.sourceId}-${iterationCount++}`;
            const uniqueInput = { ...input, sourceId: uniqueSourceId };

            // Skip if we've somehow generated a duplicate
            if (usedSourceIds.has(uniqueSourceId)) {
              return;
            }
            usedSourceIds.add(uniqueSourceId);

            // Clean up before each iteration
            await deleteDirectory(`sources/${uniqueSourceId}`);

            try {
              // Create the source
              const created = await createSource(uniqueInput);

              // Retrieve the source
              const retrieved = await getSource(uniqueSourceId);

              // Verify the source was retrieved
              expect(retrieved).not.toBeNull();

              // Verify all input fields are preserved exactly
              expect(retrieved!.sourceId).toBe(uniqueInput.sourceId);
              expect(retrieved!.baseUrl).toBe(uniqueInput.baseUrl);
              expect(retrieved!.sitemapUrl).toBe(uniqueInput.sitemapUrl);
              expect(retrieved!.includePatterns).toEqual(uniqueInput.includePatterns);
              expect(retrieved!.excludePatterns).toEqual(uniqueInput.excludePatterns);
              expect(retrieved!.maxPages).toBe(uniqueInput.maxPages);
              expect(retrieved!.maxDepth).toBe(uniqueInput.maxDepth);
              expect(retrieved!.rateLimitMs).toBe(uniqueInput.rateLimitMs);
              expect(retrieved!.respectRobotsTxt).toBe(uniqueInput.respectRobotsTxt);
              expect(retrieved!.allowSubdomains).toBe(uniqueInput.allowSubdomains);

              // Verify timestamps are added and valid ISO 8601 format
              expect(retrieved!.createdAt).toBeDefined();
              expect(retrieved!.updatedAt).toBeDefined();
              expect(new Date(retrieved!.createdAt).toISOString()).toBe(retrieved!.createdAt);
              expect(new Date(retrieved!.updatedAt).toISOString()).toBe(retrieved!.updatedAt);

              // Verify timestamps match what was returned from create
              expect(retrieved!.createdAt).toBe(created.createdAt);
              expect(retrieved!.updatedAt).toBe(created.updatedAt);
            } finally {
              // Clean up after each iteration
              await deleteDirectory(`sources/${uniqueSourceId}`);
            }
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Additional property: Retrieved source should be deeply equal to created source
       *
       * This verifies that the entire object structure is preserved, not just
       * individual fields.
       */
      it('should return deeply equal source after create and retrieve', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(validSourceInputArbitrary, async (input) => {
            const uniqueSourceId = `${input.sourceId}-deep-${iterationCount++}`;
            const uniqueInput = { ...input, sourceId: uniqueSourceId };

            await deleteDirectory(`sources/${uniqueSourceId}`);

            try {
              const created = await createSource(uniqueInput);
              const retrieved = await getSource(uniqueSourceId);

              // The retrieved source should be deeply equal to the created source
              expect(retrieved).toEqual(created);
            } finally {
              await deleteDirectory(`sources/${uniqueSourceId}`);
            }
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Property: Source should appear in listSources after creation
       *
       * This verifies that created sources are properly indexed and can be
       * found when listing all sources.
       */
      it('should include created source in listSources', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(validSourceInputArbitrary, async (input) => {
            const uniqueSourceId = `${input.sourceId}-list-${iterationCount++}`;
            const uniqueInput = { ...input, sourceId: uniqueSourceId };

            await deleteDirectory(`sources/${uniqueSourceId}`);

            try {
              await createSource(uniqueInput);
              const allSources = await listSources();

              // The created source should be in the list
              const found = allSources.find((s) => s.sourceId === uniqueSourceId);
              expect(found).toBeDefined();
              expect(found!.sourceId).toBe(uniqueSourceId);
              expect(found!.baseUrl).toBe(uniqueInput.baseUrl);
            } finally {
              await deleteDirectory(`sources/${uniqueSourceId}`);
            }
          }),
          { numRuns: 100 }
        );
      });
    });

    /**
     * **Property 21: Source deletion completeness**
     * **Validates: Requirements 1.5, 16.6**
     *
     * For any source with associated jobs and approvals, deleting the source
     * SHALL remove all files in ./storage/sources/{sourceId}/
     *
     * This property ensures that:
     * 1. The source configuration file is removed
     * 2. All associated job artifacts are removed
     * 3. All approval files are removed
     * 4. The entire source directory is removed
     * 5. getSource() returns null after deletion
     */
    describe('Property 21: Source deletion completeness', () => {
      /**
       * Custom arbitrary for generating job artifact configurations
       * Generates realistic job data that would be stored in the jobs directory
       */
      const jobArtifactArbitrary = fc.record({
        jobId: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
          minLength: 8,
          maxLength: 16,
        }),
        type: fc.constantFrom('discovery', 'scrape'),
        status: fc.constantFrom('pending', 'running', 'completed', 'failed'),
      });

      /**
       * Custom arbitrary for generating approval data
       * Generates realistic approval URLs that would be stored
       */
      const approvalDataArbitrary = fc.record({
        approvedUrls: fc.array(
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789/-_.'.split('')), {
            minLength: 10,
            maxLength: 50,
          }).map(path => `https://example.com/${path}`),
          { minLength: 0, maxLength: 10 }
        ),
        approvedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') })
          .map(d => d.toISOString()),
      });

      /**
       * Custom arbitrary for generating discovery URL data
       * Generates realistic discovered URL entries
       */
      const discoveredUrlArbitrary = fc.record({
        url: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789/-_.'.split('')), {
          minLength: 5,
          maxLength: 30,
        }).map(path => `https://example.com/${path}`),
        normalizedUrl: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789/-_.'.split('')), {
          minLength: 5,
          maxLength: 30,
        }).map(path => `https://example.com/${path}`),
        discoveredAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') })
          .map(d => d.toISOString()),
        source: fc.constantFrom('sitemap', 'crawl'),
      });

      /**
       * Custom arbitrary for generating complete source configurations with associated data
       * Generates a source with varying amounts of jobs and approvals
       */
      const sourceWithAssociatedDataArbitrary = fc.record({
        sourceId: fc
          .array(
            fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
              minLength: 1,
              maxLength: 8,
            }),
            { minLength: 1, maxLength: 3 }
          )
          .map((parts) => parts.join('-')),
        baseUrl: fc.constantFrom(
          'https://example.com',
          'https://test.org',
          'https://docs.example.io',
          'http://localhost:3000'
        ),
        jobs: fc.array(jobArtifactArbitrary, { minLength: 0, maxLength: 5 }),
        approvals: fc.option(approvalDataArbitrary, { nil: undefined }),
        discoveredUrls: fc.array(discoveredUrlArbitrary, { minLength: 0, maxLength: 10 }),
        hasContentFiles: fc.boolean(),
      });

      /**
       * Test: Deleting a source should remove the entire source directory
       *
       * This test creates a source with various associated data (jobs, approvals,
       * discovery results, content files) and verifies that deleteSource() removes
       * everything in the source directory.
       */
      it('should remove all files in source directory after deletion (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(sourceWithAssociatedDataArbitrary, async (testData) => {
            const uniqueSourceId = `del-test-${testData.sourceId}-${iterationCount++}`;
            const sourceDir = `sources/${uniqueSourceId}`;

            // Clean up before test
            await deleteDirectory(sourceDir);

            try {
              // Step 1: Create the source
              const sourceInput = {
                sourceId: uniqueSourceId,
                baseUrl: testData.baseUrl,
                includePatterns: ['/**'],
                excludePatterns: [],
                rateLimitMs: 1000,
                respectRobotsTxt: true,
                allowSubdomains: true,
              };
              await createSource(sourceInput);

              // Verify source was created
              const createdSource = await getSource(uniqueSourceId);
              expect(createdSource).not.toBeNull();

              // Step 2: Create associated job artifacts
              for (const job of testData.jobs) {
                const jobDir = `${sourceDir}/jobs/${job.jobId}`;
                
                // Create job.json
                await writeJson(`${jobDir}/job.json`, {
                  jobId: job.jobId,
                  sourceId: uniqueSourceId,
                  type: job.type,
                  status: job.status,
                  createdAt: new Date().toISOString(),
                });

                // Create discovery_urls.json for discovery jobs
                if (job.type === 'discovery' && testData.discoveredUrls.length > 0) {
                  await writeJson(`${jobDir}/discovery_urls.json`, testData.discoveredUrls);
                }

                // Create scrape artifacts for scrape jobs
                if (job.type === 'scrape') {
                  await writeJson(`${jobDir}/manifest.json`, {
                    jobId: job.jobId,
                    sourceId: uniqueSourceId,
                    entries: [],
                  });
                  await writeJson(`${jobDir}/run_summary.json`, {
                    jobId: job.jobId,
                    sourceId: uniqueSourceId,
                    totalUrls: 0,
                    successCount: 0,
                    errorCount: 0,
                  });

                  // Create content files if specified
                  if (testData.hasContentFiles) {
                    await writeJson(`${jobDir}/content/page-1.md`, '---\ntitle: Test\n---\nContent');
                    await writeJson(`${jobDir}/content/page-2.md`, '---\ntitle: Test 2\n---\nMore content');
                  }
                }
              }

              // Step 3: Create approvals if specified
              if (testData.approvals) {
                await writeJson(`${sourceDir}/approvals.json`, testData.approvals);
              }

              // Verify the source directory exists with all data
              const dirExistsBefore = await directoryExists(sourceDir);
              expect(dirExistsBefore).toBe(true);

              // Step 4: Delete the source
              await deleteSource(uniqueSourceId);

              // Step 5: Verify the entire source directory is removed
              const dirExistsAfter = await directoryExists(sourceDir);
              expect(dirExistsAfter).toBe(false);

              // Step 6: Verify getSource() returns null after deletion
              const deletedSource = await getSource(uniqueSourceId);
              expect(deletedSource).toBeNull();

            } finally {
              // Clean up in case of test failure
              await deleteDirectory(sourceDir);
            }
          }),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Deleting a source with deeply nested job artifacts should remove everything
       *
       * This test specifically verifies that deeply nested directory structures
       * (like content files within jobs) are completely removed.
       */
      it('should remove deeply nested job artifacts after deletion (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            fc.record({
              sourceId: fc
                .array(
                  fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
                    minLength: 1,
                    maxLength: 6,
                  }),
                  { minLength: 1, maxLength: 2 }
                )
                .map((parts) => parts.join('-')),
              numJobs: fc.integer({ min: 1, max: 5 }),
              numContentFiles: fc.integer({ min: 1, max: 10 }),
            }),
            async (testData) => {
              const uniqueSourceId = `nested-del-${testData.sourceId}-${iterationCount++}`;
              const sourceDir = `sources/${uniqueSourceId}`;

              // Clean up before test
              await deleteDirectory(sourceDir);

              try {
                // Create the source
                await createSource({
                  sourceId: uniqueSourceId,
                  baseUrl: 'https://example.com',
                  includePatterns: ['/**'],
                  excludePatterns: [],
                  rateLimitMs: 1000,
                  respectRobotsTxt: true,
                  allowSubdomains: true,
                });

                // Create multiple jobs with content files
                for (let i = 0; i < testData.numJobs; i++) {
                  const jobId = `job-${i}-${Date.now()}`;
                  const jobDir = `${sourceDir}/jobs/${jobId}`;

                  // Create job metadata
                  await writeJson(`${jobDir}/job.json`, {
                    jobId,
                    sourceId: uniqueSourceId,
                    type: 'scrape',
                    status: 'completed',
                  });

                  // Create content files
                  for (let j = 0; j < testData.numContentFiles; j++) {
                    await writeJson(
                      `${jobDir}/content/page-${j}.md`,
                      `---\ntitle: Page ${j}\n---\nContent for page ${j}`
                    );
                  }

                  // Create additional nested artifacts
                  await writeJson(`${jobDir}/manifest.json`, { entries: [] });
                  await writeJson(`${jobDir}/run_summary.json`, { totalUrls: testData.numContentFiles });
                }

                // Create approvals
                await writeJson(`${sourceDir}/approvals.json`, {
                  approvedUrls: ['https://example.com/page1', 'https://example.com/page2'],
                  approvedAt: new Date().toISOString(),
                });

                // Verify everything exists
                expect(await directoryExists(sourceDir)).toBe(true);
                expect(await getSource(uniqueSourceId)).not.toBeNull();

                // Delete the source
                await deleteSource(uniqueSourceId);

                // Verify complete removal
                expect(await directoryExists(sourceDir)).toBe(false);
                expect(await getSource(uniqueSourceId)).toBeNull();

              } finally {
                await deleteDirectory(sourceDir);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Deleting a source should work even with empty associated data
       *
       * This test verifies that deletion works correctly when a source has
       * no jobs or approvals (edge case).
       */
      it('should remove source directory even with no associated data (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            fc
              .array(
                fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
                  minLength: 1,
                  maxLength: 8,
                }),
                { minLength: 1, maxLength: 3 }
              )
              .map((parts) => parts.join('-')),
            async (sourceIdBase) => {
              const uniqueSourceId = `empty-del-${sourceIdBase}-${iterationCount++}`;
              const sourceDir = `sources/${uniqueSourceId}`;

              // Clean up before test
              await deleteDirectory(sourceDir);

              try {
                // Create source with no additional data
                await createSource({
                  sourceId: uniqueSourceId,
                  baseUrl: 'https://example.com',
                  includePatterns: [],
                  excludePatterns: [],
                  rateLimitMs: 500,
                  respectRobotsTxt: false,
                  allowSubdomains: false,
                });

                // Verify source exists
                expect(await directoryExists(sourceDir)).toBe(true);
                expect(await getSource(uniqueSourceId)).not.toBeNull();

                // Delete the source
                await deleteSource(uniqueSourceId);

                // Verify complete removal
                expect(await directoryExists(sourceDir)).toBe(false);
                expect(await getSource(uniqueSourceId)).toBeNull();

              } finally {
                await deleteDirectory(sourceDir);
              }
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });
});
