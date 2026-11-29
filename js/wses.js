(function (root) {
  const WEIGHTS = Object.freeze({
    severity: 0.5,
    occurrence: 0.3,
    detection: 0.2
  });

  const COMPONENTS = Object.freeze([
    Object.freeze({
      id: 'C1',
      name: 'Student Portal',
      severity: 8,
      occurrence: 4,
      detection: 4,
      rationale: 'Student profiles and applications contain personal data. Output escaping and role-specific views reduce, but do not eliminate, browser attack surface.'
    }),
    Object.freeze({
      id: 'C2',
      name: 'Scholarship Search',
      severity: 4,
      occurrence: 3,
      detection: 4,
      rationale: 'Catalog information is public. Search input is bounded and rendered data is escaped; incorrect results could still mislead applicants.'
    }),
    Object.freeze({
      id: 'C3',
      name: 'Authentication & RBAC',
      severity: 10,
      occurrence: 3,
      detection: 5,
      rationale: 'Authentication and role checks protect every private workflow. Password hashing, signed JWTs, revocation on logout, and API role checks are in place.'
    }),
    Object.freeze({
      id: 'C4',
      name: 'Eligibility Engine',
      severity: 6,
      occurrence: 3,
      detection: 4,
      rationale: 'Incorrect eligibility decisions can affect applicants. Numeric, province, and discipline criteria are validated by the API and covered by tests.'
    }),
    Object.freeze({
      id: 'C5',
      name: 'Scholarship Database & Documents',
      severity: 10,
      occurrence: 4,
      detection: 6,
      rationale: 'SQLite stores account data and private document files. Parameterized queries and ownership checks protect access; database files and backups still require host-level protection.'
    }),
    Object.freeze({
      id: 'C6',
      name: 'Audit Log & Security Monitor',
      severity: 9,
      occurrence: 6,
      detection: 8,
      rationale: 'The current audit feed is session-only and is not yet a durable server-side event stream, limiting investigation and detection of misuse.'
    })
  ]);

  function roundToTenth(value) {
    return Math.round(value * 10) / 10;
  }

  function validateRating(name, value) {
    if (!Number.isInteger(value) || value < 1 || value > 10) {
      throw new RangeError(`${name} must be an integer from 1 to 10.`);
    }
  }

  function calculateComponentScore(ratings) {
    validateRating('Severity', ratings.severity);
    validateRating('Occurrence', ratings.occurrence);
    validateRating('Detection', ratings.detection);
    return roundToTenth(
      ratings.severity * WEIGHTS.severity +
      ratings.occurrence * WEIGHTS.occurrence +
      ratings.detection * WEIGHTS.detection
    );
  }

  function getRiskLevel(score) {
    if (!Number.isFinite(score) || score < 1 || score > 10) {
      throw new RangeError('WSES score must be between 1 and 10.');
    }
    const wholeNumberScore = Math.round(score);
    if (wholeNumberScore <= 2) return 'Very Low';
    if (wholeNumberScore <= 4) return 'Low';
    if (wholeNumberScore <= 6) return 'Moderate';
    if (wholeNumberScore <= 8) return 'High';
    return 'Critical';
  }

  function rankComponents(components) {
    if (!Array.isArray(components) || components.length === 0) {
      throw new TypeError('At least one component is required for WSES ranking.');
    }
    return components
      .map(component => {
        const score = calculateComponentScore(component);
        return { ...component, score, riskLevel: getRiskLevel(score) };
      })
      .sort((first, second) => second.score - first.score || first.id.localeCompare(second.id))
      .map((component, index) => ({ ...component, rank: index + 1 }));
  }

  function calculateOverallScore(rankedComponents) {
    if (!Array.isArray(rankedComponents) || rankedComponents.length === 0 ||
        rankedComponents.some(component => !Number.isFinite(component.score) || component.score < 1 || component.score > 10)) {
      throw new TypeError('A non-empty list of scored components is required.');
    }
    const mean = rankedComponents.reduce((total, component) => total + component.score, 0) / rankedComponents.length;
    return roundToTenth(mean);
  }

  const api = Object.freeze({
    WEIGHTS,
    COMPONENTS,
    calculateComponentScore,
    getRiskLevel,
    rankComponents,
    calculateOverallScore
  });

  root.WSESModule = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
