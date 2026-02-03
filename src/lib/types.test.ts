import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { SourceConfig, JobStatus } from './types';

describe('Types module', () => {
  it('should have correct JobStatus values', () => {
    const validStatuses: JobStatus[] = ['pending', 'running', 'completed', 'failed'];
    expect(validStatuses).toHaveLength(4);
  });

  it('should allow creating a valid SourceConfig object', () => {
    const config: SourceConfig = {
      sourceId: 'test-source',
      baseUrl: 'https://example.com',
      includePatterns: ['/**'],
      excludePatterns: [],
      rateLimitMs: 1000,
      respectRobotsTxt: true,
      allowSubdomains: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    expect(config.sourceId).toBe('test-source');
    expect(config.baseUrl).toBe('https://example.com');
  });
});

describe('Property-based testing setup', () => {
  it('should run fast-check property tests', () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (a, b) => {
        // Simple property: addition is commutative
        return a + b === b + a;
      }),
      { numRuns: 100 }
    );
  });

  it('should generate valid strings', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        // Property: string length is non-negative
        return s.length >= 0;
      }),
      { numRuns: 100 }
    );
  });
});
