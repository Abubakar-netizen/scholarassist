const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const wsesModule = require('../js/wses');
const { signToken } = require('../src/auth');

const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const securityContext = vm.createContext({ window: {}, INITIAL_AUDIT_LOGS: [] });
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '..', 'js', 'security.js'), 'utf8'),
  securityContext
);
const securityModule = vm.runInContext('SecurityModule', securityContext);

async function request(path, options = {}) {
  const response = await fetch(baseUrl + path, options);
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { status: response.status, body, headers: response.headers };
}

async function main() {
  assert.strictEqual(wsesModule.calculateComponentScore({ severity: 10, occurrence: 10, detection: 10 }), 10);
  assert.strictEqual(wsesModule.calculateComponentScore({ severity: 1, occurrence: 1, detection: 1 }), 1);
  assert.strictEqual(wsesModule.calculateComponentScore({ severity: 10, occurrence: 1, detection: 1 }), 5.5);
  assert.strictEqual(wsesModule.calculateComponentScore({ severity: 1, occurrence: 10, detection: 1 }), 3.7);
  assert.strictEqual(wsesModule.calculateComponentScore({ severity: 1, occurrence: 1, detection: 10 }), 2.8);
  assert.strictEqual(wsesModule.getRiskLevel(2), 'Very Low');
  assert.strictEqual(wsesModule.getRiskLevel(2.4), 'Very Low');
  assert.strictEqual(wsesModule.getRiskLevel(2.5), 'Low');
  assert.strictEqual(wsesModule.getRiskLevel(4), 'Low');
  assert.strictEqual(wsesModule.getRiskLevel(4.4), 'Low');
  assert.strictEqual(wsesModule.getRiskLevel(4.5), 'Moderate');
  assert.strictEqual(wsesModule.getRiskLevel(6), 'Moderate');
  assert.strictEqual(wsesModule.getRiskLevel(6.4), 'Moderate');
  assert.strictEqual(wsesModule.getRiskLevel(6.5), 'High');
  assert.strictEqual(wsesModule.getRiskLevel(8), 'High');
  assert.strictEqual(wsesModule.getRiskLevel(8.4), 'High');
  assert.strictEqual(wsesModule.getRiskLevel(8.5), 'Critical');
  assert.strictEqual(wsesModule.getRiskLevel(10), 'Critical');
  assert.throws(() => wsesModule.calculateComponentScore({ severity: 11, occurrence: 1, detection: 1 }), RangeError);
  const componentRanking = wsesModule.rankComponents(wsesModule.COMPONENTS);
  assert.strictEqual(componentRanking[0].id, 'C6');
  assert.deepStrictEqual(componentRanking.map(component => component.rank), [1, 2, 3, 4, 5, 6]);
  assert.strictEqual(wsesModule.calculateOverallScore(componentRanking), 6.1);
  assert.strictEqual(wsesModule.getRiskLevel(wsesModule.calculateOverallScore(componentRanking)), 'Moderate');

  const health = await request('/api/health');
  assert.strictEqual(health.status, 200);

  const noToken = await request('/api/applications/my');
  assert.strictEqual(noToken.status, 401);

  const badToken = await request('/api/applications/my', {
    headers: { Authorization: 'Bearer invalid.modified.token' }
  });
  assert.strictEqual(badToken.status, 401);

  const studentLogin = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@university.edu.pk', password: 'Student#2026' })
  });
  assert.strictEqual(studentLogin.status, 200);

  const officerLogin = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'officer@scholarassist.edu.pk', password: 'Officer#2026' })
  });
  assert.strictEqual(officerLogin.status, 200);

  const studentToken = studentLogin.body.token;
  const officerToken = officerLogin.body.token;

  const crossRole = await request('/api/applications/all', {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert.strictEqual(crossRole.status, 403);

  const invalidAppId = await request('/api/applications/APP-DOES-NOT-EXIST/status', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${officerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Approved' })
  });
  assert.strictEqual(invalidAppId.status, 404);

  const injection = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: "' OR 1=1 --", password: 'x' })
  });
  assert.strictEqual(injection.status, 401);

  const oversizedName = await request('/api/auth/profile', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${studentToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'A'.repeat(1000) })
  });
  assert.strictEqual(oversizedName.status, 400);

  const catalog = await request('/api/scholarships');
  assert.strictEqual(catalog.status, 200);
  assert.ok(Array.isArray(catalog.body) && catalog.body.length > 0);

  const stylesheet = await request('/css/styles.css');
  assert.strictEqual(stylesheet.status, 200);

  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const appJavaScript = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  assert.strictEqual(/\bon[a-z]+\s*=/i.test(indexHtml + appJavaScript), false);
  assert.strictEqual(/\b(?:sessionStorage|localStorage)\b/.test(appJavaScript), false);
  assert.ok(indexHtml.includes('js/wses.js'));

  const databaseFile = await request('/data/scholarassist.db');
  assert.strictEqual(databaseFile.status, 404);

  const packageManifest = await request('/package.json');
  assert.strictEqual(packageManifest.status, 404);

  const missingEligibility = await request('/api/scholarships/eligibility');
  assert.strictEqual(missingEligibility.status, 400);

  const invalidEligibility = await request('/api/scholarships/eligibility?cgpa=4.1&income=55000');
  assert.strictEqual(invalidEligibility.status, 400);

  const disciplineEligibility = await request('/api/scholarships/eligibility?cgpa=3.45&income=55000&province=Punjab&discipline=Medicine');
  assert.strictEqual(disciplineEligibility.status, 200);
  assert.ok(disciplineEligibility.body.eligible.some(item => item.id === 'SCH-003'));
  assert.ok(!disciplineEligibility.body.eligible.some(item => item.id === 'SCH-001'));

  assert.strictEqual(securityModule.validateFileUpload({ name: 'transcript.PDF', size: 1024 }).valid, true);
  assert.strictEqual(securityModule.validateFileUpload({ name: 'script.php.jpg', size: 1024 }).valid, false);
  assert.strictEqual(securityModule.sanitizeHTML(0), '0');

  const blockedUpload = new FormData();
  blockedUpload.append('scholarshipId', 'SCH-001');
  blockedUpload.append('cgpa', '3.45');
  blockedUpload.append('income', '55000');
  blockedUpload.append('documents', new Blob(['%PDF-1.7\n'], { type: 'application/pdf' }), 'script.php.pdf');
  const blockedUploadResponse = await request('/api/applications', {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: blockedUpload
  });
  assert.strictEqual(blockedUploadResponse.status, 400);

  const mismatchedUpload = new FormData();
  mismatchedUpload.append('scholarshipId', 'SCH-001');
  mismatchedUpload.append('cgpa', '3.45');
  mismatchedUpload.append('income', '55000');
  mismatchedUpload.append('documents', new Blob(['%PDF-1.7\n'], { type: 'image/png' }), 'transcript.png');
  const mismatchedUploadResponse = await request('/api/applications', {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: mismatchedUpload
  });
  assert.strictEqual(mismatchedUploadResponse.status, 400);

  const oversizedUpload = new FormData();
  oversizedUpload.append('scholarshipId', 'SCH-001');
  oversizedUpload.append('cgpa', '3.45');
  oversizedUpload.append('income', '55000');
  oversizedUpload.append(
    'documents',
    new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'application/pdf' }),
    'oversized.pdf'
  );
  const oversizedUploadResponse = await request('/api/applications', {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: oversizedUpload
  });
  assert.strictEqual(oversizedUploadResponse.status, 413);

  let createdApplicationId;
  let createdDocumentId;
  try {
    const applicationForm = new FormData();
    applicationForm.append('applicantName', 'Client-supplied identity');
    applicationForm.append('scholarshipTitle', 'Client-supplied title');
    applicationForm.append('scholarshipId', 'SCH-001');
    applicationForm.append('cgpa', '3.45');
    applicationForm.append('income', '55000');
    applicationForm.append('note', 'Automated integration test');
    applicationForm.append('documentsVerified', '0');
    applicationForm.append('documents', new Blob(['%PDF-1.7\nScholarAssist test document'], { type: 'application/pdf' }), 'transcript.pdf');
    const application = await request('/api/applications', {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: applicationForm
    });
    assert.strictEqual(application.status, 201);
    createdApplicationId = application.body.id;
    createdDocumentId = application.body.documents[0].id;
    assert.strictEqual(application.body.applicantName, 'Abubakar Awan');
    assert.strictEqual(application.body.status, 'Under Review');
    assert.strictEqual(application.body.documentsVerified, 1);
    assert.strictEqual(application.body.documents.length, 1);
    assert.strictEqual(application.body.scholarshipTitle, 'HEC Needs-Based Scholarship 2026');

    const documentPath = `/api/applications/${createdApplicationId}/documents/${createdDocumentId}`;
    const otherStudentToken = signToken({
      id: -1,
      email: 'another-student@university.edu.pk',
      name: 'Another Student',
      role: 'STUDENT'
    });
    const otherStudentApplication = await request(`/api/applications/${createdApplicationId}`, {
      headers: { Authorization: `Bearer ${otherStudentToken}` }
    });
    assert.strictEqual(otherStudentApplication.status, 403);

    const otherStudentDocument = await request(documentPath, {
      headers: { Authorization: `Bearer ${otherStudentToken}` }
    });
    assert.strictEqual(otherStudentDocument.status, 403);

    const otherStudentDelete = await request(`/api/applications/${createdApplicationId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${otherStudentToken}` }
    });
    assert.strictEqual(otherStudentDelete.status, 403);

    const unauthenticatedDocument = await request(documentPath);
    assert.strictEqual(unauthenticatedDocument.status, 401);

    const downloadedDocument = await request(documentPath, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.strictEqual(downloadedDocument.status, 200);
    assert.strictEqual(downloadedDocument.headers.get('content-type'), 'application/pdf');
    assert.ok(downloadedDocument.body.includes('%PDF-1.7'));

    const officerDocument = await request(documentPath, {
      headers: { Authorization: `Bearer ${officerToken}` }
    });
    assert.strictEqual(officerDocument.status, 200);

    const updatedApplication = await request(`/api/applications/${createdApplicationId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${officerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Approved' })
    });
    assert.strictEqual(updatedApplication.status, 200);
    assert.strictEqual(updatedApplication.body.status, 'Approved');

    const studentApplications = await request('/api/applications/my', {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.strictEqual(studentApplications.status, 200);
    assert.ok(studentApplications.body.some(item => item.id === createdApplicationId));

    const deletedApplication = await request(`/api/applications/${createdApplicationId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.strictEqual(deletedApplication.status, 200);
    createdApplicationId = null;
    const deletedDocument = await request(documentPath, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.strictEqual(deletedDocument.status, 404);
  } finally {
    if (createdApplicationId) {
      const cleanup = await request(`/api/applications/${createdApplicationId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.strictEqual(cleanup.status, 200);
    }
  }

  const logout = await request('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert.strictEqual(logout.status, 200);

  const revokedTokenRequest = await request('/api/applications/my', {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert.strictEqual(revokedTokenRequest.status, 401);

  const cases = [
    'WSES formula, risk bands, validation, ranking, and overall aggregation',
    'Protected route without token',
    'Protected route with invalid JWT',
    'Student blocked from officer route',
    'Unknown application returns 404',
    'SQL-injection-shaped login input is rejected',
    'Oversized profile name is rejected',
    'Student login succeeds',
    'Officer login succeeds',
    'Health endpoint responds',
    'Scholarship catalog loads',
    'Frontend assets are served',
    'Frontend uses no inline event handlers',
    'JWT is kept in memory rather than browser storage',
    'WSES dashboard loads the scoring module',
    'Database file is not publicly served',
    'Package manifest is not publicly served',
    'Eligibility requires CGPA and income',
    'Eligibility rejects out-of-range CGPA',
    'Eligibility applies the selected field of study',
    'Allowed documents pass the upload checks',
    'Blocked compound file extensions are rejected',
    'Zero values survive HTML escaping',
    'Server rejects disguised and mismatched document uploads',
    'Uploads larger than 5 MB are rejected',
    "Students cannot read, download, or delete another student's application",
    'Attachments persist and can be downloaded by applicants and officers',
    'Deleting an application removes attachment access',
    'Applicant name comes from the authenticated account',
    'Application title comes from the scholarship record',
    'New applications enter officer review',
    'Officer can update application status',
    'Student can track and delete their own application',
    'Logout revokes the JWT on the server'
  ];

  console.log(JSON.stringify({
    passed: cases.length,
    failed: 0,
    cases
  }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
