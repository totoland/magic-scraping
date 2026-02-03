/**
 * Storage Manager
 *
 * Abstracts filesystem operations for JSON persistence.
 *
 * Requirements:
 * - 16.1: Store all data under the ./storage directory in the project root
 * - 16.5: Create the storage directory structure automatically when needed
 *
 * Implementation Notes:
 * - Use Node.js `fs/promises` for async file operations
 * - Create parent directories automatically when writing files
 * - Handle file not found errors gracefully (return null)
 * - Use proper JSON serialization with indentation for readability
 */

import * as fs from 'fs/promises';
import * as path from 'path';

/**
 * Interface for Storage Manager
 */
export interface StorageManager {
  readJson<T>(filePath: string): Promise<T | null>;
  writeJson<T>(filePath: string, data: T): Promise<void>;
  deleteDirectory(dirPath: string): Promise<void>;
  ensureDirectory(dirPath: string): Promise<void>;
  listFiles(dirPath: string): Promise<string[]>;
}

/**
 * The base storage directory path relative to project root
 */
const STORAGE_BASE_DIR = 'storage';

/**
 * Resolves a path relative to the storage directory.
 *
 * @param relativePath - Path relative to the storage directory
 * @returns Absolute path to the file or directory
 */
function resolveStoragePath(relativePath: string): string {
  // Get the project root (assuming this file is in src/lib/)
  const projectRoot = process.cwd();
  return path.join(projectRoot, STORAGE_BASE_DIR, relativePath);
}

/**
 * Reads a JSON file and parses its contents.
 *
 * @param filePath - Path to the JSON file relative to the storage directory
 * @returns The parsed JSON data, or null if the file doesn't exist
 */
export async function readJson<T>(filePath: string): Promise<T | null> {
  const absolutePath = resolveStoragePath(filePath);

  try {
    const content = await fs.readFile(absolutePath, 'utf-8');
    return JSON.parse(content) as T;
  } catch (error) {
    // Handle file not found errors gracefully
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    // Re-throw other errors (e.g., JSON parse errors, permission errors)
    throw error;
  }
}

/**
 * Writes data to a JSON file with proper formatting.
 * Creates parent directories automatically if they don't exist.
 *
 * @param filePath - Path to the JSON file relative to the storage directory
 * @param data - The data to write to the file
 */
export async function writeJson<T>(filePath: string, data: T): Promise<void> {
  const absolutePath = resolveStoragePath(filePath);

  // Ensure parent directories exist (Requirement 16.5)
  const parentDir = path.dirname(absolutePath);
  await fs.mkdir(parentDir, { recursive: true });

  // Write JSON with indentation for readability
  const content = JSON.stringify(data, null, 2);
  await fs.writeFile(absolutePath, content, 'utf-8');
}

/**
 * Deletes a directory and all its contents recursively.
 *
 * @param dirPath - Path to the directory relative to the storage directory
 */
export async function deleteDirectory(dirPath: string): Promise<void> {
  const absolutePath = resolveStoragePath(dirPath);

  try {
    await fs.rm(absolutePath, { recursive: true, force: true });
  } catch (error) {
    // Handle directory not found errors gracefully
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return;
    }
    throw error;
  }
}

/**
 * Ensures a directory exists, creating it and any parent directories if needed.
 *
 * @param dirPath - Path to the directory relative to the storage directory
 */
export async function ensureDirectory(dirPath: string): Promise<void> {
  const absolutePath = resolveStoragePath(dirPath);
  await fs.mkdir(absolutePath, { recursive: true });
}

/**
 * Lists all files in a directory.
 *
 * @param dirPath - Path to the directory relative to the storage directory
 * @returns Array of filenames in the directory, or empty array if directory doesn't exist
 */
export async function listFiles(dirPath: string): Promise<string[]> {
  const absolutePath = resolveStoragePath(dirPath);

  try {
    const entries = await fs.readdir(absolutePath, { withFileTypes: true });
    // Return only files, not directories
    return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  } catch (error) {
    // Handle directory not found errors gracefully
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

/**
 * Lists all subdirectories in a directory.
 *
 * @param dirPath - Path to the directory relative to the storage directory
 * @returns Array of directory names, or empty array if directory doesn't exist
 */
export async function listDirectories(dirPath: string): Promise<string[]> {
  const absolutePath = resolveStoragePath(dirPath);

  try {
    const entries = await fs.readdir(absolutePath, { withFileTypes: true });
    // Return only directories, not files
    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch (error) {
    // Handle directory not found errors gracefully
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

/**
 * Checks if a file exists.
 *
 * @param filePath - Path to the file relative to the storage directory
 * @returns true if the file exists, false otherwise
 */
export async function fileExists(filePath: string): Promise<boolean> {
  const absolutePath = resolveStoragePath(filePath);

  try {
    const stats = await fs.stat(absolutePath);
    return stats.isFile();
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}

/**
 * Checks if a directory exists.
 *
 * @param dirPath - Path to the directory relative to the storage directory
 * @returns true if the directory exists, false otherwise
 */
export async function directoryExists(dirPath: string): Promise<boolean> {
  const absolutePath = resolveStoragePath(dirPath);

  try {
    const stats = await fs.stat(absolutePath);
    return stats.isDirectory();
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}

/**
 * Deletes a single file.
 *
 * @param filePath - Path to the file relative to the storage directory
 */
export async function deleteFile(filePath: string): Promise<void> {
  const absolutePath = resolveStoragePath(filePath);

  try {
    await fs.unlink(absolutePath);
  } catch (error) {
    // Handle file not found errors gracefully
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return;
    }
    throw error;
  }
}

/**
 * Gets the absolute path for a storage-relative path.
 * Useful for operations that need the full path.
 *
 * @param relativePath - Path relative to the storage directory
 * @returns Absolute path
 */
export function getAbsolutePath(relativePath: string): string {
  return resolveStoragePath(relativePath);
}

/**
 * Storage Manager class implementation
 */
export class StorageManagerImpl implements StorageManager {
  readJson<T>(filePath: string): Promise<T | null> {
    return readJson<T>(filePath);
  }

  writeJson<T>(filePath: string, data: T): Promise<void> {
    return writeJson<T>(filePath, data);
  }

  deleteDirectory(dirPath: string): Promise<void> {
    return deleteDirectory(dirPath);
  }

  ensureDirectory(dirPath: string): Promise<void> {
    return ensureDirectory(dirPath);
  }

  listFiles(dirPath: string): Promise<string[]> {
    return listFiles(dirPath);
  }
}

/**
 * Default storage manager instance
 */
export const storageManager: StorageManager = new StorageManagerImpl();
