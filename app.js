/**
 * KanFlow Premium — app.js
 * Vanilla JS • No dependencies
 * Features: Board, Calendar, Analytics (Pie + Bar + Deadlines)
 */

'use strict';

// ─────────────────────────────────────────────────────────────
//  STATE
// ─────────────────────────────────────────────────────────────
const STORE = 'kanflow_premium_v1';

const DEFAULTS = {
  theme: 'dark',
  columns: [
    { id: 'c1', title: 'Todo',        color: '#C9A84C' },
    { id: 'c2', title: 'In Progress', color: '#A78BFA' },
    { id: 'c3', title: 'Done',        color: '#4ECDC4' },
  ],
  tasks: [],
};

let S = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) return JSON.parse(raw);
  } catch {}
  return JSON.parse(JSON.stringify(DEFAULTS));
}

function save() {
  localStorage.setItem(STORE, JSON.stringify(S));
}

function uid() {
  return 'id_' + Math.random().toString(36).slice(2, 11);
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─────────────────────────────────────────────────────────────
//  VIEW ROUTING
// ─────────────────────────────────────────────────────────────
let currentView = 'board';

function switchView(view) {
  currentView = view;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('view-' + view).classList.add('active');
  document.querySelector(`[data-view="${view}"]`).classList.add('active');
  document.getElementById('breadcrumbPage').textContent =
    view.charAt(0).toUpperCase() + view.slice(1);

  if (view === 'calendar') renderCalendar();
  if (view === 'analytics') renderAnalytics();
}

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    closeSidebar();
    switchView(btn.dataset.view);
  });
});

// Hamburger
document.getElementById('hamburger').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
}

// ─────────────────────────────────────────────────────────────
//  THEME
// ─────────────────────────────────────────────────────────────
function applyTheme(t) {
  S.theme = t;
  document.documentElement.setAttribute('data-theme', t);
  document.getElementById('themeLabel').textContent = t === 'dark' ? 'Light Mode' : 'Dark Mode';
  document.getElementById('themeIcon').textContent = t === 'dark' ? '◑' : '◐';
  save();
}

document.getElementById('themeToggle').addEventListener('click', () => {
  applyTheme(S.theme === 'dark' ? 'light' : 'dark');
});

// ─────────────────────────────────────────────────────────────
//  RENDER BOARD
// ─────────────────────────────────────────────────────────────
function render() {
  save();
  renderBoard();
  renderSidebarStats();
  if (currentView === 'calendar') renderCalendar();
  if (currentView === 'analytics') renderAnalytics();
}

