import {
  fetchCurrentUser,
  loginUser,
  signupUser,
  logoutUser,
  fetchOrgUsage,
  submitRepoScan,
  fetchScanStatus,
  fetchScanFindings,
  fetchRecentRepos
} from './api.js';

import {
  renderAuthHeader,
  renderScanForm,
  renderScanProgress,
  renderScanSummary,
  renderFindingCard,
  renderEmptyFindings
} from './components.js';

// ─── State ───────────────────────────────────────────────────────────────────
let currentAuth = null; // { user: { email }, org: { id, name } }
let pollInterval = null;
let currentScanId = null;
let recentRepos = [];

// ─── Boot ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  renderInputPanel();
  setupGlobalEvents();
  await initAuth();
  await loadUsage();
});

// ─── Event Delegation (Guaranteed button click handling) ──────────────────────
function setupGlobalEvents() {
  document.addEventListener('click', (e) => {
    // Scan Button
    const scanBtn = e.target.closest('#scan-btn');
    if (scanBtn) {
      e.preventDefault();
      window.startScan();
      return;
    }

    // Modal Close
    const closeBtn = e.target.closest('#auth-modal-close') || (e.target.id === 'auth-modal');
    if (closeBtn) {
      window.closeAuthModal();
      return;
    }

    // Switch to Login / Signup in Modal
    const switchBtn = e.target.closest('[data-auth-switch]');
    if (switchBtn) {
      const mode = switchBtn.getAttribute('data-auth-switch');
      window.openAuthModal(mode);
      return;
    }

    // Auth Open Buttons in Navbar
    const loginBtn = e.target.closest('[data-action="login"]');
    if (loginBtn) {
      e.preventDefault();
      window.openAuthModal('login');
      return;
    }

    const signupBtn = e.target.closest('[data-action="signup"]');
    if (signupBtn) {
      e.preventDefault();
      window.openAuthModal('signup');
      return;
    }

    const logoutBtn = e.target.closest('[data-action="logout"]');
    if (logoutBtn) {
      e.preventDefault();
      window.handleLogout();
      return;
    }

    // View cached report button
    const viewReportBtn = e.target.closest('[data-action="view-cached-report"]');
    if (viewReportBtn) {
      e.preventDefault();
      const scanId = viewReportBtn.getAttribute('data-scan-id');
      if (scanId) {
        window.viewCachedReport(scanId);
      }
      return;
    }

    // Re-scan repository button
    const rescanBtn = e.target.closest('[data-action="rescan-repo"]');
    if (rescanBtn) {
      e.preventDefault();
      const repoUrl = rescanBtn.getAttribute('data-repo-url');
      if (repoUrl) {
        window.rescanRepo(repoUrl);
      }
      return;
    }
  });

  // Enter key support for Scan Input
  document.addEventListener('keydown', (e) => {
    if (e.target && e.target.id === 'repo-url-input' && e.key === 'Enter') {
      e.preventDefault();
      window.startScan();
    }
  });
}

// ─── Auth Initialization & State ─────────────────────────────────────────────
async function initAuth() {
  try {
    const data = await fetchCurrentUser();
    if (data && data.user) {
      currentAuth = {
        user: data.user,
        org: data.org || null
      };
      await loadRecentRepos();
    } else {
      currentAuth = null;
      recentRepos = [];
    }
  } catch {
    currentAuth = null;
    recentRepos = [];
  }
  updateAuthUI();
  renderInputPanel();
}

function updateAuthUI() {
  const container = document.getElementById('auth-header');
  if (container) {
    container.innerHTML = renderAuthHeader(currentAuth);
  }
}

// ─── Auth Modal Management ───────────────────────────────────────────────────
window.openAuthModal = function (mode = 'login') {
  const modal = document.getElementById('auth-modal');
  const content = document.getElementById('auth-modal-content');
  if (!modal || !content) return;

  const isLogin = mode === 'login';

  content.innerHTML = `
    <h2 class="text-xl font-bold text-slate-100 mb-1">
      ${isLogin ? 'Welcome Back' : 'Create an Account'}
    </h2>
    <p class="text-xs text-slate-400 mb-5">
      ${isLogin ? 'Log in with your email and password to start scanning.' : 'Sign up to analyze codebases and auto-create your organization.'}
    </p>

    <form id="auth-form" class="space-y-4">
      <div>
        <label class="block text-xs font-medium text-slate-300 mb-1">Email Address</label>
        <input
          id="auth-email"
          type="email"
          required
          placeholder="developer@example.com"
          class="w-full px-3 py-2 text-sm rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      <div>
        <label class="block text-xs font-medium text-slate-300 mb-1">Password</label>
        <input
          id="auth-password"
          type="password"
          required
          minlength="6"
          placeholder="•••••••• (min 6 characters)"
          class="w-full px-3 py-2 text-sm rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      <div id="auth-error-msg" class="text-xs text-red-400 hidden"></div>

      <button
        type="submit"
        id="auth-submit-btn"
        class="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm rounded-lg transition duration-150 shadow-md cursor-pointer"
      >
        ${isLogin ? 'Log In' : 'Sign Up'}
      </button>

      <div class="text-center pt-2 text-xs text-slate-400">
        ${isLogin ? `
          Don't have an account yet?
          <button type="button" data-auth-switch="signup" onclick="window.openAuthModal('signup')" class="text-indigo-400 hover:text-indigo-300 font-medium underline cursor-pointer">Sign up</button>
        ` : `
          Already have an account?
          <button type="button" data-auth-switch="login" onclick="window.openAuthModal('login')" class="text-indigo-400 hover:text-indigo-300 font-medium underline cursor-pointer">Log in</button>
        `}
      </div>
    </form>
  `;

  // Attach submit handler to modal form
  const form = document.getElementById('auth-form');
  if (form) {
    form.addEventListener('submit', (e) => window.submitAuthForm(e, mode));
  }

  modal.classList.remove('hidden');
  setTimeout(() => document.getElementById('auth-email')?.focus(), 100);
};

