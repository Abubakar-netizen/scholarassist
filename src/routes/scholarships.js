const express = require('express');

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
