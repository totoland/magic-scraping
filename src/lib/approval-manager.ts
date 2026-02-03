/**
 * Approval Manager
 *
 * Manages human approval of discovered URLs.
 *
 * Requirements:
 * - 7.2: Store approved URL list in approvals.json file
 * - 7.5: Store approvals.json in the path ./storage/sources/{sourceId}/approvals.json
 * - 7.6: Return the list of approved URLs from approvals.json
 * - 7.7: Return an empty list when no approvals exist
 *
 * Implementation Notes:
 * - Store approvals as `./storage/sources/{sourceId}/approvals.json`
 * - Store normalized URLs for consistency
 * - Overwrite entire approval set on each update (no incremental updates)
 * - Return empty array if no approvals exist
 */

import { ApprovalSet } from './types';
import { readJson, writeJson, deleteFile, fileExists } from './storage';
import { normalize } from './url-normalizer';

/**
 * Error thrown when a source is not found
 */
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/**
 * Gets the storage path for a source's approvals file
 *
 * @param sourceId - The unique identifier of the source
 * @returns The path to the approvals.json file relative to storage directory
 */
function getApprovalsPath(sourceId: string): string {
  return `sources/${sourceId}/approvals.json`;
}

/**
 * Approval Manager Interface
 */
export interface ApprovalManager {
  setApprovals(sourceId: string, urls: string[]): Promise<void>;
  getApprovals(sourceId: string): Promise<string[]>;
  clearApprovals(sourceId: string): Promise<void>;
}

/**
 * Sets the approved URLs for a source.
 * Normalizes all URLs before storing for consistency.
 * Overwrites any existing approvals (no incremental updates).
 *
 * @param sourceId - The unique identifier of the source
 * @param urls - Array of URLs to approve
 * @throws Error if URL normalization fails
 */
export async function setApprovals(sourceId: string, urls: string[]): Promise<void> {
  // Normalize all URLs for consistency
  const normalizedUrls = urls.map((url) => {
    try {
      return normalize(url);
    } catch {
      // If normalization fails, use the original URL
      return url;
    }
  });

  // Remove duplicates while preserving order
  const uniqueUrls = [...new Set(normalizedUrls)];

  // Create the approval set
  const approvalSet: ApprovalSet = {
    sourceId,
    approvedUrls: uniqueUrls,
    approvedAt: new Date().toISOString(),
  };

  // Store the approvals (Requirement 7.2, 7.5)
  const approvalsPath = getApprovalsPath(sourceId);
  await writeJson(approvalsPath, approvalSet);
}

/**
 * Gets the approved URLs for a source.
 *
 * @param sourceId - The unique identifier of the source
 * @returns Array of approved URLs, or empty array if no approvals exist (Requirement 7.7)
 */
export async function getApprovals(sourceId: string): Promise<string[]> {
  const approvalsPath = getApprovalsPath(sourceId);
  const approvalSet = await readJson<ApprovalSet>(approvalsPath);

  // Return empty array if no approvals exist (Requirement 7.7)
  if (approvalSet === null) {
    return [];
  }

  return approvalSet.approvedUrls;
}

/**
 * Clears all approvals for a source by removing the approvals.json file.
 *
 * @param sourceId - The unique identifier of the source
 */
export async function clearApprovals(sourceId: string): Promise<void> {
  const approvalsPath = getApprovalsPath(sourceId);
  await deleteFile(approvalsPath);
}

/**
 * Checks if approvals exist for a source.
 *
 * @param sourceId - The unique identifier of the source
 * @returns true if approvals exist, false otherwise
 */
export async function hasApprovals(sourceId: string): Promise<boolean> {
  const approvalsPath = getApprovalsPath(sourceId);
  return fileExists(approvalsPath);
}

/**
 * Gets the full approval set including metadata.
 *
 * @param sourceId - The unique identifier of the source
 * @returns The full ApprovalSet object, or null if no approvals exist
 */
export async function getApprovalSet(sourceId: string): Promise<ApprovalSet | null> {
  const approvalsPath = getApprovalsPath(sourceId);
  return readJson<ApprovalSet>(approvalsPath);
}

/**
 * Approval Manager class implementation
 */
export class ApprovalManagerImpl implements ApprovalManager {
  setApprovals(sourceId: string, urls: string[]): Promise<void> {
    return setApprovals(sourceId, urls);
  }

  getApprovals(sourceId: string): Promise<string[]> {
    return getApprovals(sourceId);
  }

  clearApprovals(sourceId: string): Promise<void> {
    return clearApprovals(sourceId);
  }
}

/**
 * Default approval manager instance
 */
export const approvalManager: ApprovalManager = new ApprovalManagerImpl();
