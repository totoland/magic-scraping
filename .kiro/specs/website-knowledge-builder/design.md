# Design Document: Website Knowledge Builder Phase 1

## Overview

The Website Knowledge Builder Phase 1 is a Next.js application that provides an admin interface for managing website scraping operations. The system follows a three-stage workflow: (1) URL discovery through sitemap parsing with fallback crawling, (2) human approval of discovered URLs, and (3) content scraping and export to Markdown with YAML front matter.

The architecture emphasizes simplicity for MVP delivery, using JSON file persistence and in-process job execution. The system is built with TypeScript for type safety and uses the Next.js App Router for modern React patterns.

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Admin UI (Next.js)                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Sources    │  │  Discovery   │  │ Scrape Runs  │      │
│  │     Page     │  │     Page     │  │     Page     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                      API Routes (Next.js)                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Sources    │  │     Jobs     │  │  Approvals   │      │
│  │     API      │  │     API      │  │     API      │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                      Business Logic Layer                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Source     │  │   Discovery  │  │   Scraper    │      │
│  │   Manager    │  │    Engine    │  │    Engine    │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │     Job      │  │   Approval   │  │   Content    │      │
│  │   Manager    │  │   Manager    │  │  Extractor   │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    Persistence Layer (JSON)                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Sources    │  │  Approvals   │  │     Jobs     │      │
│  │   Storage    │  │   Storage    │  │   Storage    │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

### Technology Stack

- **Framework**: Next.js 14+ with App Router
- **Language**: TypeScript
- **Domain Parsing**: tldts library for registrable domain computation
- **HTML Parsing**: cheerio for content extraction
- **HTTP Client**: node-fetch or axios for URL fetching
- **Sitemap Parsing**: xml2js or fast-xml-parser
- **Markdown Conversion**: turndown for HTML to Markdown
- **Persistence**: JSON files on filesystem
- **Job Execution**: In-process async functions

## Components and Interfaces

### 1. Source Manager

**Responsibility**: Manage CRUD operations for website source configurations.

**Interface**:
```typescript
interface SourceConfig {
  sourceId: string;
  baseUrl: string;
  sitemapUrl?: string;
  includePatterns: string[];
  excludePatterns: string[];
  maxPages?: number;
  maxDepth?: number;
  rateLimitMs: number;
  respectRobotsTxt: boolean;
  allowSubdomains: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SourceManager {
  createSource(config: Omit<SourceConfig, 'createdAt' | 'updatedAt'>): Promise<SourceConfig>;
  getSource(sourceId: string): Promise<SourceConfig | null>;
  listSources(): Promise<SourceConfig[]>;
  updateSource(sourceId: string, updates: Partial<SourceConfig>): Promise<SourceConfig>;
  deleteSource(sourceId: string): Promise<void>;
}
```

**Implementation Notes**:
- Store each source as `./storage/sources/{sourceId}/config.json`
- Validate sourceId uniqueness on creation
- Validate baseUrl format (must be valid HTTP/HTTPS URL)
- Generate timestamps automatically

### 2. Discovery Engine

**Responsibility**: Discover URLs from websites using sitemap-first approach with fallback crawling.

**Interface**:
```typescript
interface DiscoveredUrl {
  url: string;
  normalizedUrl: string;
  discoveredAt: string;
  source: 'sitemap' | 'crawl';
  depth?: number;
}

interface DiscoveryResult {
  urls: DiscoveredUrl[];
  stats: {
    totalDiscovered: number;
    fromSitemap: number;
    fromCrawl: number;
    rejected: number;
  };
}

interface DiscoveryEngine {
  discover(sourceConfig: SourceConfig): Promise<DiscoveryResult>;
}
```

**Implementation Notes**:
- **Sitemap Discovery**:
  - Fetch sitemap from `sitemapUrl` or default to `{baseUrl}/sitemap.xml`
  - Parse XML and extract `<loc>` elements
  - Handle sitemap index files recursively
  - If sitemap fetch fails (404, timeout, invalid XML), proceed to crawling
  
