/* ==========================================================================
   ScholarAssist - Main Application Controller
   Handles View Routing, Interactivity, Role-Based Adaptations, 
   Scholarship Filtering, Eligibility Engine & Modal Interactions
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const apiBaseUrl = String(window.SCHOLARASSIST_API_BASE || '').trim().replace(/\/+$/, '');
  // Application State
  const state = {
    currentView: 'home-view',
    currentRole: 'GUEST',
    user: null,
    accessToken: null,
    wsesComponents: WSESModule.COMPONENTS.map(component => ({ ...component })),
    uploadedDocuments: [],
    activity3Submissions: [],
    myApplications: [
      {
        id: "APP-2026-8812",
        scholarshipTitle: "HEC Needs-Based Scholarship 2026",
        appliedDate: "2026-09-28",
        status: "Under Review",
        documentsVerified: 0,
        documents: [],
        applicantEmail: 'student@university.edu.pk',
        applicantName: 'Abubakar Awan',
        applicantCnic: '35202-1234567-1',
        hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
      }
    ],
    filteredScholarships: [...SCHOLARSHIPS_DATA]
  };

  // DOM Elements
  const navLinks = document.querySelectorAll('.nav-link');
  const viewSections = document.querySelectorAll('.view-section');
  const roleSelectPill = document.getElementById('role-indicator');
  const activeRoleName = document.getElementById('active-role-name');
  const roleDot = roleSelectPill ? roleSelectPill.querySelector('.role-dot') : null;
  const logoutButton = document.getElementById('logout-btn');
  const loginNavButton = document.getElementById('login-nav-btn');
  const studentDashboard = document.getElementById('student-dashboard');
  const officerDashboard = document.getElementById('officer-dashboard');
  const myApplicationsButton = document.getElementById('my-applications-tab');
  const studentNameDisplay = document.getElementById('student-name-display');
  const studentEmailDisplay = document.getElementById('student-email-display');
  const studentCnicDisplay = document.getElementById('student-cnic-display');
  const reviewApplicationsList = document.getElementById('review-applications-list');
  const scholarshipContainer = document.getElementById('scholarship-cards-container');
  const searchInput = document.getElementById('scholarship-search-input');
  const fieldFilter = document.getElementById('filter-field');
  const degreeFilter = document.getElementById('filter-degree');
  const incomeFilter = document.getElementById('filter-income');
  const incomeValueDisplay = document.getElementById('filter-income-val');
  
  // Interactive Eligibility Engine Inputs
  const inputEligCgpa = document.getElementById('elig-cgpa');
  const inputEligIncome = document.getElementById('elig-income');
  const inputEligProvince = document.getElementById('elig-province');
  const inputEligDiscipline = document.getElementById('elig-discipline');
  const eligOutputBadge = document.getElementById('elig-output-badge');
  const eligOutputDesc = document.getElementById('elig-output-desc');
  const eligMatchList = document.getElementById('elig-matched-scholarships');

  // Audit Logs Container
  const auditLogsContainer = document.getElementById('audit-logs-list');
  const wsesComponentsBody = document.getElementById('wses-components-body');
  const wsesOverallScore = document.getElementById('wses-overall-score');
  const wsesOverallRisk = document.getElementById('wses-overall-risk');

  // Activity 3 module elements
  const moduleTabs = document.querySelectorAll('.module-tab');
  const activityModulePanels = document.querySelectorAll('.activity-module-panel');
  const activityAppForm = document.getElementById('activity3-application-form');
  const activityApplicantNameInput = document.getElementById('activity3-student-name');
  const activityAppFeedback = document.getElementById('module-application-feedback');
  const activitySubmissionsList = document.getElementById('activity3-submissions-list');
  const activityTrackerForm = document.getElementById('activity3-tracker-form');
  const activitySearchInput = document.getElementById('activity3-search');
  const activityTypeFilter = document.getElementById('activity3-type-filter');
  const activityTrackerList = document.getElementById('activity3-tracker-list');
  const activityTrackerFeedback = document.getElementById('activity3-search-feedback');

  // Modal Elements
  const applicationModal = document.getElementById('application-modal');
  const documentSecurityModal = document.getElementById('doc-security-modal');

  /* ==========================================================================
     1. View Router & Navigation
     ========================================================================== */
  function navigateTo(viewId) {
    if (viewId === 'login-view' && state.user) {
      showToast('Log out before signing in with another account.', 'info');
      viewId = 'portal-view';
    }
    viewSections.forEach(section => {
      section.classList.remove('active');
    });

    const targetView = document.getElementById(viewId);
    if (targetView) {
      targetView.classList.add('active');
      state.currentView = viewId;
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Update Nav Link highlighting
      navLinks.forEach(link => {
        if (link.getAttribute('data-view') === viewId) {
          link.classList.add('active');
        } else {
          link.classList.remove('active');
        }
      });

      // Audit Log Navigation Event
      SecurityModule.logEvent({
        actor: state.user ? state.user.email : 'guest_visitor',
        role: state.currentRole,
        action: 'NAVIGATE_VIEW',
        details: `Navigated to view: ${viewId}`,
        type: 'INFO'
      });
    }
  }

  if (eligMatchList) {
    eligMatchList.addEventListener('click', event => {
      const button = event.target.closest('[data-open-application]');
      if (button) window.openApplicationModal(button.dataset.openApplication);
    });
  }

  function authorizeRole(requiredRole, action) {
    if (state.user && state.user.role === requiredRole) return true;

    showToast(`Access Denied: ${action} is restricted to ${requiredRole === 'OFFICER' ? 'Scholarship Review Officers' : 'students'}.`, 'danger');
    SecurityModule.logEvent({
      actor: state.user ? state.user.email : 'guest_visitor',
      role: state.currentRole,
      action: 'ACCESS_DENIED',
      details: `Blocked ${action}; required role: ${requiredRole}`,
      type: 'WARN'
    });
    return false;
  }

  // Bind nav click events
  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const viewId = link.getAttribute('data-view');
      navigateTo(viewId);
    });
  });

  // Action Buttons Navigation Triggers
  document.querySelectorAll('[data-target-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const viewId = btn.getAttribute('data-target-view');
      navigateTo(viewId);
    });

    if (myApplicationsButton) {
      myApplicationsButton.addEventListener('click', () => {
        document.getElementById('my-apps-section').scrollIntoView({ behavior: 'smooth' });
      });
    }

    document.querySelectorAll('[data-close-modal]').forEach(button => {
      button.addEventListener('click', () => window.closeModal(button.dataset.closeModal));
    });
  });

  /* ==========================================================================
     2. Credential-Based Role Login & Session Controls
     ========================================================================== */
  function renderRoleDashboard() {
    const isStudent = Boolean(state.user && state.user.role === 'STUDENT');
    const isOfficer = Boolean(state.user && state.user.role === 'OFFICER');
    const roleData = state.user ? USER_ROLES[state.user.role] : null;

    if (studentDashboard) studentDashboard.hidden = !isStudent && Boolean(state.user);
    if (officerDashboard) officerDashboard.hidden = !isOfficer;
    if (logoutButton) logoutButton.hidden = !state.user;
    if (loginNavButton) loginNavButton.hidden = Boolean(state.user);
    if (activeRoleName) {
      activeRoleName.textContent = roleData ? roleData.name : 'Guest';
    }
    if (roleDot) {
      roleDot.style.backgroundColor = roleData ? roleData.color : '#6b7280';
    }
    if (studentNameDisplay) studentNameDisplay.textContent = isStudent ? state.user.name : '';
    if (studentEmailDisplay) studentEmailDisplay.textContent = isStudent ? state.user.email : '';
    if (studentCnicDisplay) studentCnicDisplay.textContent = isStudent ? state.user.cnic : '';
    if (activityApplicantNameInput) {
      activityApplicantNameInput.value = isStudent ? state.user.name : '';
    }
    const portalTitle = document.getElementById('portal-dashboard-title');
    if (portalTitle) portalTitle.textContent = isStudent ? 'Student Dashboard' : 'Scholarship Catalog';
    const portalDescription = document.getElementById('portal-dashboard-description');
    if (portalDescription) {
      portalDescription.textContent = isStudent
        ? 'Discover grants, check your eligibility, submit applications, and track decisions.'
        : 'Browse and filter available scholarship opportunities. Sign in to apply and track applications.';
    }
    const profileCard = document.getElementById('student-profile-card');
    if (profileCard) profileCard.hidden = !isStudent;
    const eligibilityWidget = document.getElementById('eligibility-widget');
    if (eligibilityWidget) eligibilityWidget.hidden = !isStudent;
    const applicationTabs = document.getElementById('application-module-tabs');
    const applicationPanel = document.getElementById('module-application');
    const trackerTab = document.querySelector('[data-module-tab="module-tracker"]');
    const trackerPanel = document.getElementById('module-tracker');
    if (applicationTabs) applicationTabs.hidden = !isStudent;
    if (applicationPanel) applicationPanel.hidden = !isStudent;
    if (trackerPanel) trackerPanel.classList.toggle('active', !isStudent);
    if (trackerTab) trackerTab.classList.toggle('active', !isStudent);
    if (myApplicationsButton) myApplicationsButton.hidden = !isStudent;
    const myApplicationsSection = document.getElementById('my-apps-section');
    if (myApplicationsSection) myApplicationsSection.hidden = !isStudent;
    const backendStatus = document.getElementById('backend-auth-status');
    if (backendStatus) {
      backendStatus.textContent = apiBaseUrl
        ? 'Account, application, and review features connect to the configured ScholarAssist API.'
        : 'Scholarship browsing is available. Sign-in, account creation, and applications need a separately hosted API; GitHub Pages only hosts static files.';
    }

    renderMyApplications();
    renderReviewApplications();
  }

  if (logoutButton) {
    logoutButton.addEventListener('click', () => {
      const activeToken = state.accessToken;
      const logoutRequest = activeToken && apiBaseUrl
        ? fetch(`${apiBaseUrl}/api/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` }
        })
        : null;
      state.accessToken = null;
      state.user = null;
      state.currentRole = 'GUEST';
      state.uploadedDocuments = [];
      renderUploadedDocuments();
      state.activity3Submissions = [];
      state.myApplications = [];
      if (applicationModal) applicationModal.classList.remove('active');
      if (loginForm) loginForm.reset();
      if (passwordInput) {
        passwordInput.value = '';
        passwordInput.type = 'password';
      }
      updatePasswordStrength();
      if (togglePasswordBtn) togglePasswordBtn.innerHTML = '<i class="fa-solid fa-eye"></i>';
      if (fileInput) fileInput.value = '';
      if (activityAppForm) activityAppForm.reset();
      if (activityAppFeedback) {
        activityAppFeedback.textContent = '';
        activityAppFeedback.className = 'module-feedback';
      }
      if (activitySearchInput) activitySearchInput.value = '';
      if (activityTypeFilter) activityTypeFilter.value = 'all';
      if (activityTrackerFeedback) {
        activityTrackerFeedback.textContent = '';
        activityTrackerFeedback.className = 'module-feedback';
      }
      renderActivitySubmissions();
      renderActivityTracker();
      if (inputEligCgpa) inputEligCgpa.value = '';
      if (inputEligIncome) inputEligIncome.value = '';
      if (inputEligProvince) inputEligProvince.value = '';
      if (inputEligDiscipline) inputEligDiscipline.value = '';
      document.getElementById('modal-applicant-name').value = '';
      document.getElementById('modal-applicant-cnic').value = '';
      eligOutputBadge.textContent = 'SIGN IN TO CHECK ELIGIBILITY';
      eligOutputBadge.className = 'status-badge-lg';
      eligOutputDesc.textContent = 'Sign in with a student account to evaluate scholarship rules.';
      eligMatchList.replaceChildren();
      activeApplyingScholarship = null;
      renderUploadedDocuments();
      renderRoleDashboard();
      navigateTo('login-view');
      if (logoutRequest) {
        logoutRequest.then(async response => {
          if (!response.ok) {
            const text = await response.text();
            let payload = null;
            try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
            throw new Error(payload?.message || `Server logout failed with status ${response.status}.`);
          }
          showToast('You have been logged out and the server token has been revoked.', 'info');
        }).catch(error => {
          console.error('Server logout failed:', error);
          showToast(`Local sign-out succeeded, but server revocation could not be confirmed. A copied token may remain valid until expiry: ${error.message}`, 'warning');
        });
      } else {
        showToast('You have been logged out. The local session has been cleared.', 'info');
      }
      SecurityModule.logEvent({
        actor: 'guest_visitor',
        role: 'GUEST',
        action: 'AUTH_LOGOUT',
        details: 'Cleared the active user and temporary uploaded documents.',
        type: 'AUTH'
      });
    });
  }

  function setActivityFeedback(message, type = 'success') {
    if (!activityAppFeedback) return;
    activityAppFeedback.textContent = message;
    activityAppFeedback.className = `module-feedback ${type}`;
  }

  function renderActivitySubmissions() {
    if (!activitySubmissionsList) return;

    if (!state.activity3Submissions.length) {
      activitySubmissionsList.innerHTML = '<div class="empty-state">No submissions yet. Submit a scholarship application to see it here.</div>';
      return;
    }

    activitySubmissionsList.innerHTML = state.activity3Submissions.map(item => `
      <div class="record-card">
        <div>
          <h4>${SecurityModule.sanitizeHTML(item.scholarship)}</h4>
          <div class="record-meta">Applicant: ${SecurityModule.sanitizeHTML(item.applicant)} • CGPA: ${item.cgpa} • Income: PKR ${Number(item.income).toLocaleString()}</div>
          <div class="record-meta">Note: ${SecurityModule.sanitizeHTML(item.note || 'No extra note provided')}</div>
        </div>
        <div>
          <span class="status-pill ${item.status === 'Eligible' ? 'eligible' : 'pending'}">${SecurityModule.sanitizeHTML(item.status)}</span>
        </div>
      </div>
    `).join('');
  }

  if (scholarshipContainer) {
    scholarshipContainer.addEventListener('click', event => {
      const target = event.target.closest('[data-open-application], [data-check-eligibility]');
      if (!target) return;
      if (target.dataset.openApplication) {
        window.openApplicationModal(target.dataset.openApplication);
      } else {
        window.evaluateScholarshipEligibility(target.dataset.checkEligibility);
      }
    });
  }

  function renderActivityTracker() {
    if (!activityTrackerList) return;

    const rawKeyword = activitySearchInput ? activitySearchInput.value : '';
    const trimmedKeyword = rawKeyword.trim();
    if (trimmedKeyword.length > 80) {
      if (activityTrackerFeedback) {
        activityTrackerFeedback.textContent = 'Search terms must be 80 characters or fewer.';
        activityTrackerFeedback.className = 'module-feedback error';
      }
      return;
    }
    if (activityTrackerFeedback) {
      activityTrackerFeedback.textContent = '';
      activityTrackerFeedback.className = 'module-feedback';
    }

    const keyword = trimmedKeyword.toLowerCase();
    const type = activityTypeFilter ? activityTypeFilter.value : 'all';

    const items = SCHOLARSHIPS_DATA.filter(item => {
      const containsText = !keyword ||
        item.title.toLowerCase().includes(keyword) ||
        item.organization.toLowerCase().includes(keyword) ||
        item.degreeLevel.toLowerCase().includes(keyword);
      const matchesType = type === 'all' || item.category === type;
      return containsText && matchesType;
    });

    if (!items.length) {
      activityTrackerList.innerHTML = '<div class="empty-state">No matching scholarships found for this filter.</div>';
      return;
    }

    activityTrackerList.innerHTML = items.map(item => `
      <div class="record-card">
        <div>
          <h4>${SecurityModule.sanitizeHTML(item.title)}</h4>
          <div class="record-meta">Type: ${SecurityModule.sanitizeHTML(item.category)} • Amount: ${SecurityModule.sanitizeHTML(item.amount)} • Deadline: ${SecurityModule.sanitizeHTML(item.deadline)}</div>
        </div>
        <div>
          <span class="status-pill ${item.category === 'Need-Based' ? 'pending' : 'eligible'}">${SecurityModule.sanitizeHTML(item.category)}</span>
        </div>
      </div>
    `).join('');
  }

  if (moduleTabs.length) {
    moduleTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.moduleTab;
        moduleTabs.forEach(btn => btn.classList.toggle('active', btn === tab));
        activityModulePanels.forEach(panel => panel.classList.toggle('active', panel.id === target));
      });
    });
  }

  if (activityAppForm) {
    activityAppForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!authorizeRole('STUDENT', 'Scholarship application intake')) return;

      const applicant = document.getElementById('activity3-student-name').value.trim();
      const scholarship = document.getElementById('activity3-scholarship').value.trim();
      const cgpa = parseFloat(document.getElementById('activity3-cgpa').value);
      const income = parseFloat(document.getElementById('activity3-income').value);
      const note = document.getElementById('activity3-note').value.trim();

      if (!applicant || applicant.length < 2 || applicant.length > 80 ||
          !scholarship || Number.isNaN(cgpa) || Number.isNaN(income) ||
          !Number.isFinite(cgpa) || !Number.isFinite(income) ||
          cgpa < 0 || cgpa > 4 || income < 0 || income > 5000000 ||
          note.length > 500) {
        setActivityFeedback('Enter a name (2-80 characters), select a scholarship, and provide CGPA (0-4) and income (0-5,000,000 PKR). Notes may contain up to 500 characters.', 'error');
        return;
      }

      const scholarshipSelect = document.getElementById('activity3-scholarship');
      const validScholarship = Array.from(scholarshipSelect.options)
        .some(option => option.value === scholarship && !option.disabled);
      if (!validScholarship) {
        setActivityFeedback('Please select a scholarship from the available options.', 'error');
        return;
      }

      if (cgpa < 2.75) {
        setActivityFeedback('CGPA is below the minimum threshold for scholarship consideration. Please check the value and try again.', 'error');
        return;
      }

      const scholarshipRecord = SCHOLARSHIPS_DATA.find(item => item.title === scholarship);

      try {
        const payload = await apiRequest('/api/applications', {
          method: 'POST',
          body: JSON.stringify({
            applicantName: applicant,
            scholarshipTitle: scholarship,
            scholarshipId: scholarshipRecord ? scholarshipRecord.id : scholarship,
            cgpa,
            income,
            note: note || 'No additional note provided.',
            documentsVerified: state.uploadedDocuments.length
          })
        });

        const newSubmission = {
          id: payload.id,
          applicant: payload.applicantName,
          scholarship: payload.scholarshipTitle,
          cgpa: payload.cgpa,
          income: payload.income,
          note: payload.note,
          status: payload.status === 'Under Review' ? 'Pending' : payload.status
        };

        state.activity3Submissions = [newSubmission, ...state.activity3Submissions.filter(item => item.id !== payload.id)];
        state.myApplications = [payload, ...state.myApplications.filter(item => item.id !== payload.id)];
        activityAppForm.reset();
        renderActivitySubmissions();
        renderMyApplications();
        setActivityFeedback(`Application submitted successfully for ${newSubmission.scholarship}.`, 'success');
        SecurityModule.logEvent({
          actor: state.user ? state.user.email : 'guest_visitor',
          role: state.currentRole,
          action: 'MODULE_SUBMISSION_CREATED',
          details: `New scholarship request created: ${newSubmission.scholarship}`,
          type: 'INFO'
        });
      } catch (error) {
        setActivityFeedback(error.message || 'The scholarship application could not be submitted.', 'error');
      }
    });
  }

  if (activitySearchInput) {
    activitySearchInput.addEventListener('input', renderActivityTracker);
  }

  if (activityTrackerForm) {
    activityTrackerForm.addEventListener('submit', (event) => {
      event.preventDefault();
      renderActivityTracker();
    });
  }

  if (activityTypeFilter) {
    activityTypeFilter.addEventListener('change', renderActivityTracker);
  }

  async function apiRequest(path, options = {}) {
    if (!apiBaseUrl) {
      throw new Error('Secure account services are not configured for this public site. Scholarship browsing is available; sign-in and applications require the backend service.');
    }
    const token = state.accessToken;
    const headers = { ...(options.headers || {}) };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    if (options.body && !headers['Content-Type'] && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers
    });

    const text = await response.text();
    let payload = null;

    try {
      payload = text ? JSON.parse(text) : null;
    } catch (error) {
      payload = { message: text || 'Request failed.' };
    }

    if (!response.ok) {
      throw new Error(payload?.message || 'Request failed.');
    }

    return payload;
  }

  async function loadScholarshipsFromApi() {
    if (!apiBaseUrl) {
      state.filteredScholarships = [...SCHOLARSHIPS_DATA];
      renderScholarships(state.filteredScholarships);
      renderActivityTracker();
      populateApplicationScholarshipOptions();
      return;
    }
    try {
      const scholarships = await apiRequest('/api/scholarships');
      SCHOLARSHIPS_DATA.splice(0, SCHOLARSHIPS_DATA.length, ...scholarships);
      state.filteredScholarships = [...SCHOLARSHIPS_DATA];
      renderScholarships(state.filteredScholarships);
      renderActivityTracker();
      populateApplicationScholarshipOptions();
      evaluateEligibilityEngine();
    } catch (error) {
      console.error('Scholarship sync failed:', error);
      showToast('Unable to sync scholarship catalog from the backend.', 'warning');
    }
  }

  function populateApplicationScholarshipOptions() {
    const select = document.getElementById('activity3-scholarship');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">Select a scholarship</option>';
    SCHOLARSHIPS_DATA.forEach(item => {
      const option = document.createElement('option');
      option.value = item.title;
      option.textContent = item.title;
      select.appendChild(option);
    });
    if (Array.from(select.options).some(option => option.value === current)) select.value = current;
  }

  async function loadUserDashboardData(role) {
    try {
      if (role === 'STUDENT') {
        const applications = await apiRequest('/api/applications/my');
        state.myApplications = applications;
        state.activity3Submissions = applications.map(app => ({
          id: app.id,
          applicant: app.applicantName,
          scholarship: app.scholarshipTitle,
          cgpa: app.cgpa,
          income: app.income,
          note: app.note,
          status: app.status === 'Under Review' ? 'Pending' : app.status
        }));
      }

      if (role === 'OFFICER') {
        const applications = await apiRequest('/api/applications/all');
        state.myApplications = applications;
      }

      renderMyApplications();
      renderReviewApplications();
      renderActivitySubmissions();
    } catch (error) {
      console.error('Dashboard sync failed:', error);
      showToast('Unable to load the latest application data from the backend.', 'warning');
    }
  }

  renderActivitySubmissions();
  renderActivityTracker();
  loadScholarshipsFromApi();

  /* ==========================================================================
     3. Scholarship Search & Real-Time Filtering
     ========================================================================== */
  function renderScholarships(items) {
    if (!scholarshipContainer) return;

    if (items.length === 0) {
      scholarshipContainer.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 1px solid var(--border-glass);">
          <i class="fa-solid fa-folder-open" style="font-size: 2.5rem; color: var(--text-dim); margin-bottom: 1rem;"></i>
          <h3>No Scholarships Match Your Criteria</h3>
          <p>Try resetting filters or changing income & CGPA parameters.</p>
        </div>
      `;
      return;
    }

    scholarshipContainer.innerHTML = items.map(sch => `
      <div class="scholarship-card">
        <div>
          <span class="scholarship-tag">${SecurityModule.sanitizeHTML(sch.category)}</span>
          <h3 class="scholarship-title">${SecurityModule.sanitizeHTML(sch.title)}</h3>
          <div class="scholarship-org">
            <i class="fa-solid fa-building-columns"></i> ${SecurityModule.sanitizeHTML(sch.organization)}
          </div>
          <p style="font-size: 0.875rem; margin-bottom: 1rem;">${SecurityModule.sanitizeHTML(sch.description)}</p>
          
          <div class="criteria-list">
            <div class="criteria-item">
              <span class="criteria-label">Degree Level:</span>
              <span class="criteria-val">${SecurityModule.sanitizeHTML(sch.degreeLevel)}</span>
            </div>
            <div class="criteria-item">
              <span class="criteria-label">Min CGPA:</span>
              <span class="criteria-val">${SecurityModule.sanitizeHTML(sch.minCGPA)}</span>
            </div>
            <div class="criteria-item">
              <span class="criteria-label">Max Household Income:</span>
              <span class="criteria-val">PKR ${sch.maxIncomeLimit.toLocaleString()}/mo</span>
            </div>
            <div class="criteria-item">
              <span class="criteria-label">Grant Amount:</span>
              <span class="criteria-val" style="color: var(--secondary);">${SecurityModule.sanitizeHTML(sch.amount)}</span>
            </div>
            <div class="criteria-item">
              <span class="criteria-label">Application Deadline:</span>
              <span class="criteria-val" style="color: var(--warning);">${SecurityModule.sanitizeHTML(sch.deadline)}</span>
            </div>
          </div>
        </div>

        <div style="display: flex; gap: 0.75rem; margin-top: 1rem;">
          <button class="btn btn-primary btn-sm" style="flex: 1;" data-open-application="${SecurityModule.sanitizeHTML(sch.id)}">
            <i class="fa-solid fa-paper-plane"></i> Apply Now
          </button>
          <button class="btn btn-secondary btn-sm" data-check-eligibility="${SecurityModule.sanitizeHTML(sch.id)}" title="Check Rules">
            <i class="fa-solid fa-calculator"></i> Check Rules
          </button>
        </div>
      </div>
    `).join('');
  }

  function filterScholarships() {
    const query = searchInput ? searchInput.value.toLowerCase().trim() : '';
    const fieldVal = fieldFilter ? fieldFilter.value : '';
    const degreeVal = degreeFilter ? degreeFilter.value : '';
    const maxIncVal = incomeFilter ? parseInt(incomeFilter.value, 10) : 200000;

    state.filteredScholarships = SCHOLARSHIPS_DATA.filter(item => {
      const matchesQuery = item.title.toLowerCase().includes(query) || item.organization.toLowerCase().includes(query);
      const matchesField = !fieldVal || item.fieldOfStudy.includes(fieldVal) || item.fieldOfStudy === 'All Disciplines';
      const matchesDegree = !degreeVal || item.degreeLevel.includes(degreeVal);
      const matchesIncome = item.maxIncomeLimit <= maxIncVal || maxIncVal === 200000;

      return matchesQuery && matchesField && matchesDegree && matchesIncome;
    });

    renderScholarships(state.filteredScholarships);
  }

  if (searchInput) searchInput.addEventListener('input', filterScholarships);
  if (fieldFilter) fieldFilter.addEventListener('change', filterScholarships);
  if (degreeFilter) degreeFilter.addEventListener('change', filterScholarships);
  if (incomeFilter) {
    incomeFilter.addEventListener('input', (e) => {
      if (incomeValueDisplay) incomeValueDisplay.textContent = `PKR ${parseInt(e.target.value).toLocaleString()}`;
      filterScholarships();
    });
  }

  /* ==========================================================================
     4. Dynamic Rule-Based Eligibility Engine (Core SSD Requirement)
     ========================================================================== */
  function evaluateEligibilityEngine() {
    if (!inputEligCgpa || !inputEligIncome) return;

    const cgpa = Number(inputEligCgpa.value);
    const income = Number(inputEligIncome.value);
    const province = inputEligProvince ? inputEligProvince.value : 'Punjab';
    const discipline = inputEligDiscipline ? inputEligDiscipline.value : '';

    if (!inputEligCgpa.value || !inputEligIncome.value ||
        !Number.isFinite(cgpa) || cgpa < 0 || cgpa > 4 ||
        !Number.isFinite(income) || income < 0 || income > 5000000) {
      eligOutputBadge.className = 'status-badge-lg partial';
      eligOutputBadge.textContent = 'PROFILE INFORMATION REQUIRED';
      eligOutputDesc.textContent = 'Enter a valid CGPA (0-4) and monthly household income to evaluate eligibility.';
      if (eligMatchList) {
        eligMatchList.innerHTML = '<p style="font-size:0.85rem; color:var(--text-dim);">Complete your profile information to see matching scholarships.</p>';
      }
      return;
    }

    const matchesDiscipline = scholarship => {
      const field = String(scholarship.fieldOfStudy || '').toLowerCase();
      const selected = discipline.toLowerCase();
      if (!selected || field.includes('all disciplines') || field.includes(selected)) return true;
      if (field.includes('stem') && ['computer science', 'engineering', 'medicine'].includes(selected)) return true;
      if (field.includes('social sciences') && selected === 'business') return true;
      if (selected === 'computer science' && /\b(ai|it)\b/.test(field)) return true;
      return false;
    };

    let eligibleList = [];
    let partialList = [];

    SCHOLARSHIPS_DATA.forEach(sch => {
      const passCgpa = cgpa >= sch.minCGPA;
      const passIncome = income <= sch.maxIncomeLimit;
      const passProvince = sch.eligibleProvinces.includes('All Pakistan') || sch.eligibleProvinces.includes(province);
      const passDiscipline = matchesDiscipline(sch);

      if (passCgpa && passIncome && passProvince && passDiscipline) {
        eligibleList.push(sch);
      } else if (passCgpa && (passIncome || passProvince) && passDiscipline) {
        partialList.push(sch);
      }
    });

    if (eligibleList.length > 0) {
      eligOutputBadge.className = 'status-badge-lg eligible';
      eligOutputBadge.innerHTML = `<i class="fa-solid fa-circle-check"></i> ELIGIBLE FOR ${eligibleList.length} SCHOLARSHIPS`;
      eligOutputDesc.textContent = `Your CGPA, monthly income, domicile, and field of study satisfy all criteria for these scholarships.`;
    } else if (partialList.length > 0) {
      eligOutputBadge.className = 'status-badge-lg partial';
      eligOutputBadge.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> POTENTIALLY ELIGIBLE (${partialList.length})`;
      eligOutputDesc.textContent = 'You meet some criteria. Review each scholarship’s requirements before applying.';
    } else {
      eligOutputBadge.className = 'status-badge-lg ineligible';
      eligOutputBadge.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> NOT CURRENTLY ELIGIBLE`;
      eligOutputDesc.textContent = `Minimum required CGPA for active programs is 2.75. Keep up the academic progress!`;
    }

    // Render list of matched scholarships
    if (eligMatchList) {
      eligMatchList.innerHTML = eligibleList.map(item => `
        <div style="padding: 0.6rem 0.85rem; background: rgba(16, 185, 129, 0.1); border-left: 3px solid var(--accent); border-radius: 4px; font-size: 0.85rem; margin-bottom: 0.5rem; display: flex; justify-content: space-between; align-items: center;">
          <span><strong>${SecurityModule.sanitizeHTML(item.title)}</strong> (${SecurityModule.sanitizeHTML(item.amount)})</span>
          <button class="btn btn-accent btn-sm" data-open-application="${SecurityModule.sanitizeHTML(item.id)}">Apply</button>
        </div>
      `).join('') || '<p style="font-size:0.85rem; color:var(--text-dim);">No 100% matches found based on current rules.</p>';
    }

    SecurityModule.logEvent({
      actor: state.user ? state.user.email : 'guest_visitor',
      role: state.currentRole,
      action: 'ELIGIBILITY_RULE_EVALUATED',
      details: `CGPA: ${cgpa}, Income: PKR ${income}, Matched: ${eligibleList.length}`,
      type: 'INFO'
    });
  }

  // Bind input change events for instant dynamic calculation
  if (inputEligCgpa) inputEligCgpa.addEventListener('input', evaluateEligibilityEngine);
  if (inputEligIncome) inputEligIncome.addEventListener('input', evaluateEligibilityEngine);
  if (inputEligProvince) inputEligProvince.addEventListener('change', evaluateEligibilityEngine);
  if (inputEligDiscipline) inputEligDiscipline.addEventListener('change', evaluateEligibilityEngine);

  window.evaluateScholarshipEligibility = function(schId) {
    if (!authorizeRole('STUDENT', 'Eligibility evaluation')) return;
    const sch = SCHOLARSHIPS_DATA.find(s => s.id === schId);
    if (sch) {
      navigateTo('portal-view');
      inputEligCgpa.value = state.user.cgpa;
      inputEligIncome.value = state.user.income;
      evaluateEligibilityEngine();
      showToast(`Evaluated rules for ${sch.title}`, 'info');
    }
  };

  /* ==========================================================================
     5. Authentication & Security Form Interactions
     ========================================================================== */
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const passwordInput = document.getElementById('login-password');
  const togglePasswordBtn = document.getElementById('toggle-password-btn');
  const passwordStrengthFeedback = document.getElementById('password-strength-feedback');
  const authModeButtons = document.querySelectorAll('.auth-mode-btn');

  function toggleAuthMode(mode) {
    const loginVisible = mode === 'login';
    if (loginForm) loginForm.hidden = !loginVisible;
    if (registerForm) registerForm.hidden = loginVisible;
    authModeButtons.forEach(btn => {
      const isActive = btn.dataset.authMode === mode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  authModeButtons.forEach(button => {
    button.addEventListener('click', () => toggleAuthMode(button.dataset.authMode));
  });
  toggleAuthMode('login');

  function updatePasswordStrength() {
    if (!passwordInput || !passwordStrengthFeedback) return;
    if (!passwordInput.value) {
      passwordStrengthFeedback.textContent = '';
      passwordStrengthFeedback.hidden = true;
      return;
    }

    const result = SecurityModule.evaluatePasswordSecurity(passwordInput.value);
    passwordStrengthFeedback.textContent = `Password strength: ${result.label}. Use at least 8 characters with uppercase, lowercase, a number, and a symbol.`;
    passwordStrengthFeedback.dataset.strength = result.label;
    passwordStrengthFeedback.hidden = false;
  }

  if (passwordInput) {
    passwordInput.addEventListener('input', updatePasswordStrength);
  }

  // Toggle Password Visibility
  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
      const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
      passwordInput.setAttribute('type', type);
      togglePasswordBtn.innerHTML = type === 'password' ? '<i class="fa-solid fa-eye"></i>' : '<i class="fa-solid fa-eye-slash"></i>';
      
      SecurityModule.logEvent({
        actor: state.user ? state.user.email : 'guest_visitor',
        role: state.currentRole,
        action: 'AUTH_PASSWORD_TOGGLE',
        details: `Password field visibility toggled to ${type}`,
        type: 'INFO'
      });
    });
  }

  // Login Form Submission Handler
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (state.user) {
        showToast('Log out before signing in with another account.', 'warning');
        return;
      }

      const email = document.getElementById('login-email').value.trim().toLowerCase();
      const pass = passwordInput.value;
      if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !pass || pass.length > 128) {
        showToast('Enter a valid email address and a password of 1-128 characters.', 'danger');
        return;
      }

      try {
        const payload = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password: pass })
        });

        state.accessToken = payload.token;
        state.user = payload.user;
        state.currentRole = payload.user.role;

        if (payload.user.role === 'STUDENT') {
          inputEligCgpa.value = payload.user.cgpa ?? '';
          inputEligIncome.value = payload.user.income ?? '';
          inputEligProvince.value = payload.user.province ?? 'Punjab';
          inputEligDiscipline.value = payload.user.discipline ?? 'Computer Science';
          evaluateEligibilityEngine();
        }

        passwordInput.value = '';
        updatePasswordStrength();
        renderRoleDashboard();
        await loadUserDashboardData(payload.user.role);
        showToast(`Welcome, ${payload.user.name}. Your ${payload.user.role === 'STUDENT' ? 'student' : 'officer'} dashboard is ready.`, 'success');
        SecurityModule.logEvent({
          actor: payload.user.email,
          role: payload.user.role,
          action: 'AUTH_LOGIN_SUCCESS',
          details: `Authenticated backend account for ${payload.user.role}.`,
          type: 'AUTH'
        });
        navigateTo('portal-view');
      } catch (error) {
        showToast(error.message || 'Access denied: email or password is incorrect.', 'danger');
        SecurityModule.logEvent({
          actor: 'unknown_user',
          role: 'GUEST',
          action: 'AUTH_LOGIN_FAILED',
          details: 'Rejected invalid backend credentials.',
          type: 'WARN'
        });
        passwordInput.value = '';
        updatePasswordStrength();
      }
    });
  }

  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('register-name').value.trim();
      const email = document.getElementById('register-email').value.trim().toLowerCase();
      const password = document.getElementById('register-password').value;
      const confirmPassword = document.getElementById('register-confirm-password').value;
      const role = document.getElementById('register-role').value;

      if (!name || name.length < 2 || name.length > 80) {
        showToast('Full name must be between 2 and 80 characters.', 'danger');
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast('Please provide a valid email address.', 'danger');
        return;
      }

      if (password.length < 8 || password.length > 128) {
        showToast('Password must be between 8 and 128 characters long.', 'danger');
        return;
      }

      if (password !== confirmPassword) {
        showToast('Passwords do not match.', 'danger');
        return;
      }

      try {
        await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, confirmPassword, role })
        });

        registerForm.reset();
        toggleAuthMode('login');
        document.getElementById('login-email').value = email;
        showToast('Account created successfully. Please sign in.', 'success');
      } catch (error) {
        showToast(error.message || 'Unable to create the account.', 'danger');
      }
    });
  }

  /* ==========================================================================
     6. File Upload & Document Security Sandbox
     ========================================================================== */
  const dropZone = document.getElementById('document-drop-zone');
  const fileInput = document.getElementById('file-upload-input');
  const fileListContainer = document.getElementById('uploaded-files-container');

  if (fileListContainer) {
    fileListContainer.addEventListener('click', event => {
      const button = event.target.closest('[data-remove-document]');
      if (button) window.removeDocument(button.dataset.removeDocument);
    });
  }

  if (dropZone && fileInput) {
    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      Array.from(e.dataTransfer.files).forEach(handleFileSelection);
    });

    fileInput.addEventListener('change', (e) => {
      Array.from(e.target.files).forEach(handleFileSelection);
    });
  }

  function handleFileSelection(file) {
    if (!authorizeRole('STUDENT', 'Document upload')) {
      if (fileInput) fileInput.value = '';
      return;
    }
    if (state.uploadedDocuments.length >= 5) {
      showToast('A maximum of 5 documents may be attached to one application.', 'warning');
      if (fileInput) fileInput.value = '';
      return;
    }
    const result = SecurityModule.validateFileUpload(file);

    if (!result.valid) {
      if (result.securityAlert) {
        alert(result.message); // High priority alert for malicious file block
      }
      showToast(result.message, 'danger');
      if (fileInput) fileInput.value = '';
      return;
    }

    const docObj = {
      id: `DOC-${crypto.randomUUID()}`,
      name: file.name,
      size: result.sizeFormatted,
      type: file.type || 'application/pdf',
      status: 'CLIENT_CHECKED',
      uploadTime: new Date().toLocaleTimeString(),
      file
    };

    state.uploadedDocuments.push(docObj);
    renderUploadedDocuments();
    if (fileInput) fileInput.value = '';
    showToast(`Document '${file.name}' passed the local file checks and is ready to submit.`, 'success');

    SecurityModule.logEvent({
      actor: state.user ? state.user.email : 'guest_visitor',
      role: state.currentRole,
      action: 'DOC_UPLOAD_VALIDATED',
      details: `Passed client sandbox inspection: ${file.name} (${result.sizeFormatted})`,
      type: 'SUCCESS'
    });
  }

  function renderUploadedDocuments() {
    if (!fileListContainer) return;

    if (state.uploadedDocuments.length === 0) {
      fileListContainer.innerHTML = '<p style="font-size:0.85rem; color:var(--text-dim);">No documents uploaded yet. (Allowed: .PDF, .PNG, .JPG)</p>';
      return;
    }

    fileListContainer.innerHTML = state.uploadedDocuments.map(doc => `
      <div class="file-item">
        <div class="file-info">
          <i class="fa-solid fa-file-pdf" style="color: var(--secondary); font-size: 1.2rem;"></i>
          <div>
            <strong>${SecurityModule.sanitizeHTML(doc.name)}</strong>
            <div style="font-size: 0.75rem; color: var(--text-dim);">${doc.size} • Uploaded at ${doc.uploadTime}</div>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <span class="file-security-tag"><i class="fa-solid fa-shield-check"></i> Ready to submit</span>
          <button class="btn btn-danger btn-sm" data-remove-document="${SecurityModule.sanitizeHTML(doc.id)}"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    `).join('');
  }

  window.removeDocument = function(docId) {
    if (!authorizeRole('STUDENT', 'Document removal')) return;
    state.uploadedDocuments = state.uploadedDocuments.filter(d => d.id !== docId);
    renderUploadedDocuments();
    showToast('Document removed.', 'info');
  };

  /* ==========================================================================
     7. Application Submission & Modal Management
     ========================================================================== */
  let activeApplyingScholarship = null;

  window.openApplicationModal = function(schId) {
    if (!authorizeRole('STUDENT', 'Application submission')) return;
    const sch = SCHOLARSHIPS_DATA.find(s => s.id === schId);
    if (!sch) return;

    activeApplyingScholarship = sch;
    const modalTitle = document.getElementById('modal-scholarship-title');
    const modalDesc = document.getElementById('modal-scholarship-desc');
    const applicantName = document.getElementById('modal-applicant-name');
    const applicantCnic = document.getElementById('modal-applicant-cnic');

    if (modalTitle) modalTitle.textContent = sch.title;
    if (modalDesc) modalDesc.textContent = `${sch.organization} • Grant: ${sch.amount}`;
    if (applicantName) applicantName.value = state.user.name;
    if (applicantCnic) applicantCnic.value = state.user.cnic;

    applicationModal.classList.add('active');

    SecurityModule.logEvent({
      actor: state.user ? state.user.email : 'guest_visitor',
      role: state.currentRole,
      action: 'APPLICATION_DRAFT_OPEN',
      details: `Initiated application draft for ${schId}`,
      type: 'INFO'
    });
  };

  window.closeModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
  };

  const submitAppBtn = document.getElementById('submit-application-btn');
  if (submitAppBtn) {
    submitAppBtn.addEventListener('click', async () => {
      if (!authorizeRole('STUDENT', 'Application submission')) return;
      if (state.uploadedDocuments.length === 0) {
        showToast('Please attach at least 1 required document before submitting.', 'warning');
        return;
      }
      if (!activeApplyingScholarship) {
        showToast('Please select a scholarship before submitting.', 'warning');
        return;
      }
      try {
        const cgpa = Number(state.user.cgpa || 0);
        const income = Number(state.user.income || 0);
        const formData = new FormData();
        formData.append('scholarshipId', activeApplyingScholarship.id);
        formData.append('cgpa', String(cgpa));
        formData.append('income', String(income));
        formData.append('note', 'Application submitted through the scholarship portal.');
        state.uploadedDocuments.forEach(document => formData.append('documents', document.file, document.name));
        const payload = await apiRequest('/api/applications', {
          method: 'POST',
          body: formData
        });
        state.uploadedDocuments = [];
        renderUploadedDocuments();
        await loadUserDashboardData('STUDENT');
        closeModal('application-modal');
        showToast(`Application ${payload.id} submitted successfully!`, 'success');
        SecurityModule.logEvent({
          actor: state.user.email,
          role: state.currentRole,
          action: 'APPLICATION_SUBMIT_SUCCESS',
          details: `Submitted application ${payload.id} with ${payload.documents.length} document attachments.`,
          type: 'SUCCESS'
        });
      } catch (error) {
        showToast(error.message || 'The application could not be submitted.', 'danger');
      }
    });
  }

  function renderApplicationDocuments(application) {
    const documents = Array.isArray(application.documents) ? application.documents : [];
    if (documents.length === 0) return '<p class="application-documents">No documents attached.</p>';
    return `
      <div class="application-documents">
        <strong>Attached documents (${documents.length})</strong>
        ${documents.map(doc => `
          <button class="btn btn-secondary btn-sm"
                  data-download-document="${SecurityModule.sanitizeHTML(doc.id)}"
                  data-application-id="${SecurityModule.sanitizeHTML(application.id)}"
                  data-document-name="${SecurityModule.sanitizeHTML(doc.name)}">
            <i class="fa-solid fa-download"></i> ${SecurityModule.sanitizeHTML(doc.name)}
          </button>
        `).join('')}
      </div>
    `;
  }

  async function downloadApplicationDocument(applicationId, documentId, fileName) {
    const token = state.accessToken;
    if (!apiBaseUrl || !token) throw new Error('Sign in before downloading application documents.');
    const response = await fetch(
      `${apiBaseUrl}/api/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(documentId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!response.ok) {
      const message = await response.text();
      let payload;
      try { payload = message ? JSON.parse(message) : null; } catch { payload = null; }
      throw new Error(payload?.message || 'Unable to download this document.');
    }

    const objectUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-download-document]');
    if (!button) return;
    downloadApplicationDocument(
      button.dataset.applicationId,
      button.dataset.downloadDocument,
      button.dataset.documentName
    ).catch(error => showToast(error.message || 'Unable to download this document.', 'danger'));
  });

  function renderMyApplications() {
    const container = document.getElementById('my-applications-list');
    if (!container) return;

    if (!state.user || state.user.role !== 'STUDENT') {
      container.replaceChildren();
      return;
    }

    const applications = state.myApplications.filter(app => app.applicantEmail === state.user.email);
    if (applications.length === 0) {
      container.innerHTML = '<p>No active applications found.</p>';
      return;
    }

    container.innerHTML = applications.map(app => `
      <div style="background: var(--bg-card); border: 1px solid var(--border-glass); border-radius: var(--radius-md); padding: 1.25rem; margin-bottom: 1rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
        <div>
          <span class="status-badge-lg ${app.status === 'Approved' ? 'eligible' : app.status === 'Rejected' ? 'ineligible' : 'partial'}" style="font-size: 0.75rem; padding: 0.2rem 0.6rem;">${SecurityModule.sanitizeHTML(app.status)}</span>
          <h4 style="margin-top: 0.5rem;">${SecurityModule.sanitizeHTML(app.scholarshipTitle)}</h4>
          <div style="font-size: 0.8rem; color: var(--text-dim);">Application Ref: ${SecurityModule.sanitizeHTML(app.id)} • Submitted: ${SecurityModule.sanitizeHTML(app.appliedDate)}</div>
          ${renderApplicationDocuments(app)}
        </div>
        <div>
          <button class="btn btn-secondary btn-sm" data-receipt-id="${SecurityModule.sanitizeHTML(app.id)}">
            <i class="fa-solid fa-shield-halved"></i> Audit Receipt
          </button>
          <button class="btn btn-danger btn-sm" data-delete-app-id="${SecurityModule.sanitizeHTML(app.id)}" style="margin-left:0.5rem;">
            <i class="fa-solid fa-trash"></i> Delete
          </button>
        </div>
      </div>
    `).join('');
  }

  if (document.getElementById('my-applications-list')) {
    document.getElementById('my-applications-list').addEventListener('click', (event) => {
      const receiptButton = event.target.closest('[data-receipt-id]');
      if (receiptButton) window.viewAuditReceipt(receiptButton.dataset.receiptId);
      const deleteButton = event.target.closest('[data-delete-app-id]');
      if (deleteButton) window.deleteApplication(deleteButton.dataset.deleteAppId);
    });
  }

  window.deleteApplication = async function(appId) {
    if (!authorizeRole('STUDENT', 'Application deletion')) return;
    if (!window.confirm(`Delete application ${appId}? This action cannot be undone.`)) return;
    try {
      await apiRequest(`/api/applications/${encodeURIComponent(appId)}`, { method: 'DELETE' });
      await loadUserDashboardData('STUDENT');
      showToast(`Application ${appId} was deleted.`, 'success');
    } catch (error) {
      showToast(error.message || 'Unable to delete the application.', 'danger');
    }
  };

  function renderReviewApplications() {
    if (!reviewApplicationsList) return;
    if (!state.user || state.user.role !== 'OFFICER') {
      reviewApplicationsList.replaceChildren();
      return;
    }
    if (state.myApplications.length === 0) {
      reviewApplicationsList.innerHTML = '<p>No applications are waiting for review.</p>';
      return;
    }

    reviewApplicationsList.innerHTML = state.myApplications.map(app => `
      <article class="review-application-card">
        <div>
          <span class="status-badge-lg ${app.status === 'Approved' ? 'eligible' : app.status === 'Rejected' ? 'ineligible' : 'partial'}">${SecurityModule.sanitizeHTML(app.status)}</span>
          <h3>${SecurityModule.sanitizeHTML(app.scholarshipTitle)}</h3>
          <p>Application: ${SecurityModule.sanitizeHTML(app.id)} · Applicant: ${SecurityModule.sanitizeHTML(app.applicantName)} · CNIC: ${SecurityModule.sanitizeHTML(SecurityModule.maskCNIC(app.applicantCnic))}</p>
          <p>${app.documentsVerified} document(s) · Submitted: ${SecurityModule.sanitizeHTML(app.appliedDate)}</p>
          ${renderApplicationDocuments(app)}
        </div>
        <div class="review-actions" aria-label="Update application status">
          <button class="btn btn-secondary btn-sm" data-application-id="${SecurityModule.sanitizeHTML(app.id)}" data-next-status="Under Review">Under Review</button>
          <button class="btn btn-accent btn-sm" data-application-id="${SecurityModule.sanitizeHTML(app.id)}" data-next-status="Approved">Approve</button>
          <button class="btn btn-danger btn-sm" data-application-id="${SecurityModule.sanitizeHTML(app.id)}" data-next-status="Rejected">Reject</button>
        </div>
      </article>
    `).join('');
  }

  if (reviewApplicationsList) {
    reviewApplicationsList.addEventListener('click', (event) => {
      const statusButton = event.target.closest('[data-application-id][data-next-status]');
      if (statusButton) {
        window.updateApplicationStatus(statusButton.dataset.applicationId, statusButton.dataset.nextStatus);
      }
    });
  }

  window.updateApplicationStatus = async function(appId, nextStatus) {
    if (!authorizeRole('OFFICER', 'Application status updates')) return;
    const allowedStatuses = ['Under Review', 'Approved', 'Rejected'];
    if (!allowedStatuses.includes(nextStatus)) {
      showToast('Unable to update this application with the requested status.', 'danger');
      return;
    }
    try {
      await apiRequest(`/api/applications/${encodeURIComponent(appId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      await loadUserDashboardData('OFFICER');
      showToast(`Application ${appId} marked ${nextStatus}.`, 'success');
      SecurityModule.logEvent({
        actor: state.user.email,
        role: state.currentRole,
        action: 'APPLICATION_STATUS_UPDATED',
        details: `Updated ${appId} to ${nextStatus}.`,
        type: 'SUCCESS'
      });
    } catch (error) {
      showToast(error.message || 'Unable to update application status.', 'danger');
    }
  };

  window.viewAuditReceipt = function(appId) {
    if (!state.user) {
      authorizeRole('STUDENT', 'Audit receipt access');
      return;
    }
    const application = state.myApplications.find(app => app.id === appId);
    if (!application || (state.user.role === 'STUDENT' && application.applicantEmail !== state.user.email)) {
      showToast('Access Denied: that application receipt is not available to this account.', 'danger');
      return;
    }
    alert(`ScholarAssist Application Receipt\n=====================================\nApplication ID: ${application.id}\nCurrent status: ${application.status}\nIntegrity value:\n${application.hash}\n\nThis receipt references the server-stored application record.`);
  };

  /* ==========================================================================
     8. Live Security Audit Monitor Renderer
     ========================================================================== */
  window.renderAuditLogs = function() {
    if (!auditLogsContainer) return;

    auditLogsContainer.innerHTML = INITIAL_AUDIT_LOGS.map(log => `
      <div class="audit-log-entry ${SecurityModule.sanitizeHTML(log.type)}">
        <span>${SecurityModule.sanitizeHTML(log.timestamp)}</span>
        <span style="color: var(--secondary); font-weight: 600;">[${SecurityModule.sanitizeHTML(log.role)}]</span>
        <span><strong>${SecurityModule.sanitizeHTML(log.action)}</strong>: ${SecurityModule.sanitizeHTML(log.details)}</span>
        <span style="text-align: right; color: var(--text-dim);">${SecurityModule.sanitizeHTML(log.actor)}</span>
      </div>
    `).join('');
  };

  function renderWSES() {
    if (!wsesComponentsBody) return;
    const rankedComponents = WSESModule.rankComponents(state.wsesComponents);
    const overallScore = WSESModule.calculateOverallScore(rankedComponents);

    wsesOverallScore.textContent = overallScore.toFixed(1);
    wsesOverallRisk.textContent = WSESModule.getRiskLevel(overallScore);
    wsesOverallRisk.className = `wses-risk wses-risk-${WSESModule.getRiskLevel(overallScore).toLowerCase().replace(/\s+/g, '-')}`;
    wsesComponentsBody.innerHTML = rankedComponents.map(component => {
      const riskClass = component.riskLevel.toLowerCase().replace(/\s+/g, '-');
      const ratings = ['severity', 'occurrence', 'detection'].map(rating => `
        <select data-wses-component="${SecurityModule.sanitizeHTML(component.id)}"
                data-wses-rating="${rating}"
                aria-label="${SecurityModule.sanitizeHTML(component.id)} ${rating} rating">
          ${Array.from({ length: 10 }, (_, index) => index + 1).map(value => `
            <option value="${value}"${component[rating] === value ? ' selected' : ''}>${value}</option>
          `).join('')}
        </select>
      `);

      return `
        <tr>
          <td><strong>#${component.rank}</strong></td>
          <td><strong>${SecurityModule.sanitizeHTML(component.id)} — ${SecurityModule.sanitizeHTML(component.name)}</strong></td>
          <td>${ratings[0]}</td>
          <td>${ratings[1]}</td>
          <td>${ratings[2]}</td>
          <td><strong>${component.score.toFixed(1)}</strong></td>
          <td><span class="wses-risk wses-risk-${riskClass}">${SecurityModule.sanitizeHTML(component.riskLevel)}</span></td>
          <td>${SecurityModule.sanitizeHTML(component.rationale)}</td>
        </tr>
      `;
    }).join('');
  }

  if (wsesComponentsBody) {
    wsesComponentsBody.addEventListener('change', event => {
      const ratingInput = event.target.closest('[data-wses-component][data-wses-rating]');
      if (!ratingInput) return;
      const component = state.wsesComponents.find(item => item.id === ratingInput.dataset.wsesComponent);
      if (!component) {
        console.error('WSES rating referenced an unknown architecture component.');
        return;
      }
      component[ratingInput.dataset.wsesRating] = Number(ratingInput.value);
      renderWSES();
    });
  }

  /* ==========================================================================
     9. Notification Toast Utility
     ========================================================================== */
  function showToast(message, type = 'info') {
    let toastContainer = document.querySelector('.toast-container');
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.className = 'toast-container';
      document.body.appendChild(toastContainer);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = 'fa-info-circle';
    if (type === 'success') icon = 'fa-circle-check';
    if (type === 'danger') icon = 'fa-triangle-exclamation';
    if (type === 'warning') icon = 'fa-circle-exclamation';

    toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${SecurityModule.sanitizeHTML(message)}</span>`;
    toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  /* ==========================================================================
     Initial App Boot
     ========================================================================== */
  renderScholarships(state.filteredScholarships);
  evaluateEligibilityEngine();
  renderRoleDashboard();
  renderUploadedDocuments();
  window.renderAuditLogs();
  renderWSES();
});
