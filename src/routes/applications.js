const express = require('express');
const crypto = require('crypto');
const { authenticate, requireRole } = require('../auth');

const VALID_STATUSES = ['Under Review', 'Approved', 'Rejected', 'Pending', 'Eligible'];

function buildApplicationRecord(row) {
  return {
    id: row.id,
    applicantName: row.applicant_name,
    applicantEmail: row.applicant_email,
    scholarshipId: row.scholarship_id,
    scholarshipTitle: row.scholarship_title,
    cgpa: Number(row.cgpa),
    income: Number(row.income),
    note: row.note,
    status: row.status,
    documentsVerified: Number(row.documents_verified || 0),
    appliedDate: row.created_at,
    hash: row.hash || crypto.createHash('sha256').update(`${row.id}:${row.applicant_email}`).digest('hex')
  };
}

module.exports = function createApplicationsRouter(db) {
  const router = express.Router();

  router.use(authenticate);

  router.post('/', requireRole('STUDENT'), async (req, res) => {
    try {
      const applicantName = String(req.body.applicantName || req.body.applicant || '').trim();
      const scholarshipTitle = String(req.body.scholarshipTitle || req.body.scholarship || '').trim();
      const scholarshipId = String(req.body.scholarshipId || '').trim();
      const cgpa = Number(req.body.cgpa);
      const income = Number(req.body.income);
      const note = String(req.body.note || '').trim();
      const documentsVerified = Number(req.body.documentsVerified || 0);

      if (!applicantName || applicantName.length < 2 || applicantName.length > 80) {
        return res.status(400).json({ message: 'Applicant name must be 2 to 80 characters long.' });
      }
      if (!scholarshipTitle || !scholarshipId) {
        return res.status(400).json({ message: 'A valid scholarship selection is required.' });
      }
      if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 4) {
        return res.status(400).json({ message: 'CGPA must be a valid number between 0 and 4.' });
      }
      if (!Number.isFinite(income) || income < 0 || income > 5000000) {
        return res.status(400).json({ message: 'Income must be between 0 and 5,000,000 PKR.' });
      }
      if (note.length > 500) {
        return res.status(400).json({ message: 'Application notes may not exceed 500 characters.' });
      }

      const applicationId = `APP-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
      const status = cgpa >= 3.0 && income <= 70000 ? 'Eligible' : 'Under Review';
      const hash = crypto.createHash('sha256').update(`${applicationId}:${req.user.email}`).digest('hex');

      await db.run(
        `INSERT INTO applications (id, applicant_name, applicant_email, scholarship_id, scholarship_title, cgpa, income, note, status, documents_verified, hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          applicationId,
          applicantName,
          req.user.email,
          scholarshipId,
          scholarshipTitle,
          cgpa,
          income,
          note || 'No additional note provided.',
          status,
          documentsVerified,
          hash
        ]
      );

      const row = await db.get('SELECT * FROM applications WHERE id = ?', [applicationId]);
      res.status(201).json(buildApplicationRecord(row));
    } catch (error) {
      console.error('Application submission error:', error);
      res.status(500).json({ message: 'Unable to submit the scholarship application.' });
    }
  });

  router.get('/my', requireRole('STUDENT'), async (req, res) => {
    try {
      const rows = await db.all('SELECT * FROM applications WHERE applicant_email = ? ORDER BY created_at DESC', [req.user.email]);
      res.json(rows.map(buildApplicationRecord));
    } catch (error) {
      console.error('Student application retrieval error:', error);
      res.status(500).json({ message: 'Unable to load your applications.' });
    }
  });

  router.get('/all', requireRole('OFFICER'), async (req, res) => {
    try {
      const rows = await db.all('SELECT * FROM applications ORDER BY created_at DESC');
      res.json(rows.map(buildApplicationRecord));
    } catch (error) {
      console.error('Officer application retrieval error:', error);
      res.status(500).json({ message: 'Unable to load review queue.' });
    }
  });

  router.patch('/:id/status', requireRole('OFFICER'), async (req, res) => {
    try {
      const applicationId = String(req.params.id || '').trim();
      const status = String(req.body.status || '').trim();

      if (!applicationId) {
        return res.status(400).json({ message: 'Application ID is required.' });
      }
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Status must be one of: Under Review, Approved, Rejected, Pending, Eligible.' });
      }

      const existing = await db.get('SELECT * FROM applications WHERE id = ?', [applicationId]);
      if (!existing) {
        return res.status(404).json({ message: 'Application not found.' });
      }

      await db.run('UPDATE applications SET status = ? WHERE id = ?', [status, applicationId]);
      const row = await db.get('SELECT * FROM applications WHERE id = ?', [applicationId]);
      res.json(buildApplicationRecord(row));
    } catch (error) {
      console.error('Application status update error:', error);
      res.status(500).json({ message: 'Unable to update the application status.' });
    }
  });

  return router;
};
