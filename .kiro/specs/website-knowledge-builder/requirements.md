# Requirements Document: Website Knowledge Builder Phase 1

## Introduction

The Website Knowledge Builder Phase 1 is a Next.js admin application that enables users to manage website sources, discover URLs through sitemap parsing with fallback crawling, require human approval before scraping, scrape approved URLs to extract and clean content, and export the content as Markdown files with YAML front matter. This MVP implementation uses JSON file persistence and an in-process job runner.

## Glossary

- **System**: The Website Knowledge Builder application
- **Source**: A website configuration that defines a base URL and scraping parameters
- **Discovery**: The process of finding URLs from a website using sitemaps or crawling
- **Approval**: Human authorization to scrape specific discovered URLs
- **Scraping**: The process of fetching and extracting content from approved URLs
- **Job**: An asynchronous task (discovery or scraping) with tracked status and results
- **Registrable_Domain**: The effective top-level domain plus one label (e.g., example.com from docs.example.com)
- **Normalized_URL**: A URL with hash removed, trailing slash normalized, and query parameters sorted
- **Admin_UI**: The Next.js web interface for managing sources and jobs
- **Storage**: The file system directory structure for persisting data
- **Manifest**: A JSON file listing all scraped URLs and their output files
- **Run_Summary**: A JSON file containing job execution statistics and metadata

## Requirements

### Requirement 1: Source Management

**User Story:** As an administrator, I want to create and manage website sources, so that I can configure which websites to scrape and how to scrape them.

#### Acceptance Criteria

1. WHEN an administrator creates a source, THE System SHALL store the source configuration as a JSON file in the Storage directory
2. WHEN an administrator requests all sources, THE System SHALL return a list of all stored source configurations
3. WHEN an administrator requests a specific source by sourceId, THE System SHALL return that source's configuration
4. WHEN an administrator updates a source, THE System SHALL modify the corresponding JSON file with the new configuration
5. WHEN an administrator deletes a source, THE System SHALL remove the source's JSON file and all associated job artifacts
6. THE System SHALL validate that each source contains the following fields: sourceId, baseUrl, sitemapUrl, includePatterns, excludePatterns, maxPages, maxDepth, rateLimitMs, respectRobotsTxt, allowSubdomains
7. WHEN a source is created with an invalid baseUrl format, THE System SHALL reject the request and return a validation error
8. WHEN a source is created with a duplicate sourceId, THE System SHALL reject the request and return a conflict error

### Requirement 2: URL Discovery via Sitemap

**User Story:** As an administrator, I want to discover URLs from a website's sitemap, so that I can efficiently identify all pages to scrape without crawling.

#### Acceptance Criteria

1. WHEN a discovery job is initiated, THE System SHALL first attempt to fetch and parse the sitemap from the configured sitemapUrl
2. WHEN the sitemap is successfully parsed, THE System SHALL extract all URL entries from the sitemap
3. WHEN the sitemap fetch fails or returns invalid XML, THE System SHALL log the error and proceed to fallback crawling
4. WHEN processing sitemap URLs, THE System SHALL apply includePatterns and excludePatterns to filter URLs
5. WHEN processing sitemap URLs, THE System SHALL respect the maxPages limit if configured
6. THE System SHALL parse nested sitemaps and sitemap index files recursively

### Requirement 3: URL Discovery via Fallback Crawling

**User Story:** As an administrator, I want the system to crawl the website when a sitemap is unavailable, so that I can still discover URLs to scrape.

#### Acceptance Criteria

1. WHEN sitemap parsing fails or no sitemapUrl is configured, THE System SHALL initiate crawling from the baseUrl
2. WHEN crawling, THE System SHALL extract all hyperlinks from each visited page
3. WHEN crawling, THE System SHALL respect the maxDepth configuration to limit crawl depth
4. WHEN crawling, THE System SHALL respect the maxPages configuration to limit total pages crawled
5. WHEN crawling, THE System SHALL apply rateLimitMs delay between requests
6. WHEN respectRobotsTxt is true, THE System SHALL fetch and parse robots.txt before crawling and respect its directives
7. WHEN crawling encounters an HTTP error, THE System SHALL log the error and continue with remaining URLs

