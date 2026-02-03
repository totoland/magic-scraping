/**
 * Source Manager
 *
 * Manages CRUD operations for website source configurations.
 *
 * Requirements:
 * - 1.1: Store source configuration as JSON file in Storage directory
 * - 1.2: Return list of all stored source configurations
 * - 1.3: Return specific source configuration by sourceId
 * - 1.4: Modify corresponding JSON file with new configuration
 * - 1.5: Remove source's JSON file and all associated job artifacts
 * - 1.6: Validate required fields: sourceId, baseUrl, sitemapUrl, includePatterns, excludePatterns, maxPages, maxDepth, rateLimitMs, respectRobotsTxt, allowSubdomains
 * - 1.7: Reject invalid baseUrl format with validation error
 * - 1.8: Reject duplicate sourceId with conflict error
 *
 * Implementation Notes:
 * - Store each source as `./storage/sources/{sourceId}/config.json`
 * - Validate sourceId uniqueness on creation
 * - Validate baseUrl format (must be valid HTTP/HTTPS URL)
 * - Generate timestamps automatically
 */

import {
  SourceConfig,
  CreateSourceInput,
  UpdateSourceInput,
} from './types';
import {
  readJson,
  writeJson,
  deleteDirectory,
  listDirectories,
  fileExists,
} from './storage';

/**
 * Error thrown when validation fails
 */
