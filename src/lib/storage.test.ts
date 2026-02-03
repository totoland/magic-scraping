/**
 * Storage Manager Tests
 *
 * Unit tests for the Storage Manager module.
 *
 * Requirements tested:
 * - 16.1: Store all data under the ./storage directory
 * - 16.5: Create the storage directory structure automatically when needed
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import * as fs from 'fs/promises';
import * as path from 'path';
import {
  readJson,
  writeJson,
  deleteDirectory,
  ensureDirectory,
  listFiles,
  listDirectories,
  fileExists,
  directoryExists,
  deleteFile,
  getAbsolutePath,
  storageManager,
} from './storage';

// Test directory path (relative to storage directory)
const TEST_DIR = '__test_storage__';

describe('Storage Manager', () => {
  // Clean up test directory before and after each test
  beforeEach(async () => {
    await deleteDirectory(TEST_DIR);
  });

  afterEach(async () => {
    await deleteDirectory(TEST_DIR);
  });

  describe('readJson', () => {
    it('should return null for non-existent file', async () => {
      const result = await readJson<{ test: string }>(`${TEST_DIR}/non-existent.json`);
      expect(result).toBeNull();
    });

    it('should read and parse JSON file correctly', async () => {
      const testData = { name: 'test', value: 42, nested: { key: 'value' } };
      await writeJson(`${TEST_DIR}/test.json`, testData);

      const result = await readJson<typeof testData>(`${TEST_DIR}/test.json`);
      expect(result).toEqual(testData);
    });

    it('should throw error for invalid JSON', async () => {
      // Write invalid JSON directly
      const absolutePath = getAbsolutePath(`${TEST_DIR}/invalid.json`);
      await fs.mkdir(path.dirname(absolutePath), { recursive: true });
      await fs.writeFile(absolutePath, 'not valid json', 'utf-8');

      await expect(readJson(`${TEST_DIR}/invalid.json`)).rejects.toThrow();
    });
  });

  describe('writeJson', () => {
    it('should create parent directories automatically', async () => {
      const testData = { test: 'data' };
      const filePath = `${TEST_DIR}/nested/deep/path/file.json`;

      await writeJson(filePath, testData);

      const result = await readJson<typeof testData>(filePath);
      expect(result).toEqual(testData);
    });

    it('should write JSON with proper indentation', async () => {
      const testData = { name: 'test', value: 42 };
      const filePath = `${TEST_DIR}/formatted.json`;

      await writeJson(filePath, testData);

      const absolutePath = getAbsolutePath(filePath);
      const content = await fs.readFile(absolutePath, 'utf-8');

      // Check that the JSON is formatted with indentation
      expect(content).toContain('\n');
      expect(content).toContain('  '); // 2-space indentation
    });

    it('should overwrite existing file', async () => {
      const filePath = `${TEST_DIR}/overwrite.json`;

      await writeJson(filePath, { original: true });
      await writeJson(filePath, { updated: true });

      const result = await readJson<{ updated: boolean }>(filePath);
      expect(result).toEqual({ updated: true });
    });

    it('should handle arrays', async () => {
      const testData = [1, 2, 3, { nested: 'value' }];
      const filePath = `${TEST_DIR}/array.json`;

      await writeJson(filePath, testData);

      const result = await readJson<typeof testData>(filePath);
      expect(result).toEqual(testData);
    });
  });

  describe('deleteDirectory', () => {
    it('should delete directory and all contents', async () => {
      // Create nested structure
      await writeJson(`${TEST_DIR}/delete-test/file1.json`, { a: 1 });
      await writeJson(`${TEST_DIR}/delete-test/nested/file2.json`, { b: 2 });

      // Verify files exist
      expect(await fileExists(`${TEST_DIR}/delete-test/file1.json`)).toBe(true);
      expect(await fileExists(`${TEST_DIR}/delete-test/nested/file2.json`)).toBe(true);

      // Delete directory
      await deleteDirectory(`${TEST_DIR}/delete-test`);

      // Verify directory is gone
      expect(await directoryExists(`${TEST_DIR}/delete-test`)).toBe(false);
    });

    it('should not throw error for non-existent directory', async () => {
      await expect(deleteDirectory(`${TEST_DIR}/non-existent-dir`)).resolves.not.toThrow();
    });
  });

  describe('ensureDirectory', () => {
    it('should create directory if it does not exist', async () => {
      const dirPath = `${TEST_DIR}/new-directory`;

      expect(await directoryExists(dirPath)).toBe(false);

      await ensureDirectory(dirPath);

      expect(await directoryExists(dirPath)).toBe(true);
    });

    it('should create nested directories', async () => {
      const dirPath = `${TEST_DIR}/nested/deep/directory`;

      await ensureDirectory(dirPath);

      expect(await directoryExists(dirPath)).toBe(true);
    });

    it('should not throw error if directory already exists', async () => {
      const dirPath = `${TEST_DIR}/existing-dir`;

      await ensureDirectory(dirPath);
      await expect(ensureDirectory(dirPath)).resolves.not.toThrow();
    });
  });

  describe('listFiles', () => {
    it('should return empty array for non-existent directory', async () => {
      const result = await listFiles(`${TEST_DIR}/non-existent`);
      expect(result).toEqual([]);
    });

    it('should return empty array for empty directory', async () => {
      await ensureDirectory(`${TEST_DIR}/empty-dir`);

      const result = await listFiles(`${TEST_DIR}/empty-dir`);
      expect(result).toEqual([]);
    });

    it('should list only files, not directories', async () => {
      await writeJson(`${TEST_DIR}/list-test/file1.json`, {});
      await writeJson(`${TEST_DIR}/list-test/file2.json`, {});
      await ensureDirectory(`${TEST_DIR}/list-test/subdir`);

      const result = await listFiles(`${TEST_DIR}/list-test`);

      expect(result).toHaveLength(2);
      expect(result).toContain('file1.json');
      expect(result).toContain('file2.json');
      expect(result).not.toContain('subdir');
    });
  });

  describe('listDirectories', () => {
    it('should return empty array for non-existent directory', async () => {
      const result = await listDirectories(`${TEST_DIR}/non-existent`);
      expect(result).toEqual([]);
    });

    it('should list only directories, not files', async () => {
      await writeJson(`${TEST_DIR}/dir-test/file.json`, {});
      await ensureDirectory(`${TEST_DIR}/dir-test/subdir1`);
      await ensureDirectory(`${TEST_DIR}/dir-test/subdir2`);

      const result = await listDirectories(`${TEST_DIR}/dir-test`);

      expect(result).toHaveLength(2);
      expect(result).toContain('subdir1');
      expect(result).toContain('subdir2');
      expect(result).not.toContain('file.json');
    });
  });

  describe('fileExists', () => {
    it('should return false for non-existent file', async () => {
      const result = await fileExists(`${TEST_DIR}/non-existent.json`);
      expect(result).toBe(false);
    });

    it('should return true for existing file', async () => {
      await writeJson(`${TEST_DIR}/exists.json`, {});

      const result = await fileExists(`${TEST_DIR}/exists.json`);
      expect(result).toBe(true);
    });

    it('should return false for directory', async () => {
      await ensureDirectory(`${TEST_DIR}/is-dir`);

      const result = await fileExists(`${TEST_DIR}/is-dir`);
      expect(result).toBe(false);
    });
  });

  describe('directoryExists', () => {
    it('should return false for non-existent directory', async () => {
      const result = await directoryExists(`${TEST_DIR}/non-existent`);
      expect(result).toBe(false);
    });

    it('should return true for existing directory', async () => {
      await ensureDirectory(`${TEST_DIR}/exists-dir`);

      const result = await directoryExists(`${TEST_DIR}/exists-dir`);
      expect(result).toBe(true);
    });

    it('should return false for file', async () => {
      await writeJson(`${TEST_DIR}/is-file.json`, {});

      const result = await directoryExists(`${TEST_DIR}/is-file.json`);
      expect(result).toBe(false);
    });
  });

  describe('deleteFile', () => {
    it('should delete existing file', async () => {
      await writeJson(`${TEST_DIR}/to-delete.json`, {});
      expect(await fileExists(`${TEST_DIR}/to-delete.json`)).toBe(true);

      await deleteFile(`${TEST_DIR}/to-delete.json`);

      expect(await fileExists(`${TEST_DIR}/to-delete.json`)).toBe(false);
    });

    it('should not throw error for non-existent file', async () => {
      await expect(deleteFile(`${TEST_DIR}/non-existent.json`)).resolves.not.toThrow();
    });
  });

  describe('getAbsolutePath', () => {
    it('should return absolute path within storage directory', async () => {
      const result = getAbsolutePath('sources/test/config.json');

      expect(path.isAbsolute(result)).toBe(true);
      expect(result).toContain('storage');
      expect(result).toContain('sources');
      expect(result).toContain('test');
      expect(result).toContain('config.json');
    });
  });

  describe('StorageManagerImpl class', () => {
    it('should implement StorageManager interface', async () => {
      const testData = { test: 'class-impl' };
      const filePath = `${TEST_DIR}/class-test.json`;

      await storageManager.writeJson(filePath, testData);
      const result = await storageManager.readJson<typeof testData>(filePath);

      expect(result).toEqual(testData);
    });

    it('should support all interface methods', async () => {
      // Test ensureDirectory
      await storageManager.ensureDirectory(`${TEST_DIR}/class-dir`);
      expect(await directoryExists(`${TEST_DIR}/class-dir`)).toBe(true);

      // Test writeJson and readJson
      await storageManager.writeJson(`${TEST_DIR}/class-dir/file.json`, { key: 'value' });
      const data = await storageManager.readJson<{ key: string }>(`${TEST_DIR}/class-dir/file.json`);
      expect(data).toEqual({ key: 'value' });

      // Test listFiles
      const files = await storageManager.listFiles(`${TEST_DIR}/class-dir`);
      expect(files).toContain('file.json');

      // Test deleteDirectory
      await storageManager.deleteDirectory(`${TEST_DIR}/class-dir`);
      expect(await directoryExists(`${TEST_DIR}/class-dir`)).toBe(false);
    });
  });

  describe('Edge cases', () => {
    it('should handle special characters in filenames', async () => {
      const testData = { special: true };
      const filePath = `${TEST_DIR}/special-chars_123.json`;

      await writeJson(filePath, testData);
      const result = await readJson<typeof testData>(filePath);

      expect(result).toEqual(testData);
    });

    it('should handle empty objects', async () => {
      const filePath = `${TEST_DIR}/empty.json`;

      await writeJson(filePath, {});
      const result = await readJson<Record<string, never>>(filePath);

      expect(result).toEqual({});
    });

    it('should handle null values in JSON', async () => {
      const testData = { nullValue: null, nested: { alsoNull: null } };
      const filePath = `${TEST_DIR}/null-values.json`;

      await writeJson(filePath, testData);
      const result = await readJson<typeof testData>(filePath);

      expect(result).toEqual(testData);
    });

    it('should handle unicode content', async () => {
      const testData = { emoji: '🚀', chinese: '中文', arabic: 'العربية' };
      const filePath = `${TEST_DIR}/unicode.json`;

      await writeJson(filePath, testData);
      const result = await readJson<typeof testData>(filePath);

      expect(result).toEqual(testData);
    });

    it('should handle large JSON files', async () => {
      const largeArray = Array.from({ length: 1000 }, (_, i) => ({
        id: i,
        name: `Item ${i}`,
        data: 'x'.repeat(100),
      }));
      const filePath = `${TEST_DIR}/large.json`;

      await writeJson(filePath, largeArray);
      const result = await readJson<typeof largeArray>(filePath);

      expect(result).toHaveLength(1000);
      expect(result?.[0]).toEqual({ id: 0, name: 'Item 0', data: 'x'.repeat(100) });
      expect(result?.[999]).toEqual({ id: 999, name: 'Item 999', data: 'x'.repeat(100) });
    });
  });
});


/**
 * Property-Based Tests for Storage Manager
 *
 * **Property 29: Directory auto-creation**
 * **Validates: Requirements 16.5**
 *
 * For any file write operation, all parent directories SHALL be created
 * automatically if they don't exist.
 */