function getFilteredTasks() {
  const q = (document.getElementById('searchInput').value || '').trim().toLowerCase();
  const pf = (document.querySelector('.pill.active')?.dataset.filter) || 'all';
  return S.tasks.filter(t => {
    if (pf !== 'all' && t.priority !== pf) return false;
    if (q && !t.title.toLowerCase().includes(q) && !(t.description || '').toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderBoard() {
  const board = document.getElementById('board');
  board.innerHTML = '';
  const visible = getFilteredTasks();

  S.columns.forEach(col => {
    const colTasks = visible.filter(t => t.colId === col.id);
    board.appendChild(makeColumn(col, colTasks));
  });

  bindDrag();
}

function makeColumn(col, tasks) {
  const el = document.createElement('div');
  el.className = 'column';
  el.dataset.colId = col.id;

  el.innerHTML = `
    <div class="col-head">
      <div class="col-title-area">
        <div class="col-indicator" style="background:${esc(col.color || '#C9A84C')}"></div>
        <input class="col-name-input" value="${esc(col.title)}" data-cid="${col.id}" />
      </div>
      <div class="col-meta">
        <span class="col-badge">${tasks.length}</span>
        <button class="col-del-btn" data-del-col="${col.id}" title="Delete column">✕</button>
      </div>
    </div>
    <div class="card-list" data-cid="${col.id}">
      ${tasks.length ? tasks.map(makeCardHTML).join('') : '<div class="col-empty">Drop tasks here</div>'}
    </div>
    <div class="col-foot">
      <button class="col-add-btn" data-add-to="${col.id}">＋ Add task</button>
    </div>
  `;

  // Column title edit
  el.querySelector('.col-name-input').addEventListener('change', e => {
    const c = S.columns.find(x => x.id === e.target.dataset.cid);
    if (c) { c.title = e.target.value.trim() || c.title; render(); }
  });

  // Delete column
  el.querySelector('[data-del-col]').addEventListener('click', e => {
    openConfirm(() => {
      S.tasks = S.tasks.filter(t => t.colId !== e.currentTarget.dataset.delCol);
      S.columns = S.columns.filter(c => c.id !== e.currentTarget.dataset.delCol);
      render();
    });
  });

  // Add task to column
  el.querySelector('[data-add-to]').addEventListener('click', e => {
    openTaskModal(null, e.currentTarget.dataset.addTo);
  });

  // Card menu actions
  el.querySelectorAll('.card-menu-item').forEach(item => {
    item.addEventListener('click', e => {
      e.stopPropagation();
      const { action, tid } = e.currentTarget.dataset;
      closeMenus();
      if (action === 'edit')   openTaskModal(tid);
      if (action === 'delete') openConfirm(() => {
        S.tasks = S.tasks.filter(t => t.id !== tid);
        render();
      });
    });
  });

  // Card menu toggle
  el.querySelectorAll('.card-menu-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const menu = e.currentTarget.nextElementSibling;
      const wasOpen = menu.classList.contains('open');
      closeMenus();
      if (!wasOpen) menu.classList.add('open');
    });
  });

  return el;
}

function makeCardHTML(task) {
  const deadlineStr = formatDeadline(task.deadline);
  const urgency = getDeadlineUrgency(task.deadline);
  const colorStyle = task.color && task.color !== 'none' ? `--card-color:${task.color}` : '';
  return `
    <div class="card" draggable="true" data-tid="${task.id}" style="${colorStyle}">
      <div class="card-top">
        <div class="card-title">${esc(task.title)}</div>
        <button class="card-menu-btn">⋮</button>
        <div class="card-menu">
          <div class="card-menu-item" data-action="edit" data-tid="${task.id}">✏️ Edit</div>
          <div class="card-menu-item danger" data-action="delete" data-tid="${task.id}">🗑 Delete</div>
        </div>
      </div>
      ${task.description ? `<div class="card-desc">${esc(task.description)}</div>` : ''}
      <div class="card-footer">
        <span class="card-prio-badge ${task.priority}">${prioLabel(task.priority)}</span>
        ${deadlineStr ? `<span class="card-deadline ${urgency}">📅 ${deadlineStr}</span>` : ''}
      </div>
    </div>
  `;
}

function prioLabel(p) {
  return { critical: '🔴 Critical', high: '🟠 High', medium: '🟣 Medium', low: '🟢 Low' }[p] || p;
}

function formatDeadline(d) {
  if (!d) return '';
  const date = new Date(d + 'T00:00:00');
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getDeadlineUrgency(d) {
  if (!d) return '';
  const diff = (new Date(d + 'T00:00:00') - new Date()) / 86400000;
  if (diff < 0) return 'overdue';
  if (diff <= 3) return 'soon';
  return '';
}

function closeMenus() {
  document.querySelectorAll('.card-menu.open').forEach(m => m.classList.remove('open'));
}
document.addEventListener('click', closeMenus);

// Search & Filter
document.getElementById('searchInput').addEventListener('input', renderBoard);
document.querySelectorAll('.pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderBoard();
  });
});

// ─────────────────────────────────────────────────────────────
//  SIDEBAR STATS
// ─────────────────────────────────────────────────────────────
function renderSidebarStats() {
  const el = document.getElementById('sidebarStats');
  const total = S.tasks.length;
  const overdue = S.tasks.filter(t => getDeadlineUrgency(t.deadline) === 'overdue').length;
  const done = S.tasks.filter(t => {
    const doneCol = S.columns.find(c => c.title.toLowerCase() === 'done');
    return doneCol && t.colId === doneCol.id;
  }).length;
  const critical = S.tasks.filter(t => t.priority === 'critical').length;

  el.innerHTML = `
    <div class="stat-row"><span class="stat-row-label">Total Tasks</span><span class="stat-row-val">${total}</span></div>
    <div class="stat-row"><span class="stat-row-label">Completed</span><span class="stat-row-val">${done}</span></div>
    <div class="stat-row"><span class="stat-row-label" style="color:var(--c-critical)">Overdue</span><span class="stat-row-val" style="color:var(--c-critical)">${overdue}</span></div>
    <div class="stat-row"><span class="stat-row-label" style="color:var(--c-critical)">Critical</span><span class="stat-row-val" style="color:var(--c-critical)">${critical}</span></div>
  `;
}