- **Fallback Crawling**:
  - Start from `baseUrl`
  - Extract all `<a href>` links from HTML
  - Track visited URLs to avoid cycles
  - Respect `maxDepth` by tracking link depth from baseUrl
  - Apply rate limiting between requests
  
- **URL Filtering**:
  - Apply domain policy (see Domain Policy Validator)
  - Apply include/exclude patterns (glob or regex matching)
  - Reject binary file extensions
  - Respect `maxPages` limit
  
- **Robots.txt Handling**:
  - If `respectRobotsTxt` is true, fetch and parse `{baseUrl}/robots.txt`
  - Check each URL against robots.txt rules before crawling
  - Use a robots.txt parser library (e.g., robots-parser)

### 3. Domain Policy Validator

**Responsibility**: Validate URLs against domain policies using registrable domain matching.

**Interface**:
```typescript
interface DomainPolicyValidator {
  isAllowed(url: string, baseUrl: string, allowSubdomains: boolean): boolean;
  getRegistrableDomain(url: string): string | null;
}
```

**Implementation Notes**:
- Use `tldts` library to parse domains and extract registrable domain
- Example: `docs.example.com` → registrable domain is `example.com`
- When `allowSubdomains` is true, allow any subdomain of the same registrable domain
- When `allowSubdomains` is false, require exact domain match
- Reject non-HTTP(S) schemes (mailto, tel, javascript, ftp, etc.)
- Reject binary file extensions: jpg, jpeg, png, gif, svg, pdf, zip, tar, gz, exe, dmg, mp4, mp3, avi, mov, doc, docx, xls, xlsx, ppt, pptx

### 4. URL Normalizer

**Responsibility**: Normalize URLs for consistent comparison and deduplication.

**Interface**:
```typescript
interface UrlNormalizer {
  normalize(url: string): string;
}
```

**Implementation Notes**:
- Remove fragment identifier (everything after `#`)
- Convert scheme and domain to lowercase
- Normalize trailing slashes (decide on consistent rule: always add or always remove)
- Sort query parameters alphabetically by key
- Decode percent-encoded characters where safe
- Use Node.js `URL` class for parsing and reconstruction

### 5. Job Manager

**Responsibility**: Manage job lifecycle, status tracking, and artifact storage.

**Interface**:
```typescript
type JobType = 'discovery' | 'scrape';
type JobStatus = 'pending' | 'running' | 'completed' | 'failed';

interface Job {
  jobId: string;
  sourceId: string;
  type: JobType;
  status: JobStatus;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

interface JobManager {
  createJob(sourceId: string, type: JobType): Promise<Job>;
  getJob(jobId: string): Promise<Job | null>;
  updateJobStatus(jobId: string, status: JobStatus, error?: string): Promise<void>;
  getJobArtifactPath(jobId: string): string;
  listJobsForSource(sourceId: string): Promise<Job[]>;
}
```

**Implementation Notes**:
- Generate unique jobId using UUID or timestamp-based ID
- Store job metadata as `./storage/sources/{sourceId}/jobs/{jobId}/job.json`
- Job artifacts stored in `./storage/sources/{sourceId}/jobs/{jobId}/`
- Execute jobs in-process using async functions (no external queue)
- Update job status atomically by rewriting job.json

### 6. Approval Manager

**Responsibility**: Manage human approval of discovered URLs.

**Interface**:
```typescript
interface ApprovalSet {
  sourceId: string;
  approvedUrls: string[];
  approvedAt: string;
}

interface ApprovalManager {
  setApprovals(sourceId: string, urls: string[]): Promise<void>;
  getApprovals(sourceId: string): Promise<string[]>;
  clearApprovals(sourceId: string): Promise<void>;
}
```

**Implementation Notes**:
- Store approvals as `./storage/sources/{sourceId}/approvals.json`
- Store normalized URLs for consistency
- Overwrite entire approval set on each update (no incremental updates)
- Return empty array if no approvals exist

### 7. Scraper Engine

**Responsibility**: Fetch and scrape approved URLs, extract content, and generate outputs.

