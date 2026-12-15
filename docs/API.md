# API reference

Base URL: `http://localhost:5001/api`

All endpoints except `health`, `auth/config`, `register` and `login` need `Authorization: Bearer <token>`.
Query strings are parsed flat: use comma-separated values (`status=applied,offer`), not repeated keys or `key[]=` syntax.
Responses are JSON. Errors have this shape:

```json
{ "error": { "message": "company.name: Required", "details": [{ "path": "company.name", "message": "Required" }] } }
```

| Status | Meaning |
|---|---|
| 400 | Validation failed / invalid id / malformed JSON / bad upload |
| 401 | Missing, invalid or expired token, or the password was changed after the token was issued |
| 403 | Missing or wrong invite code on sign-up |
| 404 | Not found **or not owned by you** (other users' records are indistinguishable from missing ones) |
| 409 | Duplicate (email already registered, email account exists, possible duplicate application) |
| 429 | Rate limited: overall per-IP cap, failed logins (10 / 15 min), sign-ups (10 / hour), password changes, test emails |

Empty strings in request bodies are treated as "clear this field". URLs without a scheme are normalised to `https://`.

---

## Auth

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/auth/config` | — | `{ inviteRequired, maxUploadMb }` |
| POST | `/auth/register` | `{ name, email, password, inviteCode? }` (password ≥ 8; `inviteCode` required when the server sets `REGISTRATION_CODE`) | `201 { token, user }`. Also creates a default email account from the sign-up address. |
| POST | `/auth/login` | `{ email, password }` | `{ token, user }` |
| GET | `/auth/me` | — | `{ user }` |
| PUT | `/auth/me` | any of `name, headline, location, phone, linkedinUrl, skills[], notificationPrefs{ emailEnabled, notifyEmail, interviewReminders, followUpReminders, deadlineReminders, leadTimeHours }` | `{ user }` |
| PUT | `/auth/password` | `{ currentPassword, newPassword }` | `{ message, token }`. All older tokens stop working; use the returned token. |

## Applications

### `GET /applications`
Query parameters (all optional, all combine with AND):

| Param | Example | Notes |
|---|---|---|
| `search` | `google` | company, job title, job ID or tag (case-insensitive) |
| `status` | `applied,interviewing` | comma-separated |
| `from`, `to` | `2026-01-01` | application date range (inclusive) |
| `emailAccount` | `<id>` or `none` | |
| `resume` | `<id>` or `none` | |
| `employmentType`, `source`, `priority`, `tag` | `Internship` | comma-separated allowed |
| `sort` | `newest` \| `oldest` \| `priority` \| `followup` \| `updated` \| `company` | default `newest`; `followup` puts apps without a date last |
| `page`, `limit` | `1`, `20` | `limit` ≤ 500 |

Returns `{ items, page, limit, total, totalPages }`. Each item includes `resume { name, version, … }` and `emailUsed.accountInfo`.

### `POST /applications[?force=true]`
Body (only `company.name` and `jobTitle` are required):

```jsonc
{
  "company": { "name": "Acme", "website": "acme.com", "location": "Remote" },
  "jobTitle": "Software Engineer",
  "jobDescription": "…", "jobPostingUrl": "…", "jobId": "REQ-1", "department": "…", "industry": "…",
  "employmentType": "Full-time|Internship|Part-time|Contract",
  "workMode": "Remote|Hybrid|On-site",
  "salary": { "min": 100000, "max": 150000, "currency": "INR", "period": "year|month|hour" },
  "experienceRequired": "0-2 years",
  "applicationDate": "2026-11-01", "deadline": null, "status": "applied",
  "source": "LinkedIn|Naukri|Wellfound|Company Website|Referral|Internshala|Indeed|Other",
  "applicationLink": "…", "lastUpdateDate": null, "nextFollowUpDate": "2026-11-10",
  "priority": "High|Medium|Low", "notes": "…", "statusNote": "optional note for the first history entry",
  "emailUsed": { "account": "<emailAccountId>", "address": "if no account", "provider": "Gmail|Outlook|Other",
                 "confirmationReceived": true, "confirmationDate": "…", "subject": "…", "recruiterEmail": "…", "notes": "…" },
  "resume": "<resumeId>", "documents": ["<docId>"],
  "recruiter": { "name": "…", "email": "…", "linkedinUrl": "…", "phone": "…" },
  "referral": { "received": true, "name": "…", "contact": "…", "notes": "…" },
  "interviews": [{ "roundName": "Round 1", "type": "Technical", "date": "2026-11-12", "time": "14:30", "status": "Scheduled", "...": "…" }],
  "personalNotes": "…", "jdSnapshot": "…", "skillsRequired": ["react"], "skillsMatched": ["react"],
  "difficulty": "Easy|Medium|Hard", "tags": ["dream"]
}
```

If you already track the same job, the API returns `409` with `details.duplicateId`. Repeat the request with `?force=true` to save it anyway. "Same job" is decided in this order (see `server/src/utils/jobMatch.js`):

1. **Posting link**, when both jobs have one, compared after cleanup: no `www.`, `http`/`https` treated alike, trailing `/` and `#…` dropped, tracking parameters (`utm_*`, `ref`, `trk`, `gh_src`, …) removed. LinkedIn links are reduced to the job's numeric ID. Same link means the same job; **different links mean different jobs**, even with the same title.
2. **Job ID**, when both have one (and the company matches): decides the same way.
3. Otherwise **company + title**, ignoring case, spaces, punctuation and legal suffixes (`SDE-1` = `SDE 1` = `sde1`; `Zomato Pvt Ltd` = `Zomato`).
Returns `201 { application }`, fully populated (`resume`, `documents`, `emailUsed.account`, `interviews`, `reminders`).

### Other application routes

| Method | Path | Notes |
|---|---|---|
| GET | `/applications/:id` | Full detail, populated |
| PUT | `/applications/:id` | Partial update. Nested objects merge (`{ "company": { "location": "NYC" } }` keeps the name). If you send `interviews`, the list replaces the existing rounds: items with `_id` are updated, items without are created, missing ones are deleted. A `status` change is added to the history. |
| PATCH | `/applications/:id/status` | `{ status, note?, changedAt? }`. Returns `{ application: { status, statusHistory }, changed }` |
| DELETE | `/applications/:id` | Also deletes its interviews and reminders. Resumes/emails are kept. |
| POST | `/applications/:id/duplicate` | Copy as a new `saved` application |
| POST | `/applications/:id/notes` | `{ message }`, adds a note to the activity timeline |
| GET | `/applications/tags` | Distinct tags |
| GET | `/applications/export/csv` | Same filters as the list, returns a CSV file |
| POST | `/applications/import` | `{ rows: [{ company: { name, website? }, jobTitle, jobPostingUrl? }], dryRun? }` (1–300 rows; the browser parses the CSV). Adds each valid, new row as a Saved job; other fields are ignored. Returns `{ dryRun, results: [{ row, status: 'new'\|'duplicate'\|'invalid', message?, duplicateId?, inFile?, id? }], summary }`. `dryRun: true` saves nothing (preview). Limited to 30 per hour |

Statuses: `saved, applied, assessment_pending, assessment_completed, interview_scheduled, interviewing, offer, accepted, rejected, on_hold, withdrawn`.

## Resume sections

| Method | Path | Notes |
|---|---|---|
| GET | `/resume-profile` | The user's resume sections (`contact`, `summary`, `experience`, `education`, `projects`, `skills`, `extras`); empty lists if nothing saved yet |
| PUT | `/resume-profile` | Replaces all sections. Dates are `YYYY` or `YYYY-MM`; descriptions hold one point per line. Limits: 30 jobs, 15 education entries, 30 projects, 30 skill groups, 20 extra sections |

## Saved passwords

| Method | Path | Notes |
|---|---|---|
| GET | `/vault` | `{ configured, entries: [{ _id, label, updatedAt, lastCopiedAt }] }`. Never includes passwords |
| POST | `/vault/unlock` | `{ password }` (the account password) → `{ token, expiresInMinutes, secrets: [{ _id, secret }] }`. Wrong password: 400. 10 failures per 15 minutes |
| POST | `/vault/entries` | `{ label, secret }`. Needs `X-Vault-Token`. At most 10 |
| PUT | `/vault/entries/:id` | `{ label?, secret? }`. Needs `X-Vault-Token` |
| DELETE | `/vault/entries/:id` | Needs `X-Vault-Token` |
| POST | `/vault/entries/:id/copied` | Records the copy time. Needs `X-Vault-Token` |

## WhatsApp

| Method | Path | Notes |
|---|---|---|
| GET | `/whatsapp` | `{ configured, botNumber, connected, phone (masked), linkedAt, remindersEnabled }` |
| POST | `/whatsapp/link-code` | One-time code (10 minutes) and a `wa.me` link with the message to send. 20 per hour |
| PUT | `/whatsapp` | `{ remindersEnabled?, featureEnabled? }`. `featureEnabled: false` disconnects the number and blocks connecting until turned back on |
| DELETE | `/whatsapp` | Disconnects the number |
| GET | `/whatsapp/webhook` | Meta's webhook check (`hub.verify_token` must match `WHATSAPP_VERIFY_TOKEN`). No user auth |
| POST | `/whatsapp/webhook` | Incoming messages from Meta. Requires a valid `X-Hub-Signature-256`. No user auth |

Bot messages: `link <code>`, a job link (optionally with the company name, `company:` / `title:` labels), forwarded group posts (up to 10 links each; text, or the caption of an image / PDF), `remind me to … <time>`, `reminders`, `saved`, `help`, `cancel`, `disconnect`.

## Resumes & documents

Every version of a resume is its own document, so an application keeps pointing at the exact version it was sent with. Versions share `family` (the first version's id) and are numbered by `versionNumber`. Source files are checked by their contents, not just their extension (`.tex` must be UTF-8 text; `.docx`/`.zip` must be zip archives).

| Method | Path | Notes |
|---|---|---|
| GET | `/resumes?kind=resume\|cover_letter\|other&archived=false\|true\|all` | Each item includes `usage { applications, interviews, offers }` |
| POST | `/resumes` | `multipart/form-data`: `file` (PDF/DOC/DOCX, ≤ 10 MB), `name`, `version`, `category`, `description`, `kind`; optional editable source: `source` (DOCX/DOC/TEX/ZIP) and/or `sourceUrl` (Overleaf, Google Docs…). Both files together must fit the upload limit. |
| POST | `/resumes/:id/versions` | New version of the resume `:id` belongs to. `multipart/form-data`: `file`, optional `version` (default `v<n>`), `description` (what changed), `source`, `sourceUrl`. Name, type and category come from the latest version. |
| GET | `/resumes/:id` | `{ resume, applications[], versions[] }`: the applications that used it, and every version of it, newest first, each with `usage` |
| GET | `/resumes/:id/source` | Downloads the version's editable source file (always as an attachment) |
| PUT | `/resumes/:id/source` | `multipart/form-data`: `source` file and/or `sourceUrl` (empty clears the link). Replacing the file deletes the old one. |
| DELETE | `/resumes/:id/source` | Removes the editable source file and link |
| GET | `/resumes/:id/file[?download=1]` | Streams the file (inline, or as an attachment with `download=1`) |
| PUT | `/resumes/:id` | Metadata (`description` holds a version's notes), `sourceUrl`, `isArchived` |
| DELETE | `/resumes/:id` | If it's referenced by applications: **archived**, returns `{ archived: true, references }`. Otherwise it is deleted along with the file: `{ deleted: true }` |

## Email accounts

| Method | Path | Notes |
|---|---|---|
| GET | `/email-accounts?archived=false\|true\|all` | Includes `applicationCount` |
| POST | `/email-accounts` | `{ email, provider?, label?, notes?, isDefault? }`. Provider is guessed from the domain if omitted. 409 if it already exists. |
| PUT | `/email-accounts/:id` | Partial; `isDefault: true` moves the default; changing `email` updates the snapshots on linked applications |
| DELETE | `/email-accounts/:id` | Archived if referenced, otherwise deleted. If it was the default, a new default is picked. |

## Interviews

| Method | Path | Notes |
|---|---|---|
| GET | `/interviews?application=<id>&when=upcoming\|past&status=Scheduled,…` | Populated with `application { company.name, jobTitle, status }` |
| POST | `/interviews` | `{ application, roundName, type, date, time, … }`. Moves the application to `interview_scheduled` (or `assessment_pending` for an OA/assignment) if it was at an earlier stage. Returns `{ interview, applicationStatus }` |
| PUT | `/interviews/:id` | Partial |
| DELETE | `/interviews/:id` | |

Types: `Technical, HR, Managerial, Behavioral, Assignment, Online Assessment` · Statuses: `Scheduled, Completed, Rescheduled, Cancelled` · Results: `Pending, Passed, Failed, N/A`.

## Reminders

| Method | Path | Notes |
|---|---|---|
| GET | `/reminders?view=open\|overdue\|today\|upcoming\|week\|completed&type=…&application=<id>` | `{ items, counts: { overdue, today, upcoming } }` |
| POST | `/reminders` | `{ title, dueDate, type?, notes?, application? }` |
| PUT | `/reminders/:id` | Partial; `{ completed: true }` marks it complete |
| DELETE | `/reminders/:id` | |

Auto reminders (`origin: "auto"`) are created and updated from `nextFollowUpDate`, `deadline` (while the status is `saved`) and scheduled interviews.

## Analytics

All accept `from` / `to` (ISO dates), except `overview`.

| Path | Returns |
|---|---|
| `GET /analytics/overview` | `stats` (per-status counts), `funnel` (rates), `byStatus`, `byCompany`, `byJobType`, `bySource`, `activity` (12 weeks), `monthly` (6 months), `upcomingInterviews`, `recentApplications`, `reminders { overdue, upcoming }` |
| `GET /analytics/applications` | `totals { total, submitted, interviews, offers, rejections, interviewRate, offerRate, interviewToOfferRate, rejectionRate, avgDaysToInterview }`, `byStatus`, `byCompany`, `bySource`, `byJobType`, `byWorkMode`, `monthly`, `interviews { total, byType, outcomes }`, `funnel` |
| `GET /analytics/resumes` | `resumes[]` performance per resume version |
| `GET /analytics/sources` | `sources[]` and `emails[]` performance |
| `GET /analytics/report.pdf` | PDF report |

## Notifications

| Method | Path | Notes |
|---|---|---|
| POST | `/notifications/test` | Sends a test email (or logs it if SMTP isn't configured) |
| GET | `/cron/reminders` | Daily digest for all users, called by Vercel Cron. Requires `Authorization: Bearer <CRON_SECRET>`; otherwise 404. |

## Shared jobs

Share links carry only four fields (company name, company website, job title, job posting URL) and stop working after 30 days. The share record is kept for a year (TTL on `purgeAt`) so the sharer can see their history. Only a SHA-256 hash of each link token is stored. All endpoints require sign-in.

| Method | Path | Description |
|---|---|---|
| POST | `/applications/:id/share` | Creates a link for one of your applications. Returns `{ url, expiresAt }` (30 per hour). |
| GET | `/shares/:token` | `{ job, sharedBy, isOwner, expiresAt, response, existingApplication }`. 404 if invalid or expired. |
| POST | `/shares/:token/accept` | Adds the job to your applications with status `saved`. Returns `{ application: { _id } }`; 409 with `duplicateId` if you already track it (add `?force=true` to add it anyway); 400 for your own link. |
| POST | `/shares/:token/decline` | Records that you declined. |
| GET | `/shares/inbox` | Jobs friends sent you: `{ items: [{ _id, job, message, sharedBy, sharedAt, response, existingApplication }] }` |
| GET | `/shares/sent` | Everything you shared, newest first: `{ items: [{ _id, type: 'friend'\|'link', job, application, message, sharedAt, expiresAt, active, revoked, recipient?: { _id, name }, response?, counts?: { added, declined } }] }`. Links show counts only, not who opened them. |
| POST | `/shares/sent/:id/stop` | Stop a share: the link stops working and it leaves the friend's inbox. Jobs already added stay. |
| POST | `/shares/inbox/:id/accept` · `/decline` | Add or decline one job sent to you. Accept takes `?force=true` ("Add anyway") like the link version. |
| POST | `/shares/inbox/accept-all` | Adds every unanswered job; returns `{ added, skipped }` |

## Friends

Users can't be searched or listed. You add someone with their **friend code**, which they share themselves.

| Method | Path | Description |
|---|---|---|
| GET | `/friends` | `{ myCode, friends, incoming, outgoing }`. Pending outgoing requests show only the name. |
| GET | `/friends/summary` | `{ requests, shared }` counts for the sidebar badge |
| POST | `/friends` | `{ code }` sends a request (20/hour). Input is case and dash insensitive. If they already asked you, it accepts. |
| POST | `/friend-code/regenerate` | New code; the old one stops working |
| POST | `/friends/:id/accept` | Recipient accepts a request |
| DELETE | `/friends/:id` | Decline, cancel or unfriend |
| POST | `/friends/send-jobs` | `{ applicationIds (1–25), friendIds (1–20), message? }` sends your jobs to accepted friends (in-app plus one email each). 20/hour. |

