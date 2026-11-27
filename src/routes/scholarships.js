const express = require('express');
const { authenticate, requireRole } = require('../auth');

function normalizeScholarship(row) {
  return {
    id: row.id,
    title: row.title,
    organization: row.organization,
    category: row.category,
    degreeLevel: row.degree_level,
    fieldOfStudy: row.field_of_study,
    minCGPA: Number(row.min_cgpa),
    maxIncomeLimit: Number(row.max_income_limit),
    amount: row.amount,
    deadline: row.deadline,
    description: row.description,
    requiredDocuments: JSON.parse(row.required_documents || '[]'),
    eligibleProvinces: JSON.parse(row.eligible_provinces || '[]')
  };
}

module.exports = function createScholarshipsRouter(db) {
  const router = express.Router();
  router.post('/', authenticate, requireRole('OFFICER'), async (req, res) => {
    try {
      const required = ['id','title','organization','category','degreeLevel','fieldOfStudy','minCGPA','maxIncomeLimit','amount','deadline','description','requiredDocuments','eligibleProvinces'];
      if (required.some(key => req.body[key] === undefined)) return res.status(400).json({ message: 'All scholarship fields are required.' });
      const id = String(req.body.id).trim();
      if (!/^SCH-[A-Z0-9-]+$/.test(id)) return res.status(400).json({ message: 'Scholarship ID must use format SCH-001.' });
      const existing = await db.get('SELECT id FROM scholarships WHERE id = ?', [id]);
      if (existing) return res.status(409).json({ message: 'A scholarship with this ID already exists.' });
      await db.run(
        `INSERT INTO scholarships (id,title,organization,category,degree_level,field_of_study,min_cgpa,max_income_limit,amount,deadline,description,required_documents,eligible_provinces)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, String(req.body.title).trim(), String(req.body.organization).trim(), String(req.body.category).trim(),
         String(req.body.degreeLevel).trim(), String(req.body.fieldOfStudy).trim(), Number(req.body.minCGPA),
         Number(req.body.maxIncomeLimit), String(req.body.amount).trim(), String(req.body.deadline).trim(),
         String(req.body.description).trim(), JSON.stringify(req.body.requiredDocuments),
         JSON.stringify(req.body.eligibleProvinces)]
      );
      const row = await db.get('SELECT * FROM scholarships WHERE id = ?', [id]);
      res.status(201).json(normalizeScholarship(row));
    } catch (error) {
      res.status(500).json({ message: 'Unable to create scholarship.' });
    }
  });

  router.get('/', async (req, res) => {
    try {
      const rows = await db.all('SELECT * FROM scholarships ORDER BY id');
      res.json(rows.map(normalizeScholarship));
    } catch (error) {
      console.error('Scholarship retrieval error:', error);
      res.status(500).json({ message: 'Unable to load scholarship data.' });
    }
  });

  router.get('/eligibility', async (req, res) => {
    try {
      const cgpa = Number(req.query.cgpa || 0);
      const income = Number(req.query.income || 0);
      const province = String(req.query.province || 'Punjab');
      const discipline = String(req.query.discipline || '').trim();

      const rows = await db.all('SELECT * FROM scholarships ORDER BY id');
      const scholarships = rows.map(normalizeScholarship);

      const eligible = [];
      const partial = [];

      scholarships.forEach((scholarship) => {
        const passCgpa = cgpa >= scholarship.minCGPA;
        const passIncome = income <= scholarship.maxIncomeLimit;
        const passProvince = scholarship.eligibleProvinces.includes('All Pakistan') || scholarship.eligibleProvinces.includes(province);
        const matchesDiscipline = !discipline || scholarship.fieldOfStudy.toLowerCase().includes(discipline.toLowerCase()) || scholarship.fieldOfStudy.toLowerCase().includes('all disciplines');

        if (passCgpa && passIncome && passProvince && matchesDiscipline) {
          eligible.push(scholarship);
        } else if (passCgpa && (passIncome || passProvince) && matchesDiscipline) {
          partial.push(scholarship);
        }
      });

      res.json({
        eligible,
        partial,
        summary: {
          cgpa,
          income,
          province,
          discipline,
          eligibleCount: eligible.length,
          partialCount: partial.length
        }
      });
    } catch (error) {
      console.error('Eligibility check error:', error);
      res.status(500).json({ message: 'Eligibility check could not be completed.' });
    }
  });

  return router;
};
