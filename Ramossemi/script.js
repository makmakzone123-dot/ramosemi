/* ═══════════════════════════════════════════════
   SAFEROUTE — app.js
   ═══════════════════════════════════════════════

   Change API_BASE to your backend URL if it's on
   a different origin, e.g. 'http://localhost:3000'
   Leave as '' when serving from the same Express server.
   ═══════════════════════════════════════════════ */

   const API_BASE = 'https://test-101-pyla.onrender.com';

   /* ══════════════════════════════════════
      STATE
   ══════════════════════════════════════ */
   let token          = null;
   let currentAdmin   = null;
   let allHazards     = [];
   let filteredHazards = [];
   let currentPage    = 1;
   const PER_PAGE     = 8;
   
   // Modal state
   let editingId         = null;
   let selectedModalSev  = null;
   let selectedModalRole = null;
   
   // Report form state
   let selectedSev  = null;
   let selectedRole = null;
   
   /* ══════════════════════════════════════
      HELPERS
   ══════════════════════════════════════ */
   const $ = id => document.getElementById(id);
   
   function api(path, options = {}) {
     const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
     if (token) headers['Authorization'] = `Bearer ${token}`;
     return fetch(`${API_BASE}${path}`, { ...options, headers });
   }
   
   function toast(type, msg) {
     const el = $('toast');
     $('toastMsg').textContent  = msg;
     $('toastIcon').textContent = type === 'success' ? '✓' : '✕';
     el.className = `toast ${type} show`;
     clearTimeout(el._timer);
     el._timer = setTimeout(() => el.classList.remove('show'), 3000);
   }
   
   function showError(elId, html) {
     $(elId).innerHTML = `<div class="error-msg">${html}</div>`;
   }
   
   function clearMsg(elId) {
     $(elId).innerHTML = '';
   }
   
   /* ══════════════════════════════════════
      AUTH — LOGIN / REGISTER / LOGOUT
   ══════════════════════════════════════ */
   function switchAuthTab(tab) {
     document.querySelectorAll('.login-tab').forEach((t, i) => {
       t.classList.toggle('active', tab === 'login' ? i === 0 : i === 1);
     });
     $('loginForm').style.display    = tab === 'login'    ? 'block' : 'none';
     $('registerForm').style.display = tab === 'register' ? 'block' : 'none';
   }
   
   async function doLogin() {
     clearMsg('loginError');
     const username = $('loginUser').value.trim();
     const password = $('loginPass').value;
     if (!username || !password) {
       showError('loginError', 'Please enter your username and password.');
       return;
     }
     try {
       const res = await api('/api/admin/login', {
         method: 'POST',
         body: JSON.stringify({ username, password }),
       });
       const data = await res.json();
       if (!data.success) { showError('loginError', data.error); return; }
       token        = data.token;
       currentAdmin = data.admin;
       initApp();
     } catch (e) {
       showError('loginError', 'Connection error. Is the server running?');
     }
   }
   
   async function doRegister() {
     clearMsg('regError');
     const body = {
       username:        $('regUser').value.trim(),
       password:        $('regPass').value,
       confirmPassword: $('regConfirm').value,
       name:            $('regName').value.trim(),
       role:            $('regRole').value,
     };
     try {
       const res  = await api('/api/admin/register', { method: 'POST', body: JSON.stringify(body) });
       const data = await res.json();
       if (!data.success) {
         showError('regError', (data.errors || [data.error]).join('<br>'));
         return;
       }
       $('regError').innerHTML = '<div class="success-msg">Account created! You can now sign in.</div>';
       switchAuthTab('login');
       $('loginUser').value = body.username;
     } catch (e) {
       showError('regError', 'Connection error.');
     }
   }
   
   async function doLogout() {
     try { await api('/api/admin/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
     token        = null;
     currentAdmin = null;
     allHazards   = [];
     $('loginScreen').style.display = 'flex';
     $('mainApp').style.display     = 'none';
     $('loginPass').value           = '';
   }
   
   /* ══════════════════════════════════════
      APP INIT
   ══════════════════════════════════════ */
   function initApp() {
     $('loginScreen').style.display = 'none';
     $('mainApp').style.display     = 'flex';
   
     // Sidebar identity
     const initials = currentAdmin.name
       .split(' ')
       .map(w => w[0])
       .join('')
       .slice(0, 2)
       .toUpperCase();
     $('sidebarAvatar').textContent = initials;
     $('sidebarName').textContent   = currentAdmin.name;
     $('sidebarRole').textContent   = currentAdmin.role;
   
     // Hide admin section for non-super-admins
     if (currentAdmin.role !== 'Super Admin') {
       $('accountsNav').style.display  = 'none';
       $('adminSection').style.display = 'none';
     } else {
       $('accountsNav').style.display  = '';
       $('adminSection').style.display = '';
     }
   
     navigate('dashboard');
   }
   
   /* ══════════════════════════════════════
      NAVIGATION
   ══════════════════════════════════════ */
   function navigate(page) {
     // Update sidebar active state
     document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
     document.querySelectorAll(`.nav-item[onclick="navigate('${page}')"]`)
       .forEach(el => el.classList.add('active'));
   
     // Show screen
     document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
     const scr = $(`screen-${page}`);
     if (scr) {
       scr.classList.add('active');
       scr.classList.add('fade-in');
       setTimeout(() => scr.classList.remove('fade-in'), 300);
     }
   
     // Load data for the screen
     if (page === 'dashboard') loadDashboard();
     if (page === 'hazards')   loadHazards();
     if (page === 'accounts')  loadAccounts();
     if (page === 'report')    resetReportForm();
   }
   
   /* ══════════════════════════════════════
      DASHBOARD
   ══════════════════════════════════════ */
   async function loadDashboard() {
     $('dashContent').innerHTML = '<div class="loading"><div class="spinner"></div> Loading stats...</div>';
     try {
       const res  = await api('/api/admin/stats');
       const data = await res.json();
       if (!data.success) {
         $('dashContent').innerHTML = '<div class="error-msg">Failed to load dashboard stats.</div>';
         return;
       }
       renderDashboard(data.data);
     } catch (e) {
       $('dashContent').innerHTML = '<div class="error-msg">Connection error.</div>';
     }
   }
   
   function renderDashboard(s) {
     const maxType  = Math.max(...Object.values(s.byType), 1);
     const maxSev   = Math.max(...s.bySeverity.map(b => b.count), 1);
     const CHART_H  = 68;
   
     const criticalBanner = s.critical.length
       ? `<div class="critical-banner">
            <div class="pulse"></div>
            <p><strong>${s.critical.length} critical hazard${s.critical.length > 1 ? 's' : ''} need attention</strong>
            — ${[...new Set(s.critical.map(h => h.schoolName))].join(', ')}</p>
          </div>`
       : '';
   
     const sevColors = { 1:'var(--accent)', 2:'var(--accent)', 3:'var(--warning)', 4:'var(--danger)', 5:'var(--danger)' };
   
     const sevBars = s.bySeverity.map(b => {
       const h = maxSev > 0 ? Math.max(4, Math.round(b.count / maxSev * CHART_H)) : 4;
       return `<div class="chart-bar-wrap">
         <div class="chart-bar-val">${b.count}</div>
         <div class="chart-bar" style="height:${h}px;background:${sevColors[b.severity]}"></div>
         <div class="chart-bar-label">Sev ${b.severity}</div>
       </div>`;
     }).join('');
   
     const typeRows = Object.entries(s.byType).map(([type, cnt]) => `
       <div class="type-row">
         <span>${type}</span>
         <div class="type-bar-bg"><div class="type-bar-fg" style="width:${Math.round(cnt / maxType * 100)}%"></div></div>
         <strong>${cnt}</strong>
       </div>`).join('');
   
     const criticalRows = s.critical.length
       ? s.critical.map(h => `<tr>
           <td><strong>${h.schoolName}</strong></td>
           <td>${h.hazardType}</td>
           <td>${sevDots(h.severity)}</td>
           <td>${h.reporterRole}</td>
           <td><div class="action-btns">
             <button class="icon-btn edit" onclick="openEditModal('${h.id}')" title="Edit">✎</button>
             <button class="icon-btn del"  onclick="deleteHazard('${h.id}')" title="Delete">✕</button>
           </div></td>
         </tr>`).join('')
       : `<tr><td colspan="5"><div class="empty-state"><div class="icon">✅</div><p>No critical open hazards — great job!</p></div></td></tr>`;
   
     $('dashContent').innerHTML = `
       ${criticalBanner}
       <div class="stats-grid">
         <div class="stat-card total">
           <div class="stat-label">Total Reports</div>
           <div class="stat-num">${s.total}</div>
           <div class="stat-sub">${s.totalAdmins} admin${s.totalAdmins !== 1 ? 's' : ''}</div>
         </div>
         <div class="stat-card open">
           <div class="stat-label">Open</div>
           <div class="stat-num" style="color:var(--danger)">${s.open}</div>
           <div class="stat-sub">Needs action</div>
         </div>
         <div class="stat-card prog">
           <div class="stat-label">In Progress</div>
           <div class="stat-num" style="color:var(--warning)">${s.inProgress}</div>
           <div class="stat-sub">Being handled</div>
         </div>
         <div class="stat-card res">
           <div class="stat-label">Resolved</div>
           <div class="stat-num" style="color:var(--success)">${s.resolved}</div>
           <div class="stat-sub">${s.resolutionRate}% rate</div>
         </div>
       </div>
   
       <div class="section-grid">
         <div class="mini-card">
           <h4>By Severity</h4>
           <div class="chart-wrap">${sevBars}</div>
         </div>
         <div class="mini-card">
           <h4>By Type</h4>
           ${typeRows || '<p style="font-size:13px;color:var(--muted)">No data yet.</p>'}
         </div>
       </div>
   
       <div class="table-wrap">
         <div class="table-header">
           <h3>Critical Open Hazards</h3>
           <span class="table-count">${s.critical.length} critical</span>
         </div>
         <table class="hazard-table">
           <thead><tr>
             <th>School</th><th>Type</th><th>Severity</th><th>Reporter</th><th>Actions</th>
           </tr></thead>
           <tbody>${criticalRows}</tbody>
         </table>
       </div>`;
   }
   
   /* ══════════════════════════════════════
      HAZARDS LIST
   ══════════════════════════════════════ */
   async function loadHazards() {
     try {
       const res  = await api('/api/hazards');
       const data = await res.json();
       if (!data.success) return;
       allHazards = data.data;
       filterHazards();
     } catch (e) {
       $('hazardTableBody').innerHTML = '<div class="error-msg" style="margin:20px">Connection error.</div>';
     }
   }
   
   function filterHazards() {
     const q    = ($('searchInput').value || '').toLowerCase();
     const st   = $('statusFilter').value;
     const sev  = $('severityFilter').value;
     const role = $('roleFilter').value;
   
     filteredHazards = allHazards.filter(h => {
       const searchStr = (h.schoolName + h.hazardType + (h.location.address || '')).toLowerCase();
       if (q    && !searchStr.includes(q))              return false;
       if (st   && h.status !== st)                     return false;
       if (sev  && h.severity !== parseInt(sev))        return false;
       if (role && h.reporterRole !== role)             return false;
       return true;
     });
   
     currentPage = 1;
     renderHazardTable();
   }
   
   function sevDots(n) {
     const dots = [1,2,3,4,5].map(i =>
       `<div class="sev-dot ${i <= n ? 'on' : 'off'}"></div>`
     ).join('');
     return `<div class="sev-bar"><div class="sev-dots">${dots}</div><span style="font-size:12px;color:var(--muted)">${n}</span></div>`;
   }
   
   function statusBadge(status) {
     if (status === 'Open')        return '<span class="badge badge-open">Open</span>';
     if (status === 'In-Progress') return '<span class="badge badge-prog">In Progress</span>';
     return '<span class="badge badge-res">Resolved</span>';
   }
   
   function formatDate(iso) {
     return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
   }
   
   function renderHazardTable() {
     const total = filteredHazards.length;
     $('hazardCount').textContent = `${total} report${total !== 1 ? 's' : ''}`;
   
     const start = (currentPage - 1) * PER_PAGE;
     const page  = filteredHazards.slice(start, start + PER_PAGE);
   
     if (!page.length) {
       $('hazardTableBody').innerHTML = `
         <div class="empty-state">
           <div class="icon">🔍</div>
           <p>No hazards match your filters.</p>
         </div>`;
       $('hazardPagination').innerHTML = '';
       return;
     }
   
     const rows = page.map(h => `
       <tr>
         <td>
           <strong>${h.schoolName}</strong>
           <small>${h.location.address || ''}</small>
         </td>
         <td>${h.hazardType}</td>
         <td>${sevDots(h.severity)}</td>
         <td>${statusBadge(h.status)}</td>
         <td>${h.reporterRole}</td>
         <td style="font-size:12px;color:var(--muted)">${formatDate(h.createdAt)}</td>
         <td>
           <div class="action-btns">
             <button class="icon-btn edit" onclick="openEditModal('${h.id}')" title="Edit">✎</button>
             <button class="icon-btn del"  onclick="deleteHazard('${h.id}')" title="Delete">✕</button>
           </div>
         </td>
       </tr>`).join('');
   
     $('hazardTableBody').innerHTML = `
       <table class="hazard-table">
         <thead>
           <tr>
             <th>School</th><th>Hazard Type</th><th>Severity</th>
             <th>Status</th><th>Reporter</th><th>Date</th><th>Actions</th>
           </tr>
         </thead>
         <tbody>${rows}</tbody>
       </table>`;
   
     renderPagination(total);
   }
   
   function renderPagination(total) {
     const pages = Math.ceil(total / PER_PAGE);
     if (pages <= 1) { $('hazardPagination').innerHTML = ''; return; }
   
     let html = `<span class="page-info">Page ${currentPage} of ${pages}</span>`;
     html += `<button class="page-btn" onclick="goPage(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''}>‹</button>`;
     for (let i = 1; i <= pages; i++) {
       html += `<button class="page-btn${i === currentPage ? ' active' : ''}" onclick="goPage(${i})">${i}</button>`;
     }
     html += `<button class="page-btn" onclick="goPage(${currentPage + 1})" ${currentPage === pages ? 'disabled' : ''}>›</button>`;
     $('hazardPagination').innerHTML = html;
   }
   
   function goPage(p) {
     const pages = Math.ceil(filteredHazards.length / PER_PAGE);
     if (p < 1 || p > pages) return;
     currentPage = p;
     renderHazardTable();
   }
   
   /* ══════════════════════════════════════
      HAZARD MODAL (create / edit)
   ══════════════════════════════════════ */
   function openCreateModal() {
     editingId = null; selectedModalSev = null; selectedModalRole = null;
     $('modalTitle').textContent       = 'New Hazard Report';
     $('modalSubmitBtn').textContent   = 'Create Report';
     $('editStatusWrap').style.display = 'none';
     $('mSchool').value = ''; $('mType').value = '';
     $('mAddr').value   = ''; $('mLat').value  = ''; $('mLng').value = '';
     document.querySelectorAll('#mSevPicker .sev-pick-btn').forEach(b => b.classList.remove('selected'));
     document.querySelectorAll('#mRolePicker .reporter-tab').forEach(b => b.classList.remove('selected'));
     clearMsg('modalError');
     $('hazardModal').classList.remove('hidden');
   }
   
   function openEditModal(id) {
     const h = allHazards.find(x => x.id === id);
     if (!h) return;
   
     editingId = id;
     selectedModalSev  = h.severity;
     selectedModalRole = h.reporterRole;
   
     $('modalTitle').textContent       = 'Edit Hazard Report';
     $('modalSubmitBtn').textContent   = 'Save Changes';
     $('editStatusWrap').style.display = 'block';
   
     $('mSchool').value = h.schoolName;
     $('mType').value   = h.hazardType;
     $('mAddr').value   = h.location.address || '';
     $('mLat').value    = h.location.lat;
     $('mLng').value    = h.location.lng;
     $('mStatus').value = h.status;
   
     document.querySelectorAll('#mSevPicker .sev-pick-btn')
       .forEach((b, i) => b.classList.toggle('selected', i + 1 === h.severity));
     document.querySelectorAll('#mRolePicker .reporter-tab')
       .forEach(b => b.classList.toggle('selected', b.textContent.includes(h.reporterRole)));
   
     clearMsg('modalError');
     $('hazardModal').classList.remove('hidden');
   }
   
   function closeModal() {
     $('hazardModal').classList.add('hidden');
   }
   
   function selectModalSev(n) {
     selectedModalSev = n;
     document.querySelectorAll('#mSevPicker .sev-pick-btn')
       .forEach((b, i) => b.classList.toggle('selected', i + 1 === n));
   }
   
   function selectModalRole(r) {
     selectedModalRole = r;
     document.querySelectorAll('#mRolePicker .reporter-tab')
       .forEach(b => b.classList.toggle('selected', b.textContent.includes(r)));
   }
   
   async function submitModal() {
     clearMsg('modalError');
   
     const body = {
       schoolName:   $('mSchool').value.trim(),
       hazardType:   $('mType').value.trim(),
       severity:     selectedModalSev,
       location: {
         lat:     parseFloat($('mLat').value),
         lng:     parseFloat($('mLng').value),
         address: $('mAddr').value.trim(),
       },
       reporterRole: selectedModalRole,
     };
     if (editingId) body.status = $('mStatus').value;
   
     const url    = editingId ? `/api/hazards/${editingId}` : '/api/hazards';
     const method = editingId ? 'PUT' : 'POST';
   
     try {
       const res  = await api(url, { method, body: JSON.stringify(body) });
       const data = await res.json();
       if (!data.success) {
         showError('modalError', (data.errors || [data.error]).join('<br>'));
         return;
       }
       closeModal();
       toast('success', editingId ? 'Hazard updated successfully' : 'Hazard created successfully');
   
       // Update local array
       if (editingId) {
         const idx = allHazards.findIndex(h => h.id === editingId);
         if (idx !== -1) allHazards[idx] = data.data;
       } else {
         allHazards.unshift(data.data);
       }
   
       filterHazards();
       if ($('screen-dashboard').classList.contains('active')) loadDashboard();
     } catch (e) {
       showError('modalError', 'Connection error.');
     }
   }
   
   async function deleteHazard(id) {
     if (!confirm('Delete this hazard report? This cannot be undone.')) return;
     try {
       const res  = await api(`/api/hazards/${id}`, { method: 'DELETE' });
       const data = await res.json();
       if (!data.success) { toast('error', 'Failed to delete report'); return; }
       toast('success', 'Report deleted');
       allHazards = allHazards.filter(h => h.id !== id);
       filterHazards();
       if ($('screen-dashboard').classList.contains('active')) loadDashboard();
     } catch (e) {
       toast('error', 'Connection error');
     }
   }
   
   /* ══════════════════════════════════════
      PUBLIC REPORT FORM
   ══════════════════════════════════════ */
   function selectSev(n) {
     selectedSev = n;
     document.querySelectorAll('#repSevPicker .sev-pick-btn')
       .forEach((b, i) => b.classList.toggle('selected', i + 1 === n));
   }
   
   function selectRepRole(r) {
     selectedRole = r;
     document.querySelectorAll('#repRolePicker .reporter-tab')
       .forEach(b => b.classList.toggle('selected', b.textContent.includes(r)));
   }
   
   async function submitReport() {
     clearMsg('reportError');
     clearMsg('reportSuccess');
   
     const body = {
       schoolName:   $('repSchool').value.trim(),
       hazardType:   $('repType').value.trim(),
       severity:     selectedSev,
       location: {
         lat:     parseFloat($('repLat').value),
         lng:     parseFloat($('repLng').value),
         address: $('repAddr').value.trim(),
       },
       reporterRole: selectedRole,
     };
   
     try {
       const res  = await api('/api/hazards', { method: 'POST', body: JSON.stringify(body) });
       const data = await res.json();
       if (!data.success) {
         showError('reportError', (data.errors || [data.error]).join('<br>'));
         return;
       }
       $('reportSuccess').innerHTML = `
         <div class="success-msg">
           ✓ Report submitted successfully! Thank you for keeping school routes safe.
         </div>`;
       allHazards.unshift(data.data);
       resetReportForm();
     } catch (e) {
       showError('reportError', 'Connection error. Please try again.');
     }
   }
   
   function resetReportForm() {
     ['repSchool', 'repType', 'repAddr', 'repLat', 'repLng'].forEach(id => {
       const el = $(id);
       if (el) el.value = '';
     });
     selectedSev  = null;
     selectedRole = null;
     document.querySelectorAll('#repSevPicker .sev-pick-btn')
       .forEach(b => b.classList.remove('selected'));
     document.querySelectorAll('#repRolePicker .reporter-tab')
       .forEach(b => b.classList.remove('selected'));
   }
   
   /* ══════════════════════════════════════
      ACCOUNTS
   ══════════════════════════════════════ */
   async function loadAccounts() {
     $('accountsContent').innerHTML = '<div class="loading"><div class="spinner"></div> Loading accounts...</div>';
     try {
       const res  = await api('/api/admin/accounts');
       const data = await res.json();
       if (!data.success) {
         $('accountsContent').innerHTML = '<div class="error-msg">Failed to load accounts. Super Admin access required.</div>';
         return;
       }
       renderAccounts(data.data);
     } catch (e) {
       $('accountsContent').innerHTML = '<div class="error-msg">Connection error.</div>';
     }
   }
   
   function renderAccounts(accounts) {
     const cards = accounts.map(a => {
       const isMe    = a.username === currentAdmin.username;
       const isSuper = a.role === 'Super Admin';
       const initials = a.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
   
       return `<div class="account-card">
         <div class="account-card-top">
           <div class="account-avatar ${isSuper ? 'avatar-super' : 'avatar-officer'}">${initials}</div>
           <div class="account-card-info">
             <div class="name">
               ${a.name}
               ${isMe ? '<span class="you-tag">you</span>' : ''}
             </div>
             <div class="uname">@${a.username}</div>
           </div>
         </div>
         <span class="role-badge ${isSuper ? 'role-super' : 'role-officer'}">${a.role}</span>
         <div class="account-card-footer">
           <div class="account-meta">Joined ${new Date(a.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</div>
           ${!isMe
             ? `<button class="btn btn-danger btn-sm" onclick="deleteAccount('${a.username}')">Remove</button>`
             : '<span class="self-note">Cannot remove self</span>'}
         </div>
       </div>`;
     }).join('');
   
     $('accountsContent').innerHTML = `
       <p class="accounts-meta">${accounts.length} registered admin${accounts.length !== 1 ? 's' : ''}</p>
       <div class="accounts-grid">${cards}</div>`;
   }
   
   async function deleteAccount(username) {
     if (!confirm(`Remove admin account "@${username}"? They will be logged out immediately.`)) return;
     try {
       const res  = await api(`/api/admin/accounts/${username}`, { method: 'DELETE' });
       const data = await res.json();
       if (!data.success) { toast('error', data.error || 'Failed to delete account'); return; }
       toast('success', `Account @${username} removed`);
       loadAccounts();
     } catch (e) {
       toast('error', 'Connection error');
     }
   }
   
   /* ══════════════════════════════════════
      KEYBOARD SHORTCUTS
   ══════════════════════════════════════ */
   document.addEventListener('keydown', e => {
     // Enter to submit login / register
     if (e.key === 'Enter' && $('loginScreen').style.display !== 'none') {
       if ($('loginForm').style.display !== 'none') doLogin();
       else doRegister();
     }
     // Escape to close modal
     if (e.key === 'Escape') {
       if (!$('hazardModal').classList.contains('hidden')) closeModal();
     }
   });
   
   // Close modal when clicking the overlay backdrop
   $('hazardModal').addEventListener('click', function(e) {
     if (e.target === this) closeModal();
   });