window.closeAuthModal = function () {
  const modal = document.getElementById('auth-modal');
  if (modal) modal.classList.add('hidden');
};

window.submitAuthForm = async function (e, mode) {
  if (e && e.preventDefault) e.preventDefault();

  const errorEl = document.getElementById('auth-error-msg');
  const btn = document.getElementById('auth-submit-btn');
  const email = document.getElementById('auth-email')?.value?.trim();
  const password = document.getElementById('auth-password')?.value;

  if (errorEl) {
    errorEl.textContent = '';
    errorEl.classList.add('hidden');
  }

  if (!email || !password) {
    showModalError('Please provide both email and password.');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = mode === 'login' ? 'Logging in...' : 'Signing up...';
  }

  try {
    let result;
    if (mode === 'signup') {
      result = await signupUser({ email, password });
    } else {
      result = await loginUser({ email, password });
    }

    currentAuth = {
      user: result.user,
      org: result.org || null
    };

    updateAuthUI();
    await loadRecentRepos();
    renderInputPanel();
    window.closeAuthModal();
    await loadUsage();
  } catch (err) {
    showModalError(err.message || 'Authentication failed. Please check credentials.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = mode === 'login' ? 'Log In' : 'Sign Up';
    }
  }
};

function showModalError(msg) {
  const errorEl = document.getElementById('auth-error-msg');
  if (errorEl) {
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
  }
}

window.handleLogout = async function () {
  try {
    await logoutUser();
  } catch (err) {
    console.error('Logout error:', err.message);
  }
  currentAuth = null;
  recentRepos = [];
  updateAuthUI();
  await loadUsage();
  window.startNewScan();
};

// ─── Usage badge ──────────────────────────────────────────────────────────────
async function loadUsage() {
  const badge = document.getElementById('usage-badge');
  if (!badge) return;

  if (!currentAuth || !currentAuth.org?.id) {
    badge.innerText = 'Sign in to scan';
    return;
  }

  try {
    const data = await fetchOrgUsage(currentAuth.org.id);
    badge.innerText = `${data.name || 'Org'}: ${data.scansUsedThisMonth} / ${data.monthlyScanLimit} scans`;
  } catch {
    badge.innerText = `Org: ${currentAuth.org.name || 'Active'}`;
  }
}

// ─── Recent Repositories ──────────────────────────────────────────────────────
async function loadRecentRepos() {
  if (!currentAuth || !currentAuth.user) {
    recentRepos = [];
    return;
  }
  try {
    const data = await fetchRecentRepos();
    recentRepos = Array.isArray(data.repos) ? data.repos : [];
  } catch (err) {
    console.warn('[Recent repos load error]', err.message);
    recentRepos = [];
  }
}

// ─── Left panel: scan form ────────────────────────────────────────────────────
function renderInputPanel() {
  document.getElementById('pr-list').innerHTML = renderScanForm(recentRepos);
  const input = document.getElementById('repo-url-input');
  if (input) {
    input.focus();
  }
}

// ─── Start scan (called from button onclick, event delegation, or enter key) ──
window.startScan = async function () {
  // If not logged in, prompt auth modal
  if (!currentAuth || !currentAuth.user) {
    window.openAuthModal('login');
    showModalError('Please log in or sign up before scanning a repository.');
    return;
  }

  const input = document.getElementById('repo-url-input');
  const errorEl = document.getElementById('scan-error');
  const btn = document.getElementById('scan-btn');
  const repoUrl = input?.value?.trim();

  // Clear previous error
  if (errorEl) {
    errorEl.textContent = '';
    errorEl.classList.add('hidden');
  }

  if (!repoUrl) {
    showScanError('Paste a GitHub repo URL first.');
    return;
  }
  if (!repoUrl.includes('github.com')) {
    showScanError('Only GitHub URLs are supported (e.g. https://github.com/owner/repo).');
    return;
  }

  // Disable button while submitting
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Starting...';
  }

  try {
    const { scanId } = await submitRepoScan(repoUrl);
    currentScanId = scanId;

    // Show right panel as loading
    setFindingsHeader('Scanning repository...', 'Fetching files and running analysis...');
    document.getElementById('findings-container').innerHTML =
      '<div class="flex items-center justify-center p-12 text-slate-400 text-sm">Analyzing source files for vulnerabilities...</div>';
    document.getElementById('score-pill').classList.add('hidden');

    // Show progress in left panel
    document.getElementById('pr-list').innerHTML = renderScanProgress({ status: 'queued' });

    // Start polling
    startPolling(scanId);
  } catch (err) {
    if (err.message.includes('Unauthorized') || err.message.includes('log in') || err.message.includes('token')) {
      currentAuth = null;
      updateAuthUI();
      window.openAuthModal('login');
      showModalError('Your session has expired. Please log in again.');
    } else {
      showScanError(err.message || 'Failed to initiate scan.');
    }
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Scan';
    }
  }
};

