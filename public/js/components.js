// Severity color map
const SEVERITY_COLORS = {
  CRITICAL: 'bg-red-500/10 text-red-400 border-red-500/30',
  HIGH:     'bg-orange-500/10 text-orange-400 border-orange-500/30',
  MEDIUM:   'bg-yellow-500/10 text-yellow-400 border-yellow-500/30',
  LOW:      'bg-blue-500/10 text-blue-400 border-blue-500/30',
  critical: 'bg-red-500/10 text-red-400 border-red-500/30',
  high:     'bg-orange-500/10 text-orange-400 border-orange-500/30',
  medium:   'bg-yellow-500/10 text-yellow-400 border-yellow-500/30',
  low:      'bg-blue-500/10 text-blue-400 border-blue-500/30'
};

// Score color helper
export function getScoreColor(score) {
  if (score >= 80) return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  if (score >= 60) return 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30';
  if (score >= 40) return 'bg-orange-500/15 text-orange-400 border-orange-500/30';
  return 'bg-red-500/15 text-red-400 border-red-500/30';
}

// Render navbar auth section
export function renderAuthHeader(authData) {
  if (authData && authData.user) {
    const user = authData.user;
    const org = authData.org;
    const orgLabel = org?.name ? `(${org.name})` : '';

    return `
      <div class="flex items-center space-x-3">
        <span class="text-xs text-slate-300 font-medium hidden sm:inline" title="${escapeHtml(user.email)}">
          👤 ${escapeHtml(user.email)} <span class="text-indigo-400 font-semibold">${escapeHtml(orgLabel)}</span>
        </span>
        <button
          id="logout-btn"
          data-action="logout"
          onclick="window.handleLogout()"
          class="px-3 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium rounded-lg border border-slate-600 transition cursor-pointer"
        >
          Log out
        </button>
      </div>
    `;
  }

  return `
    <div class="flex items-center space-x-2">
      <button
        id="login-header-btn"
        data-action="login"
        onclick="window.openAuthModal('login')"
        class="px-3 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium rounded-lg border border-slate-600 transition cursor-pointer"
      >
        Log in
      </button>
      <button
        id="signup-header-btn"
        data-action="signup"
        onclick="window.openAuthModal('signup')"
        class="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition shadow-sm cursor-pointer"
      >
        Sign up
      </button>
    </div>
  `;
}

// Render the scan input form
export function renderScanForm() {
  return `
    <div class="p-5 rounded-xl bg-slate-800 border border-slate-700">
      <h2 class="text-base font-semibold text-slate-200 mb-1">Scan a GitHub Repository</h2>
      <p class="text-xs text-slate-400 mb-4">Enter any public GitHub repo URL to analyse its API code for security vulnerabilities and design issues.</p>
      <div class="flex gap-2">
        <input
          id="repo-url-input"
          type="url"
          placeholder="https://github.com/owner/repo"
          class="flex-1 px-3 py-2 text-sm rounded-lg bg-slate-900 border border-slate-600 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
        />
        <button
          id="scan-btn"
          data-action="scan"
          onclick="window.startScan()"
          class="px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors shadow-sm cursor-pointer"
        >
          Scan
        </button>
      </div>
      <p id="scan-error" class="text-xs text-red-400 mt-2 hidden"></p>
    </div>
  `;
}

// Render the live progress bar while scanning
export function renderScanProgress(status) {
  const { totalFiles = 0, scannedFiles = 0, status: state } = status;
  const pct = totalFiles > 0 ? Math.min(100, Math.round((scannedFiles / totalFiles) * 100)) : 0;

  const statusLabels = {
    queued:    'Queued — waiting to start...',
    fetching:  'Fetching repository file list...',
    analyzing: `Analysing files — ${scannedFiles} of ${totalFiles || '?'}`,
    completed: 'Analysis complete!',
    failed:    'Scan failed.'
  };

  return `
    <div class="p-5 rounded-xl bg-slate-800 border border-slate-700 space-y-3">
      <div class="flex items-center justify-between">
        <span class="text-sm font-medium text-slate-200">${statusLabels[state] || state}</span>
        <span class="text-xs text-slate-400">${pct}%</span>
      </div>
      <div class="w-full bg-slate-700 rounded-full h-1.5">
        <div
          class="bg-indigo-500 h-1.5 rounded-full transition-all duration-500"
          style="width: ${pct}%"
        ></div>
      </div>
      ${state === 'analyzing' ? `
        <p class="text-xs text-slate-400">Found <span class="text-indigo-400 font-semibold">${status.findingsCount || 0}</span> issue${(status.findingsCount || 0) === 1 ? '' : 's'} so far...</p>
      ` : ''}
    </div>
  `;
}

