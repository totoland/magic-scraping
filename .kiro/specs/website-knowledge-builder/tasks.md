# Implementation Plan: Website Knowledge Builder Phase 1

## Overview

This implementation plan breaks down the Website Knowledge Builder into discrete coding tasks. The approach follows a bottom-up strategy: build core utilities first, then business logic components, then API routes, and finally the UI. Each task builds on previous work, with testing integrated throughout.

## Tasks

- [x] 1. Set up project structure and dependencies
  - Initialize Next.js 14+ project with TypeScript and App Router
  - Install dependencies: tldts, cheerio, turndown, xml2js (or fast-xml-parser), uuid
  - Create directory structure: lib/, app/api/, app/admin/, storage/
  - Set up TypeScript configuration with strict mode
  - Configure ESLint and Prettier
  - Set up testing framework (Jest or Vitest) with property-based testing library (fast-check)
  - _Requirements: All_

- [ ] 2. Implement core utility modules
  - [x] 2.1 Implement URL Normalizer
    - Create lib/url-normalizer.ts with normalize() function
    - Remove fragments, lowercase scheme/domain, sort query params, normalize trailing slashes
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  
  - [x] 2.2 Write property test for URL Normalizer
    - **Property 3: URL normalization idempotence**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4**
  
  - [x] 2.3 Implement Domain Policy Validator
    - Create lib/domain-validator.ts with isAllowed() and getRegistrableDomain() functions
    - Use tldts library for registrable domain extraction
    - Validate schemes, domain matching, binary extensions
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.7_
  
  - [x] 2.4 Write property test for Domain Policy Validator
    - **Property 4: Domain policy enforcement**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.7**
  
  - [x] 2.5 Implement Storage Manager
    - Create lib/storage.ts with readJson(), writeJson(), deleteDirectory(), ensureDirectory(), listFiles()
    - Use fs/promises for async file operations
    - Handle errors gracefully (return null for missing files)
    - _Requirements: 16.1, 16.5_
  
  - [x] 2.6 Write property test for Storage Manager
    - **Property 29: Directory auto-creation**
    - **Validates: Requirements 16.5**

- [ ] 3. Implement Source Manager
  - [x] 3.1 Create Source Manager module
    - Create lib/source-manager.ts with SourceManager class
    - Implement createSource(), getSource(), listSources(), updateSource(), deleteSource()
    - Validate source configurations (required fields, URL formats, unique sourceId)
    - Store sources as ./storage/sources/{sourceId}/config.json
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_
  
  - [x] 3.2 Write property test for Source Manager CRUD operations
    - **Property 2: CRUD round-trip consistency**
    - **Validates: Requirements 1.1, 1.3**
  
  - [x] 3.3 Write property test for Source Manager validation
    - **Property 22: Validation error responses**
    - **Validates: Requirements 1.6, 1.7, 1.8**
  
  - [x] 3.4 Write property test for Source Manager deletion
    - **Property 21: Source deletion completeness**
    - **Validates: Requirements 1.5, 16.6**
  
  - [x] 3.5 Write unit tests for Source Manager edge cases
    - Test duplicate sourceId rejection
    - Test invalid baseUrl rejection
    - Test missing required fields

- [ ] 4. Implement Approval Manager
  - [x] 4.1 Create Approval Manager module
    - Create lib/approval-manager.ts with ApprovalManager class
    - Implement setApprovals(), getApprovals(), clearApprovals()
    - Store approvals as ./storage/sources/{sourceId}/approvals.json
    - _Requirements: 7.2, 7.5, 7.6, 7.7_
  
  - [x] 4.2 Write property test for Approval Manager
    - **Property 24: Approval persistence round-trip**
    - **Validates: Requirements 7.2, 7.6**
  
  - [x] 4.3 Write unit test for empty approvals edge case
    - Test getApprovals() returns empty array when no approvals exist
    - _Requirements: 7.7_