### Requirement 4: Domain Policy Enforcement

**User Story:** As an administrator, I want the system to enforce domain policies during discovery, so that only relevant URLs from the target domain are included.

#### Acceptance Criteria

1. WHEN processing a discovered URL, THE System SHALL compute the Registrable_Domain using the tldts library
2. WHEN allowSubdomains is true and a URL's Registrable_Domain matches the source's baseUrl Registrable_Domain, THE System SHALL include the URL
3. WHEN allowSubdomains is false and a URL's full domain does not match the source's baseUrl domain, THE System SHALL reject the URL
4. WHEN a discovered URL has a different Registrable_Domain than the source's baseUrl, THE System SHALL reject the URL
5. WHEN a discovered URL uses a non-http or non-https scheme, THE System SHALL reject the URL
6. WHEN a discovered URL uses mailto, tel, or javascript schemes, THE System SHALL reject the URL
7. WHEN a discovered URL has a binary file extension (jpg, png, gif, pdf, zip, exe, dmg, mp4, mp3, avi, mov, doc, docx, xls, xlsx), THE System SHALL reject the URL

### Requirement 5: URL Normalization and Deduplication

**User Story:** As an administrator, I want discovered URLs to be normalized and deduplicated, so that the same page is not scraped multiple times.

#### Acceptance Criteria

1. WHEN normalizing a URL, THE System SHALL remove the fragment identifier (hash)
2. WHEN normalizing a URL, THE System SHALL normalize trailing slashes consistently
3. WHEN normalizing a URL, THE System SHALL sort query parameters alphabetically by key
4. WHEN normalizing a URL, THE System SHALL convert the scheme and domain to lowercase
5. WHEN storing discovered URLs, THE System SHALL use the Normalized_URL as the deduplication key
6. WHEN a duplicate Normalized_URL is encountered, THE System SHALL keep only the first occurrence

### Requirement 6: Discovery Output Generation

**User Story:** As an administrator, I want discovery results saved to a structured file, so that I can review and approve URLs before scraping.

#### Acceptance Criteria

1. WHEN a discovery job completes, THE System SHALL write all discovered URLs to a discovery_urls.json file
2. THE System SHALL store the discovery_urls.json file in the path ./storage/sources/{sourceId}/jobs/{jobId}/discovery_urls.json
3. WHEN writing discovery_urls.json, THE System SHALL include the following fields for each URL: url, normalizedUrl, discoveredAt, source (sitemap or crawl)
4. WHEN writing discovery_urls.json, THE System SHALL format the file as valid JSON with proper indentation

### Requirement 7: Human Approval Workflow

**User Story:** As an administrator, I want to review and approve discovered URLs before scraping, so that I can control which pages are actually scraped.

#### Acceptance Criteria

1. WHEN an administrator views discovered URLs in the Admin_UI, THE System SHALL display all URLs with checkboxes for selection
2. WHEN an administrator selects URLs and clicks approve, THE System SHALL store the approved URL list in an approvals.json file
3. WHEN an administrator clicks approve all, THE System SHALL mark all discovered URLs as approved
4. WHEN an administrator clears approvals, THE System SHALL remove the approvals.json file
5. THE System SHALL store approvals.json in the path ./storage/sources/{sourceId}/approvals.json
6. WHEN retrieving current approvals, THE System SHALL return the list of approved URLs from approvals.json
7. WHEN no approvals exist, THE System SHALL return an empty list

### Requirement 8: Scraping Approved URLs

**User Story:** As an administrator, I want to scrape only approved URLs and extract their content, so that I can build a knowledge base from verified pages.

#### Acceptance Criteria

1. WHEN a scrape job is initiated, THE System SHALL fetch the list of approved URLs from approvals.json
2. WHEN no approved URLs exist, THE System SHALL reject the scrape job and return an error
3. WHEN scraping, THE System SHALL fetch each approved URL via HTTP GET request
4. WHEN scraping, THE System SHALL apply rateLimitMs delay between requests
5. WHEN an HTTP request fails, THE System SHALL log the error to errors.jsonl and continue with remaining URLs
6. WHEN an HTTP request succeeds, THE System SHALL extract the main content from the HTML response
7. WHEN extracting content, THE System SHALL remove navigation, headers, footers, advertisements, and other non-content elements
8. WHEN extracting content, THE System SHALL convert the cleaned HTML to Markdown format