**Interface**:
```typescript
interface ScrapeResult {
  url: string;
  success: boolean;
  outputFile?: string;
  error?: string;
  scrapedAt: string;
}

interface ScraperEngine {
  scrape(sourceConfig: SourceConfig, approvedUrls: string[]): Promise<ScrapeResult[]>;
}
```

**Implementation Notes**:
- Fetch each approved URL via HTTP GET
- Apply rate limiting using `rateLimitMs` delay
- Handle HTTP errors gracefully (log and continue)
- Extract content using Content Extractor
- Export each result as Markdown with YAML front matter
- Generate manifest.json, run_summary.json, and errors.jsonl

### 8. Content Extractor

**Responsibility**: Extract main content from HTML and convert to clean Markdown.

**Interface**:
```typescript
interface ExtractedContent {
  title: string;
  content: string;
  metadata: {
    url: string;
    scrapedAt: string;
  };
}

interface ContentExtractor {
  extract(html: string, url: string): ExtractedContent;
}
```

**Implementation Notes**:
- Use `cheerio` to parse HTML
- Extract `<title>` for metadata
- Remove non-content elements: `<nav>`, `<header>`, `<footer>`, `<aside>`, `<script>`, `<style>`, `<iframe>`, elements with classes like `ad`, `advertisement`, `sidebar`, `menu`
- Focus on main content area (look for `<main>`, `<article>`, or largest content block)
- Convert cleaned HTML to Markdown using `turndown`
- Preserve links, headings, lists, and basic formatting
- Strip excessive whitespace

### 9. Markdown Exporter

**Responsibility**: Export scraped content as Markdown files with YAML front matter.

**Interface**:
```typescript
interface MarkdownExporter {
  export(content: ExtractedContent, outputPath: string): Promise<void>;
}
```

**Implementation Notes**:
- Generate YAML front matter with fields: url, title, scrapedAt, sourceId
- Format: 
  ```markdown
  ---
  url: https://example.com/page
  title: Page Title
  scrapedAt: 2024-01-15T10:30:00Z
  sourceId: example-source
  ---
  
  # Page Content
  
  Content goes here...
  ```
- Generate URL-safe filename by hashing URL (use MD5 or SHA256 first 8 chars) or encoding
- Store in `./storage/sources/{sourceId}/jobs/{jobId}/content/{filename}.md`

### 10. Storage Manager

**Responsibility**: Abstract filesystem operations for JSON persistence.

**Interface**:
```typescript
interface StorageManager {
  readJson<T>(path: string): Promise<T | null>;
  writeJson<T>(path: string, data: T): Promise<void>;
  deleteDirectory(path: string): Promise<void>;
  ensureDirectory(path: string): Promise<void>;
  listFiles(path: string): Promise<string[]>;
}
```

**Implementation Notes**:
- Use Node.js `fs/promises` for async file operations
- Create parent directories automatically when writing files
- Handle file not found errors gracefully (return null)
- Use proper JSON serialization with indentation for readability

## Data Models

### Source Configuration
```typescript
interface SourceConfig {
  sourceId: string;              // Unique identifier (kebab-case)
  baseUrl: string;               // Starting URL (must be valid HTTP/HTTPS)
  sitemapUrl?: string;           // Optional sitemap URL (defaults to {baseUrl}/sitemap.xml)
  includePatterns: string[];     // Glob patterns for URLs to include
  excludePatterns: string[];     // Glob patterns for URLs to exclude
  maxPages?: number;             // Maximum pages to discover (optional)
  maxDepth?: number;             // Maximum crawl depth (optional)
  rateLimitMs: number;           // Delay between requests in milliseconds
  respectRobotsTxt: boolean;     // Whether to respect robots.txt
  allowSubdomains: boolean;      // Whether to allow subdomains
  createdAt: string;             // ISO 8601 timestamp
  updatedAt: string;             // ISO 8601 timestamp
}
```

### Discovered URL
```typescript
interface DiscoveredUrl {
  url: string;                   // Original URL
  normalizedUrl: string;         // Normalized URL for deduplication
  discoveredAt: string;          // ISO 8601 timestamp
  source: 'sitemap' | 'crawl';   // Discovery method
  depth?: number;                // Crawl depth (only for crawled URLs)
}
```

