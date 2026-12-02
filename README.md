# Resume Builder

A full-stack resume builder for creating, editing, saving, analyzing, and exporting resumes. The application uses a React frontend, a Spring Boot REST API, and MongoDB document storage.

## Features

- Account registration, login, and optional email verification.
- Resume creation, editing, deletion, and owner-scoped data retrieval.
- Authenticated PDF resume import with backend text extraction, structured Gemini drafts, and an editable confirmation review before a new resume is created.
- Manual save and debounced auto-save with visible save status.
- Five resume templates (three free and two premium), selectable color palettes, and searchable text-based ATS PDF export.
- Resume quality estimate, section-completion progress, and improvement suggestions.
- Fresher-focused job compatibility analysis with Gemini-extracted requirements, evidence-checked skill matching, project and experience review, deterministic scoring, a preparation roadmap, and a detailed downloadable PDF report.
- Gemini-powered summary drafts, resume-content improvements, job-based skill recommendations, and personalized suggestions. Generated text must be reviewed before applying.
- Dashboard resume counts, completion metrics, and average rule-based score.
- Persistent, owner-scoped job analysis history with report restoration, filters, sorting, pagination, and actual saved-analysis statistics.
- Optional education specialization, graduation status/batch, academic score and grading scale, and backlog fields. Eligibility comparisons use only stated JD requirements and do not convert grading scales.
- Personalized interview preparation from an owned resume and an analyzed or manually supplied job description, with structured question batches, saved practice answers/bookmarks, optional requested AI feedback, and a multipage guide PDF.
- AI-generated, editable cover letters based on an owned saved resume and a supplied job description, with saved history, copy, and PDF export.
- Resume PDF download and email delivery of a generated PDF.
- Razorpay order creation and payment verification for premium access.

Gemini requests are sent only by the backend; its API key is never sent to the browser. Job analysis runs as four bounded structured requests (requirements, skill evidence, candidate sections, and recommendations), so a failed section can be retried without repeating completed requests. Validated stages are saved independently in MongoDB for seven days, scoped to the owner and keyed by the resume content, normalized job description, Gemini model, and analyzer schema version. Reopening an analysis restores saved stages without additional Gemini calls; use **Regenerate Analysis** to bypass the cache. The frontend verifies resume quotations and calculates compatibility scores and education/experience eligibility deterministically. Academic score comparisons require the same explicitly known grading scale; no universal CGPA conversion is assumed. Eligibility is separate from compatibility scoring, and missing optional information does not make a candidate ineligible. Scores are advisory estimates, not hiring probabilities or employer ATS scores.

## Technology stack

| Area | Technology |
|---|---|
| Frontend | React 19, JavaScript, Vite 6, React Router, Tailwind CSS 4 |
| Frontend utilities | Axios, Lucide React, html2canvas, jsPDF, Moment |
| Backend | Java 21, Spring Boot 3.5, Spring Web, Spring Security, Spring Data MongoDB, Validation, Apache PDFBox 3.0.8 |
| Integrations | Gemini API, Cloudinary image storage, SMTP email, Razorpay checkout |
| Database | MongoDB |

The existing Gemini configuration is reused for structured resume extraction. Apache PDFBox runs on the backend to extract text; imported PDF files are not retained and scanned/image-only files are not OCR-processed.

## Architecture

```text
React pages and components
        | Axios / JSON or multipart requests
        v
Spring REST controllers -> services -> Spring Data repositories
                                            |
                                            v
                                      MongoDB documents
```

The frontend contains landing, dashboard, resume-editor, analysis-history, job-comparison, interview-preparation, and cover-letter routes. Resume forms and five React templates render the resume; PDF generation happens in the browser, with selectable text output for the ATS-Friendly Tech template. The backend groups API routes into authentication, resumes, templates, payments, and email. Resume documents store their sections as embedded data, with `userId` used to scope private resume operations. Temporary AI cache documents contain only the SHA-256 key, owner/resume identifiers, model/schema metadata, validated stage results, and timestamps—never resume contents or provider credentials. Expired entries are ignored immediately and removed asynchronously by MongoDB TTL cleanup. Completed reports are separately stored in `job_analysis_history` until deleted by the user or when the associated resume is deleted.

