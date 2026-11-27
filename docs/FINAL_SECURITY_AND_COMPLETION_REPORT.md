# ScholarAssist Final Completion and Security Report

## 1. Completed Individual Modules

### Scholarship Application Management
- Student application submission is integrated with SQLite.
- Students can retrieve, inspect, and delete only their own applications.
- Application CGPA, income, note, document count, status, and integrity hash are validated and stored.
- Scholarship Review Officers can retrieve the review queue and update statuses.

### Scholarship Catalog and Student Profile Management
- Scholarship records are served from SQLite.
- Search, filtering, and eligibility calculations use catalog data.
- Student profile fields can be retrieved and updated through authenticated API endpoints.
- Officer-only catalog creation support is available on the backend.

## 2. Security Test Cases

| ID | Test | Expected | Actual / Control |
|---|---|---|---|
| ST-01 | Call `/api/applications/my` without a token | 401 | Authentication middleware rejects the request |
| ST-02 | Call a protected route with an invalid JWT | 401 | JWT signature/format verification rejects it |
| ST-03 | Student calls officer-only `/api/applications/all` | 403 | Role middleware rejects the student |
| ST-04 | Modify an application identifier to a nonexistent ID | 404 | Record lookup prevents unauthorized/no-result access |
| ST-05 | Submit SQL-injection-shaped login input | 401, no database impact | Parameterized query and credential verification |
| ST-06 | Submit an oversized profile name | 400 | Length validation rejects the input |
| ST-07 | Submit empty or invalid CGPA/income | 400 | Numeric bounds and required-field validation reject input |
| ST-08 | Submit an unsupported file extension | Rejected by UI | Extension allowlist blocks unsupported and dangerous types |
| ST-09 | Submit a file larger than 5 MB | Rejected by UI | Size validation rejects oversized files |
| ST-10 | Student requests another student's application ID | 403 | Ownership check compares the JWT subject with the record owner |

Run automated checks while the server is running:

```powershell
npm start
npm test
```

Create a database backup with:

```powershell
npm run backup
```

## 3. Identified Weaknesses and Corrections

| Component | Weakness | Discovery | Impact | Correction |
|---|---|---|---|---|
| Application modal | Submission changed only browser state | Code review | Records were lost and not secured | Connected submission to authenticated `/api/applications` |
| Officer review controls | Status update was browser-only | Code review | Changes were not durable or authorized | Added officer-only PATCH API |
| Logout | Browser-only session removal | Session review | Stateless token remained in a copied client session | Session is cleared in browser; token expiration remains enforced |
| Profile input | Oversized/unexpected fields could reach data operations | Input testing | Validation/database integrity risk | Added length, format, and numeric bounds |
| Application lookup | Missing ownership enforcement review | ID tampering review | Possible IDOR exposure | Added role and record-owner checks |
| SQL operations | Dynamic query risk in incomplete routes | Security code review | Injection risk | Used parameterized SQLite statements throughout |
| File uploads | Unverified browser-only metadata | Upload review | Unsupported/executable file risk | Added extension and 5 MB controls |
| Audit actions | Audit data was mostly transient | Architecture review | Weak accountability | Added server SQLite audit table schema and timestamped event capability |

## 4. Run and Submission Data

- Start: `npm start`
- URL: `http://localhost:3000`
- Database: `data/scholarassist.db`
- Backup command: `npm run backup`
- Automated security checks: `npm test`

The seeded student and officer accounts are documented in `README.md`. Production deployments must replace seed credentials and configure `JWT_SECRET`, `CORS_ORIGIN`, and database paths through environment variables.