### Job
```typescript
interface Job {
  jobId: string;                 // Unique job identifier
  sourceId: string;              // Associated source
  type: 'discovery' | 'scrape';  // Job type
  status: 'pending' | 'running' | 'completed' | 'failed';
  createdAt: string;             // ISO 8601 timestamp
  startedAt?: string;            // ISO 8601 timestamp
  completedAt?: string;          // ISO 8601 timestamp
  error?: string;                // Error message if failed
}
```

### Approval Set
```typescript
interface ApprovalSet {
  sourceId: string;              // Associated source
  approvedUrls: string[];        // List of normalized URLs
  approvedAt: string;            // ISO 8601 timestamp
}
```

### Scrape Manifest
```typescript
interface ScrapeManifest {
  jobId: string;
  sourceId: string;
  scrapedAt: string;
  entries: Array<{
    url: string;
    outputFile: string;
    success: boolean;
  }>;
}
```

### Run Summary
```typescript
interface RunSummary {
  jobId: string;
  sourceId: string;
  type: 'discovery' | 'scrape';
  startTime: string;
  endTime: string;
  totalUrls: number;
  successCount: number;
  errorCount: number;
  status: 'completed' | 'failed';
}
```

### Error Log Entry
```typescript
interface ErrorLogEntry {
  url: string;
  timestamp: string;
  errorMessage: string;
  statusCode?: number;
}
```

## API Routes

### Source Management

**POST /api/sources**
- Request: `SourceConfig` (without timestamps)
- Response: `SourceConfig` (with generated timestamps)
- Status: 201 Created, 400 Bad Request, 409 Conflict

**GET /api/sources**
- Response: `SourceConfig[]`
- Status: 200 OK

**GET /api/sources/[sourceId]**
- Response: `SourceConfig`
- Status: 200 OK, 404 Not Found

**PUT /api/sources/[sourceId]**
- Request: `Partial<SourceConfig>`
- Response: `SourceConfig`
- Status: 200 OK, 404 Not Found, 400 Bad Request

**DELETE /api/sources/[sourceId]**
- Response: `{ success: boolean }`
- Status: 200 OK, 404 Not Found

### Job Management

**POST /api/sources/[sourceId]/discovery:run**
- Response: `Job`
- Status: 202 Accepted, 404 Not Found

**POST /api/sources/[sourceId]/scrape:run**
- Response: `Job`
- Status: 202 Accepted, 404 Not Found, 400 Bad Request (no approvals)

**GET /api/jobs/[jobId]**
- Response: `Job`
- Status: 200 OK, 404 Not Found

**GET /api/jobs/[jobId]/result**
- Response: `{ job: Job, manifest?: ScrapeManifest, summary?: RunSummary, discoveredUrls?: DiscoveredUrl[] }`
- Status: 200 OK, 404 Not Found

**GET /api/jobs/[jobId]/download** (Optional)
- Response: ZIP file stream
- Status: 200 OK, 404 Not Found

### Approval Management

**POST /api/sources/[sourceId]/approvals**
- Request: `{ urls: string[] }`
- Response: `{ success: boolean }`
- Status: 200 OK, 404 Not Found

**GET /api/sources/[sourceId]/approvals/current**
- Response: `{ approvedUrls: string[] }`
- Status: 200 OK, 404 Not Found

**DELETE /api/sources/[sourceId]/approvals/current**
- Response: `{ success: boolean }`
- Status: 200 OK, 404 Not Found

## Admin UI Pages

### /admin/sources

**Purpose**: List all sources and provide navigation to create new sources.

**Components**:
- SourcesTable: Display sourceId, baseUrl, createdAt
- CreateButton: Navigate to /admin/sources/new
- SourceRow: Click to navigate to /admin/sources/[sourceId]

**Data Fetching**: Call GET /api/sources on page load

### /admin/sources/new

**Purpose**: Form to create a new source.