describe('Property-Based Tests', () => {
  // Test directory path for property tests (relative to storage directory)
  const PBT_TEST_DIR = '__pbt_storage_test__';

  // Clean up test directory before and after each test
  beforeEach(async () => {
    await deleteDirectory(PBT_TEST_DIR);
  });

  afterEach(async () => {
    await deleteDirectory(PBT_TEST_DIR);
  });

  /**
   * Custom arbitrary for generating valid directory path segments.
   * Generates path segments that are safe for filesystem operations:
   * - Only alphanumeric characters, hyphens, and underscores
   * - Length between 1 and 20 characters
   */
  const pathSegmentArbitrary = fc.stringOf(
    fc.constantFrom(
      ...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')
    ),
    { minLength: 1, maxLength: 10 }
  );

  /**
   * Custom arbitrary for generating nested directory paths.
   * Generates paths with 1 to 5 nested directory segments.
   */
  const nestedPathArbitrary = fc
    .array(pathSegmentArbitrary, { minLength: 1, maxLength: 5 })
    .map((segments) => segments.join('/'));

  /**
   * Custom arbitrary for generating valid JSON filenames.
   * Generates filenames with alphanumeric characters and .json extension.
   */
  const jsonFilenameArbitrary = fc
    .stringOf(
      fc.constantFrom(
        ...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')
      ),
      { minLength: 1, maxLength: 10 }
    )
    .map((name) => `${name}.json`);

  /**
   * Custom arbitrary for generating simple test JSON data.
   * Uses simple types to avoid serialization issues.
   */
  const jsonDataArbitrary = fc.record({
    id: fc.stringOf(fc.constantFrom(...'abcdef0123456789'.split('')), { minLength: 8, maxLength: 8 }),
    name: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz '.split('')), { minLength: 1, maxLength: 20 }),
    value: fc.integer({ min: -1000, max: 1000 }),
    active: fc.boolean(),
    tags: fc.array(
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 1, maxLength: 5 }),
      { minLength: 0, maxLength: 3 }
    ),
  });

  /**
   * Helper to generate a unique test path for each iteration
   * This prevents race conditions between test iterations
   */
  const uniquePathArbitrary = fc
    .tuple(
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 8, maxLength: 8 }),
      nestedPathArbitrary
    )
    .map(([uniqueId, nestedPath]) => `${uniqueId}/${nestedPath}`);

  describe('Property 29: Directory auto-creation', () => {
    /**
     * **Validates: Requirements 16.5**
     *
     * For any file write operation with a nested directory path,
     * all parent directories SHALL be created automatically if they don't exist.
     * The file should be written correctly and readable afterwards.
     */
    it('should automatically create all parent directories for any nested path', async () => {
      await fc.assert(
        fc.asyncProperty(
          uniquePathArbitrary,
          jsonFilenameArbitrary,
          jsonDataArbitrary,
          async (nestedPath, filename, data) => {
            // Construct the full file path with nested directories
            const filePath = `${PBT_TEST_DIR}/${nestedPath}/${filename}`;

            // Verify the parent directory does NOT exist before write
            const parentDir = `${PBT_TEST_DIR}/${nestedPath}`;
            const parentExistsBefore = await directoryExists(parentDir);
            expect(parentExistsBefore).toBe(false);

            // Write the JSON file - this should auto-create all parent directories
            await writeJson(filePath, data);

            // Verify the parent directory now EXISTS after write
            const parentExistsAfter = await directoryExists(parentDir);
            expect(parentExistsAfter).toBe(true);

            // Verify the file was written correctly
            const fileExistsAfter = await fileExists(filePath);
            expect(fileExistsAfter).toBe(true);

            // Verify the data can be read back correctly
            const readData = await readJson<typeof data>(filePath);
            expect(readData).toEqual(data);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Additional property test: Verify each intermediate directory is created.
     * For a path like a/b/c/d/file.json, directories a, a/b, a/b/c, and a/b/c/d
     * should all be created.
     */
    it('should create all intermediate directories in the path', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 8, maxLength: 8 }),
          fc.array(pathSegmentArbitrary, { minLength: 2, maxLength: 5 }),
          jsonFilenameArbitrary,
          jsonDataArbitrary,
          async (uniqueId, pathSegments, filename, data) => {
            // Construct the full file path with unique prefix
            const nestedPath = pathSegments.join('/');
            const filePath = `${PBT_TEST_DIR}/${uniqueId}/${nestedPath}/${filename}`;

            // Write the JSON file
            await writeJson(filePath, data);

            // Verify each intermediate directory exists
            let currentPath = `${PBT_TEST_DIR}/${uniqueId}`;
            for (const segment of pathSegments) {
              currentPath = `${currentPath}/${segment}`;
              const exists = await directoryExists(currentPath);
              expect(exists).toBe(true);
            }

            // Verify the file exists and is readable
            const readData = await readJson<typeof data>(filePath);
            expect(readData).toEqual(data);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property test: Writing to the same nested path multiple times should work.
     * The directory should be created on first write and reused on subsequent writes.
     */
    it('should handle multiple writes to the same nested directory', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 8, maxLength: 8 }),
          nestedPathArbitrary,
          fc.array(jsonFilenameArbitrary, { minLength: 2, maxLength: 4 }),
          jsonDataArbitrary,
          async (uniqueId, nestedPath, filenames, data) => {
            // Ensure unique filenames
            const uniqueFilenames = [...new Set(filenames)];
            if (uniqueFilenames.length < 2) {
              return; // Skip if we don't have enough unique files
            }

            const basePath = `${PBT_TEST_DIR}/${uniqueId}/${nestedPath}`;

            // Write multiple files to the same nested directory
            for (const filename of uniqueFilenames) {
              const filePath = `${basePath}/${filename}`;
              await writeJson(filePath, { ...data, filename });
            }

            // Verify all files exist and are readable
            for (const filename of uniqueFilenames) {
              const filePath = `${basePath}/${filename}`;
              const readData = await readJson<{ filename: string }>(filePath);
              expect(readData?.filename).toBe(filename);
            }

            // Verify the directory contains all the files
            const dirFiles = await listFiles(basePath);
            for (const filename of uniqueFilenames) {
              expect(dirFiles).toContain(filename);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property test: Deep nesting should work correctly.
     * Tests paths with varying depths to ensure the recursive directory creation works.
     */
    it('should handle deeply nested directory structures', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 8, maxLength: 8 }),
          fc.integer({ min: 1, max: 10 }),
          jsonFilenameArbitrary,
          jsonDataArbitrary,
          async (uniqueId, depth, filename, data) => {
            // Create a path with the specified depth
            const pathSegments = Array.from({ length: depth }, (_, i) => `level${i + 1}`);
            const nestedPath = pathSegments.join('/');
            const filePath = `${PBT_TEST_DIR}/${uniqueId}/${nestedPath}/${filename}`;

            // Write the JSON file
            await writeJson(filePath, data);

            // Verify the file exists at the correct depth
            const fileExistsResult = await fileExists(filePath);
            expect(fileExistsResult).toBe(true);

            // Verify the data can be read back
            const readData = await readJson<typeof data>(filePath);
            expect(readData).toEqual(data);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