// ─────────────────────────────────────────────────────────────
//  DRAG & DROP
// ─────────────────────────────────────────────────────────────
let dragId = null, ghostEl = null;

function bindDrag() {
  document.querySelectorAll('.card').forEach(c => {
    c.addEventListener('dragstart', onDragStart);
    c.addEventListener('dragend',   onDragEnd);
  });
  document.querySelectorAll('.card-list').forEach(l => {
    l.addEventListener('dragover',  onDragOver);
    l.addEventListener('dragleave', onDragLeave);
    l.addEventListener('drop',      onDrop);
  });
}

function onDragStart(e) {
  dragId = e.currentTarget.dataset.tid;
  e.currentTarget.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function onDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
  removeGhost();
  document.querySelectorAll('.column').forEach(c => c.classList.remove('drag-over'));
}

function onDragOver(e) {
  e.preventDefault();
  e.currentTarget.closest('.column')?.classList.add('drag-over');
  removeGhost();
  const after = afterElement(e.currentTarget, e.clientY);
  ghostEl = document.createElement('div');
  ghostEl.className = 'drop-ghost';
  if (after) e.currentTarget.insertBefore(ghostEl, after);
  else e.currentTarget.appendChild(ghostEl);
}

function onDragLeave(e) {
  if (!e.currentTarget.contains(e.relatedTarget)) {
    e.currentTarget.closest('.column')?.classList.remove('drag-over');
    removeGhost();
  }
}

function onDrop(e) {
  e.preventDefault();
  const newColId = e.currentTarget.dataset.cid;
  removeGhost();
  e.currentTarget.closest('.column')?.classList.remove('drag-over');
  const task = S.tasks.find(t => t.id === dragId);
  if (!task || !newColId) return;
  const after = afterElement(e.currentTarget, e.clientY);
  const afterId = after?.dataset.tid;
  S.tasks = S.tasks.filter(t => t.id !== task.id);
  task.colId = newColId;
  if (afterId) {
    const idx = S.tasks.findIndex(t => t.id === afterId);
    S.tasks.splice(idx, 0, task);
  } else {
    const lastIdx = S.tasks.reduce((acc, t, i) => t.colId === newColId ? i : acc, S.tasks.length - 1);
    S.tasks.splice(lastIdx + 1, 0, task);
  }
  dragId = null;
  render();
}

function afterElement(list, y) {
  const cards = [...list.querySelectorAll('.card:not(.dragging)')];
  return cards.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) return { offset, element: child };
    return closest;
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function removeGhost() { ghostEl?.remove(); ghostEl = null; }

// ─────────────────────────────────────────────────────────────
//  TASK MODAL
// ─────────────────────────────────────────────────────────────
let editTaskId = null, targetColId = null;
let selPrio = 'medium', selColor = '#A78BFA';

function openTaskModal(taskId = null, colId = null) {
  editTaskId = taskId; targetColId = colId;

  // Populate column select
  const sel = document.getElementById('taskCol');
  sel.innerHTML = S.columns.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join('');

  if (taskId) {
    const t = S.tasks.find(x => x.id === taskId);
    document.getElementById('modalHeading').textContent = 'Edit Task';
    document.getElementById('taskTitle').value = t.title;
    document.getElementById('taskDesc').value  = t.description || '';
    document.getElementById('taskDeadline').value = t.deadline || '';
    sel.value = t.colId;
    setPrio(t.priority || 'medium');
    setColor(t.color || 'none');
  } else {
    document.getElementById('modalHeading').textContent = 'New Task';
    document.getElementById('taskTitle').value = '';
    document.getElementById('taskDesc').value  = '';
    document.getElementById('taskDeadline').value = '';
    if (colId) sel.value = colId;
    setPrio('medium'); setColor('#A78BFA');
  }

  openOverlay('taskOverlay');
  setTimeout(() => document.getElementById('taskTitle').focus(), 180);
}