// ─── Reset to new scan ────────────────────────────────────────────────────────
window.startNewScan = async function () {
  stopPolling();
  currentScanId = null;
  await loadRecentRepos();
  renderInputPanel();
  setFindingsHeader('Ready to scan', 'Enter a GitHub repo URL on the left and click Scan.');
  document.getElementById('findings-container').innerHTML =
    '<p class="text-slate-500 text-sm italic">No scan results yet.</p>';
  document.getElementById('score-pill').classList.add('hidden');
};

// ─── Instant cached report viewing (zero quota consumed) ─────────────────────
window.viewCachedReport = async function (scanId) {
  stopPolling();
  currentScanId = scanId;
  setFindingsHeader('Loading report...', 'Fetching cached analysis and security findings...');
  document.getElementById('findings-container').innerHTML =
    '<div class="flex items-center justify-center p-12 text-slate-400 text-sm">Loading cached security findings...</div>';
  document.getElementById('score-pill').classList.add('hidden');
  await loadResults(scanId);
};

// ─── Re-scan repository ──────────────────────────────────────────────────────
window.rescanRepo = function (repoUrl) {
  const input = document.getElementById('repo-url-input');
  if (input) {
    input.value = repoUrl;
  }
  window.startScan();
};

// ─── Polling ──────────────────────────────────────────────────────────────────
function startPolling(scanId) {
  stopPolling();
  pollInterval = setInterval(() => poll(scanId), 2500);
}

function stopPolling() {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

async function poll(scanId) {
  try {
    const status = await fetchScanStatus(scanId);

    // Update progress bar in left panel
    document.getElementById('pr-list').innerHTML = renderScanProgress(status);

    if (status.status === 'completed') {
      stopPolling();
      await loadResults(scanId);
      await loadUsage();
      await loadRecentRepos();
    } else if (status.status === 'failed') {
      stopPolling();
      setFindingsHeader('Scan failed', status.errorMessage || 'An error occurred during analysis.');
      document.getElementById('findings-container').innerHTML = `
        <div class="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          ${status.errorMessage || 'Scan failed. Check your GitHub token and repo URL.'}
        </div>`;
      await loadRecentRepos();
      renderInputPanel();
    }
  } catch (err) {
    console.error('[Poll error]', err.message);
  }
}

// ─── Load and render results ──────────────────────────────────────────────────
async function loadResults(scanId) {
  try {
    const { scan, findings } = await fetchScanFindings(scanId);

    // Left panel: show summary card
    document.getElementById('pr-list').innerHTML = renderScanSummary(scan);

    // Right panel header
    const fileCount = scan.scannedFiles ?? (findings.length ? 1 : 0);
    setFindingsHeader(
      `${scan.owner}/${scan.repo}`,
      `${findings.length} issue${findings.length !== 1 ? 's' : ''} found across ${fileCount} scanned file${fileCount !== 1 ? 's' : ''}`
    );

    // Score pill
    const scorePill = document.getElementById('score-pill');
    scorePill.textContent = `${scan.qualityScore ?? '--'}/100 Quality`;
    scorePill.className = `px-4 py-1.5 rounded-full font-bold text-sm border ${getScoreStyle(scan.qualityScore)}`;
    scorePill.classList.remove('hidden');

    // Findings list
    const container = document.getElementById('findings-container');
    if (!findings || !findings.length) {
      container.innerHTML = renderEmptyFindings();
    } else {
      container.innerHTML = findings.map(renderFindingCard).join('');
    }
  } catch (err) {
    setFindingsHeader('Error loading results', err.message);
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function setFindingsHeader(title, meta) {
  document.getElementById('active-pr-title').innerText = title;
  document.getElementById('active-pr-meta').innerText = meta;
}

function showScanError(msg) {
  const el = document.getElementById('scan-error');
  if (el) {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function getScoreStyle(score) {
  if (score >= 80) return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  if (score >= 60) return 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30';
  if (score >= 40) return 'bg-orange-500/15 text-orange-400 border-orange-500/30';
  return 'bg-red-500/15 text-red-400 border-red-500/30';
}
