  /* ---------- Profilbild ---------- */
  var avatarCustom = null, nameCustom = '';
  function nmKey() { return 'rs_name_' + (user ? user.id : ''); }
  function avKey() { return 'rs_avatar_' + (user ? user.id : ''); }
  function loadAvatarCache() { avatarCustom = null; nameCustom = ''; try { if (user) { var cv = localStorage.getItem(avKey()); avatarCustom = cv === 'none' ? '' : (cv || null); nameCustom = localStorage.getItem(nmKey()) || ''; } } catch (e) {} }
  function setAvCache(v) { try { if (v === null || v === undefined) localStorage.removeItem(avKey()); else localStorage.setItem(avKey(), v === '' ? 'none' : v); } catch (e) {} }
  /* Kein Name aus dem Google-/GitHub-Konto: nur eigener Anzeigename, sonst E-Mail */
  function displayName() { return nameCustom || (user ? user.email : ''); }
  function avatarUrl() {
    if (avatarCustom) return avatarCustom;
    if (avatarCustom === '') return ''; /* Bild bewusst entfernt: auch kein Google-/GitHub-Bild */
    var md = (user && user.user_metadata) || {};
    return md.avatar_url || md.picture || '';
  }
  function avatarHtml(size) {
    var u = avatarUrl(), st = 'width:' + size + 'px;height:' + size + 'px;border-radius:50%;flex:none;';
    if (u) return '<img src="' + esc(u) + '" alt="Profilbild" referrerpolicy="no-referrer" style="' + st + 'object-fit:cover;background:var(--surface-variant,#ddd)">';
    var ch = user && user.email ? user.email.charAt(0).toUpperCase() : '?';
    return '<span aria-hidden="true" style="' + st + 'display:inline-flex;align-items:center;justify-content:center;background:var(--sage,#7a9a7e);color:#fff;font-weight:600;font-size:' + Math.round(size * 0.45) + 'px">' + esc(ch) + '</span>';
  }
  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var S = 192, c = document.createElement('canvas'); c.width = c.height = S;
          var side = Math.min(img.width, img.height), sx = (img.width - side) / 2, sy = (img.height - side) / 2;
          var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, S, S);
          URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.85));
        } catch (e) { reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }
  async function saveProfile(av, nm) {
    var r = (av !== null || nm)
      ? await sb.from('user_data').upsert({ user_id: user.id, k: 'profile', v: { avatar: av, name: nm || '' }, updated_at: new Date().toISOString() })
      : await sb.from('user_data').delete().eq('k', 'profile');
    if (r.error) throw r.error;
    /* Anzeigename zusätzlich im Auth-Konto (display_name) speichern, damit z. B. die Adventsmail ihn lesen kann */
    try { await sb.auth.updateUser({ data: { display_name: nm || '', name: nm || '', full_name: nm || '' } }); } catch (e) {}
    avatarCustom = av; nameCustom = nm || '';
    setAvCache(av);
    try {
      if (nm) localStorage.setItem(nmKey(), nm); else localStorage.removeItem(nmKey());
    } catch (e) {}
    renderBtn(); render();
  }
  function saveAvatar(dataUrl) { return saveProfile(dataUrl, nameCustom); }
  function profileBlock() {
    return '<div style="display:flex;align-items:center;gap:14px">' + avatarHtml(64) +
      '<div style="display:flex;flex-direction:column;gap:6px;min-width:0"><div style="min-width:0;max-width:100%"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(displayName()) + '</b><div class="muted-note" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(user.email) + '</div></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px"><button type="button" class="btn btn-sm" onclick="RSAUTH.pickAvatar()">' + (avatarUrl() ? 'Bild ändern' : 'Profilbild festlegen') + '</button>' +
      (avatarUrl() ? '<button type="button" class="btn btn-sm" onclick="RSAUTH.removeAvatar()">Entfernen</button>' : '') + '</div></div>' +
      '<input id="acct-avatar-file" type="file" accept="image/*" style="display:none" onchange="RSAUTH.setAvatar(this)"></div>' +
      '<div class="field-group"><label class="field-label" for="acct-name">Anzeigename</label><div style="display:flex;gap:8px"><input id="acct-name" class="input-control" type="text" maxlength="40" autocomplete="nickname" placeholder="' + esc(user.email.split('@')[0]) + '" value="' + esc(nameCustom) + '" style="flex:1;min-width:0"><button type="button" class="btn" onclick="RSAUTH.saveName()">Speichern</button></div></div>';
  }

  /* ---------- Konto existiert nicht mehr (z. B. in Supabase gelöscht) ---------- */
  var aliveChecked = false, aliveAt = 0;
  async function checkAlive() {
    if (!sb || !user) return true;
    try {
      var r = await sb.auth.getUser();
      if (!r.error) {
        aliveChecked = true; aliveAt = Date.now();
        /* Änderungen durch den Admin (E-Mail-Code, Name …) stehen sonst nur im Server-Konto, nicht in der gespeicherten Sitzung */
        if (r.data && r.data.user && JSON.stringify(r.data.user.user_metadata || {}) !== JSON.stringify((user && user.user_metadata) || {})) { user = r.data.user; try { render(); } catch (e) {} }
        return true;
      }
      var st = r.error.status, code = r.error.code || '', m = r.error.message || '';
      /* Sitzung beendet (z. B. „Auf allen Geräten abmelden“): das ist kein gelöschtes Konto */
      if (r.error.name === 'AuthSessionMissingError' || code === 'session_not_found') { signedOut(); return false; }
      if (st === 401 || st === 403 || st === 404 || /user_not_found|session_not_found|bad_jwt/i.test(code) || /does not exist|user not found|session.*not.*found|invalid jwt/i.test(m)) {
        await accountGone(); return false;
      }
    } catch (e) {}
    return true;
  }
  /* von woanders abgemeldet: Hinweis zeigen (bei Weiterleitung erst auf der Anmeldeseite) */
  function signedOut() {
    if (!user) return;
    try { sessionStorage.setItem('rs_out', '1'); } catch (e) {}
    clearTimeout(pushTimer);
    loggedIn(null); view = 'login'; showOut();
  }
  function showOut() {
    if (GATE && !ON_LOGIN) return; var f = null; try { f = sessionStorage.getItem('rs_out'); } catch (e) {} if (!f) return;
    try { sessionStorage.removeItem('rs_out'); } catch (e) {}
    view = 'login'; RSAUTH.open(); setTimeout(function () { msg('Du wurdest abgemeldet.', 'warning'); }, 60);
  }
  async function accountGone() {
    try { sessionStorage.setItem('rs_gone', '1'); } catch (e) {}
    discardOwner = user ? user.id : null;
    try { if (user) { localStorage.removeItem(HK + '_' + user.id); localStorage.removeItem('rs_avatar_' + user.id); } } catch (e) {}
    clearTimeout(pushTimer);
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    loggedIn(null); view = 'login'; showGone();
  }
  function showGone() {
    if (GATE && !ON_LOGIN) return; var f = null; try { f = sessionStorage.getItem('rs_gone'); } catch (e) {} if (!f) return;
    try { sessionStorage.removeItem('rs_gone'); } catch (e) {}
    view = 'login'; RSAUTH.open(); setTimeout(function () { msg('Dein Konto existiert nicht mehr, deshalb wurdest du abgemeldet.', 'warning'); }, 60);
  }
  function methodsBlock() {
    var ids = (user && user.identities) || [], have = ids.map(function (i) { return i.provider; });
    if (hasEmailLogin() && have.indexOf('email') < 0 && user && user.email) { ids = ids.concat([{ provider: 'email', synthetic: true }]); have.push('email'); }
    var rows = ids.map(function (i) {
      return '<div' + (i.provider === 'github' ? ' class="rs-gh"' : '') + ' style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0"><span style="display:inline-flex;align-items:center;gap:8px">' + provIcon(i.provider) + provName(i.provider) + '</span>' +
        (ids.filter(function (x) { return !x.synthetic; }).length > 1 && !i.synthetic ? '<button type="button" class="btn btn-sm" onclick="RSAUTH.unlink(\'' + i.provider + '\')">Trennen</button>' : '') + '</div>';
    }).join('');
    var add = ['google', 'github'].concat(claudeOn() ? ['custom:claude'] : []).filter(function (k) { return have.map(normProv).indexOf(normProv(k)) < 0; }).map(function (k) {
      return '<button type="button" class="btn btn-sm' + (k === 'github' ? ' rs-gh' : '') + '" onclick="RSAUTH.link(\'' + k + '\')" style="display:inline-flex;align-items:center;gap:6px">' + provIcon(k) + provName(k) + ' verknüpfen</button>';
    }).join(' ');
    var addMail = (!hasEmailLogin() && user && user.email) ? '<div style="margin-top:10px"><span class="muted-note" style="display:block">E-Mail-Anmeldung hinzufügen: Lege ein Passwort für ' + esc(user.email) + ' fest, dann kannst du dich zusätzlich mit E-Mail und Passwort anmelden.</span>' + field('acct-addpw', 'Passwort (min. 8 Zeichen)', 'password', 'new-password') + '<button type="button" class="btn btn-sm" onclick="RSAUTH.addEmailLogin()">E-Mail &amp; Passwort hinzufügen</button></div>' : '';
    return '<div class="panel-subblock"><span class="label">Anmeldemethoden</span>' + rows + (add ? '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + add + '</div>' : '') + addMail + pkBlock() + '<div id="acct-qrm" style="margin-top:12px"></div></div>';
  }
  function markFresh() { try { sessionStorage.setItem('rs_fresh_login', '1'); } catch (e) {} }
  function consumeFresh() {
    try {
      if (user && sessionStorage.getItem('rs_fresh_login')) {
        sessionStorage.removeItem('rs_fresh_login');
        localStorage.removeItem(HK + '_' + user.id);
        freshSync = true;
      }
    } catch (e) {}
  }
  function getH() { try { return JSON.parse(localStorage.getItem(HK + '_' + (user ? user.id : '')) || '{}'); } catch (e) { return {}; } }
  function setH(h) { try { localStorage.setItem(HK + '_' + user.id, JSON.stringify(h)); } catch (e) {} }

  /* Meldungen als Pop-up (wie bei Supabase): oben eingeblendet, per Wischen oder Tippen wegschiebbar, verschwindet nach einigen Sekunden */
  function msg(text, kind) {
    var host = $('rs-toasts');
    if (!host) { host = document.createElement('div'); host.id = 'rs-toasts'; host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    if (!text) { host.innerHTML = ''; return; }
    var k = kind || 'info', t = document.createElement('div'); t.className = 'rs-toast ' + k; t.setAttribute('role', k === 'error' ? 'alert' : 'status'); t.textContent = text;
    var x0 = 0, y0 = 0, dx = 0, dy = 0, drag = false, tm = 0;
    function gone() { clearTimeout(tm); if (!t.parentNode) return; t.classList.add('out'); setTimeout(function () { if (t.parentNode) t.remove(); }, 200); }
    function arm() { clearTimeout(tm); tm = setTimeout(gone, k === 'error' || k === 'warning' ? 9000 : 5000); }
    t.addEventListener('pointerdown', function (e) { drag = true; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; clearTimeout(tm); try { t.setPointerCapture(e.pointerId); } catch (z) {} });
    t.addEventListener('pointermove', function (e) { if (!drag) return; dx = e.clientX - x0; dy = Math.min(0, e.clientY - y0); t.style.transition = 'none'; t.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; t.style.opacity = String(Math.max(0.2, 1 - Math.max(Math.abs(dx) / 220, Math.abs(dy) / 120))); });
    function up() { if (!drag) return; drag = false; if (Math.abs(dx) > 70 || dy < -35 || (Math.abs(dx) < 4 && dy === 0)) { gone(); return; } t.style.transition = ''; t.style.transform = ''; t.style.opacity = ''; arm(); }
    t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
    host.innerHTML = ''; host.appendChild(t); arm();
  }

