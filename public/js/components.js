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

// Format relative date (e.g. 2h ago, yesterday)
export function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffSec = Math.floor((now - date) / 1000);

  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString();
}

// Render the scan input form with optional recent repositories
export function renderScanForm(recentRepos = []) {
  const hasRecent = Array.isArray(recentRepos) && recentRepos.length > 0;

  const recentListHtml = hasRecent
    ? `
      <div class="mt-5 pt-4 border-t border-slate-700/60">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
            Recent Repositories
          </h3>
          <span class="text-[11px] text-slate-500">${recentRepos.length} available</span>
        </div>
        <div class="space-y-2.5">
          ${recentRepos.map(repo => {
            const scoreStyle = repo.qualityScore != null ? getScoreColor(repo.qualityScore) : 'bg-slate-800 text-slate-400 border-slate-700';
            return `
              <div class="p-3 rounded-lg bg-slate-900/70 border border-slate-700/70 hover:border-slate-600 transition space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <svg class="w-3.5 h-3.5 text-slate-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path>
                      </svg>
                      <span class="font-medium text-xs text-slate-200 truncate" title="${escapeHtml(repo.owner)}/${escapeHtml(repo.repo)}">
                        ${escapeHtml(repo.owner)}/${escapeHtml(repo.repo)}
                      </span>
                    </div>
                    <div class="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                      <span>${repo.findingsCount ?? 0} issue${repo.findingsCount === 1 ? '' : 's'}</span>
                      <span>•</span>
                      <span>${formatRelativeTime(repo.createdAt)}</span>
                    </div>
                  </div>
                  <span class="px-2 py-0.5 rounded text-[11px] font-bold border shrink-0 ${scoreStyle}">
                    ${repo.qualityScore != null ? `${repo.qualityScore}/100` : '--'}
                  </span>
                </div>
                <div class="flex items-center gap-2 pt-1 border-t border-slate-800/80">
                  <button
                    type="button"
                    data-action="view-cached-report"
                    data-scan-id="${escapeHtml(repo.scanId)}"
                    class="flex-1 py-1 px-2 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-indigo-200 rounded border border-slate-700 transition flex items-center justify-center gap-1 cursor-pointer"
                    title="View cached scan report instantly without using quota"
                  >
                    <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"></path>
                      <path d="M14 2v6h6"></path>
                      <line x1="16" y1="13" x2="8" y2="13"></line>
                      <line x1="16" y1="17" x2="8" y2="17"></line>
                    </svg>
                    View Report
                  </button>
                  <button
                    type="button"
                    data-action="rescan-repo"
                    data-repo-url="${escapeHtml(repo.repoUrl)}"
                    class="py-1 px-2 text-[11px] font-medium bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 rounded border border-indigo-500/30 transition flex items-center justify-center gap-1 cursor-pointer"
                    title="Re-run fresh scan"
                  >
                    <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 11-.57-8.38l5.67-5.67"></path>
                    </svg>
                    Re-scan
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `
    : '';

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
      ${recentListHtml}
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
