const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const bcrypt = require('bcryptjs');
const { databasePath, allowSeedData, systemAdmin } = require('./config');

const dbDir = require('path').dirname(databasePath);

let databasePromise = null;

async function initializeDatabase() {
  if (databasePromise) return databasePromise;

  databasePromise = (async () => {
    fs.mkdirSync(dbDir, { recursive: true });
    const db = await open({
      filename: databasePath,
      driver: sqlite3.Database
    });

    await db.exec('PRAGMA foreign_keys = ON;');

    await db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        cnic TEXT,
        cgpa REAL,
        income INTEGER,
        discipline TEXT,
        degree TEXT,
        province TEXT
      );

      CREATE TABLE IF NOT EXISTS scholarships (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        organization TEXT NOT NULL,
        category TEXT NOT NULL,
        degree_level TEXT NOT NULL,
        field_of_study TEXT NOT NULL,
        min_cgpa REAL NOT NULL,
        max_income_limit INTEGER NOT NULL,
        amount TEXT NOT NULL,
        deadline TEXT NOT NULL,
        description TEXT NOT NULL,
        required_documents TEXT NOT NULL,
        eligible_provinces TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS applications (
        id TEXT PRIMARY KEY,
        applicant_name TEXT NOT NULL,
        applicant_email TEXT NOT NULL,
        scholarship_id TEXT NOT NULL,
        scholarship_title TEXT NOT NULL,
        cgpa REAL NOT NULL,
        income INTEGER NOT NULL,
        note TEXT,
        status TEXT NOT NULL,
        documents_verified INTEGER DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        hash TEXT
      );

      CREATE TABLE IF NOT EXISTS application_documents (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
        original_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_data BLOB NOT NULL,
        size INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS revoked_tokens (
        jti TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL,
        revoked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor TEXT,
        role TEXT,
        action TEXT NOT NULL,
        details TEXT,
        result TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const userCount = await db.get('SELECT COUNT(*) AS count FROM users');
    if (userCount.count === 0 && allowSeedData) {
      const usersToSeed = [
        {
          email: 'student@university.edu.pk',
          password: 'Student#2026',
          name: 'Abubakar Awan',
          role: 'STUDENT',
          cnic: '35202-1234567-1',
          cgpa: 3.45,
          income: 55000,
          discipline: 'Computer Science',
          degree: 'BS',
          province: 'Punjab'
        },
        {
          email: 'officer@scholarassist.edu.pk',
          password: 'Officer#2026',
          name: 'Sara Malik',
          role: 'OFFICER',
          cnic: null,
          cgpa: null,
          income: null,
          discipline: null,
          degree: null,
          province: null
        }
      ];

      if (systemAdmin && systemAdmin.email && systemAdmin.password) {
        usersToSeed.unshift({
          email: systemAdmin.email,
          password: systemAdmin.password,
          name: systemAdmin.name,
          role: 'OFFICER',
          cnic: null,
          cgpa: null,
          income: null,
          discipline: null,
          degree: null,
          province: null
        });
      }

      for (const user of usersToSeed) {
        const passwordHash = await bcrypt.hash(user.password, 12);
        await db.run(
          `INSERT INTO users (email, password_hash, name, role, cnic, cgpa, income, discipline, degree, province)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            user.email,
            passwordHash,
            user.name,
            user.role,
            user.cnic,
            user.cgpa,
            user.income,
            user.discipline,
            user.degree,
            user.province
          ]
        );
      }
    }

    const scholarshipCount = await db.get('SELECT COUNT(*) AS count FROM scholarships');
    if (scholarshipCount.count === 0) {
      const scholarships = [
        {
          id: 'SCH-001',
          title: 'HEC Needs-Based Scholarship 2026',
          organization: 'Higher Education Commission (HEC) Pakistan',
          category: 'Need-Based',
          degreeLevel: 'BS / MS',
          fieldOfStudy: 'Computer Science & Engineering',
          minCGPA: 2.8,
          maxIncomeLimit: 60000,
          amount: 'Full Tuition + PKR 12,000/mo Stipend',
          deadline: '2026-11-15',
          description: 'Financial assistance for financially challenged students enrolled in public sector universities across Pakistan.',
          requiredDocuments: ['CNIC/B-Form', 'Parent Income Certificate', 'Last Semester Transcript', 'Domicile Certificate'],
          eligibleProvinces: ['Punjab', 'Sindh', 'KPK', 'Balochistan', 'AJK', 'Gilgit-Baltistan']
        },
        {
          id: 'SCH-002',
          title: 'Ehsaas Undergraduate Scholarship Program',
          organization: 'Government of Pakistan / Benazir Income Support Program',
          category: 'Need & Merit Based',
          degreeLevel: 'BS',
          fieldOfStudy: 'All Disciplines',
          minCGPA: 3.0,
          maxIncomeLimit: 45000,
          amount: '100% Tuition Fee + PKR 40,000/year Allowance',
          deadline: '2026-10-30',
          description: 'Largest undergraduate scholarship program aiming to provide equal opportunities for low-income families.',
          requiredDocuments: ['CNIC/B-Form', 'Salary Slip / Pension Book', 'Electricity Bill', 'University Enrollment Letter'],
          eligibleProvinces: ['All Pakistan']
        },
        {
          id: 'SCH-003',
          title: 'PEEF Master\'s & Bachelor\'s Merit Grant',
          organization: 'Punjab Educational Endowment Fund (PEEF)',
          category: 'Merit-Based',
          degreeLevel: 'BS / MS / PhD',
          fieldOfStudy: 'STEM & Social Sciences',
          minCGPA: 3.3,
          maxIncomeLimit: 75000,
          amount: 'PKR 150,000 per annum',
          deadline: '2026-12-01',
          description: 'Merit scholarship for high achievers in Punjab with demonstrated financial need.',
          requiredDocuments: ['Domicile (Punjab)', 'CNIC', 'Academic Records', 'Affidavit of Income'],
          eligibleProvinces: ['Punjab']
        },
        {
          id: 'SCH-004',
          title: 'National ICT R&D Tech Talent Fellowship',
          organization: 'Ignite National Technology Fund',
          category: 'Research & Talent',
          degreeLevel: 'MS / PhD',
          fieldOfStudy: 'Computer Science & AI',
          minCGPA: 3.5,
          maxIncomeLimit: 120000,
          amount: 'Full Tuition + PKR 45,000/mo Research Grant',
          deadline: '2026-10-25',
          description: 'Fostering research excellence in Artificial Intelligence, Cybersecurity, and Data Science.',
          requiredDocuments: ['Research Proposal', 'CV', 'CNIC', '2 Recommendation Letters', 'Transcript'],
          eligibleProvinces: ['All Pakistan']
        },
        {
          id: 'SCH-005',
          title: 'Sindh Endowment Fund Scholarship',
          organization: 'College Education Department, Govt of Sindh',
          category: 'Regional Need-Based',
          degreeLevel: 'BS / MS',
          fieldOfStudy: 'Medicine, Business & IT',
          minCGPA: 2.75,
          maxIncomeLimit: 80000,
          amount: 'Full Tuition Coverage',
          deadline: '2026-11-30',
          description: 'Dedicated endowment for students domiciled in Sindh studying in recognized institutes.',
          requiredDocuments: ['Sindh Domicile', 'PRC Form C', 'CNIC', 'Parent Income Certificate'],
          eligibleProvinces: ['Sindh']
        }
      ];

      for (const item of scholarships) {
        await db.run(
          `INSERT INTO scholarships (
            id, title, organization, category, degree_level, field_of_study, min_cgpa, max_income_limit,
            amount, deadline, description, required_documents, eligible_provinces
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.id,
            item.title,
            item.organization,
            item.category,
            item.degreeLevel,
            item.fieldOfStudy,
            item.minCGPA,
            item.maxIncomeLimit,
            item.amount,
            item.deadline,
            item.description,
            JSON.stringify(item.requiredDocuments),
            JSON.stringify(item.eligibleProvinces)
          ]
        );
      }
    }

    const applicationCount = await db.get('SELECT COUNT(*) AS count FROM applications');
    if (applicationCount.count === 0) {
      const sampleHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
      await db.run(
        `INSERT INTO applications (
          id, applicant_name, applicant_email, scholarship_id, scholarship_title, cgpa, income, note, status, documents_verified, hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'APP-2026-8812',
          'Abubakar Awan',
          'student@university.edu.pk',
          'SCH-001',
          'HEC Needs-Based Scholarship 2026',
          3.45,
          55000,
          'Strong academic performance and need-based assessment.',
          'Under Review',
          0,
          sampleHash
        ]
      );
    }

    await db.run(
      `UPDATE applications
       SET applicant_name = 'Abubakar Awan', documents_verified = 0
       WHERE id = 'APP-2026-8812'
         AND applicant_email = 'student@university.edu.pk'
         AND applicant_name = 'student@university.edu.pk'`
    );

    return db;
  })();

  return databasePromise;
}

module.exports = { initializeDatabase };