export class ValidationError extends Error {
  constructor(message: string, public details?: unknown) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Error thrown when a resource already exists
 */
export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

/**
 * Error thrown when a resource is not found
 */
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/**
 * Gets the storage path for a source's config file
 */
function getSourceConfigPath(sourceId: string): string {
  return `sources/${sourceId}/config.json`;
}

/**
 * Gets the storage path for a source's directory
 */
function getSourceDirectoryPath(sourceId: string): string {
  return `sources/${sourceId}`;
}

/**
 * Validates that a URL is a valid HTTP or HTTPS URL
 */
function isValidHttpUrl(urlString: string): boolean {
  try {
    const url = new URL(urlString);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validates a sourceId format (kebab-case, alphanumeric with hyphens)
 */
function isValidSourceId(sourceId: string): boolean {
  // Must be non-empty, start and end with alphanumeric, contain only lowercase letters, numbers, and hyphens
  const kebabCaseRegex = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  return kebabCaseRegex.test(sourceId);
}

/**
 * Validates a source configuration input
 */
function validateSourceInput(input: CreateSourceInput): void {
  const errors: string[] = [];

  // Validate sourceId
  if (!input.sourceId || typeof input.sourceId !== 'string') {
    errors.push('sourceId is required and must be a string');
  } else if (!isValidSourceId(input.sourceId)) {
    errors.push('sourceId must be in kebab-case format (lowercase letters, numbers, and hyphens only)');
  }

  // Validate baseUrl (Requirement 1.7)
  if (!input.baseUrl || typeof input.baseUrl !== 'string') {
    errors.push('baseUrl is required and must be a string');
  } else if (!isValidHttpUrl(input.baseUrl)) {
    errors.push('baseUrl must be a valid HTTP or HTTPS URL');
  }

  // Validate sitemapUrl if provided
  if (input.sitemapUrl !== undefined && input.sitemapUrl !== null && input.sitemapUrl !== '') {
    if (typeof input.sitemapUrl !== 'string' || !isValidHttpUrl(input.sitemapUrl)) {
      errors.push('sitemapUrl must be a valid HTTP or HTTPS URL');
    }
  }

  // Validate includePatterns
  if (!Array.isArray(input.includePatterns)) {
    errors.push('includePatterns is required and must be an array');
  }

  // Validate excludePatterns
  if (!Array.isArray(input.excludePatterns)) {
    errors.push('excludePatterns is required and must be an array');
  }

  // Validate maxPages if provided
  if (input.maxPages !== undefined && input.maxPages !== null) {
    if (typeof input.maxPages !== 'number' || input.maxPages < 1 || !Number.isInteger(input.maxPages)) {
      errors.push('maxPages must be a positive integer');
    }
  }

  // Validate maxDepth if provided
  if (input.maxDepth !== undefined && input.maxDepth !== null) {
    if (typeof input.maxDepth !== 'number' || input.maxDepth < 0 || !Number.isInteger(input.maxDepth)) {
      errors.push('maxDepth must be a non-negative integer');
    }
  }

  // Validate rateLimitMs
  if (input.rateLimitMs === undefined || input.rateLimitMs === null) {
    errors.push('rateLimitMs is required');
  } else if (typeof input.rateLimitMs !== 'number' || input.rateLimitMs < 0) {
    errors.push('rateLimitMs must be a non-negative number');
  }

  // Validate respectRobotsTxt
  if (typeof input.respectRobotsTxt !== 'boolean') {
    errors.push('respectRobotsTxt is required and must be a boolean');
  }

  // Validate allowSubdomains
  if (typeof input.allowSubdomains !== 'boolean') {
    errors.push('allowSubdomains is required and must be a boolean');
  }

  if (errors.length > 0) {
    throw new ValidationError('Source configuration validation failed', errors);
  }
}

/**
 * Validates partial source updates
 */
function validateSourceUpdate(updates: UpdateSourceInput): void {
  const errors: string[] = [];

  // Validate baseUrl if provided
  if (updates.baseUrl !== undefined) {
    if (typeof updates.baseUrl !== 'string' || !isValidHttpUrl(updates.baseUrl)) {
      errors.push('baseUrl must be a valid HTTP or HTTPS URL');
    }
  }

  // Validate sitemapUrl if provided
  if (updates.sitemapUrl !== undefined && updates.sitemapUrl !== null && updates.sitemapUrl !== '') {
    if (typeof updates.sitemapUrl !== 'string' || !isValidHttpUrl(updates.sitemapUrl)) {
      errors.push('sitemapUrl must be a valid HTTP or HTTPS URL');
    }
  }

  // Validate includePatterns if provided
  if (updates.includePatterns !== undefined && !Array.isArray(updates.includePatterns)) {
    errors.push('includePatterns must be an array');
  }

  // Validate excludePatterns if provided
  if (updates.excludePatterns !== undefined && !Array.isArray(updates.excludePatterns)) {
    errors.push('excludePatterns must be an array');
  }

  // Validate maxPages if provided
  if (updates.maxPages !== undefined && updates.maxPages !== null) {
    if (typeof updates.maxPages !== 'number' || updates.maxPages < 1 || !Number.isInteger(updates.maxPages)) {
      errors.push('maxPages must be a positive integer');
    }
  }

  // Validate maxDepth if provided
  if (updates.maxDepth !== undefined && updates.maxDepth !== null) {
    if (typeof updates.maxDepth !== 'number' || updates.maxDepth < 0 || !Number.isInteger(updates.maxDepth)) {
      errors.push('maxDepth must be a non-negative integer');
    }
  }

  // Validate rateLimitMs if provided
  if (updates.rateLimitMs !== undefined) {
    if (typeof updates.rateLimitMs !== 'number' || updates.rateLimitMs < 0) {
      errors.push('rateLimitMs must be a non-negative number');
    }
  }

  // Validate respectRobotsTxt if provided
  if (updates.respectRobotsTxt !== undefined && typeof updates.respectRobotsTxt !== 'boolean') {
    errors.push('respectRobotsTxt must be a boolean');
  }

  // Validate allowSubdomains if provided
  if (updates.allowSubdomains !== undefined && typeof updates.allowSubdomains !== 'boolean') {
    errors.push('allowSubdomains must be a boolean');
  }

  if (errors.length > 0) {
    throw new ValidationError('Source update validation failed', errors);
  }
}

/**
 * Source Manager Interface
 */
export interface SourceManager {
  createSource(config: CreateSourceInput): Promise<SourceConfig>;
  getSource(sourceId: string): Promise<SourceConfig | null>;
  listSources(): Promise<SourceConfig[]>;
  updateSource(sourceId: string, updates: UpdateSourceInput): Promise<SourceConfig>;
  deleteSource(sourceId: string): Promise<void>;
}

/**
 * Creates a new source configuration.
 *
 * @param config - The source configuration to create (without timestamps)
 * @returns The created source configuration with timestamps
 * @throws ValidationError if the configuration is invalid
 * @throws ConflictError if a source with the same sourceId already exists
 */
export async function createSource(config: CreateSourceInput): Promise<SourceConfig> {
  // Validate the input (Requirement 1.6, 1.7)
  validateSourceInput(config);

  // Check for duplicate sourceId (Requirement 1.8)
  const existingSource = await getSource(config.sourceId);
  if (existingSource !== null) {
    throw new ConflictError(`Source with sourceId '${config.sourceId}' already exists`);
  }

  // Generate timestamps
  const now = new Date().toISOString();

  // Create the full source configuration
  const sourceConfig: SourceConfig = {
    ...config,
    createdAt: now,
    updatedAt: now,
  };

  // Store the source configuration (Requirement 1.1)
  const configPath = getSourceConfigPath(config.sourceId);
  await writeJson(configPath, sourceConfig);

  return sourceConfig;
}

/**
 * Retrieves a source configuration by sourceId.
 *
 * @param sourceId - The unique identifier of the source
 * @returns The source configuration, or null if not found
 */
export async function getSource(sourceId: string): Promise<SourceConfig | null> {
  const configPath = getSourceConfigPath(sourceId);
  return readJson<SourceConfig>(configPath);
}

/**
 * Lists all source configurations.
 *
 * @returns Array of all source configurations
 */
export async function listSources(): Promise<SourceConfig[]> {
  // Get all source directories
  const sourceIds = await listDirectories('sources');

  // Load each source configuration
  const sources: SourceConfig[] = [];
  for (const sourceId of sourceIds) {
    const source = await getSource(sourceId);
    if (source !== null) {
      sources.push(source);
    }
  }

  return sources;
}

/**
 * Updates an existing source configuration.
 *
 * @param sourceId - The unique identifier of the source to update
 * @param updates - The partial updates to apply
 * @returns The updated source configuration
 * @throws NotFoundError if the source doesn't exist
 * @throws ValidationError if the updates are invalid
 */
export async function updateSource(
  sourceId: string,
  updates: UpdateSourceInput
): Promise<SourceConfig> {
  // Validate the updates
  validateSourceUpdate(updates);

  // Get the existing source
  const existingSource = await getSource(sourceId);
  if (existingSource === null) {
    throw new NotFoundError(`Source with sourceId '${sourceId}' not found`);
  }

  // Apply updates and update timestamp (Requirement 1.4)
  const updatedSource: SourceConfig = {
    ...existingSource,
    ...updates,
    sourceId: existingSource.sourceId, // Ensure sourceId cannot be changed
    createdAt: existingSource.createdAt, // Preserve original creation time
    updatedAt: new Date().toISOString(),
  };

  // Store the updated configuration
  const configPath = getSourceConfigPath(sourceId);
  await writeJson(configPath, updatedSource);

  return updatedSource;
}

/**
 * Deletes a source and all its associated data.
 *
 * @param sourceId - The unique identifier of the source to delete
 * @throws NotFoundError if the source doesn't exist
 */
export async function deleteSource(sourceId: string): Promise<void> {
  // Check if the source exists
  const configPath = getSourceConfigPath(sourceId);
  const exists = await fileExists(configPath);
  if (!exists) {
    throw new NotFoundError(`Source with sourceId '${sourceId}' not found`);
  }

  // Delete the entire source directory including all job artifacts (Requirement 1.5)
  const sourceDirPath = getSourceDirectoryPath(sourceId);
  await deleteDirectory(sourceDirPath);
}

/**
 * Source Manager class implementation
 */
export class SourceManagerImpl implements SourceManager {
  createSource(config: CreateSourceInput): Promise<SourceConfig> {
    return createSource(config);
  }

  getSource(sourceId: string): Promise<SourceConfig | null> {
    return getSource(sourceId);
  }

  listSources(): Promise<SourceConfig[]> {
    return listSources();
  }

  updateSource(sourceId: string, updates: UpdateSourceInput): Promise<SourceConfig> {
    return updateSource(sourceId, updates);
  }

  deleteSource(sourceId: string): Promise<void> {
    return deleteSource(sourceId);
  }
}

/**
 * Default source manager instance
 */
export const sourceManager: SourceManager = new SourceManagerImpl();