function setPrio(p) {
  selPrio = p;
  document.querySelectorAll('.prio-opt').forEach(b => b.classList.toggle('active', b.dataset.p === p));
}
function setColor(c) {
  selColor = c;
  document.querySelectorAll('.col-swatch').forEach(b => b.classList.toggle('active', b.dataset.c === c));
}

document.getElementById('prioRow').addEventListener('click', e => {
  const btn = e.target.closest('.prio-opt');
  if (btn) setPrio(btn.dataset.p);
});
document.getElementById('colorRow').addEventListener('click', e => {
  const btn = e.target.closest('.col-swatch');
  if (btn) setColor(btn.dataset.c);
});

document.getElementById('modalSave').addEventListener('click', () => {
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) { document.getElementById('taskTitle').focus(); return; }
  const desc     = document.getElementById('taskDesc').value.trim();
  const deadline = document.getElementById('taskDeadline').value;
  const colId    = document.getElementById('taskCol').value;

  if (editTaskId) {
    const t = S.tasks.find(x => x.id === editTaskId);
    Object.assign(t, { title, description: desc, deadline, colId, priority: selPrio, color: selColor });
  } else {
    S.tasks.push({ id: uid(), colId, title, description: desc, deadline, priority: selPrio, color: selColor, createdAt: Date.now() });
  }
  closeOverlay('taskOverlay');
  render();
});

document.getElementById('modalCancel').addEventListener('click', () => closeOverlay('taskOverlay'));
document.getElementById('modalClose').addEventListener('click',  () => closeOverlay('taskOverlay'));
document.getElementById('taskOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeOverlay('taskOverlay');
});
document.getElementById('taskTitle').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('modalSave').click();
});

// Global "New Task" button
document.getElementById('globalAddBtn').addEventListener('click', () => openTaskModal());

// ─────────────────────────────────────────────────────────────
//  CONFIRM MODAL
// ─────────────────────────────────────────────────────────────
let confirmCb = null;

function openConfirm(cb) {
  confirmCb = cb;
  openOverlay('confirmOverlay');
}

document.getElementById('confirmYes').addEventListener('click', () => {
  confirmCb?.();
  closeOverlay('confirmOverlay');
  confirmCb = null;
});
document.getElementById('confirmNo').addEventListener('click', () => closeOverlay('confirmOverlay'));
document.getElementById('confirmOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeOverlay('confirmOverlay');
});

// ─────────────────────────────────────────────────────────────
//  ADD COLUMN MODAL
// ─────────────────────────────────────────────────────────────
document.getElementById('addColBtn').addEventListener('click', () => {
  document.getElementById('colNameIn').value = '';
  openOverlay('colOverlay');
  setTimeout(() => document.getElementById('colNameIn').focus(), 180);
});
document.getElementById('colSave').addEventListener('click', () => {
  const name = document.getElementById('colNameIn').value.trim();
  if (!name) return;
  const colors = ['#C9A84C','#A78BFA','#4ECDC4','#FF8C42','#67E8F9','#F9A8D4'];
  S.columns.push({ id: uid(), title: name, color: colors[S.columns.length % colors.length] });
  closeOverlay('colOverlay');
  render();
});
document.getElementById('colCancel').addEventListener('click', () => closeOverlay('colOverlay'));
document.getElementById('colClose').addEventListener('click',  () => closeOverlay('colOverlay'));
document.getElementById('colOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeOverlay('colOverlay');
});
document.getElementById('colNameIn').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('colSave').click();
});

// ─────────────────────────────────────────────────────────────
//  OVERLAY HELPERS
// ─────────────────────────────────────────────────────────────
function openOverlay(id)  { document.getElementById(id).classList.add('open'); }
function closeOverlay(id) { document.getElementById(id).classList.remove('open'); }

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    ['taskOverlay','confirmOverlay','colOverlay','dayOverlay'].forEach(closeOverlay);
    closeMenus();
  }
});

