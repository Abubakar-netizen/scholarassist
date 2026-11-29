const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const path = require('path');
const { createAuthenticateMiddleware, requireRole } = require('../auth');

const VALID_STATUSES = ['Under Review', 'Approved', 'Rejected', 'Pending', 'Eligible'];
const MAX_DOCUMENTS = 5;
const MAX_DOCUMENT_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_DOCUMENT_TYPES = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
};
const BLOCKED_DOCUMENT_EXTENSIONS = ['.exe', '.sh', '.bat', '.php', '.js', '.vbs', '.py', '.html', '.cmd'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_BYTES,
    files: MAX_DOCUMENTS,
    fields: 10,
    fieldSize: 5000
  },
  fileFilter(req, file, callback) {
    const extensions = file.originalname.toLowerCase().match(/\.[a-z0-9]+(?=\.|$)/g) || [];
    const extension = path.extname(file.originalname).toLowerCase();
    if (extensions.some(candidate => BLOCKED_DOCUMENT_EXTENSIONS.includes(candidate)) ||
        !Object.prototype.hasOwnProperty.call(ALLOWED_DOCUMENT_TYPES, extension)) {
      return callback(new Error('Only PDF, PNG, and JPEG documents are accepted.'));
    }
    callback(null, true);
  }
});

function getDetectedMimeType(buffer) {
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  return null;
}

function normalizeDocumentName(name) {
  const normalizedPath = String(name || '').replace(/[\\/]/g, path.sep);
  const safeName = path.basename(normalizedPath).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 180);
  return safeName || 'document';
}

function receiveDocuments(req, res, next) {
  upload.array('documents', MAX_DOCUMENTS)(req, res, error => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      return res.status(tooLarge ? 413 : 400).json({
        message: tooLarge ? 'Each document must be no larger than 5 MB.' : 'The document upload exceeds the allowed limits.'
      });
    }
    return res.status(400).json({ message: error.message || 'The document upload is invalid.' });
  });
}

async function buildApplicationRecord(db, row) {
  const documents = await db.all(
    `SELECT id, original_name, mime_type, size, created_at
     FROM application_documents WHERE application_id = ? ORDER BY created_at, id`,
    [row.id]
  );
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
    documents: documents.map(document => ({
      id: document.id,
      name: document.original_name,
      mimeType: document.mime_type,
      size: Number(document.size),
      uploadedAt: document.created_at
    })),
    appliedDate: row.created_at,
    hash: row.hash || crypto.createHash('sha256').update(`${row.id}:${row.applicant_email}`).digest('hex')
  };
}

module.exports = function createApplicationsRouter(db) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware(db);
  router.use(authenticate);

  router.post('/', requireRole('STUDENT'), receiveDocuments, async (req, res) => {
    try {
      const scholarshipId = String(req.body.scholarshipId || '').trim();
      const cgpa = Number(req.body.cgpa);
      const income = Number(req.body.income);
      const note = String(req.body.note || '').trim();
      const uploadedFiles = Array.isArray(req.files) ? req.files : [];
      const documents = uploadedFiles.map(file => {
        const name = normalizeDocumentName(file.originalname);
        const extension = path.extname(name).toLowerCase();
        const detectedMimeType = getDetectedMimeType(file.buffer);
        return {
          id: crypto.randomUUID(),
          name,
          mimeType: detectedMimeType,
          expectedMimeType: ALLOWED_DOCUMENT_TYPES[extension],
          size: file.size,
          buffer: file.buffer
        };
      });

      if (!scholarshipId) {
        return res.status(400).json({ message: 'A valid scholarship selection is required.' });
      }
      const account = await db.get('SELECT name FROM users WHERE id = ?', [req.user.id]);
      if (!account) return res.status(401).json({ message: 'The authenticated account no longer exists.' });
      const scholarship = await db.get('SELECT id, title FROM scholarships WHERE id = ?', [scholarshipId]);
      if (!scholarship) return res.status(400).json({ message: 'The selected scholarship is not available.' });
      if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 4) {
        return res.status(400).json({ message: 'CGPA must be a valid number between 0 and 4.' });
      }
      if (!Number.isFinite(income) || income < 0 || income > 5000000) {
        return res.status(400).json({ message: 'Income must be between 0 and 5,000,000 PKR.' });
      }
      if (note.length > 500) return res.status(400).json({ message: 'Application notes may not exceed 500 characters.' });
      if (documents.some(document => !document.mimeType || document.mimeType !== document.expectedMimeType)) {
        return res.status(400).json({ message: 'A document does not match its allowed file type.' });
      }

      const applicationId = `APP-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const status = 'Under Review';
      const hash = crypto.createHash('sha256').update(`${applicationId}:${req.user.email}`).digest('hex');

      await db.run(
        `INSERT INTO applications (id, applicant_name, applicant_email, scholarship_id, scholarship_title, cgpa, income, note, status, documents_verified, hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [applicationId, account.name, req.user.email, scholarshipId, scholarship.title, cgpa, income, note || null, status, documents.length, hash]
      );
      try {
        for (const document of documents) {
          await db.run(
            `INSERT INTO application_documents (id, application_id, original_name, mime_type, file_data, size)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [document.id, applicationId, document.name, document.mimeType, document.buffer, document.size]
          );
        }
      } catch (error) {
        try {
          await db.run('DELETE FROM applications WHERE id = ?', [applicationId]);
        } catch (cleanupError) {
          console.error('Unable to remove the incomplete application after document storage failed:', cleanupError);
        }
        throw error;
      }

      const row = await db.get(
        `SELECT applications.*, users.cnic AS applicant_cnic FROM applications
         LEFT JOIN users ON LOWER(users.email) = LOWER(applications.applicant_email)
         WHERE applications.id = ?`,
        [applicationId]
      );
      res.status(201).json(await buildApplicationRecord(db, row));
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
      res.json(await Promise.all(rows.map(row => buildApplicationRecord(db, row))));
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
      res.json(await Promise.all(rows.map(row => buildApplicationRecord(db, row))));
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
      res.json(await buildApplicationRecord(db, row));
    } catch (error) {
      res.status(500).json({ message: 'Unable to load the application.' });
    }
  });

  router.get('/:id/documents/:documentId', async (req, res) => {
    try {
      const document = await db.get(
        `SELECT application_documents.*, applications.applicant_email
         FROM application_documents
         JOIN applications ON applications.id = application_documents.application_id
         WHERE applications.id = ? AND application_documents.id = ?`,
        [String(req.params.id), String(req.params.documentId)]
      );
      if (!document) return res.status(404).json({ message: 'Document not found.' });
      if (req.user.role !== 'OFFICER' && document.applicant_email.toLowerCase() !== req.user.email.toLowerCase()) {
        return res.status(403).json({ message: 'Access denied. You may only access documents for your own applications.' });
      }
      res.set({
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.type(document.mime_type);
      res.attachment(document.original_name);
      res.send(document.file_data);
    } catch (error) {
      console.error('Application document download error:', error);
      res.status(500).json({ message: 'Unable to retrieve the application document.' });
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
      res.json(await buildApplicationRecord(db, row));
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