- [ ] 5. Implement Job Manager
  - [x] 5.1 Create Job Manager module
    - Create lib/job-manager.ts with JobManager class
    - Implement createJob(), getJob(), updateJobStatus(), getJobArtifactPath(), listJobsForSource()
    - Generate unique jobIds using uuid
    - Store job metadata as ./storage/sources/{sourceId}/jobs/{jobId}/job.json
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_
  
  - [ ] 5.2 Write property test for Job Manager
    - **Property 19: Job status transitions**
    - **Property 20: Job ID uniqueness**
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.4**
  
  - [ ] 5.3 Write unit tests for Job Manager
    - Test job creation with pending status
    - Test status transitions (pending → running → completed/failed)
    - Test job retrieval

- [ ] 6. Checkpoint - Core utilities complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Implement Content Extractor
  - [ ] 7.1 Create Content Extractor module
    - Create lib/content-extractor.ts with ContentExtractor class
    - Use cheerio to parse HTML
    - Extract title from <title> tag
    - Remove non-content elements (nav, header, footer, aside, script, style, ads)
    - Focus on main content area (main, article, or largest content block)
    - Convert cleaned HTML to Markdown using turndown
    - _Requirements: 8.6, 8.7, 8.8_
  
  - [ ] 7.2 Write property test for Content Extractor
    - **Property 16: Content extraction**
    - **Validates: Requirements 8.7**
  
  - [ ] 7.3 Write unit tests for Content Extractor
    - Test extraction from sample HTML documents
    - Test removal of navigation, ads, scripts
    - Test Markdown conversion quality
    - Test edge case: empty HTML

- [ ] 8. Implement Markdown Exporter
  - [ ] 8.1 Create Markdown Exporter module
    - Create lib/markdown-exporter.ts with MarkdownExporter class
    - Generate YAML front matter with url, title, scrapedAt, sourceId
    - Generate URL-safe filenames using hash (MD5 or SHA256 first 8 chars)
    - Write files to ./storage/sources/{sourceId}/jobs/{jobId}/content/{filename}.md
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_
  
  - [ ] 8.2 Write property test for Markdown Exporter
    - **Property 17: Markdown export format**
    - **Property 18: Filename safety**
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.5**
  
  - [ ] 8.3 Write unit test for empty content edge case
    - Test export with no extractable content
    - _Requirements: 9.6_

- [ ] 9. Implement Discovery Engine
  - [ ] 9.1 Create Discovery Engine module
    - Create lib/discovery-engine.ts with DiscoveryEngine class
    - Implement discover() method with sitemap-first approach
    - Fetch and parse sitemap XML using xml2js
    - Extract URLs from <loc> elements
    - Handle sitemap index files recursively
    - _Requirements: 2.1, 2.2, 2.6_
  
  - [ ] 9.2 Implement fallback crawling
    - Start from baseUrl when sitemap fails
    - Extract links from HTML using cheerio
    - Track visited URLs to avoid cycles
    - Respect maxDepth by tracking link depth
    - _Requirements: 2.3, 3.1, 3.2, 3.3_
  
  - [ ] 9.3 Implement URL filtering and limiting
    - Apply domain policy validation
    - Apply include/exclude pattern matching (use minimatch for glob patterns)
    - Respect maxPages limit
    - Deduplicate using normalized URLs
    - _Requirements: 2.4, 2.5, 3.4, 5.5, 5.6_
  
  - [ ] 9.4 Implement robots.txt handling
    - Fetch and parse robots.txt using robots-parser library
    - Check URLs against robots.txt rules when respectRobotsTxt is true
    - _Requirements: 3.6_
  
  - [ ] 9.5 Implement rate limiting
    - Add delay between requests using rateLimitMs
    - _Requirements: 3.5_
  
  - [ ] 9.6 Implement error handling
    - Log errors and continue with remaining URLs
    - _Requirements: 3.7_
  
  - [ ] 9.7 Generate discovery output
    - Write discovery_urls.json with all discovered URLs
    - Include fields: url, normalizedUrl, discoveredAt, source, depth
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  
  - [ ] 9.8 Write property test for sitemap recursion
    - **Property 12: Sitemap recursion completeness**
    - **Validates: Requirements 2.6**
  
  - [ ] 9.9 Write property test for link extraction
    - **Property 13: Link extraction completeness**
    - **Validates: Requirements 3.2**
  
  - [ ] 9.10 Write property test for pattern filtering
    - **Property 9: Pattern filtering**
    - **Validates: Requirements 2.4**
  
  - [ ] 9.11 Write property test for depth limiting
    - **Property 10: Depth limiting**
    - **Validates: Requirements 3.3**
  
  - [ ] 9.12 Write property test for page limiting
    - **Property 11: Page limiting**
    - **Validates: Requirements 2.5, 3.4**
  
  - [ ] 9.13 Write property test for URL deduplication
    - **Property 8: URL deduplication**
    - **Validates: Requirements 5.5, 5.6**
  
  - [ ] 9.14 Write property test for robots.txt compliance
    - **Property 14: Robots.txt compliance**
    - **Validates: Requirements 3.6**
  
  - [ ] 9.15 Write property test for rate limiting
    - **Property 5: Rate limiting compliance**
    - **Validates: Requirements 3.5**
  
  - [ ] 9.16 Write unit tests for Discovery Engine
    - Test sitemap-first approach
    - Test fallback to crawling when sitemap fails
    - Test error handling during discovery

