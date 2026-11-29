# ScholarAssist — Secure Scholarship Assistance Management System

**Secure Software Development (SSD) Course Project — Initial Prototype Submission**

ScholarAssist is a security-oriented web application designed to connect Pakistani university students with merit and need-based scholarship opportunities while enforcing fundamental Secure Software Development (SSD) principles throughout the semester lifecycle.

**Final project report:** [PDF](docs/ScholarAssist_Final_Project_Report.pdf) | [Editable report](docs/FINAL_SECURITY_AND_COMPLETION_REPORT.md)

---

## 🌟 Key Features & Prototype Deliverables

### 1. Connected Multi-Page Navigation Structure
- **Page 1 — Home / Landing Page (`#home-view`)**: Project purpose, verified system facts, functional feature names, and security architecture.
- **Page 2 — Portal Entry & Authentication (`#login-view`)**: Server-side authentication issues a JWT and then routes the user to the role-specific dashboard. A registration form is also provided for new student accounts.
- **Page 3 — Role-Based Portal (`#portal-view`)**: Students search scholarships, calculate eligibility, submit applications, and track their own applications. Scholarship Review Officers see a separate review queue and can update application statuses.
- **Page 4 — Security Audit & STRIDE Matrix (`#audit-view`)**: Audit events and STRIDE safeguards remain visible in the interface.

### 2. Interactive JavaScript Functions
- **Dynamic Rule-Based Eligibility Engine**: Evaluates CGPA ($\ge 2.75$), Monthly Household Income limits, Domicile Province, and Discipline in real-time with instant `ELIGIBLE` / `NOT ELIGIBLE` status badges.
- **Application Documents**: Accepts up to 5 PDF, PNG, or JPEG files (5 MB each), verifies their file signatures on the server, and stores them privately with the application for authorized student/officer downloads.
- **Show/Hide Password & Entropy Meter**: Toggles visibility and measures password complexity against policy rules.
- **Credential-Based Role Login**: Valid backend credentials trigger an authentication request, receive a JWT, and unlock the correct *Student / Applicant* or *Scholarship Review Officer* dashboard.
- **Restricted Review Action**: Only the Scholarship Review Officer can change an application's status; unauthorized calls display an Access Denied message and are rejected by the backend.
- **CNIC Data Minimization**: A student sees their own CNIC in their dashboard. The officer queue displays a masked CNIC.
- **Session Logout**: The JWT is held in memory, and logout clears the local session and revokes the token through the API. A page refresh requires signing in again.
- **Session Audit Events**: The browser audit feed records sign-ins, navigation, eligibility checks, file uploads, and access-denied attempts for the current page session. It is not a durable server audit trail.
- **WSES Dashboard**: Rates and ranks six architecture components using the stated severity, occurrence, and detection weights, with an overall score and risk band.

### 3. Activity 3: Parallel Module Development & Integration
- **Module 1 — Scholarship Application Intake**: Students can submit scholarship requests with required fields, validation, and immediate feedback on the page.
- **Module 2 — Opportunity Tracker**: Students can search and filter available scholarship programs by keyword and award type using local sample data.
- **Integrated Portal Design**: Both modules are accessible within the same ScholarAssist dashboard and use consistent styling and navigation patterns.

### 4. Weighted Security Exposure Score (WSES) and Secure Coding
- **Scoring formula**: `(Severity × 0.50) + (Occurrence × 0.30) + (Detection × 0.20)`, with each rating on a 1–10 scale.
- **Risk bands**: 1–2 Very Low, 3–4 Low, 5–6 Moderate, 7–8 High, and 9–10 Critical. Fractional scores are rounded to the nearest whole number for band assignment.
- **Component ranking**: Student Portal, Scholarship Search, Authentication & RBAC, Eligibility Engine, Scholarship Database & Documents, and Audit Log & Security Monitor. The dashboard recalculates component rankings and the equal-weight mean system score whenever a rating changes.
- **Initial ratings**: The displayed ratings are documented academic assessments, not measured incident probabilities. The interface lets reviewers adjust ratings and explicitly describes the equal-weight system aggregation.
- **Input Validation**: Application intake and opportunity search enforce field bounds, trim text, and show validation feedback.
- **XSS Prevention**: User-entered application details are escaped before rendering; tracker searches are filtered but never echoed into the page.
- **File Selection**: Application documents are screened against an extension allowlist and a 5 MB size limit. These client-side checks are not malware scanning.
- **Sensitive State**: Passwords are not written to browser storage. Logout clears temporary module submissions, form fields, filters, and uploaded-document metadata.
- **Password Feedback**: The login form displays live feedback using the project's existing `SecurityModule.evaluatePasswordSecurity` function. The instructor's separate `password_strength_helper.js` was not among the supplied files.

---

## 🔒 Security Design Principles Implemented (SSD Focus)

