/**
 * Core type definitions for the Website Knowledge Builder
 * Based on the design document data models
 */

/**
 * Source configuration for a website to scrape
 */
export interface SourceConfig {
  sourceId: string; // Unique identifier (kebab-case)
  baseUrl: string; // Starting URL (must be valid HTTP/HTTPS)
  sitemapUrl?: string; // Optional sitemap URL (defaults to {baseUrl}/sitemap.xml)
  includePatterns: string[]; // Glob patterns for URLs to include
  excludePatterns: string[]; // Glob patterns for URLs to exclude
  maxPages?: number; // Maximum pages to discover (optional)
  maxDepth?: number; // Maximum crawl depth (optional)
  rateLimitMs: number; // Delay between requests in milliseconds
  respectRobotsTxt: boolean; // Whether to respect robots.txt
  allowSubdomains: boolean; // Whether to allow subdomains
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

/**
 * Input for creating a new source (without auto-generated fields)
 */
export type CreateSourceInput = Omit<SourceConfig, 'createdAt' | 'updatedAt'>;

/**
 * Input for updating an existing source
 */
export type UpdateSourceInput = Partial<Omit<SourceConfig, 'sourceId' | 'createdAt' | 'updatedAt'>>;

/**
 * Discovered URL from sitemap or crawling
 */
export interface DiscoveredUrl {
  url: string; // Original URL
  normalizedUrl: string; // Normalized URL for deduplication
  discoveredAt: string; // ISO 8601 timestamp
  source: 'sitemap' | 'crawl'; // Discovery method
  depth?: number; // Crawl depth (only for crawled URLs)
}

/**
 * Job type
 */
export type JobType = 'discovery' | 'scrape';

/**
 * Job status
 */
export type JobStatus = 'pending' | 'running' | 'completed' | 'failed';

/**
 * Job metadata
 */
export interface Job {
  jobId: string; // Unique job identifier
  sourceId: string; // Associated source
  type: JobType; // Job type
  status: JobStatus; // Current status
  createdAt: string; // ISO 8601 timestamp
  startedAt?: string; // ISO 8601 timestamp
  completedAt?: string; // ISO 8601 timestamp
  error?: string; // Error message if failed
}

/**
 * Approval set for a source
 */
export interface ApprovalSet {
  sourceId: string; // Associated source
  approvedUrls: string[]; // List of normalized URLs
  approvedAt: string; // ISO 8601 timestamp
}

/**
 * Scrape manifest entry
 */
export interface ScrapeManifestEntry {
  url: string;
  outputFile: string;
  success: boolean;
}

/**
 * Scrape manifest
 */
export interface ScrapeManifest {
  jobId: string;
  sourceId: string;
  scrapedAt: string;
  entries: ScrapeManifestEntry[];
}

/**
 * Run summary for a job
 */
export interface RunSummary {
  jobId: string;
  sourceId: string;
  type: JobType;
  startTime: string;
  endTime: string;
  totalUrls: number;
  successCount: number;
  errorCount: number;
  status: 'completed' | 'failed';
}

/**
 * Error log entry
 */
export interface ErrorLogEntry {
  url: string;
  timestamp: string;
  errorMessage: string;
  statusCode?: number;
}

/**
 * Discovery result
 */
export interface DiscoveryResult {
  urls: DiscoveredUrl[];
  stats: {
    totalDiscovered: number;
    fromSitemap: number;
    fromCrawl: number;
    rejected: number;
  };
}

/**
 * Scrape result for a single URL
 */
export interface ScrapeResult {
  url: string;
  success: boolean;
  outputFile?: string;
  error?: string;
  scrapedAt: string;
}

/**
 * Extracted content from HTML
 */
export interface ExtractedContent {
  title: string;
  content: string;
  metadata: {
    url: string;
    scrapedAt: string;
  };
}

/**
 * API error response
 */
export interface ApiError {
  error: string;
  message: string;
  details?: unknown;
}