- [ ] 10. Checkpoint - Discovery engine complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 11. Implement Scraper Engine
  - [ ] 11.1 Create Scraper Engine module
    - Create lib/scraper-engine.ts with ScraperEngine class
    - Implement scrape() method
    - Fetch approved URLs via HTTP GET
    - Apply rate limiting between requests
    - Extract content using ContentExtractor
    - Export to Markdown using MarkdownExporter
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_
  
  - [ ] 11.2 Implement scrape output generation
    - Generate manifest.json with all scraped URLs and output files
    - Generate run_summary.json with job statistics
    - Append errors to errors.jsonl during scraping
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_
  
  - [ ] 11.3 Write property test for error resilience
    - **Property 6: Error resilience**
    - **Validates: Requirements 3.7, 8.5, 17.4, 17.5**
  
  - [ ] 11.4 Write property test for manifest completeness
    - **Property 25: Manifest completeness**
    - **Validates: Requirements 10.1**
  
  - [ ] 11.5 Write property test for summary statistics
    - **Property 26: Summary statistics accuracy**
    - **Validates: Requirements 10.2, 10.3**
  
  - [ ] 11.6 Write property test for error log format
    - **Property 27: Error log format**
    - **Validates: Requirements 10.4**
  
  - [ ] 11.7 Write unit tests for Scraper Engine
    - Test scraping with approved URLs
    - Test rejection when no approvals exist
    - Test error handling during scraping

- [ ] 12. Implement API routes for Source Management
  - [ ] 12.1 Create POST /api/sources route
    - Validate request body
    - Call SourceManager.createSource()
    - Return 201 Created with source config
    - Handle validation errors (400) and conflicts (409)
    - _Requirements: 12.1_
  
  - [ ] 12.2 Create GET /api/sources route
    - Call SourceManager.listSources()
    - Return 200 OK with source list
    - _Requirements: 12.2_
  
  - [ ] 12.3 Create GET /api/sources/[sourceId] route
    - Call SourceManager.getSource()
    - Return 200 OK with source config or 404 Not Found
    - _Requirements: 12.3_
  
  - [ ] 12.4 Create PUT /api/sources/[sourceId] route
    - Validate request body
    - Call SourceManager.updateSource()
    - Return 200 OK with updated config or 404 Not Found
    - _Requirements: 12.4_
  
  - [ ] 12.5 Create DELETE /api/sources/[sourceId] route
    - Call SourceManager.deleteSource()
    - Return 200 OK or 404 Not Found
    - _Requirements: 12.5_
  
  - [ ] 12.6 Write property test for API validation
    - **Property 22: Validation error responses**
    - **Validates: Requirements 1.6, 1.7, 1.8, 17.1**
  
  - [ ] 12.7 Write property test for API not found responses
    - **Property 23: Resource not found responses**
    - **Validates: Requirements 17.2**