| Security Topic | Prototype Implementation |
| :--- | :--- |
| **Authentication & Password Security** | Backend authentication verifies credentials, stores hashes, issues JWTs, and rejects missing or invalid tokens. |
| **Least Privilege Access Control** | Separate Student and Scholarship Review Officer dashboards; status updates require the Officer role. |
| **Data Minimization & Confidentiality** | CNIC is displayed in full only in the student's own dashboard and masked in the officer queue. |
| **Document Upload Security** | Client and server extension checks, server-side file-signature validation, private SQLite BLOB storage, and role-checked downloads. These checks are not malware scanning. |
| **Accountability & Non-Repudiation** | Session-only browser audit entries include timestamps, actor, and role. A durable server-side audit trail is not yet connected. |
| **STRIDE Threat Modeling** | Built-in mitigation matrix covering Spoofing, Tampering, Repudiation, Info Disclosure, DoS, and Elevation of Privilege. |

---

## 🚀 How to Run Locally

### Backend-enabled version (Activity 7)
1. Open your terminal in the project directory.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the application server:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000` in your web browser.
   The local Node server automatically connects the frontend to its API.

Run the integration and security checks while the server is running:
   ```bash
   npm test
   ```

### Frontend-only static preview
1. Open your terminal in the project directory.
2. Start any standard web server:
   ```bash
   # Option A: Python HTTP Server
   python -m http.server 8000

   # Option B: Node serve package
   npx serve .
   ```
3. Open `http://localhost:8000` in your web browser.

### Activity 7 backend features
- Express API with SQLite persistence for scholarships and applications.
- Application documents are stored as private SQLite BLOBs; only the owning student and scholarship officers can download them.
- Up to 5 documents per application, 5 MB per file. The server verifies PDF/PNG/JPEG signatures; this is not malware scanning.
- Database backups include application attachments because they are stored in the SQLite database.
- Secure backend login, in-memory JWT use, and server-side token revocation on logout.
- Role-based access control for student and officer flows.
- Independent module design for each member: scholarship application management and scholarship catalog / eligibility.

### Activity 6 security design and verification
- STRIDE threat model and secure coding controls are summarized above.
- The automated security suite checks authentication, role boundaries, validation, document access, and cross-student application isolation.
- The session-only audit feed is a known limitation; see the WSES rationale for its current exposure rating.

## Backend Authentication and Role Tests

Use the seeded backend accounts on the Portal Entry page:

| Role | Email | Password | Dashboard functions |
| :--- | :--- | :--- | :--- |
| Student / Applicant | `student@university.edu.pk` | `Student#2026` | Search scholarships, evaluate eligibility, submit applications, and track personal application status. |
| Scholarship Review Officer | `officer@scholarassist.edu.pk` | `Officer#2026` | Review the submitted queue, inspect document counts, and mark applications Under Review, Approved, or Rejected. |

The backend validates these credentials and issues a JWT on success. Protected routes then check the user role before allowing privileged actions.

1. Sign in with the student account and confirm the student dashboard, full own-CNIC display, and personal application tracker.
2. Log out, sign in with the officer account, and confirm the separate review queue with a masked CNIC and status-update controls.
3. While signed in as the student, attempt to call a protected officer-only route or update an application from the browser console; the backend must reject the request with **403 Forbidden**.
4. As the officer, update a sample application and sign in again as the student to confirm the new status is reflected in the tracker.
5. Log out and confirm both protected dashboards are hidden and the portal redirects to sign-in.

**Backend note:** Authentication and authorization are now enforced server-side with JWT verification and role checks. This removes the need for browser-only demo account logic.

---

## 🌐 Public Deployment & Hosting Instructions

### GitHub Pages

The `Deploy ScholarAssist to GitHub Pages` workflow publishes the repository on every push to `main`. For this repository, the site URL is:

`https://Abubakar-netizen.github.io/scholarassist/`

GitHub Pages serves static files only. Scholarship browsing uses the bundled catalog, but sign-in, registration, application storage, and officer review require the Node API to be deployed separately. Set `window.SCHOLARASSIST_API_BASE` in `js/config.js` to the HTTPS API origin (for example, `https://your-service.example.com`) and configure that server's CORS allowlist for the Pages origin before relying on those features. For local development, the frontend automatically uses the API when served from `http://localhost:3000` or `http://127.0.0.1:3000`.

### Option 2: Vercel (1-Click Hosting)
1. Install Vercel CLI or import repository at [vercel.com](https://vercel.com).
2. Run `npx vercel` in the project root.
3. Your public live URL will be generated instantly (e.g. `https://scholarassist.vercel.app`).

### Option 3: Netlify
1. Drag and drop the project folder directly into [app.netlify.com/drop](https://app.netlify.com/drop) or connect via GitHub repository.
2. Receive your instant public live link.
