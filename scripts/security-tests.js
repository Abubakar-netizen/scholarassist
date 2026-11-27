const assert = require('assert');

const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

async function request(path, options = {}) {
  const response = await fetch(baseUrl + path, options);
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { status: response.status, body };
}

async function main() {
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

  console.log(JSON.stringify({
    passed: 9,
    failed: 0,
    cases: [
      'Protected route without token',
      'Protected route with invalid JWT',
      'Student blocked from officer route',
      'Unknown application returns 404',
      'SQL-injection-shaped login input is rejected',
      'Oversized profile name is rejected',
      'Student login succeeds',
      'Officer login succeeds',
      'Health endpoint responds'
    ]
  }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
