/**
 * Job Manager
 *
 * Manages job lifecycle, status tracking, and artifact storage.
 *
 * Requirements:
 * - 11.1: Assign unique jobId and initialize status to "pending" when job is created
 * - 11.2: Update status to "running" when job starts execution
 * - 11.3: Update status to "completed" when job completes successfully
 * - 11.4: Update status to "failed" and record error message when job fails
 * - 11.5: Return current status and metadata when administrator requests job status
 * - 11.6: Return job's output files and summary when administrator requests job results
 *
 * Implementation Notes:
 * - Generate unique jobId using UUID
 * - Store job metadata as `./storage/sources/{sourceId}/jobs/{jobId}/job.json`
 * - Job artifacts stored in `./storage/sources/{sourceId}/jobs/{jobId}/`
 * - Execute jobs in-process using async functions (no external queue)
 * - Update job status atomically by rewriting job.json
 */

import { v4 as uuidv4 } from 'uuid';
import { Job, JobType, JobStatus } from './types';
import {
  readJson,
  writeJson,
  listDirectories,
  ensureDirectory,
  getAbsolutePath,
} from './storage';

/**
 * Error thrown when a job is not found
 */
export class JobNotFoundError extends Error {
  constructor(jobId: string) {
    super(`Job with jobId '${jobId}' not found`);
    this.name = 'JobNotFoundError';
  }
}

/**
 * Error thrown when a source is not found for job operations
 */
export class SourceNotFoundForJobError extends Error {
  constructor(sourceId: string) {
    super(`Source with sourceId '${sourceId}' not found`);
    this.name = 'SourceNotFoundForJobError';
  }
}

/**
 * Error thrown when an invalid job status transition is attempted
 */
export class InvalidJobStatusTransitionError extends Error {
  constructor(currentStatus: JobStatus, newStatus: JobStatus) {
    super(`Invalid job status transition from '${currentStatus}' to '${newStatus}'`);
    this.name = 'InvalidJobStatusTransitionError';
  }
}

/**
 * In-memory index mapping jobId to sourceId for fast lookups
 * This is populated lazily when jobs are created or looked up
 */
const jobSourceIndex: Map<string, string> = new Map();

/**
 * Gets the storage path for a job's metadata file
 */
function getJobPath(sourceId: string, jobId: string): string {
  return `sources/${sourceId}/jobs/${jobId}/job.json`;
}

/**
 * Gets the storage path for a job's artifact directory
 */
function getJobDirectoryPath(sourceId: string, jobId: string): string {
  return `sources/${sourceId}/jobs/${jobId}`;
}

/**
 * Gets the storage path for all jobs of a source
 */
function getSourceJobsPath(sourceId: string): string {
  return `sources/${sourceId}/jobs`;
}

/**
 * Validates job status transitions.
 * Valid transitions:
 * - pending → running
 * - running → completed
 * - running → failed
 *
 * @param currentStatus - The current job status
 * @param newStatus - The new status to transition to
 * @returns true if the transition is valid
 */
function isValidStatusTransition(currentStatus: JobStatus, newStatus: JobStatus): boolean {
  const validTransitions: Record<JobStatus, JobStatus[]> = {
    pending: ['running'],
    running: ['completed', 'failed'],
    completed: [], // Terminal state
    failed: [], // Terminal state
  };

  return validTransitions[currentStatus].includes(newStatus);
}

/**
 * Job Manager Interface
 */
export interface JobManager {
  createJob(sourceId: string, type: JobType): Promise<Job>;
  getJob(jobId: string): Promise<Job | null>;
  updateJobStatus(jobId: string, status: JobStatus, error?: string): Promise<void>;
  getJobArtifactPath(jobId: string): string;
  listJobsForSource(sourceId: string): Promise<Job[]>;
}

/**
 * Creates a new job for a source.
 *
 * @param sourceId - The source ID to create the job for
 * @param type - The type of job ('discovery' or 'scrape')
 * @returns The created job with pending status
 */
export async function createJob(sourceId: string, type: JobType): Promise<Job> {
  // Generate unique jobId using UUID (Requirement 11.1)
  const jobId = uuidv4();
  const now = new Date().toISOString();

  // Create job with pending status (Requirement 11.1)
  const job: Job = {
    jobId,
    sourceId,
    type,
    status: 'pending',
    createdAt: now,
  };

  // Ensure the job directory exists
  const jobDirPath = getJobDirectoryPath(sourceId, jobId);
  await ensureDirectory(jobDirPath);

  // Store job metadata
  const jobPath = getJobPath(sourceId, jobId);
  await writeJson(jobPath, job);

  // Update the in-memory index
  jobSourceIndex.set(jobId, sourceId);

  return job;
}

/**
 * Retrieves a job by its jobId.
 * Searches across all sources if the job is not in the in-memory index.
 *
 * @param jobId - The unique identifier of the job
 * @returns The job, or null if not found
 */