// Render a summary card after scan completes
export function renderScanSummary(scan) {
  const scoreColor = getScoreColor(scan.qualityScore ?? 0);
  const cappedInfo = scan.capped ? ` (capped at ${scan.scannedFiles} of ${scan.totalFound} source files)` : '';

  return `
    <div class="p-5 rounded-xl bg-slate-800 border border-slate-700 space-y-4">
      <div class="flex items-start justify-between">
        <div>
          <h2 class="text-base font-semibold text-slate-100">${escapeHtml(scan.owner)}/${escapeHtml(scan.repo)}</h2>
          <p class="text-xs text-slate-400 mt-0.5">${scan.scannedFiles} file${scan.scannedFiles === 1 ? '' : 's'} scanned · ${scan.findingsCount} issue${scan.findingsCount === 1 ? '' : 's'} found${cappedInfo}</p>
        </div>
        <span class="px-3 py-1 rounded-full text-sm font-bold border ${scoreColor}">
          ${scan.qualityScore ?? '--'}/100
        </span>
      </div>
      <button
        id="scan-another-btn"
        onclick="window.startNewScan()"
        class="text-xs text-indigo-400 hover:text-indigo-300 underline underline-offset-2 cursor-pointer"
      >
        ← Scan another repo
      </button>
    </div>
  `;
}

// Render individual PR list item
export function renderPRCard(pr) {
  return `
    <div data-pr="${pr.prNumber}" class="pr-card p-3 rounded-lg bg-slate-900/60 border border-slate-700/60 hover:border-indigo-500 cursor-pointer transition">
      <div class="flex justify-between items-start mb-1">
        <span class="font-medium text-slate-200">#${pr.prNumber} ${pr.repoName}</span>
        <span class="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">${pr.findingsCount} findings</span>
      </div>
      <p class="text-xs text-slate-400">Scanned ${new Date(pr.createdAt).toLocaleDateString()}</p>
    </div>
  `;
}

// Render finding detail card
export function renderFindingCard(finding) {
  const sevKey = String(finding.severity || 'medium').toUpperCase();
  const badgeStyle = SEVERITY_COLORS[sevKey] || SEVERITY_COLORS.MEDIUM;

  return `
    <div class="p-4 rounded-lg bg-slate-900 border border-slate-700/80 space-y-3">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2">
          <span class="px-2.5 py-0.5 rounded text-xs font-bold border ${badgeStyle}">
            ${sevKey}
          </span>
          <span class="text-xs text-slate-400 font-mono">${escapeHtml(finding.category || 'SECURITY')}</span>
        </div>
        <span class="text-xs text-slate-500 font-mono truncate max-w-[180px]" title="${escapeHtml(finding.filePath)}:${finding.lineNumber || 1}">
          ${escapeHtml(finding.filePath)}:${finding.lineNumber || 1}
        </span>
      </div>

      <h3 class="font-semibold text-slate-100">${escapeHtml(finding.title)}</h3>
      <p class="text-sm text-slate-300 leading-relaxed">${escapeHtml(finding.description)}</p>

      ${finding.suggestedFix ? `
        <div class="mt-2 bg-slate-950 p-3 rounded text-xs font-mono text-emerald-400 border border-slate-800 overflow-x-auto">
          <span class="text-slate-500 block mb-1 font-sans">// Suggested Fix</span>
          <pre><code>${escapeHtml(finding.suggestedFix)}</code></pre>
        </div>
      ` : ''}
    </div>
  `;
}

// Render empty state
export function renderEmptyFindings() {
  return `
    <div class="p-6 text-center text-emerald-400 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
      <div class="text-2xl mb-2">✓</div>
      <p class="font-medium">No issues detected</p>
      <p class="text-xs text-emerald-500/70 mt-1">This repo looks clean!</p>
    </div>
  `;
}

// XSS protection
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