### Requirement 9: Content Export with Metadata

**User Story:** As an administrator, I want scraped content exported as Markdown files with metadata, so that I can easily process and use the content.

#### Acceptance Criteria

1. WHEN exporting scraped content, THE System SHALL create one Markdown file per URL
2. WHEN creating a Markdown file, THE System SHALL include YAML front matter with the following fields: url, title, scrapedAt, sourceId
3. WHEN creating a Markdown file, THE System SHALL write the cleaned content below the YAML front matter
4. THE System SHALL store Markdown files in the path ./storage/sources/{sourceId}/jobs/{jobId}/content/{filename}.md
5. WHEN generating filenames, THE System SHALL create URL-safe filenames by hashing or encoding the URL
6. WHEN a URL has no extractable content, THE System SHALL create an empty Markdown file with front matter only

### Requirement 10: Scrape Job Output Generation

**User Story:** As an administrator, I want scrape jobs to generate summary files, so that I can review what was scraped and identify any errors.

#### Acceptance Criteria

1. WHEN a scrape job completes, THE System SHALL generate a manifest.json file listing all scraped URLs and their output filenames
2. WHEN a scrape job completes, THE System SHALL generate a run_summary.json file with job statistics
3. THE System SHALL include the following fields in run_summary.json: jobId, sourceId, startTime, endTime, totalUrls, successCount, errorCount, status
4. WHEN errors occur during scraping, THE System SHALL append each error to errors.jsonl with fields: url, timestamp, errorMessage, statusCode
5. THE System SHALL store manifest.json, run_summary.json, and errors.jsonl in ./storage/sources/{sourceId}/jobs/{jobId}/

### Requirement 11: Job Management and Tracking

**User Story:** As an administrator, I want to track job status and results, so that I can monitor progress and retrieve outputs.

#### Acceptance Criteria

1. WHEN a job is created, THE System SHALL assign a unique jobId and initialize status to "pending"
2. WHEN a job starts execution, THE System SHALL update status to "running"
3. WHEN a job completes successfully, THE System SHALL update status to "completed"
4. WHEN a job fails, THE System SHALL update status to "failed" and record the error message
5. WHEN an administrator requests job status, THE System SHALL return the current status and metadata
6. WHEN an administrator requests job results, THE System SHALL return the job's output files and summary
7. THE System SHALL execute jobs in-process without external queue infrastructure

### Requirement 12: API Endpoint Implementation

**User Story:** As a developer, I want well-defined API endpoints, so that I can integrate with the system programmatically.

#### Acceptance Criteria

1. THE System SHALL implement POST /api/sources to create a new source
2. THE System SHALL implement GET /api/sources to list all sources
3. THE System SHALL implement GET /api/sources/{sourceId} to retrieve a specific source
4. THE System SHALL implement PUT /api/sources/{sourceId} to update a source
5. THE System SHALL implement DELETE /api/sources/{sourceId} to delete a source
6. THE System SHALL implement POST /api/sources/{sourceId}/discovery:run to start a discovery job
7. THE System SHALL implement GET /api/jobs/{jobId} to get job status
8. THE System SHALL implement GET /api/jobs/{jobId}/result to get job results
9. THE System SHALL implement POST /api/sources/{sourceId}/approvals to set approved URLs
10. THE System SHALL implement GET /api/sources/{sourceId}/approvals/current to get current approvals
11. THE System SHALL implement DELETE /api/sources/{sourceId}/approvals/current to clear approvals
12. THE System SHALL implement POST /api/sources/{sourceId}/scrape:run to start a scrape job
13. WHERE download functionality is implemented, THE System SHALL implement GET /api/jobs/{jobId}/download to download results as a zip file

### Requirement 13: Admin UI Source Management

**User Story:** As an administrator, I want a web interface to manage sources, so that I can easily configure and monitor scraping operations.

#### Acceptance Criteria

