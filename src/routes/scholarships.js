const express = require('express');
const { createAuthenticateMiddleware, requireRole } = require('../auth');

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

function normalizeProvince(province) {
  const normalized = province.trim().toLowerCase();
  if (normalized === 'khyber pakhtunkhwa') return 'KPK';
  if (normalized === 'azad jammu & kashmir') return 'AJK';
  return province.trim();
}

function matchesDiscipline(fieldOfStudy, discipline) {
  const field = fieldOfStudy.toLowerCase();
  const selected = discipline.trim().toLowerCase();
  if (!selected || field.includes('all disciplines') || field.includes(selected)) return true;
  if (field.includes('stem') && ['computer science', 'engineering', 'medicine'].includes(selected)) return true;
  if (field.includes('social sciences') && selected === 'business') return true;
  if (selected === 'computer science' && /\b(ai|it)\b/.test(field)) return true;
  return false;
}

module.exports = function createScholarshipsRouter(db) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware(db);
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
      const cgpaValue = req.query.cgpa;
      const incomeValue = req.query.income;
      if (typeof cgpaValue !== 'string' || typeof incomeValue !== 'string') {
        return res.status(400).json({ message: 'CGPA and monthly income are required.' });
      }

      const cgpa = Number(cgpaValue);
      const income = Number(incomeValue);
      if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 4) {
        return res.status(400).json({ message: 'CGPA must be between 0 and 4.' });
      }
      if (!Number.isFinite(income) || income < 0 || income > 5000000) {
        return res.status(400).json({ message: 'Monthly income must be between 0 and 5,000,000 PKR.' });
      }

      const provinceValue = req.query.province === undefined ? 'Punjab' : req.query.province;
      const disciplineValue = req.query.discipline === undefined ? '' : req.query.discipline;
      if (typeof provinceValue !== 'string' || typeof disciplineValue !== 'string' ||
          provinceValue.trim().length > 80 || disciplineValue.trim().length > 80) {
        return res.status(400).json({ message: 'Province and field of study must be valid text values.' });
      }
      const province = normalizeProvince(provinceValue);
      const validProvinces = ['Punjab', 'Sindh', 'KPK', 'Balochistan', 'AJK', 'Gilgit-Baltistan'];
      if (!validProvinces.includes(province)) {
        return res.status(400).json({ message: 'Select a valid domicile province.' });
      }
      const discipline = disciplineValue.trim();

      const rows = await db.all('SELECT * FROM scholarships ORDER BY id');
      const scholarships = rows.map(normalizeScholarship);

      const eligible = [];
      const partial = [];

      scholarships.forEach((scholarship) => {
        const passCgpa = cgpa >= scholarship.minCGPA;
        const passIncome = income <= scholarship.maxIncomeLimit;
        const passProvince = scholarship.eligibleProvinces.includes('All Pakistan') || scholarship.eligibleProvinces.includes(province);
        const passDiscipline = matchesDiscipline(scholarship.fieldOfStudy, discipline);

        if (passCgpa && passIncome && passProvince && passDiscipline) {
          eligible.push(scholarship);
        } else if (passCgpa && (passIncome || passProvince) && passDiscipline) {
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