**Components**:
- SourceForm: Input fields for all SourceConfig properties
- Validation: Client-side validation for required fields and URL format
- Submit: POST to /api/sources, redirect to /admin/sources/[sourceId] on success

**Form Fields**:
- sourceId (text, required, kebab-case validation)
- baseUrl (URL, required)
- sitemapUrl (URL, optional)
- includePatterns (textarea, one per line)
- excludePatterns (textarea, one per line)
- maxPages (number, optional)
- maxDepth (number, optional)
- rateLimitMs (number, required, default 1000)
- respectRobotsTxt (checkbox, default true)
- allowSubdomains (checkbox, default true)

### /admin/sources/[sourceId]

**Purpose**: View and manage a specific source with tabs for different operations.

**Tabs**:
1. **Config**: Display and edit source configuration
2. **Discovery**: Run discovery and approve URLs
3. **Scrape Runs**: View scrape job history and results

**Tab 1: Config**
- Display all source configuration fields
- Edit button to modify configuration
- Delete button to remove source (with confirmation)

**Tab 2: Discovery**
- Run Discovery button
- Job status display (pending/running/completed/failed)
- Discovered URLs table with columns: URL, Source (sitemap/crawl), Discovered At, Approved (checkbox)
- Bulk actions: Approve Selected, Approve All, Clear Approvals
- Filter/search URLs
- Pagination for large URL lists

**Tab 3: Scrape Runs**
- Run Scrape button (disabled if no approvals)
- Job list table with columns: Job ID, Status, Started At, Completed At, Success Count, Error Count
- Click job row to view details
- Job details modal: Display manifest, run summary, error log
- Download button for completed jobs (optional)

## Error Handling

### API Error Responses

All API errors follow this format:
```typescript
interface ApiError {
  error: string;
  message: string;
  details?: any;
}
```

**Error Codes**:
- 400 Bad Request: Invalid input, validation errors
- 404 Not Found: Resource not found
- 409 Conflict: Duplicate sourceId
- 500 Internal Server Error: Unexpected errors

### Job Error Handling

- Discovery errors: Log to console, continue with remaining URLs
- Scrape errors: Append to errors.jsonl, continue with remaining URLs
- Network timeouts: Retry once, then log error
- Invalid HTML: Log error, create empty Markdown file with front matter

### UI Error Handling

- Display error messages using toast notifications or inline alerts
- Form validation errors: Display next to relevant fields
- API errors: Display user-friendly messages
- Loading states: Show spinners during async operations

## Testing Strategy

### Unit Tests

Unit tests verify specific examples, edge cases, and error conditions. Focus on:

**URL Normalizer**:
- Test normalization of URLs with fragments, query params, trailing slashes
- Test case sensitivity handling
- Test edge cases: empty strings, invalid URLs

**Domain Policy Validator**:
- Test registrable domain extraction for various TLDs
- Test subdomain matching logic
- Test rejection of invalid schemes and binary extensions
- Test edge cases: IP addresses, localhost, ports

**Content Extractor**:
- Test extraction from sample HTML documents
- Test removal of navigation, ads, scripts
- Test Markdown conversion quality
- Test edge cases: empty HTML, malformed HTML

**Storage Manager**:
- Test JSON read/write operations
- Test directory creation
- Test error handling for missing files

### Property-Based Tests

Property-based tests verify universal properties across all inputs. Each test should run a minimum of 100 iterations. Each property test must reference its design document property using the tag format: **Feature: website-knowledge-builder, Property {number}: {property_text}**

Properties will be defined in the Correctness Properties section below.

### Integration Tests

- Test complete discovery workflow: sitemap → fallback crawl → output
- Test complete scrape workflow: approvals → scrape → export
- Test API endpoints with real HTTP requests
- Test UI workflows with end-to-end testing (Playwright or Cypress)


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property Reflection

After analyzing all acceptance criteria, I identified several areas of redundancy:

