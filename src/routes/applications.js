const express = require('express');
const crypto = require('crypto');
const { authenticate, requireRole } = require('../auth');

const VALID_STATUSES = ['Under Review', 'Approved', 'Rejected', 'Pending', 'Eligible'];

function buildApplicationRecord(row) {
  return {
    id: row.id,
    applicantName: row.applicant_name,
    applicantEmail: row.applicant_email,
    applicantCnic: row.applicant_cnic || null,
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
      const applicantName = String(req.body.applicantName || '').trim();
      const scholarshipTitle = String(req.body.scholarshipTitle || '').trim();
      const scholarshipId = String(req.body.scholarshipId || '').trim();
      const cgpa = Number(req.body.cgpa);
      const income = Number(req.body.income);
      const note = String(req.body.note || '').trim();
      const documentsVerified = Number(req.body.documentsVerified || 0);

      if (applicantName.length < 2 || applicantName.length > 80) {
        return res.status(400).json({ message: 'Applicant name must be 2 to 80 characters long.' });
      }
      if (!scholarshipTitle || !scholarshipId) {
        return res.status(400).json({ message: 'A valid scholarship selection is required.' });
      }
      const scholarship = await db.get('SELECT id FROM scholarships WHERE id = ?', [scholarshipId]);
      if (!scholarship) return res.status(400).json({ message: 'The selected scholarship is not available.' });
      if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 4) {
        return res.status(400).json({ message: 'CGPA must be a valid number between 0 and 4.' });
      }
      if (!Number.isFinite(income) || income < 0 || income > 5000000) {
        return res.status(400).json({ message: 'Income must be between 0 and 5,000,000 PKR.' });
      }
      if (note.length > 500) return res.status(400).json({ message: 'Application notes may not exceed 500 characters.' });
      if (!Number.isInteger(documentsVerified) || documentsVerified < 0 || documentsVerified > 20) {
        return res.status(400).json({ message: 'Invalid document count.' });
      }

      const applicationId = `APP-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
      const status = cgpa >= 3.0 && income <= 70000 ? 'Eligible' : 'Under Review';
      const hash = crypto.createHash('sha256').update(`${applicationId}:${req.user.email}`).digest('hex');

      await db.run(
        `INSERT INTO applications (id, applicant_name, applicant_email, scholarship_id, scholarship_title, cgpa, income, note, status, documents_verified, hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [applicationId, applicantName, req.user.email, scholarshipId, scholarshipTitle, cgpa, income, note || null, status, documentsVerified, hash]
      );
      const row = await db.get(
        `SELECT applications.*, users.cnic AS applicant_cnic FROM applications
         LEFT JOIN users ON LOWER(users.email) = LOWER(applications.applicant_email)
         WHERE applications.id = ?`,
        [applicationId]
      );
      res.status(201).json(buildApplicationRecord(row));
    } catch (error) {
      console.error('Application submission error:', error);
      res.status(500).json({ message: 'Unable to submit the scholarship application.' });
    }
  });

  router.get('/my', requireRole('STUDENT'), async (req, res) => {
    try {
      const rows = await db.all(
        `SELECT applications.*, users.cnic AS applicant_cnic FROM applications
         LEFT JOIN users ON LOWER(users.email) = LOWER(applications.applicant_email)
         WHERE LOWER(applications.applicant_email) = LOWER(?) ORDER BY applications.created_at DESC`,
        [req.user.email]
      );
      res.json(rows.map(buildApplicationRecord));
    } catch (error) {
      res.status(500).json({ message: 'Unable to load your applications.' });
    }
  });

  router.get('/all', requireRole('OFFICER'), async (req, res) => {
    try {
      const rows = await db.all(
        `SELECT applications.*, users.cnic AS applicant_cnic FROM applications
         LEFT JOIN users ON LOWER(users.email) = LOWER(applications.applicant_email)
         ORDER BY applications.created_at DESC`
      );
      res.json(rows.map(buildApplicationRecord));
    } catch (error) {
      res.status(500).json({ message: 'Unable to load review queue.' });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      const row = await db.get(
        `SELECT applications.*, users.cnic AS applicant_cnic FROM applications
         LEFT JOIN users ON LOWER(users.email) = LOWER(applications.applicant_email)
         WHERE applications.id = ?`,
        [String(req.params.id)]
      );
      if (!row) return res.status(404).json({ message: 'Application not found.' });
      if (req.user.role !== 'OFFICER' && row.applicant_email.toLowerCase() !== req.user.email.toLowerCase()) {
        return res.status(403).json({ message: 'Access denied. You may only access your own applications.' });
      }
      res.json(buildApplicationRecord(row));
    } catch (error) {
      res.status(500).json({ message: 'Unable to load the application.' });
    }
  });

  router.patch('/:id/status', requireRole('OFFICER'), async (req, res) => {
    try {
      const applicationId = String(req.params.id || '').trim();
      const status = String(req.body.status || '').trim();
      if (!applicationId) return res.status(400).json({ message: 'Application ID is required.' });
      if (!VALID_STATUSES.includes(status)) return res.status(400).json({ message: 'Invalid application status.' });
      const existing = await db.get('SELECT id FROM applications WHERE id = ?', [applicationId]);
      if (!existing) return res.status(404).json({ message: 'Application not found.' });
      await db.run('UPDATE applications SET status = ? WHERE id = ?', [status, applicationId]);
      const row = await db.get(
        `SELECT applications.*, users.cnic AS applicant_cnic FROM applications
         LEFT JOIN users ON LOWER(users.email) = LOWER(applications.applicant_email)
         WHERE applications.id = ?`,
        [applicationId]
      );
      res.json(buildApplicationRecord(row));
    } catch (error) {
      res.status(500).json({ message: 'Unable to update the application status.' });
    }
  });

  router.delete('/:id', requireRole('STUDENT'), async (req, res) => {
    try {
      const existing = await db.get('SELECT applicant_email FROM applications WHERE id = ?', [String(req.params.id)]);
      if (!existing) return res.status(404).json({ message: 'Application not found.' });
      if (existing.applicant_email.toLowerCase() !== req.user.email.toLowerCase()) {
        return res.status(403).json({ message: 'Access denied. You may only delete your own applications.' });
      }
      await db.run('DELETE FROM applications WHERE id = ?', [String(req.params.id)]);
      res.json({ message: 'Application deleted successfully.' });
    } catch (error) {
      res.status(500).json({ message: 'Unable to delete the application.' });
    }
  });

  return router;
};