Interview practice sessions are stored separately in `interview_preparation_sessions`. Their cache key includes the owner, resume content fingerprint, normalized job-description fingerprint, difficulty, categories, count, Gemini model, and question schema version. Question generation uses bounded five-question calls; successful batches survive a failed batch and only failed batches can be retried. Session answers, completion, bookmarks, and explicitly requested answer evaluations persist with the session. Opening a saved session does not call Gemini. All interview preparation records are owner-scoped and removed when their resume is deleted.

Cover letters are persisted in the `cover_letters` collection with owner/resume IDs, selected job details, tone and length, generated subject/body, Gemini model ID, and timestamps. Resume deletion also removes its associated cover letters. Generation sends bounded resume facts and the supplied job description to the configured Gemini model; edits are saved through owner-scoped endpoints.

## Requirements

- Node.js 20 or later and npm.
- Java 21.
- MongoDB running locally or a MongoDB connection URI.
- Optional: SMTP account for email features, Cloudinary credentials for image uploads, and Razorpay test credentials for premium checkout.

## Local setup

### 1. Configure the backend

For IntelliJ IDEA, copy `backend/resumebuilderapi/src/main/resources/secret.example.properties` to `backend/resumebuilderapi/src/main/resources/secret.properties` and replace the placeholders locally. The IntelliJ run configuration may use the project root as its working directory: `application.properties` imports the ignored local file from that root, and also supports the backend-module working directory. `secret.properties` is ignored by Git and explicitly excluded from Maven resources and packaged JARs. Alternatively, set environment variables; non-empty environment variables take precedence over values in the local file. Do not leave the example JWT placeholder in the local secret file.

Generate a replacement JWT signing secret locally in PowerShell without printing it:

```powershell
$bytes = [byte[]]::new(32)
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
$env:JWT_SECRET = [Convert]::ToBase64String($bytes)
```

Keep that PowerShell process open while starting the backend, or add the generated value to the IntelliJ run configuration's `JWT_SECRET` environment variable. A configured `JWT_SECRET` takes precedence over `app.jwt.secret` in the ignored file, so remove any empty or placeholder `JWT_SECRET` entry from the run configuration. Restart IntelliJ after changing persistent environment variables.

Required local values are a high-entropy JWT secret (at least 32 bytes) and a MongoDB URI for a running local MongoDB or your database account. Email verification is enabled by default; SMTP credentials are needed when using it. Cloudinary and Razorpay credentials are optional unless you use those integrations. Do not commit credentials or put private values in frontend variables.

To run from PowerShell instead:

```powershell
$env:SPRING_PROFILES_ACTIVE = "local"
$env:JWT_SECRET = "<generate a high-entropy secret with at least 32 bytes>"
$env:MONGODB_URI = "mongodb://localhost:27017/resumebuilder_v2"
.\mvnw.cmd spring-boot:run
```

The `local` profile disables email verification unless `EMAIL_VERIFICATION_ENABLED=true` is explicitly set. Outside local/test profiles verification is on by default and cannot be disabled. For email delivery, configure the `MAIL_*` variables. For image upload, configure `CLOUDINARY_*`. Payment checkout requires server-side `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`; the public checkout key also needs `VITE_RAZORPAY_KEY_ID` in the frontend.

For production, activate the `prod` (or `production`) profile and explicitly set `APP_CORS_ALLOWED_ORIGINS` to comma-separated HTTPS frontend origins. Startup rejects local/wildcard production origins and disabled email verification.