1. **File path properties (6.2, 7.5, 9.4, 10.5, 16.2-16.4)**: These all test that files are stored in correct locations. Combined into Property 1.
2. **Round-trip properties (1.3, 7.6, 11.5)**: Create → retrieve operations. Combined into Property 2.
3. **URL normalization (5.1-5.4)**: Individual normalization rules. Combined into Property 3.
4. **Domain validation (4.2-4.5)**: Various domain matching rules. Combined into Property 4.
5. **Rate limiting (3.5, 8.4)**: Same behavior in discovery and scraping. Combined into Property 5.
6. **Error handling (8.5, 17.4, 17.5)**: Error logging without stopping. Combined into Property 6.
7. **Output schema validation (6.3, 9.2, 10.3)**: Required fields in output files. Combined into Property 7.
8. **Deduplication (5.5, 5.6)**: Using normalized URLs as keys. Combined into Property 8.

### Core Properties

**Property 1: Storage path consistency**
*For any* source, job, or approval operation, all files SHALL be stored in their designated paths following the pattern ./storage/sources/{sourceId}/[jobs/{jobId}/][artifact]
**Validates: Requirements 6.2, 7.5, 9.4, 10.5, 16.1, 16.2, 16.3, 16.4**

**Property 2: CRUD round-trip consistency**
*For any* valid source configuration, creating then retrieving the source SHALL return an equivalent configuration with only timestamps added
**Validates: Requirements 1.1, 1.3, 11.5**

**Property 3: URL normalization idempotence**
*For any* URL, normalizing it twice SHALL produce the same result as normalizing it once (removing fragments, lowercasing scheme/domain, sorting query params, normalizing trailing slashes)
**Validates: Requirements 5.1, 5.2, 5.3, 5.4**

**Property 4: Domain policy enforcement**
*For any* discovered URL and source configuration, the URL SHALL be included if and only if it matches the domain policy (registrable domain match with subdomain rules, http/https scheme only, no binary extensions)
**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.7**

**Property 5: Rate limiting compliance**
*For any* sequence of HTTP requests during discovery or scraping, the time between consecutive requests SHALL be at least rateLimitMs milliseconds
**Validates: Requirements 3.5, 8.4**

**Property 6: Error resilience**
*For any* job execution where some URLs fail, the system SHALL log all errors to errors.jsonl and continue processing remaining URLs without stopping
**Validates: Requirements 3.7, 8.5, 17.4, 17.5**

**Property 7: Output schema completeness**
*For any* completed job, all output files (discovery_urls.json, manifest.json, run_summary.json) SHALL contain their required fields as specified in the data models
**Validates: Requirements 6.3, 9.2, 10.3**

**Property 8: URL deduplication**
*For any* set of discovered URLs, if multiple URLs normalize to the same value, only the first occurrence SHALL be kept in the final output
**Validates: Requirements 5.5, 5.6**

**Property 9: Pattern filtering**
*For any* URL and set of include/exclude patterns, the URL SHALL be included if it matches at least one include pattern and no exclude patterns
**Validates: Requirements 2.4**

**Property 10: Depth limiting**
*For any* crawl operation with maxDepth configured, no URL SHALL be crawled if its depth from the baseUrl exceeds maxDepth
**Validates: Requirements 3.3**

**Property 11: Page limiting**
*For any* discovery operation with maxPages configured, the total number of discovered URLs SHALL not exceed maxPages
**Validates: Requirements 2.5, 3.4**

**Property 12: Sitemap recursion completeness**
*For any* sitemap index file containing nested sitemaps, all URLs from all nested sitemaps SHALL be discovered
**Validates: Requirements 2.6**

**Property 13: Link extraction completeness**
*For any* HTML page, all valid hyperlinks in `<a href>` tags SHALL be extracted during crawling
**Validates: Requirements 3.2**

**Property 14: Robots.txt compliance**
*For any* crawl operation where respectRobotsTxt is true, no URL SHALL be crawled if it is disallowed by robots.txt
**Validates: Requirements 3.6**

**Property 15: Approval requirement enforcement**
*For any* scrape job, the job SHALL be rejected if no approved URLs exist
**Validates: Requirements 8.2**

