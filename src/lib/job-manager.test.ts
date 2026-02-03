/**
 * Property-Based Tests for Job Manager
 *
 * Tests job lifecycle management, status transitions, and ID uniqueness.
 *
 * **Validates: Requirements 11.1, 11.2, 11.3, 11.4**
 *
 * Requirements tested:
 * - 11.1: Assign unique jobId and initialize status to "pending" when job is created
 * - 11.2: Update status to "running" when job starts execution
 * - 11.3: Update status to "completed" when job completes successfully
 * - 11.4: Update status to "failed" and record error message when job fails
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import {
  createJob,
  getJob,
  updateJobStatus,
  listJobsForSource,
  clearJobIndex,
  JobNotFoundError,
  InvalidJobStatusTransitionError,
} from './job-manager';
import { deleteDirectory, ensureDirectory } from './storage';
import { JobType, JobStatus } from './types';

describe('Job Manager', () => {
  // Clean up storage before and after each test
  beforeEach(async () => {
    clearJobIndex();
    await deleteDirectory('sources');
    await ensureDirectory('sources');
  });

  afterEach(async () => {
    clearJobIndex();
    await deleteDirectory('sources');
  });

  /**
   * Property-Based Tests
   *
   * **Property 19: Job status transitions**
   * **Property 20: Job ID uniqueness**
   * **Validates: Requirements 11.1, 11.2, 11.3, 11.4**
   */
  describe('Property-Based Tests', () => {
    /**
     * Custom arbitrary for generating valid kebab-case sourceIds
     */
    const kebabCaseSourceIdArbitrary = fc
      .array(
        fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
          minLength: 1,
          maxLength: 8,
        }),
        { minLength: 1, maxLength: 3 }
      )
      .map((parts) => parts.join('-'));

    /**
     * Custom arbitrary for generating valid job types
     */
    const jobTypeArbitrary: fc.Arbitrary<JobType> = fc.constantFrom('discovery', 'scrape');

    /**
     * **Property 19: Job status transitions**
     * **Validates: Requirements 11.1, 11.2, 11.3, 11.4**
     *
     * For any job, status transitions SHALL follow the sequence:
     * pending → running → (completed | failed), with no invalid transitions.
     */
    describe('Property 19: Job status transitions', () => {
      /**
       * Test: Jobs are created with "pending" status
       * **Validates: Requirement 11.1**
       */
      it('should create jobs with "pending" status (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            kebabCaseSourceIdArbitrary,
            jobTypeArbitrary,
            async (sourceId, jobType) => {
              const uniqueSourceId = `pending-test-${sourceId}-${iterationCount++}`;

              // Ensure source directory exists
              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                // Create a job
                const job = await createJob(uniqueSourceId, jobType);

                // Verify job is created with pending status (Requirement 11.1)
                expect(job.status).toBe('pending');
                expect(job.sourceId).toBe(uniqueSourceId);
                expect(job.type).toBe(jobType);
                expect(job.jobId).toBeDefined();
                expect(job.createdAt).toBeDefined();
                expect(job.startedAt).toBeUndefined();
                expect(job.completedAt).toBeUndefined();
                expect(job.error).toBeUndefined();
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Valid transition from pending to running
       * **Validates: Requirement 11.2**
       */
      it('should allow transition from pending to running (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            kebabCaseSourceIdArbitrary,
            jobTypeArbitrary,
            async (sourceId, jobType) => {
              const uniqueSourceId = `running-test-${sourceId}-${iterationCount++}`;

              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                // Create a job (starts as pending)
                const job = await createJob(uniqueSourceId, jobType);
                expect(job.status).toBe('pending');

                // Transition to running (Requirement 11.2)
                await updateJobStatus(job.jobId, 'running');

                // Verify the job is now running
                const updatedJob = await getJob(job.jobId);
                expect(updatedJob).not.toBeNull();
                expect(updatedJob!.status).toBe('running');
                expect(updatedJob!.startedAt).toBeDefined();
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Valid transition from running to completed
       * **Validates: Requirement 11.3**
       */
      it('should allow transition from running to completed (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            kebabCaseSourceIdArbitrary,
            jobTypeArbitrary,
            async (sourceId, jobType) => {
              const uniqueSourceId = `completed-test-${sourceId}-${iterationCount++}`;

              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                // Create and start a job
                const job = await createJob(uniqueSourceId, jobType);
                await updateJobStatus(job.jobId, 'running');

                // Transition to completed (Requirement 11.3)
                await updateJobStatus(job.jobId, 'completed');

                // Verify the job is now completed
                const updatedJob = await getJob(job.jobId);
                expect(updatedJob).not.toBeNull();
                expect(updatedJob!.status).toBe('completed');
                expect(updatedJob!.completedAt).toBeDefined();
                expect(updatedJob!.error).toBeUndefined();
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Valid transition from running to failed with error message
       * **Validates: Requirement 11.4**
       */
      it('should allow transition from running to failed with error message (100 iterations)', async () => {
        let iterationCount = 0;

        /**
         * Custom arbitrary for generating error messages
         */
        const errorMessageArbitrary = fc.stringOf(
          fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789 .-_:'.split('')),
          { minLength: 5, maxLength: 100 }
        );

        await fc.assert(
          fc.asyncProperty(
            kebabCaseSourceIdArbitrary,
            jobTypeArbitrary,
            errorMessageArbitrary,
            async (sourceId, jobType, errorMessage) => {
              const uniqueSourceId = `failed-test-${sourceId}-${iterationCount++}`;

              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                // Create and start a job
                const job = await createJob(uniqueSourceId, jobType);
                await updateJobStatus(job.jobId, 'running');

                // Transition to failed with error message (Requirement 11.4)
                await updateJobStatus(job.jobId, 'failed', errorMessage);

                // Verify the job is now failed with error
                const updatedJob = await getJob(job.jobId);
                expect(updatedJob).not.toBeNull();
                expect(updatedJob!.status).toBe('failed');
                expect(updatedJob!.completedAt).toBeDefined();
                expect(updatedJob!.error).toBe(errorMessage);
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Custom arbitrary for generating invalid status transitions
       */
      const invalidTransitionArbitrary: fc.Arbitrary<{
        fromStatus: JobStatus;
        toStatus: JobStatus;
        setupSteps: JobStatus[];
      }> = fc.constantFrom(
        // From pending - can only go to running
        { fromStatus: 'pending' as JobStatus, toStatus: 'completed' as JobStatus, setupSteps: [] },
        { fromStatus: 'pending' as JobStatus, toStatus: 'failed' as JobStatus, setupSteps: [] },
        { fromStatus: 'pending' as JobStatus, toStatus: 'pending' as JobStatus, setupSteps: [] },
        // From running - can only go to completed or failed
        { fromStatus: 'running' as JobStatus, toStatus: 'pending' as JobStatus, setupSteps: ['running'] },
        { fromStatus: 'running' as JobStatus, toStatus: 'running' as JobStatus, setupSteps: ['running'] },
        // From completed - terminal state, no transitions allowed
        { fromStatus: 'completed' as JobStatus, toStatus: 'pending' as JobStatus, setupSteps: ['running', 'completed'] },
        { fromStatus: 'completed' as JobStatus, toStatus: 'running' as JobStatus, setupSteps: ['running', 'completed'] },
        { fromStatus: 'completed' as JobStatus, toStatus: 'failed' as JobStatus, setupSteps: ['running', 'completed'] },
        { fromStatus: 'completed' as JobStatus, toStatus: 'completed' as JobStatus, setupSteps: ['running', 'completed'] },
        // From failed - terminal state, no transitions allowed
        { fromStatus: 'failed' as JobStatus, toStatus: 'pending' as JobStatus, setupSteps: ['running', 'failed'] },
        { fromStatus: 'failed' as JobStatus, toStatus: 'running' as JobStatus, setupSteps: ['running', 'failed'] },
        { fromStatus: 'failed' as JobStatus, toStatus: 'completed' as JobStatus, setupSteps: ['running', 'failed'] },
        { fromStatus: 'failed' as JobStatus, toStatus: 'failed' as JobStatus, setupSteps: ['running', 'failed'] }
      );

      /**
       * Test: Invalid status transitions should be rejected
       * **Validates: Requirements 11.1, 11.2, 11.3, 11.4**
       */
      it('should reject invalid status transitions (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            kebabCaseSourceIdArbitrary,
            jobTypeArbitrary,
            invalidTransitionArbitrary,
            async (sourceId, jobType, { fromStatus, toStatus, setupSteps }) => {
              const uniqueSourceId = `invalid-trans-${sourceId}-${iterationCount++}`;

              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                // Create a job
                const job = await createJob(uniqueSourceId, jobType);

                // Apply setup steps to reach the fromStatus
                for (const step of setupSteps) {
                  await updateJobStatus(job.jobId, step, step === 'failed' ? 'Setup error' : undefined);
                }

                // Verify we're at the expected fromStatus
                const currentJob = await getJob(job.jobId);
                expect(currentJob!.status).toBe(fromStatus);

                // Attempt invalid transition - should throw InvalidJobStatusTransitionError
                await expect(
                  updateJobStatus(job.jobId, toStatus, toStatus === 'failed' ? 'Test error' : undefined)
                ).rejects.toThrow(InvalidJobStatusTransitionError);
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Complete valid lifecycle transitions
       * **Validates: Requirements 11.1, 11.2, 11.3, 11.4**
       */
      it('should support complete valid lifecycle: pending → running → completed/failed (100 iterations)', async () => {
        let iterationCount = 0;

        const finalStatusArbitrary: fc.Arbitrary<'completed' | 'failed'> = fc.constantFrom('completed', 'failed');

        await fc.assert(
          fc.asyncProperty(
            kebabCaseSourceIdArbitrary,
            jobTypeArbitrary,
            finalStatusArbitrary,
            async (sourceId, jobType, finalStatus) => {
              const uniqueSourceId = `lifecycle-test-${sourceId}-${iterationCount++}`;

              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                // Create job - should be pending (Requirement 11.1)
                const job = await createJob(uniqueSourceId, jobType);
                expect(job.status).toBe('pending');

                // Transition to running (Requirement 11.2)
                await updateJobStatus(job.jobId, 'running');
                const runningJob = await getJob(job.jobId);
                expect(runningJob!.status).toBe('running');
                expect(runningJob!.startedAt).toBeDefined();

                // Transition to final status (Requirements 11.3, 11.4)
                if (finalStatus === 'completed') {
                  await updateJobStatus(job.jobId, 'completed');
                  const completedJob = await getJob(job.jobId);
                  expect(completedJob!.status).toBe('completed');
                  expect(completedJob!.completedAt).toBeDefined();
                  expect(completedJob!.error).toBeUndefined();
                } else {
                  await updateJobStatus(job.jobId, 'failed', 'Test failure message');
                  const failedJob = await getJob(job.jobId);
                  expect(failedJob!.status).toBe('failed');
                  expect(failedJob!.completedAt).toBeDefined();
                  expect(failedJob!.error).toBe('Test failure message');
                }
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    /**
     * **Property 20: Job ID uniqueness**
     * **Validates: Requirements 11.1**
     *
     * For any two jobs created at different times, they SHALL have different jobIds.
     */
    describe('Property 20: Job ID uniqueness', () => {
      /**
       * Test: All job IDs should be unique across multiple job creations
       * **Validates: Requirement 11.1**
       */
      it('should generate unique jobIds for all jobs created (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            fc.integer({ min: 2, max: 10 }), // Number of jobs to create
            kebabCaseSourceIdArbitrary,
            jobTypeArbitrary,
            async (numJobs, sourceId, jobType) => {
              const uniqueSourceId = `unique-id-test-${sourceId}-${iterationCount++}`;

              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                const jobIds = new Set<string>();

                // Create multiple jobs
                for (let i = 0; i < numJobs; i++) {
                  const job = await createJob(uniqueSourceId, jobType);
                  
                  // Verify this jobId is unique (not seen before)
                  expect(jobIds.has(job.jobId)).toBe(false);
                  jobIds.add(job.jobId);
                }

                // Verify we have the expected number of unique IDs
                expect(jobIds.size).toBe(numJobs);
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Job IDs should be unique across different sources
       * **Validates: Requirement 11.1**
       */
      it('should generate unique jobIds across different sources (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            fc.array(kebabCaseSourceIdArbitrary, { minLength: 2, maxLength: 5 }),
            jobTypeArbitrary,
            async (sourceIds, jobType) => {
              // Make source IDs unique
              const uniqueSourceIds = sourceIds.map(
                (id, idx) => `cross-source-${id}-${iterationCount}-${idx}`
              );
              iterationCount++;

              // Ensure all source directories exist
              for (const sourceId of uniqueSourceIds) {
                await ensureDirectory(`sources/${sourceId}`);
              }

              try {
                const allJobIds = new Set<string>();

                // Create jobs across different sources
                for (const sourceId of uniqueSourceIds) {
                  const job = await createJob(sourceId, jobType);
                  
                  // Verify this jobId is unique across all sources
                  expect(allJobIds.has(job.jobId)).toBe(false);
                  allJobIds.add(job.jobId);
                }

                // Verify we have the expected number of unique IDs
                expect(allJobIds.size).toBe(uniqueSourceIds.length);
              } finally {
                for (const sourceId of uniqueSourceIds) {
                  await deleteDirectory(`sources/${sourceId}`);
                }
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Job IDs should be unique for different job types
       * **Validates: Requirement 11.1**
       */
      it('should generate unique jobIds for different job types (100 iterations)', async () => {
        let iterationCount = 0;

        await fc.assert(
          fc.asyncProperty(
            kebabCaseSourceIdArbitrary,
            async (sourceId) => {
              const uniqueSourceId = `job-type-test-${sourceId}-${iterationCount++}`;

              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                // Create jobs of different types
                const discoveryJob = await createJob(uniqueSourceId, 'discovery');
                const scrapeJob = await createJob(uniqueSourceId, 'scrape');

                // Verify job IDs are different
                expect(discoveryJob.jobId).not.toBe(scrapeJob.jobId);

                // Verify job types are correct
                expect(discoveryJob.type).toBe('discovery');
                expect(scrapeJob.type).toBe('scrape');
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      /**
       * Test: Job IDs should be valid UUIDs
       * **Validates: Requirement 11.1**
       */
      it('should generate valid UUID format jobIds (100 iterations)', async () => {
        let iterationCount = 0;

        // UUID v4 regex pattern
        const uuidV4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

        await fc.assert(
          fc.asyncProperty(
            kebabCaseSourceIdArbitrary,
            jobTypeArbitrary,
            async (sourceId, jobType) => {
              const uniqueSourceId = `uuid-test-${sourceId}-${iterationCount++}`;

              await ensureDirectory(`sources/${uniqueSourceId}`);

              try {
                const job = await createJob(uniqueSourceId, jobType);

                // Verify jobId is a valid UUID v4
                expect(job.jobId).toMatch(uuidV4Regex);
              } finally {
                await deleteDirectory(`sources/${uniqueSourceId}`);
              }
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });
});