export async function getJob(jobId: string): Promise<Job | null> {
  // First, check the in-memory index
  const cachedSourceId = jobSourceIndex.get(jobId);
  if (cachedSourceId) {
    const jobPath = getJobPath(cachedSourceId, jobId);
    const job = await readJson<Job>(jobPath);
    if (job) {
      return job;
    }
    // If not found, remove from cache and continue searching
    jobSourceIndex.delete(jobId);
  }

  // Search across all sources
  const sourceIds = await listDirectories('sources');
  for (const sourceId of sourceIds) {
    const jobPath = getJobPath(sourceId, jobId);
    const job = await readJson<Job>(jobPath);
    if (job) {
      // Update the in-memory index for future lookups
      jobSourceIndex.set(jobId, sourceId);
      return job;
    }
  }

  return null;
}

/**
 * Updates the status of a job.
 *
 * @param jobId - The unique identifier of the job
 * @param status - The new status to set
 * @param error - Optional error message (required when status is 'failed')
 * @throws JobNotFoundError if the job doesn't exist
 * @throws InvalidJobStatusTransitionError if the status transition is invalid
 */
export async function updateJobStatus(
  jobId: string,
  status: JobStatus,
  error?: string
): Promise<void> {
  // Get the current job
  const job = await getJob(jobId);
  if (!job) {
    throw new JobNotFoundError(jobId);
  }

  // Validate status transition
  if (!isValidStatusTransition(job.status, status)) {
    throw new InvalidJobStatusTransitionError(job.status, status);
  }

  const now = new Date().toISOString();

  // Update job based on new status
  const updatedJob: Job = {
    ...job,
    status,
  };

  // Set startedAt when transitioning to running (Requirement 11.2)
  if (status === 'running') {
    updatedJob.startedAt = now;
  }

  // Set completedAt when transitioning to completed or failed (Requirements 11.3, 11.4)
  if (status === 'completed' || status === 'failed') {
    updatedJob.completedAt = now;
  }

  // Set error message when status is failed (Requirement 11.4)
  if (status === 'failed' && error) {
    updatedJob.error = error;
  }

  // Store the updated job (atomic update by rewriting job.json)
  const jobPath = getJobPath(job.sourceId, jobId);
  await writeJson(jobPath, updatedJob);
}

/**
 * Gets the absolute filesystem path for a job's artifact directory.
 * This is where job outputs (discovery_urls.json, manifest.json, etc.) are stored.
 *
 * @param jobId - The unique identifier of the job
 * @returns The absolute path to the job's artifact directory
 * @throws JobNotFoundError if the job doesn't exist in the index
 */
export function getJobArtifactPath(jobId: string): string {
  // Check the in-memory index first
  const sourceId = jobSourceIndex.get(jobId);
  if (sourceId) {
    const relativePath = getJobDirectoryPath(sourceId, jobId);
    return getAbsolutePath(relativePath);
  }

  // If not in index, we need to search for it
  // This is a synchronous function, so we can't do async lookups here
  // The caller should ensure the job exists before calling this
  throw new JobNotFoundError(jobId);
}

/**
 * Gets the relative storage path for a job's artifact directory.
 * Useful for constructing paths to specific artifacts.
 *
 * @param sourceId - The source ID
 * @param jobId - The job ID
 * @returns The relative path to the job's artifact directory
 */
export function getJobArtifactRelativePath(sourceId: string, jobId: string): string {
  return getJobDirectoryPath(sourceId, jobId);
}

/**
 * Lists all jobs for a specific source.
 *
 * @param sourceId - The source ID to list jobs for
 * @returns Array of jobs for the source, sorted by creation date (newest first)
 */
export async function listJobsForSource(sourceId: string): Promise<Job[]> {
  const jobsPath = getSourceJobsPath(sourceId);
  const jobIds = await listDirectories(jobsPath);

  const jobs: Job[] = [];
  for (const jobId of jobIds) {
    const jobPath = getJobPath(sourceId, jobId);
    const job = await readJson<Job>(jobPath);
    if (job) {
      // Update the in-memory index
      jobSourceIndex.set(jobId, sourceId);
      jobs.push(job);
    }
  }

  // Sort by creation date, newest first
  jobs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return jobs;
}

/**
 * Ensures a job is in the in-memory index.
 * Call this after creating or retrieving a job to enable getJobArtifactPath.
 *
 * @param jobId - The job ID
 * @param sourceId - The source ID
 */
export function indexJob(jobId: string, sourceId: string): void {
  jobSourceIndex.set(jobId, sourceId);
}

/**
 * Clears the in-memory job index.
 * Useful for testing.
 */
export function clearJobIndex(): void {
  jobSourceIndex.clear();
}

/**
 * Job Manager class implementation
 */
export class JobManagerImpl implements JobManager {
  createJob(sourceId: string, type: JobType): Promise<Job> {
    return createJob(sourceId, type);
  }

  getJob(jobId: string): Promise<Job | null> {
    return getJob(jobId);
  }

  updateJobStatus(jobId: string, status: JobStatus, error?: string): Promise<void> {
    return updateJobStatus(jobId, status, error);
  }

  getJobArtifactPath(jobId: string): string {
    return getJobArtifactPath(jobId);
  }

  listJobsForSource(sourceId: string): Promise<Job[]> {
    return listJobsForSource(sourceId);
  }
}

/**
 * Default job manager instance
 */
export const jobManager: JobManager = new JobManagerImpl();