- [ ] 13. Implement API routes for Job Management
  - [ ] 13.1 Create POST /api/sources/[sourceId]/discovery:run route
    - Create job using JobManager
    - Execute discovery in background (async)
    - Return 202 Accepted with job info
    - _Requirements: 12.6_
  
  - [ ] 13.2 Create POST /api/sources/[sourceId]/scrape:run route
    - Check for approved URLs
    - Return 400 if no approvals exist
    - Create job using JobManager
    - Execute scrape in background (async)
    - Return 202 Accepted with job info
    - _Requirements: 12.12_
  
  - [ ] 13.3 Create GET /api/jobs/[jobId] route
    - Call JobManager.getJob()
    - Return 200 OK with job status or 404 Not Found
    - _Requirements: 12.7_
  
  - [ ] 13.4 Create GET /api/jobs/[jobId]/result route
    - Call JobManager.getJob()
    - Load result files (manifest, summary, discovered URLs)
    - Return 200 OK with results or 404 Not Found
    - _Requirements: 12.8_
  
  - [ ] 13.5 Write property test for job lifecycle
    - **Property 30: Job lifecycle logging**
    - **Validates: Requirements 17.6**

- [ ] 14. Implement API routes for Approval Management
  - [ ] 14.1 Create POST /api/sources/[sourceId]/approvals route
    - Validate request body (urls array)
    - Call ApprovalManager.setApprovals()
    - Return 200 OK
    - _Requirements: 12.9_
  
  - [ ] 14.2 Create GET /api/sources/[sourceId]/approvals/current route
    - Call ApprovalManager.getApprovals()
    - Return 200 OK with approved URLs
    - _Requirements: 12.10_
  
  - [ ] 14.3 Create DELETE /api/sources/[sourceId]/approvals/current route
    - Call ApprovalManager.clearApprovals()
    - Return 200 OK
    - _Requirements: 12.11_

- [ ] 15. Checkpoint - API routes complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 16. Implement Admin UI - Sources List Page
  - [ ] 16.1 Create /admin/sources page
    - Create app/admin/sources/page.tsx
    - Fetch sources from GET /api/sources
    - Display sources table with sourceId, baseUrl, createdAt columns
    - Add "Create Source" button linking to /admin/sources/new
    - Add click handlers to navigate to /admin/sources/[sourceId]
    - _Requirements: 13.1, 13.2, 13.3_
  
  - [ ] 16.2 Write unit test for sources list page
    - Test page renders with source data
    - Test navigation to create and detail pages

- [ ] 17. Implement Admin UI - Source Creation Page
  - [ ] 17.1 Create /admin/sources/new page
    - Create app/admin/sources/new/page.tsx
    - Build form with all SourceConfig fields
    - Add client-side validation (required fields, URL format, kebab-case sourceId)
    - Submit form to POST /api/sources
    - Redirect to /admin/sources/[sourceId] on success
    - Display error messages on failure
    - _Requirements: 13.4_
  
  - [ ] 17.2 Write unit test for source creation form
    - Test form validation
    - Test successful submission

- [ ] 18. Implement Admin UI - Source Detail Page (Config Tab)
  - [ ] 18.1 Create /admin/sources/[sourceId] page with tabs
    - Create app/admin/sources/[sourceId]/page.tsx
    - Fetch source from GET /api/sources/[sourceId]
    - Create tab navigation for Config, Discovery, Scrape Runs
    - _Requirements: 13.5, 13.6_
  
  - [ ] 18.2 Implement Config tab
    - Display all source configuration fields
    - Add edit button to modify configuration (PUT /api/sources/[sourceId])
    - Add delete button with confirmation (DELETE /api/sources/[sourceId])
    - _Requirements: 13.7_
  
  - [ ] 18.3 Write unit test for config tab
    - Test config display
    - Test edit and delete functionality

