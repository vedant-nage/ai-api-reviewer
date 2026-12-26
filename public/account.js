(() => {
  const actions = document.querySelector('.acts');
  const guest = actions.querySelector("template").innerHTML;
  const notify = state => window.dispatchEvent(new CustomEvent('reviewer:account', {detail:state}));
  async function sync() {
    actions.replaceChildren();
    try {
      const response = await fetch('/api/v1/auth/me', {cache:'no-store'});
      if (response.status === 401) {
        actions.innerHTML = guest;
        notify({guest:true});
        return;
      }
      if (!response.ok) throw new Error();
      const {user} = await response.json();
      actions.innerHTML = '<details class="account"><summary class="b s f"><span></span> Account ▾</summary>' +
        '<div class="popover"><strong></strong><a href="/scan.html">Scanner</a>' +
        '<div class="recent">Loading reports…</div><button type="button">Sign out</button></div></details>';
      actions.querySelector('strong').textContent = user.email;
      actions.querySelector('span').textContent = user.email[0].toUpperCase();
      const logout = actions.querySelector('button');
      logout.onclick = async () => {
        logout.disabled = true;
        try {
          const result = await fetch('/api/v1/auth/logout', {method:'POST'});
          if (!result.ok) throw new Error();
          location.replace('/');
        } catch {
          logout.disabled = false;
          logout.textContent = 'Retry sign out';
        }
      };
      const list = actions.querySelector('.recent');
      try {
        const result = await fetch('/api/v1/repo/recent', {cache:'no-store'});
        if (!result.ok) throw new Error();
        const {repos} = await result.json();
        notify({repos});
        list.textContent = repos.length ? 'Your report' : '1 scan available';
        if (repos.length) {
          actions.querySelector('.popover > a').remove();
          for (const link of document.querySelectorAll('a.b[href="scan.html"]')) link.textContent = 'View report →';
        }
        for (const repo of repos.slice(0,1)) {
          const link = document.createElement('a');
          link.href = '/scan.html?scanId=' + encodeURIComponent(repo.scanId);
          link.textContent = repo.owner + '/' + repo.repo;
          list.append(link);
        }
      } catch { list.textContent = 'Report unavailable'; notify({error:true}); }
    } catch {
      notify({error:true});
      actions.innerHTML = '<button class="b s">Retry account</button>';
      actions.querySelector('button').onclick = sync;
    }
  }
  document.addEventListener('click', e => {
    if (!actions.contains(e.target)) actions.querySelector('details')?.removeAttribute('open');
  });
  document.addEventListener('keydown', e => {
    const menu = actions.querySelector('details[open]');
    if (menu && e.key === 'Escape') {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  sync();
})();