// ─────────────────────────────────────────────────────────────
//  CALENDAR VIEW
// ─────────────────────────────────────────────────────────────
let calYear, calMonth;

function initCal() {
  const now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth();
}

function renderCalendar() {
  const months = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];
  document.getElementById('calMonthLabel').textContent = `${months[calMonth]} ${calYear}`;

  const grid = document.getElementById('calGrid');
  grid.innerHTML = '';

  const first = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const prevDays = new Date(calYear, calMonth, 0).getDate();
  const today = new Date();

  // Tasks with deadlines this month (and surrounding)
  function tasksForDay(y, m, d) {
    const str = `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    return S.tasks.filter(t => t.deadline === str);
  }

  // Previous month filler
  for (let i = first - 1; i >= 0; i--) {
    const day = document.createElement('div');
    day.className = 'cal-day other-month';
    day.innerHTML = `<div class="cal-day-num">${prevDays - i}</div>`;
    grid.appendChild(day);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const day = document.createElement('div');
    const isToday = today.getFullYear() === calYear && today.getMonth() === calMonth && today.getDate() === d;
    day.className = 'cal-day' + (isToday ? ' today' : '');
    day.innerHTML = `<div class="cal-day-num">${d}</div>`;

    const dayTasks = tasksForDay(calYear, calMonth, d);
    const show = dayTasks.slice(0, 2);
    show.forEach(t => {
      const dot = document.createElement('div');
      dot.className = `cal-task-dot ${t.priority}`;
      dot.textContent = t.title;
      day.appendChild(dot);
    });
    if (dayTasks.length > 2) {
      const more = document.createElement('div');
      more.className = 'cal-more';
      more.textContent = `+${dayTasks.length - 2} more`;
      day.appendChild(more);
    }

    if (dayTasks.length > 0) {
      day.addEventListener('click', () => openDayModal(calYear, calMonth, d, dayTasks));
    }

    grid.appendChild(day);
  }

  // Fill remaining cells
  const total = first + daysInMonth;
  const remaining = total % 7 === 0 ? 0 : 7 - (total % 7);
  for (let i = 1; i <= remaining; i++) {
    const day = document.createElement('div');
    day.className = 'cal-day other-month';
    day.innerHTML = `<div class="cal-day-num">${i}</div>`;
    grid.appendChild(day);
  }
}

document.getElementById('calPrev').addEventListener('click', () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
});
document.getElementById('calNext').addEventListener('click', () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
});

function openDayModal(y, m, d, tasks) {
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  document.getElementById('dayModalTitle').textContent = `${months[m]} ${d}, ${y}`;
  const list = document.getElementById('dayTaskList');
  list.innerHTML = tasks
    .sort((a,b) => {
      const order = { critical:0, high:1, medium:2, low:3 };
      return (order[a.priority]||4) - (order[b.priority]||4);
    })
    .map(t => {
      const col = S.columns.find(c => c.id === t.colId);
      return `<div class="day-task-item ${t.priority}">
        <div class="day-task-title">${esc(t.title)}</div>
        <div class="day-task-meta">${prioLabel(t.priority)} · ${esc(col?.title || '')}</div>
      </div>`;
    }).join('');
  openOverlay('dayOverlay');
}

document.getElementById('dayClose').addEventListener('click', () => closeOverlay('dayOverlay'));
document.getElementById('dayOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeOverlay('dayOverlay');
});

// ─────────────────────────────────────────────────────────────
//  ANALYTICS VIEW
// ─────────────────────────────────────────────────────────────
const PRIO_COLORS = {
  critical: '#FF4757',
  high:     '#FF8C42',
  medium:   '#A78BFA',
  low:      '#4ECDC4',
};

function renderAnalytics() {
  renderPieChart();
  renderBarChart();
  renderDeadlineList();
}

// ── PIE CHART (vanilla canvas) ──
function renderPieChart() {
  const canvas = document.getElementById('pieChart');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const prios = ['critical','high','medium','low'];
  const counts = {};
  prios.forEach(p => counts[p] = S.tasks.filter(t => t.priority === p).length);
  const total = S.tasks.length;

  document.getElementById('pieTotal').textContent = total;

  if (total === 0) {
    // Empty state ring
    ctx.beginPath();
    ctx.arc(W/2, H/2, W/2 - 20, 0, Math.PI * 2);
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--border2').trim() || '#2a2a3a';
    ctx.lineWidth = 28;
    ctx.stroke();

    // Label
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#3D4D63';
    ctx.font = '13px DM Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No tasks yet', W/2, H/2 + 48);

    document.getElementById('pieLegend').innerHTML = '';
    return;
  }

  const cx = W / 2, cy = H / 2, r = W / 2 - 22, inner = r * 0.6;
  let angle = -Math.PI / 2;

  prios.forEach(p => {
    const count = counts[p];
    if (count === 0) return;
    const slice = (count / total) * Math.PI * 2;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, angle, angle + slice);
    ctx.closePath();
    ctx.fillStyle = PRIO_COLORS[p];
    ctx.fill();

    // Gap between slices
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#080c14';
    ctx.lineWidth = 2;
    ctx.stroke();

    angle += slice;
  });

  // Donut hole
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#111827';
  ctx.fill();

  // Legend
  const legend = document.getElementById('pieLegend');
  legend.innerHTML = prios
    .filter(p => counts[p] > 0)
    .map(p => `
      <div class="pie-leg-item">
        <div class="pie-leg-swatch" style="background:${PRIO_COLORS[p]}"></div>
        ${p.charAt(0).toUpperCase() + p.slice(1)} (${counts[p]})
      </div>
    `).join('');
}

// ── BAR CHART ──
function renderBarChart() {
  const container = document.getElementById('barChart');
  const total = S.tasks.length || 1;

  container.innerHTML = S.columns.map(col => {
    const count = S.tasks.filter(t => t.colId === col.id).length;
    const pct = Math.round((count / total) * 100);
    return `
      <div class="bar-row">
        <div class="bar-row-label">
          <span>${esc(col.title)}</span>
          <span>${count} tasks</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${pct}%; background: linear-gradient(90deg, ${esc(col.color || '#C9A84C')}, ${esc(col.color || '#C9A84C')}99)"></div>
        </div>
      </div>
    `;
  }).join('');
}

// ── DEADLINE LIST ──
function renderDeadlineList() {
  const container = document.getElementById('deadlineList');
  const now = new Date();
  const limit = new Date(now); limit.setDate(limit.getDate() + 30);

  const upcoming = S.tasks
    .filter(t => t.deadline)
    .map(t => ({
      ...t,
      dateObj: new Date(t.deadline + 'T00:00:00'),
    }))
    .sort((a, b) => {
      // Sort by priority first, then date
      const po = { critical:0, high:1, medium:2, low:3 };
      const pd = (po[a.priority]||4) - (po[b.priority]||4);
      if (pd !== 0) return pd;
      return a.dateObj - b.dateObj;
    });

  if (upcoming.length === 0) {
    container.innerHTML = '<div class="dl-empty">No deadlines set. Add a deadline to tasks to see them here.</div>';
    return;
  }

  container.innerHTML = upcoming.map(t => {
    const urgency = getDeadlineUrgency(t.deadline);
    const col = S.columns.find(c => c.id === t.colId);
    const diff = Math.round((t.dateObj - now) / 86400000);
    let dateLabel = formatDeadline(t.deadline);
    if (urgency === 'overdue') dateLabel = `Overdue (${Math.abs(diff)}d ago)`;
    else if (diff === 0) dateLabel = 'Due today';
    else if (diff === 1) dateLabel = 'Due tomorrow';
    else if (diff <= 7) dateLabel = `Due in ${diff} days`;

    return `
      <div class="deadline-item">
        <div class="dl-prio-stripe ${t.priority}"></div>
        <div class="dl-info">
          <div class="dl-title">${esc(t.title)}</div>
          <div class="dl-col">${esc(col?.title || '')} · ${prioLabel(t.priority)}</div>
        </div>
        <div class="dl-date ${urgency}">${dateLabel}</div>
      </div>
    `;
  }).join('');
}

// ─────────────────────────────────────────────────────────────
//  INIT
// ─────────────────────────────────────────────────────────────
applyTheme(S.theme || 'dark');
initCal();
render();