1. WHEN an administrator navigates to /admin/sources, THE System SHALL display a table of all sources
2. WHEN viewing the sources table, THE System SHALL show sourceId, baseUrl, and creation date for each source
3. WHEN an administrator clicks the create button, THE System SHALL navigate to /admin/sources/new
4. WHEN an administrator fills out the source creation form and submits, THE System SHALL create the source and redirect to the source detail page
5. WHEN an administrator clicks on a source in the table, THE System SHALL navigate to /admin/sources/[sourceId]
6. WHEN viewing a source detail page, THE System SHALL display tabs for Config, Discovery, and Scrape Runs
7. WHEN viewing the Config tab, THE System SHALL display all source configuration fields with edit and delete options

### Requirement 14: Admin UI Discovery Workflow

**User Story:** As an administrator, I want to run discovery and approve URLs through the web interface, so that I can control the scraping process visually.

#### Acceptance Criteria

1. WHEN an administrator views the Discovery tab, THE System SHALL display a button to run discovery
2. WHEN an administrator clicks run discovery, THE System SHALL initiate a discovery job and display job status
3. WHEN a discovery job is running, THE System SHALL show a loading indicator with current status
4. WHEN a discovery job completes, THE System SHALL display a table of discovered URLs with checkboxes
5. WHEN viewing discovered URLs, THE System SHALL provide buttons to approve selected, approve all, and clear approvals
6. WHEN an administrator selects URLs and clicks approve selected, THE System SHALL save those URLs as approved
7. WHEN an administrator clicks approve all, THE System SHALL save all discovered URLs as approved
8. WHEN an administrator clicks clear approvals, THE System SHALL remove all approvals
9. WHEN approvals exist, THE System SHALL visually indicate which URLs are approved in the table

### Requirement 15: Admin UI Scrape Workflow

**User Story:** As an administrator, I want to run scrape jobs and view results through the web interface, so that I can execute and monitor scraping operations.

#### Acceptance Criteria

1. WHEN an administrator views the Scrape Runs tab, THE System SHALL display a button to run scrape
2. WHEN an administrator clicks run scrape with no approved URLs, THE System SHALL display an error message
3. WHEN an administrator clicks run scrape with approved URLs, THE System SHALL initiate a scrape job
4. WHEN a scrape job is running, THE System SHALL display job status and progress
5. WHEN viewing the Scrape Runs tab, THE System SHALL display a list of all scrape jobs for the source
6. WHEN viewing a scrape job in the list, THE System SHALL show jobId, status, start time, and result summary
7. WHEN an administrator clicks on a completed job, THE System SHALL display the job results including success count, error count, and error details
8. WHERE download functionality is implemented, WHEN viewing a completed job, THE System SHALL provide a download link for the results

### Requirement 16: Storage Directory Structure

**User Story:** As a developer, I want a consistent storage directory structure, so that I can reliably locate source data and job artifacts.

#### Acceptance Criteria

1. THE System SHALL store all data under the ./storage directory in the project root
2. THE System SHALL store source configurations in ./storage/sources/{sourceId}/config.json
3. THE System SHALL store source approvals in ./storage/sources/{sourceId}/approvals.json
4. THE System SHALL store job artifacts in ./storage/sources/{sourceId}/jobs/{jobId}/
5. THE System SHALL create the storage directory structure automatically when needed
6. WHEN a source is deleted, THE System SHALL remove the entire ./storage/sources/{sourceId}/ directory

### Requirement 17: Error Handling and Logging

**User Story:** As an administrator, I want comprehensive error handling and logging, so that I can diagnose issues when they occur.

#### Acceptance Criteria

1. WHEN an API request fails validation, THE System SHALL return a 400 status code with a descriptive error message
2. WHEN a requested resource is not found, THE System SHALL return a 404 status code
3. WHEN a server error occurs, THE System SHALL return a 500 status code and log the error details
4. WHEN a job encounters an error, THE System SHALL log the error to errors.jsonl without stopping the job
5. WHEN a network request fails during discovery or scraping, THE System SHALL log the URL, error message, and timestamp
6. THE System SHALL log all job lifecycle events (start, complete, fail) with timestamps
