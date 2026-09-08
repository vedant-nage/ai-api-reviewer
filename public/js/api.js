const BASE_URL = '/api/v1';

// --- Authentication API ---

export async function signupUser(credentials) {
  const res = await fetch(`${BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Signup failed');
  return data;
}

export async function loginUser(credentials) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Login failed');
  return data;
}

export async function logoutUser() {
  const res = await fetch(`${BASE_URL}/auth/logout`, {
    method: 'POST'
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Logout failed');
  return data;
}

export async function fetchCurrentUser() {
  try {
    const res = await fetch(`${BASE_URL}/auth/me`);
    if (!res.ok) return { authenticated: false, user: null };
    return await res.json();
  } catch {
    return { authenticated: false, user: null };
  }
}

// --- Existing PR/webhook flow ---

export async function fetchOrgUsage(orgId) {
  const res = await fetch(`${BASE_URL}/org/${orgId}/usage`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to fetch usage');
  }
  return res.json();
}

export async function fetchPullRequests(orgId) {
  const res = await fetch(`${BASE_URL}/org/${orgId}/scans`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to fetch scans');
  }
  return res.json();
}

export async function fetchFindingsForPR(prNumber) {
  const res = await fetch(`${BASE_URL}/scans/pr/${prNumber}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to fetch findings');
  }
  return res.json();
}

// --- Manual repo scan flow ---

/**
 * Submit a GitHub repo URL for scanning.
 * Returns { scanId, status }
 */
export async function submitRepoScan(repoUrl) {
  const res = await fetch(`${BASE_URL}/repo/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to start scan');
  return data;
}

/**
 * Poll the scan status. Returns:
 * { status, totalFiles, scannedFiles, findingsCount, qualityScore, errorMessage }
 */
export async function fetchScanStatus(scanId) {
  const res = await fetch(`${BASE_URL}/repo/scan/${scanId}/status`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to fetch scan status');
  }
  return res.json();
}

/**
 * Get the full findings for a completed scan
 */
export async function fetchScanFindings(scanId) {
  const res = await fetch(`${BASE_URL}/scans/${scanId}/findings`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to fetch scan findings');
  }
  return res.json();
}

/**
 * Fetch recently scanned repositories for the current user.
 * Returns { success: true, repos: [...] }
 */
export async function fetchRecentRepos() {
  const res = await fetch(`${BASE_URL}/repo/recent`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to fetch recent repositories');
  }
  return res.json();
}