- [ ] 19. Implement Admin UI - Discovery Tab
  - [ ] 19.1 Create Discovery tab component
    - Add "Run Discovery" button
    - Call POST /api/sources/[sourceId]/discovery:run on click
    - Poll GET /api/jobs/[jobId] for status updates
    - Display job status (pending/running/completed/failed)
    - _Requirements: 14.1, 14.2, 14.3_
  
  - [ ] 19.2 Implement discovered URLs table
    - Fetch discovered URLs from GET /api/jobs/[jobId]/result
    - Display table with columns: URL, Source, Discovered At, Approved (checkbox)
    - Add filter/search functionality
    - Add pagination for large URL lists
    - _Requirements: 14.4_
  
  - [ ] 19.3 Implement approval actions
    - Add "Approve Selected" button (POST /api/sources/[sourceId]/approvals with selected URLs)
    - Add "Approve All" button (POST /api/sources/[sourceId]/approvals with all URLs)
    - Add "Clear Approvals" button (DELETE /api/sources/[sourceId]/approvals/current)
    - Fetch current approvals from GET /api/sources/[sourceId]/approvals/current
    - Visually indicate approved URLs in table
    - _Requirements: 14.5, 14.6, 14.7, 14.8, 14.9_
  
  - [ ] 19.4 Write unit tests for Discovery tab
    - Test discovery job execution
    - Test URL table rendering
    - Test approval actions

- [ ] 20. Implement Admin UI - Scrape Runs Tab
  - [ ] 20.1 Create Scrape Runs tab component
    - Add "Run Scrape" button (disabled if no approvals)
    - Call POST /api/sources/[sourceId]/scrape:run on click
    - Display error if no approved URLs
    - Poll GET /api/jobs/[jobId] for status updates
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
  
  - [ ] 20.2 Implement scrape jobs list
    - Fetch jobs from GET /api/jobs/[jobId]/result for all scrape jobs
    - Display table with columns: Job ID, Status, Started At, Completed At, Success Count, Error Count
    - Add click handler to view job details
    - _Requirements: 15.5, 15.6_
  
  - [ ] 20.3 Implement job details view
    - Create modal or detail panel for selected job
    - Display manifest, run summary, and error log
    - Add download button for results (optional)
    - _Requirements: 15.7, 15.8_
  
  - [ ] 20.4 Write unit tests for Scrape Runs tab
    - Test scrape job execution
    - Test jobs list rendering
    - Test job details view

- [ ] 21. Implement optional download functionality
  - [ ] 21.1 Create GET /api/jobs/[jobId]/download route (optional)
    - Create ZIP archive of job artifacts
    - Stream ZIP file to client
    - _Requirements: 12.13_
  
  - [ ] 21.2 Add download button to UI (optional)
    - Add download link in job details view
    - _Requirements: 15.8_

- [ ] 22. Final checkpoint and integration testing
  - [ ] 22.1 Write integration tests for complete workflows
    - Test complete discovery workflow: create source → run discovery → view results
    - Test complete scrape workflow: approve URLs → run scrape → view results
    - Test error handling across workflows
  
  - [ ] 22.2 Write property test for storage path consistency
    - **Property 1: Storage path consistency**
    - **Validates: Requirements 6.2, 7.5, 9.4, 10.5, 16.1, 16.2, 16.3, 16.4**
  
  - [ ] 22.3 Write property test for output schema completeness
    - **Property 7: Output schema completeness**
    - **Validates: Requirements 6.3, 9.2, 10.3**
  
  - [ ] 22.4 Final checkpoint
    - Ensure all tests pass
    - Verify all requirements are implemented
    - Test end-to-end workflows manually
    - Ask the user if questions arise

## Notes

- All tasks are required for comprehensive implementation
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at key milestones
- Property tests validate universal correctness properties with minimum 100 iterations
- Unit tests validate specific examples and edge cases
- Integration tests validate complete workflows
- The implementation follows a bottom-up approach: utilities → business logic → API → UI
