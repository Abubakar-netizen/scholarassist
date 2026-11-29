# ScholarAssist Final Project and Security Report

**Project:** ScholarAssist Secure Scholarship Assistance Management System | **Course:** Secure Software Development (SSD)
**Report purpose:** Consolidate implementation, WSES assessment, security verification, and known limitations for the project activity review.

## 1. Executive Summary

ScholarAssist provides scholarship discovery, eligibility evaluation, student application intake and tracking, officer review, profile management, secure document handling, a STRIDE threat model, and a Weighted Security Exposure Score (WSES) dashboard.

The local application is designed to run with the Express API and SQLite database. GitHub Pages serves the static frontend only; sign-in, application submission, document storage, and officer review are not available on the public Pages site until a separate API is deployed and configured. The WSES assessment is interactive and recalculates its scores and rankings when a reviewer changes a rating.

The current WSES overall score is **6.1 (Moderate)**. The Audit Log & Security Monitor component ranks highest at **7.9 (High)** because the browser audit feed is session-only and is not connected to durable server-side audit writes.

## 2. Implemented Project Activities

The headings below use functional names to describe the implemented work. The repository contains prior submission documents for Activities 2, 3, and 5; exact source rubrics for Activities 1, 4, 6, and 7 were not present in the workspace when this report was prepared. This report consolidates implementation evidence and does not claim to reproduce missing assignment wording.

| Activity area | Implemented outcome and evidence |
|---|---|
| Project purpose and system structure | ScholarAssist connects Pakistani students with scholarship opportunities. The site includes a landing page, navigation, student and officer flows, and a component dependency map. |
| Functional prototype and requirements | Scholarship search, profile-based eligibility, application intake, application status tracking, and officer review are connected to the project interface. |
| Parallel module development and integration | Scholarship Application Intake and Opportunity Tracker are integrated in the portal. Existing Activity 5 reports document Ahad Khan's Scholarship Application Intake and Abubakar Awan's Opportunity Tracker assignments. |
| Architecture and failure analysis | Six named components (C1–C6) are mapped, with dependencies, failure scenarios, impacts, and resilience controls in the dependency analysis view. |
| Weighted security exposure assessment | Interactive component ratings, weighted scores, risk bands, component ranking, rationales, and a clearly stated equal-weight system mean are implemented in the Security Audit & STRIDE view. |
| Secure coding and threat modeling | Server-side validation, parameterized SQLite queries, role enforcement, output escaping, upload restrictions, logout revocation, and STRIDE controls are implemented and tested. |
| Backend integration and persistence | Express routes and SQLite support account/profile access, scholarship data, application lifecycle, review status updates, private document BLOBs, and token revocation. |
| Final verification and evidence | The security suite covers authentication, authorization, validation, document access, cross-student isolation, logout revocation, and WSES scoring. The exact test result is recorded in the accompanying final verification. |

The repository does not establish which individual completed every integration or test. The prior activity reports document the module assignments listed above; both members should confirm any additional participation statements before submission.

## 3. WSES Formula and Component Assessment

### Scoring method

Each component receives integer ratings from 1 to 10 for Severity (S), Occurrence (O), and Detection (D). A higher Detection rating means a weakness is harder to detect.

**Component WSES = (S × 0.50) + (O × 0.30) + (D × 0.20)**

Scores are rounded to one decimal place. For a fractional score, the dashboard rounds to the nearest whole-number score before applying the supplied risk bands: Very Low (1–2), Low (3–4), Moderate (5–6), High (7–8), and Critical (9–10). The system WSES is the equal-weight arithmetic mean of the six component scores, rounded to one decimal place; its risk band uses the same nearest-whole-number rule. This aggregate is explicitly identified as the project's chosen method; it is not presented as a universal WSES standard.

| Rank | Component | S | O | D | WSES | Risk | Assessment rationale |
|---:|---|---:|---:|---:|---:|---|---|
| 1 | C6 Audit Log & Security Monitor | 9 | 6 | 8 | 7.9 | High | The audit feed is browser-session-only and is not a durable server event stream, limiting investigation and detection. |
| 2 | C5 Scholarship Database & Documents | 10 | 4 | 6 | 7.4 | High | SQLite contains sensitive account and document data. Parameterized queries and ownership checks mitigate access risk; database files and backups still need host-level protection. |
| 3 | C3 Authentication & RBAC | 10 | 3 | 5 | 6.9 | High | Authentication and authorization protect private workflows. Password hashing, signed expiring JWTs, logout revocation, and API role checks are in place. |
| 4 | C1 Student Portal | 8 | 4 | 4 | 6.0 | Moderate | Student profiles contain personal data. Output escaping and role-specific views reduce browser attack surface but do not remove it. |
| 5 | C4 Eligibility Engine | 6 | 3 | 4 | 4.7 | Moderate | Incorrect eligibility results can affect applicants. Criteria are validated and exercised by the API test suite. |
| 6 | C2 Scholarship Search | 4 | 3 | 4 | 3.7 | Low | Catalog data is public. Search input is bounded and output is escaped; inaccurate results could still mislead an applicant. |