Gemini AI actions require `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) and optionally `GEMINI_MODEL`. For IntelliJ, set `app.gemini.api-key` and `app.gemini.model` in the ignored `secret.properties` file. The default model is `gemini-3.1-flash-lite`.

### 2. Configure and run the frontend

From `Frontend/resume-builder`:

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

The API defaults to `http://localhost:8080`. To use another API origin, set `VITE_API_BASE_URL` in `.env.local`. Set `VITE_RAZORPAY_KEY_ID` only when using Razorpay checkout. Frontend `VITE_*` variables are public and must never contain private credentials.

### 3. Build and test

Frontend:

```powershell
npm run build
npm run lint
```

Backend, from `backend/resumebuilderapi`:

```powershell
.\mvnw.cmd test
```

## Configuration reference

The backend reads these environment variables through `application.properties`:

| Variable | Purpose |
|---|---|
| `JWT_SECRET` | Required high-entropy JWT signing secret of at least 32 bytes. |
| `JWT_EXPIRATION_MS` | JWT lifetime in milliseconds; defaults to seven days. |
| `MONGODB_URI` | MongoDB connection URI; defaults to local MongoDB. |
| `APP_BASE_URL`, `APP_FRONTEND_URL` | Backend and frontend origins used by verification links. |
| `EMAIL_VERIFICATION_ENABLED` | Defaults to `true`; may be disabled only with an active `local`, `dev` or `test` profile. |
| `APP_CORS_ALLOWED_ORIGINS` | Comma-separated exact frontend origins; required and non-local under the `prod`/`production` profile. |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` | SMTP configuration. |
| `MAIL_SMTP_AUTH`, `MAIL_SMTP_STARTTLS`, `MAIL_SMTP_STARTTLS_REQUIRED` | SMTP transport options. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image upload integration. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Server-side Razorpay integration. |
| `GEMINI_API_KEY` or `GOOGLE_API_KEY` | Server-side Gemini API key. |
| `GEMINI_MODEL` | Gemini model name; defaults to `gemini-3.1-flash-lite`. |
| `GEMINI_TIMEOUT_SECONDS` | Gemini request timeout; defaults to 45 seconds. |
| `GEMINI_ANALYSIS_TIMEOUT_SECONDS` | Timeout for each structured analysis section; defaults to 90 seconds. |
| `GEMINI_ANALYSIS_MAX_OUTPUT_TOKENS` | Initial output budget for each analysis section; defaults to 16384. |
| `GEMINI_ANALYSIS_RETRY_MAX_OUTPUT_TOKENS` | One larger retry budget for a truncated section; defaults to 24576. |
| `GEMINI_ANALYSIS_THINKING_BUDGET` | Gemini 2.5 thinking budget for structured extraction; defaults to 0. |
| `GEMINI_ANALYSIS_CACHE_EXPIRATION_DAYS` | MongoDB analysis cache lifetime; defaults to 7 days. |

Frontend variables:

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API origin; defaults to `http://localhost:8080`. |
| `VITE_RAZORPAY_KEY_ID` | Public Razorpay checkout key ID; do not put the private key secret here. |

Never commit `.env` files or real credentials. Credentials previously present in tracked configuration should be rotated; replacing them in the current file does not remove them from Git history.

## REST API