**Property 16: Content extraction**
*For any* HTML page, the extracted content SHALL exclude navigation, headers, footers, scripts, styles, and advertisement elements
**Validates: Requirements 8.7**

**Property 17: Markdown export format**
*For any* scraped URL, the output Markdown file SHALL contain YAML front matter followed by the content, with front matter including url, title, scrapedAt, and sourceId
**Validates: Requirements 9.1, 9.2, 9.3**

**Property 18: Filename safety**
*For any* URL, the generated filename SHALL contain only URL-safe characters and SHALL be deterministic (same URL always produces same filename)
**Validates: Requirements 9.5**

**Property 19: Job status transitions**
*For any* job, status transitions SHALL follow the sequence: pending → running → (completed | failed), with no invalid transitions
**Validates: Requirements 11.1, 11.2, 11.3, 11.4**

**Property 20: Job ID uniqueness**
*For any* two jobs created at different times, they SHALL have different jobIds
**Validates: Requirements 11.1**

**Property 21: Source deletion completeness**
*For any* source with associated jobs and approvals, deleting the source SHALL remove all files in ./storage/sources/{sourceId}/
**Validates: Requirements 1.5, 16.6**

**Property 22: Validation error responses**
*For any* invalid API request (missing required fields, invalid formats, duplicate IDs), the system SHALL return a 4xx status code with a descriptive error message
**Validates: Requirements 1.6, 1.7, 1.8, 17.1**

**Property 23: Resource not found responses**
*For any* API request for a non-existent resource, the system SHALL return a 404 status code
**Validates: Requirements 17.2**

**Property 24: Approval persistence round-trip**
*For any* set of approved URLs, storing then retrieving the approvals SHALL return the same set of URLs
**Validates: Requirements 7.2, 7.6**

**Property 25: Manifest completeness**
*For any* completed scrape job, the manifest.json SHALL contain an entry for every approved URL that was processed
**Validates: Requirements 10.1**

**Property 26: Summary statistics accuracy**
*For any* completed scrape job, the run_summary.json SHALL have successCount + errorCount = totalUrls
**Validates: Requirements 10.2, 10.3**

**Property 27: Error log format**
*For any* error logged during scraping, the errors.jsonl entry SHALL contain url, timestamp, errorMessage, and optionally statusCode
**Validates: Requirements 10.4**

**Property 28: API endpoint contract compliance**
*For any* API endpoint, requests with valid inputs SHALL return responses matching the documented schema and status codes
**Validates: Requirements 12.1-12.13**

**Property 29: Directory auto-creation**
*For any* file write operation, all parent directories SHALL be created automatically if they don't exist
**Validates: Requirements 16.5**

**Property 30: Job lifecycle logging**
*For any* job execution, all lifecycle events (start, complete, fail) SHALL be logged with timestamps
**Validates: Requirements 17.6**

### Edge Cases

The following edge cases should be handled by the property test generators:

- **Empty content (9.6)**: URLs with no extractable content should produce Markdown files with front matter only
- **No approvals (7.7)**: Retrieving approvals when none exist should return an empty list
- **Invalid schemes (4.6)**: mailto, tel, javascript URLs should be rejected (covered by Property 4)
- **Sitemap fallback (2.3, 3.1)**: When sitemap fails, crawling should start automatically

### Example-Based Tests

The following requirements are best tested with specific examples rather than properties:

- **Sitemap-first approach (2.1)**: Verify sitemap is attempted before crawling
- **Fallback crawling (2.3, 3.1)**: Verify crawling starts when sitemap fails
- **Duplicate source rejection (1.8)**: Create source, try to create duplicate, verify rejection
- **Approve all functionality (7.3)**: Click approve all, verify all URLs are approved
- **Clear approvals (7.4)**: Clear approvals, verify file is deleted
- **Scrape without approvals (8.2)**: Try to scrape with no approvals, verify rejection
- **Job status transitions (11.2, 11.3)**: Verify status changes through job lifecycle
- **UI navigation and rendering (13.1-13.7, 14.1-14.9, 15.1-15.8)**: End-to-end UI tests