**System WSES:** `(7.9 + 7.4 + 6.9 + 6.0 + 4.7 + 3.7) / 6 = 6.1 (Moderate)`.

The initial ratings are transparent academic judgments, not incident-frequency measurements. The dashboard allows the reviewer to change all ratings and immediately updates component scores, rankings, risk levels, and the system mean. Changes are held in page memory and reset on reload.

Browser verification confirmed six ranked rows and an initial system WSES of 6.1 (Moderate). Changing C6 Severity from 9 to 1 recalculated the system score to 5.4 and moved C5 to rank 1; restoring Severity to 9 returned the initial score and ranking.

## 4. Security Controls and Corrections

| Area | Security control or correction |
|---|---|
| Authentication | Password hashes are verified by the API. Signed JWTs expire after eight hours and are held in frontend memory rather than browser storage. |
| Logout | The frontend clears local session state and calls the authenticated logout endpoint. The server stores the token ID in `revoked_tokens`; subsequent use is rejected. |
| Role-based access | Student and Scholarship Review Officer endpoints enforce server-side roles. Students can only retrieve, download, or delete their own applications. |
| Application integrity | Application identity and scholarship title come from server-side account/catalog records; submitted numeric fields and status values are validated. |
| SQL injection resistance | Database values are passed through parameterized SQLite statements. |
| Document security | At most five PDF, PNG, or JPEG files of up to 5 MB each are accepted per submission. Server-side extension, file signature, and MIME checks run before private SQLite BLOB storage. Downloads are restricted to the owning student or an officer. These checks are not malware scanning. |
| Data minimization | Students see their own profile details. Officer views mask CNIC values. Private document responses use no-store caching and `nosniff`. |
| Browser rendering | User-controlled text is escaped before it is inserted into HTML. Inline event handlers are not used. |
| Auditability | Browser-session audit events are displayed with timestamp, actor, and role. A durable server-side audit event pipeline is not implemented; this is explicitly reflected in the C6 WSES rating. |

## 5. Security Test Evidence

The integration/security suite is run with `npm test` while the local server is running. It exercises the following outcomes:

| Test | Expected result | Actual control / evidence |
|---|---|---|
| Access a protected application route without a token | 401 Unauthorized | Authentication middleware rejects the request. |
| Use a malformed or invalid JWT | 401 Unauthorized | JWT verification rejects the token. |
| Student requests the officer-only application queue | 403 Forbidden | Server-side role middleware blocks the request. |
| Another authenticated student requests an application, its document, or its deletion | 403 Forbidden | Record-owner checks block all three operations. |
| Reuse a token after logout | 401 Unauthorized | Logout records its token ID in `revoked_tokens`; authentication rejects it. |
| Submit an oversized profile name | 400 Bad Request | Server-side name validation rejects the value. |
| Submit eligibility criteria outside supported bounds | 400 Bad Request | API validation rejects invalid criteria. |
| Upload a disguised extension, mismatched MIME/signature, or a file over 5 MB | 400/413 rejection | Upload filtering, signature checks, and size limits reject the request. |
| Submit and download a valid document as its owner or an officer | 201 submission; 200 download | File data persists privately in SQLite and authorized downloads succeed. |
| Calculate WSES extremes and risk-band boundaries | Scores and bands match the supplied rubric | Unit assertions verify the formula, validation, risk levels, ordering, and overall aggregation. |

The latest local integration run reported **34 passed, 0 failed**. The test runner exits on the first failed assertion.

A local browser smoke test also completed student sign-in, displayed the student portal, confirmed the logout revocation message, and verified that refreshing after logout does not restore the session.

## 6. Known Limitations and Deployment Notes

- **GitHub Pages is static hosting.** The current public site can serve browsing assets, but protected account and application features require a separately hosted API and a configured HTTPS API origin/CORS allowlist.
- **Audit persistence is incomplete.** The audit display is session-only; server-side audit-log writes, retention, integrity protection, and alerting remain future work.
- **WSES ratings are subjective.** Reviewers should revise the defaults when verified deployment evidence or the instructor's rubric warrants different ratings.
- **Ratings are not persisted.** Editing WSES values updates the current page; a reload restores the documented initial assessment.
- **Dependency risk remains.** A prior `npm audit --omit=dev` reported seven transitive advisories (two low, four high, one critical) in the SQLite/node-gyp/tar dependency chain. The breaking major-version remediation was not forced; rerun the audit and plan a compatible upgrade before production use.
- **Production hardening is still required.** Replace development seed credentials, use production environment variables and HTTPS, and protect database files and backups.
- **Group participation claims require confirmation.** Existing project reports identify module assignments, but code and test artifacts alone cannot prove each member's participation in the final testing and submission.

## 7. Local Verification Instructions

1. Install the dependencies with `npm install`.
2. Start the local application with `npm start`.
3. Open `http://localhost:3000`.
4. Run `npm test` in a second terminal while the server is running.
5. Run `npm run backup` to create a database backup.

The detailed setup, local demo accounts, API-hosting boundary, and deployment instructions are in the repository `README.md`.