Except for the explicitly public authentication operations and profile-image upload, API requests require a bearer JWT. Resume endpoints scope records to the authenticated user.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Register an account |
| `POST` | `/api/auth/login` | Authenticate and receive a JWT |
| `GET` | `/api/auth/verify-email?token=...` | Verify an email address |
| `POST` | `/api/auth/resend-verification` | Request another verification email |
| `POST` | `/api/auth/upload-image` | Upload a profile image |
| `GET` | `/api/auth/profile` | Get the authenticated profile |
| `GET` | `/api/templates` | Get available templates and account restrictions |
| `POST` | `/api/resumes` | Create a resume |
| `POST` | `/api/resumes/import/extract` | Extract editable resume draft fields from an authenticated PDF upload (multipart `file`; max 5 MB and 10 pages) |
| `GET` | `/api/resumes` | List the authenticated user's resumes |
| `GET` | `/api/resumes/{id}` | Fetch an owned resume |
| `PUT` | `/api/resumes/{id}` | Update an owned resume |
| `PUT` | `/api/resumes/{id}/upload-images` | Upload resume preview/profile images |
| `DELETE` | `/api/resumes/{id}` | Delete an owned resume |
| `POST` | `/api/payment/create-order` | Create a premium checkout order |
| `POST` | `/api/payment/verify` | Verify a Razorpay payment |
| `GET` | `/api/payment/history` | Get the user's payment history |
| `GET` | `/api/payment/order/{orderId}` | Get payment order details |
| `POST` | `/api/email/send-resume` | Email a PDF attachment |
| `POST` | `/api/ai/resumes/{id}/generate` | Generate a resume draft or personalized resume suggestions with Gemini for an owned resume |
| `POST` | `/api/ai/resumes/{id}/analyze` | Analyze one structured JD section for an owned resume (`analysisSection`: `REQUIREMENTS`, `SKILL_EVIDENCE`, `CANDIDATE_ANALYSIS`, or `RECOMMENDATIONS`) |
| `GET` | `/api/job-analysis-history` | List the authenticated user's history with search, filters, sorting, and pagination |
| `GET` | `/api/job-analysis-history/stats` | Get statistics derived from the user's saved reports |
| `GET` | `/api/job-analysis-history/{id}` | Fetch an owned historical analysis without calling Gemini |
| `DELETE` | `/api/job-analysis-history/{id}` | Delete an owned historical analysis |
| `POST` | `/api/ai/resumes/{id}/analysis/history` | Save a complete, validated AI analysis to persistent history |
| `POST` | `/api/interview-preparation/resumes/{resumeId}/sessions` | Generate or restore an owner-scoped, cached interview practice session |
| `GET` | `/api/interview-preparation/sessions?resumeId=...` | List the authenticated user's saved practice sessions |
| `GET` | `/api/interview-preparation/sessions/{sessionId}` | Open a saved practice session without a Gemini request |
| `POST` | `/api/interview-preparation/sessions/{sessionId}/batches/{batchIndex}/retry` | Retry one failed question batch |
| `PATCH` | `/api/interview-preparation/sessions/{sessionId}/questions/{questionId}` | Save a practice answer, completion state, or bookmark |
| `POST` | `/api/interview-preparation/sessions/{sessionId}/questions/{questionId}/evaluate` | Explicitly request Gemini feedback for a written answer |
| `DELETE` | `/api/interview-preparation/sessions/{sessionId}` | Delete an owned interview practice session |
| `POST` | `/api/cover-letters/resumes/{resumeId}/generate` | Generate and save a cover letter for an owned resume |
| `GET` | `/api/cover-letters?resumeId=...` | List the authenticated user's saved cover letters, optionally filtered by resume |
| `GET` | `/api/cover-letters/{id}` | Fetch an owned cover letter |
| `PUT` | `/api/cover-letters/{id}` | Save edits to an owned cover letter |
| `DELETE` | `/api/cover-letters/{id}` | Delete an owned cover letter |

The rule-based skill analyzer remains a clearly labeled fallback if Gemini analysis is unavailable; fallback or incomplete reports are rejected by the history save endpoint.

## Password storage and legacy accounts

Newly registered passwords are stored as BCrypt hashes. Existing accounts with plaintext passwords are migrated when the user successfully logs in: the submitted password is verified against the legacy value and replaced with a BCrypt hash. Accounts that have not logged in since this change may still contain legacy values until their next successful login; plan a forced reset or separate migration before production use.

## Submission and deployment notes

- Use test-mode Razorpay credentials for demonstrations; checkout is unavailable unless its required keys are configured.
- Email verification is enabled by default. Local development may activate the `local` profile; production must use an explicit CORS origin list and keep verification enabled.
- Rotate credentials that were previously committed and review repository history before publishing.
- Configure a production frontend origin in backend CORS settings before deploying; the current allowed origin is local development.
- The PDF exports are generated in the browser from the rendered resume.
