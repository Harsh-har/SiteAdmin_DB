// ===== FIREBASE SETUP =====
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
  getFirestore, doc, setDoc, getDocs, deleteDoc,
  collection, orderBy, query
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "sitemanagerapp-74f70.firebaseapp.com",
  projectId: "sitemanagerapp-74f70",
  messagingSenderId: "334370057046",
  appId: "1:334370057046:web:248e02ef78e86a590b04f7"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// ===== STATE =====
let allSites = [];
let filteredSites = [];
let currentPage = 1;
const PAGE_SIZE = 8;
let deleteTargetId = null;

// ===== NAVIGATION =====
window.navigate = function (e, page) {
  e.preventDefault();
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
  e.currentTarget.classList.add('active');
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  document.getElementById('pageTitle').textContent =
    { dashboard: 'Dashboard', create: 'Create Site', sites: 'All Sites', technicians: 'Technicians' }[page];
  if (window.innerWidth <= 680) document.getElementById('sidebar').classList.remove('open');
};

window.toggleSidebar = function () {
  document.getElementById('sidebar').classList.toggle('open');
};

// ===== LOAD SITES =====
async function loadSites() {
  try {
    const q = query(collection(db, "sites"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    allSites = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    // Fallback: try without orderBy (no index needed)
    try {
      const snap = await getDocs(collection(db, "sites"));
      allSites = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      allSites.sort((a, b) => {
        const ta = a.createdAt?.seconds || 0;
        const tb = b.createdAt?.seconds || 0;
        return tb - ta;
      });
    } catch (err) {
      console.error("Firebase load error:", err);
      allSites = [];
    }
  }
  filteredSites = [...allSites];
  renderDashboard();
  renderAllSites();
  renderTechnicians();
}

// ===== DASHBOARD =====
function renderDashboard() {
  document.getElementById('totalSites').textContent = allSites.length;
  const techs = new Set(allSites.map(s => s.technicianName).filter(Boolean));
  document.getElementById('totalTechs').textContent = techs.size;
  document.getElementById('latestSite').textContent = allSites[0]?.siteName || '—';
  const svgCount = allSites.filter(s => s.svgData).length;
  document.getElementById('svgCount').textContent = svgCount;

  const tbody = document.getElementById('recentBody');
  const recent = allSites.slice(0, 5);
  if (!recent.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-row">No sites yet</td></tr>';
    return;
  }
  tbody.innerHTML = recent.map(s => `
    <tr>
      <td><span class="site-id-badge">${s.id}</span></td>
      <td>${s.siteName || '—'}</td>
      <td><span class="tech-tag">${s.technicianName || '—'}</span></td>
      <td>${formatDate(s.createdAt)}</td>
      <td><button class="btn-view" onclick="viewSite('${s.id}')">View</button></td>
    </tr>
  `).join('');
}

// ===== ALL SITES =====
function renderAllSites() {
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filteredSites.slice(start, start + PAGE_SIZE);
  const tbody = document.getElementById('allSitesBody');

  if (!filteredSites.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-row">No sites found</td></tr>';
    document.getElementById('pagination').innerHTML = '';
    return;
  }

  tbody.innerHTML = pageItems.map(s => `
    <tr>
      <td><span class="site-id-badge">${s.id}</span></td>
      <td>${s.siteName || '—'}</td>
      <td><span class="tech-tag">${s.technicianName || '—'}</span></td>
      <td style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted);font-size:12px">${s.notes || '—'}</td>
      <td style="font-size:12px;color:var(--muted)">${formatDate(s.createdAt)}</td>
      <td>
        <button class="btn-view" onclick="viewSite('${s.id}')">View</button>
        <button class="btn-del" onclick="openDelete('${s.id}')">Delete</button>
      </td>
    </tr>
  `).join('');

  // Pagination
  const totalPages = Math.ceil(filteredSites.length / PAGE_SIZE);
  const pag = document.getElementById('pagination');
  if (totalPages <= 1) { pag.innerHTML = ''; return; }
  pag.innerHTML = Array.from({ length: totalPages }, (_, i) =>
    `<button class="page-btn ${i + 1 === currentPage ? 'active' : ''}" onclick="goPage(${i + 1})">${i + 1}</button>`
  ).join('');
}

window.goPage = function (p) { currentPage = p; renderAllSites(); };

window.filterSites = function () {
  const q = document.getElementById('siteSearch').value.toLowerCase();
  const sort = document.getElementById('sortSelect').value;
  filteredSites = allSites.filter(s =>
    (s.siteName || '').toLowerCase().includes(q) ||
    (s.id || '').toLowerCase().includes(q) ||
    (s.technicianName || '').toLowerCase().includes(q)
  );
  if (sort === 'oldest') filteredSites.sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
  else if (sort === 'name') filteredSites.sort((a, b) => (a.siteName || '').localeCompare(b.siteName || ''));
  else filteredSites.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  currentPage = 1;
  renderAllSites();
};

// ===== GLOBAL SEARCH =====
window.globalSearchFn = function () {
  const q = document.getElementById('globalSearch').value.toLowerCase();
  if (!q) return;
  // Switch to sites page and filter
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-sites').classList.add('active');
  document.getElementById('pageTitle').textContent = 'All Sites';
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
  document.querySelector('[data-page="sites"]').classList.add('active');
  document.getElementById('siteSearch').value = q;
  filterSites();
};

// ===== TECHNICIANS =====
function renderTechnicians() {
  const techMap = {};
  allSites.forEach(s => {
    const t = s.technicianName;
    if (!t) return;
    if (!techMap[t]) techMap[t] = 0;
    techMap[t]++;
  });
  const grid = document.getElementById('techGrid');
  const names = Object.keys(techMap);
  if (!names.length) {
    grid.innerHTML = '<div class="empty-state">No technicians found</div>';
    return;
  }
  grid.innerHTML = names.map(name => `
    <div class="tech-card">
      <div class="tech-avatar">${name[0].toUpperCase()}</div>
      <div class="tech-name">${name}</div>
      <div class="tech-sites">${techMap[name]} site${techMap[name] > 1 ? 's' : ''} assigned</div>
    </div>
  `).join('');
}

// ===== VIEW SITE MODAL =====
window.viewSite = function (id) {
  const s = allSites.find(x => x.id === id);
  if (!s) return;
  const modal = document.getElementById('modalContent');
  modal.innerHTML = `
    <h2>${s.siteName || 'Unnamed Site'}</h2>
    <div class="detail-row"><span class="detail-key">Site ID</span><span class="detail-val"><span class="site-id-badge">${s.id}</span></span></div>
    <div class="detail-row"><span class="detail-key">Technician</span><span class="detail-val"><span class="tech-tag">${s.technicianName || '—'}</span></span></div>
    <div class="detail-row"><span class="detail-key">Password</span><span class="detail-val" style="font-family:var(--font-mono);font-size:13px">${s.password || '—'}</span></div>
    <div class="detail-row"><span class="detail-key">Created</span><span class="detail-val">${formatDate(s.createdAt)}</span></div>
    <div class="detail-row"><span class="detail-key">Notes</span><span class="detail-val">${s.notes || '—'}</span></div>
    ${s.svgData ? `<div style="margin-top:8px;font-size:12px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:1px;">SVG Map Preview</div><div class="svg-preview">${s.svgData}</div>` : '<div class="detail-row"><span class="detail-key">SVG Map</span><span class="detail-val" style="color:var(--muted)">Not uploaded</span></div>'}
  `;
  document.getElementById('modalOverlay').classList.add('open');
};

window.closeModal = function () {
  document.getElementById('modalOverlay').classList.remove('open');
};

// ===== DELETE =====
window.openDelete = function (id) {
  deleteTargetId = id;
  document.getElementById('deleteOverlay').classList.add('open');
};
window.closeDelete = function () {
  deleteTargetId = null;
  document.getElementById('deleteOverlay').classList.remove('open');
};
window.confirmDelete = async function () {
  if (!deleteTargetId) return;
  try {
    await deleteDoc(doc(db, "sites", deleteTargetId));
    allSites = allSites.filter(s => s.id !== deleteTargetId);
    filteredSites = filteredSites.filter(s => s.id !== deleteTargetId);
    closeDelete();
    renderDashboard();
    renderAllSites();
    renderTechnicians();
    showToast('Site deleted successfully', 'success');
  } catch (err) {
    closeDelete();
    showToast('Error deleting site', 'error');
  }
};

// ===== CREATE SITE =====
window.createSite = async function () {
  const siteName = document.getElementById('siteName').value.trim();
  const siteId = document.getElementById('siteId').value.trim();
  const techName = document.getElementById('techName').value.trim();
  const password = document.getElementById('password').value.trim();
  const file = document.getElementById('svgFile').files[0];
  const notes = document.getElementById('siteNotes').value.trim();

  // Clear errors
  ['siteName', 'siteId', 'techName', 'password'].forEach(f => {
    document.getElementById('err-' + f).textContent = '';
  });

  let valid = true;
  if (!siteName) { document.getElementById('err-siteName').textContent = 'Site name required'; valid = false; }
  if (!siteId) { document.getElementById('err-siteId').textContent = 'Site ID required'; valid = false; }
  if (!techName) { document.getElementById('err-techName').textContent = 'Technician name required'; valid = false; }
  if (!password || password.length < 6) { document.getElementById('err-password').textContent = 'Min 6 characters'; valid = false; }
  if (!valid) return;

  // Duplicate check
  if (allSites.find(s => s.id === siteId)) {
    document.getElementById('err-siteId').textContent = 'This Site ID already exists';
    return;
  }

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  document.getElementById('btnText').textContent = 'Creating...';
  document.getElementById('btnLoader').style.display = 'inline';
  hideToast();

  try {
    let svgText = '';
    if (file) svgText = await file.text();

    const siteData = {
      siteName, technicianName: techName,
      password, svgData: svgText,
      notes, createdAt: new Date()
    };

    await setDoc(doc(db, "sites", siteId), siteData);

    allSites.unshift({ id: siteId, ...siteData });
    filteredSites = [...allSites];
    renderDashboard();
    renderAllSites();
    renderTechnicians();

    showToast('✅ Site created successfully!', 'success');
    resetForm();
  } catch (err) {
    console.error(err);
    showToast('❌ Error: ' + (err.message || 'Could not create site'), 'error');
  } finally {
    btn.disabled = false;
    document.getElementById('btnText').textContent = 'Create Site';
    document.getElementById('btnLoader').style.display = 'none';
  }
};

window.resetForm = function () {
  ['siteName', 'siteId', 'techName', 'password', 'siteNotes'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('svgFile').value = '';
  document.getElementById('dropLabel').textContent = 'Click or drag & drop SVG file here';
  document.getElementById('svgDrop').style.borderColor = '';
  ['siteName', 'siteId', 'techName', 'password'].forEach(f => {
    document.getElementById('err-' + f).textContent = '';
  });
  hideToast();
};

// ===== FILE HANDLERS =====
window.handleFileSelect = function (input) {
  if (input.files[0]) updateDropLabel(input.files[0]);
};
window.handleDrop = function (e) {
  e.preventDefault();
  document.getElementById('svgDrop').classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file && file.name.endsWith('.svg')) {
    const dt = new DataTransfer();
    dt.items.add(file);
    document.getElementById('svgFile').files = dt.files;
    updateDropLabel(file);
  }
};
function updateDropLabel(file) {
  document.getElementById('dropLabel').textContent = '✔ ' + file.name;
  document.getElementById('svgDrop').style.borderColor = 'var(--success)';
}

// ===== PASS TOGGLE =====
window.togglePass = function () {
  const inp = document.getElementById('password');
  inp.type = inp.type === 'password' ? 'text' : 'password';
};

// ===== TOAST =====
function showToast(msg, type) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast ' + type;
}
function hideToast() {
  const t = document.getElementById('toast');
  t.className = 'toast';
}

// ===== HELPERS =====
function formatDate(ts) {
  if (!ts) return '—';
  const d = ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ===== INIT =====
loadSites();