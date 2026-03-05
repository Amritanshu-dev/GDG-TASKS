/**
 * KanFlow — app.js
 * Full Kanban board logic: state, drag-and-drop, modals, persistence
 */

// ─────────────────────────────────────────────
//  STATE & STORAGE
// ─────────────────────────────────────────────

const STORAGE_KEY = 'kanflow_v2';

const DEFAULT_STATE = {
  columns: [
    { id: 'col-todo',    title: 'Todo',       dot: 'todo'  },
    { id: 'col-doing',   title: 'In Progress', dot: 'doing' },
    { id: 'col-done',    title: 'Done',        dot: 'done'  },
  ],
  tasks: [
    {
      id: 'task-1', colId: 'col-todo',
      title: 'Design wireframes', description: 'Low-fidelity sketches for the main screens.',
      priority: 'high', color: '#FCA5A5', createdAt: Date.now() - 86400000
    },
    {
      id: 'task-2', colId: 'col-doing',
      title: 'Build component library', description: 'Buttons, inputs, cards, modals.',
      priority: 'medium', color: '#93C5FD', createdAt: Date.now() - 43200000
    },
    {
      id: 'task-3', colId: 'col-done',
      title: 'Project kickoff meeting', description: '',
      priority: 'low', color: 'none', createdAt: Date.now() - 172800000
    },
  ],
  theme: 'dark',
};

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : structuredClone(DEFAULT_STATE);
  } catch { return structuredClone(DEFAULT_STATE); }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid() {
  return 'id-' + Math.random().toString(36).slice(2, 10);
}

// ─────────────────────────────────────────────
//  RENDER
// ─────────────────────────────────────────────

function render() {
  const board = document.getElementById('board');
  board.innerHTML = '';
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const filter = document.querySelector('.filter-btn.active')?.dataset.filter || 'all';

  state.columns.forEach(col => {
    const colTasks = state.tasks.filter(t => {
      if (t.colId !== col.id) return false;
      if (filter !== 'all' && t.priority !== filter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false;
      return true;
    });
    board.appendChild(buildColumn(col, colTasks));
  });

  saveState();
  bindDragDrop();
}

function buildColumn(col, tasks) {
  const el = document.createElement('div');
  el.className = 'column';
  el.dataset.colId = col.id;

  el.innerHTML = `
    <div class="col-header">
      <div class="col-title-wrap">
        <span class="col-dot ${col.dot || ''}"></span>
        <input class="col-title-input" value="${esc(col.title)}" data-col-id="${col.id}" />
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        <span class="col-count">${tasks.length}</span>
        <div class="col-actions">
          <button class="col-action-btn danger" data-delete-col="${col.id}" title="Delete column">✕</button>
        </div>
      </div>
    </div>
    <div class="card-list" data-col-id="${col.id}">
      ${tasks.length ? tasks.map(buildCard).join('') : '<div class="card-placeholder">Drop tasks here</div>'}
    </div>
    <div class="col-footer">
      <button class="add-task-btn" data-col-id="${col.id}">＋ Add task</button>
    </div>
  `;

  // Column title editing
  const titleInput = el.querySelector('.col-title-input');
  titleInput.addEventListener('change', e => {
    const c = state.columns.find(x => x.id === e.target.dataset.colId);
    if (c) { c.title = e.target.value.trim() || c.title; render(); }
  });

  // Delete column
  el.querySelector('[data-delete-col]').addEventListener('click', e => {
    const cid = e.currentTarget.dataset.deleteCol;
    openConfirm(null, () => {
      state.tasks = state.tasks.filter(t => t.colId !== cid);
      state.columns = state.columns.filter(c => c.id !== cid);
      render();
    });
  });

  // Add task
  el.querySelector('.add-task-btn').addEventListener('click', e => {
    openModal(null, e.currentTarget.dataset.colId);
  });

  // Card menu items (edit / delete)
  el.querySelectorAll('.card-menu-item').forEach(item => {
    item.addEventListener('click', e => {
      const { action, taskId } = e.currentTarget.dataset;
      closeAllMenus();
      if (action === 'edit')   openModal(taskId);
      if (action === 'delete') openConfirm(taskId);
    });
  });

  // Card menu toggle
  el.querySelectorAll('.card-menu-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const menu = e.currentTarget.nextElementSibling;
      const wasOpen = menu.classList.contains('open');
      closeAllMenus();
      if (!wasOpen) menu.classList.add('open');
    });
  });

  return el;
}

function buildCard(task) {
  const date = new Date(task.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const colorStyle = task.color && task.color !== 'none' ? `--card-color:${task.color}` : '';
  return `
    <div class="card" draggable="true" data-task-id="${task.id}" style="${colorStyle}">
      <div class="card-top">
        <div class="card-title">${esc(task.title)}</div>
        <button class="card-menu-btn" title="Options">⋮</button>
        <div class="card-menu">
          <div class="card-menu-item" data-action="edit" data-task-id="${task.id}">✏️ Edit</div>
          <div class="card-menu-item del" data-action="delete" data-task-id="${task.id}">🗑 Delete</div>
        </div>
      </div>
      ${task.description ? `<div class="card-desc">${esc(task.description)}</div>` : ''}
      <div class="card-footer">
        <span class="card-prio ${task.priority}">${prioLabel(task.priority)}</span>
        <span class="card-date">${date}</span>
      </div>
    </div>
  `;
}

function prioLabel(p) {
  return { high: '🔴 High', medium: '🟡 Medium', low: '🟢 Low' }[p] || p;
}

function esc(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function closeAllMenus() {
  document.querySelectorAll('.card-menu.open').forEach(m => m.classList.remove('open'));
}

document.addEventListener('click', () => closeAllMenus());

// ─────────────────────────────────────────────
//  DRAG & DROP
// ─────────────────────────────────────────────

let dragTaskId = null;
let dragGhost = null;

function bindDragDrop() {
  document.querySelectorAll('.card').forEach(card => {
    card.addEventListener('dragstart', onDragStart);
    card.addEventListener('dragend',   onDragEnd);
  });
  document.querySelectorAll('.card-list').forEach(list => {
    list.addEventListener('dragover',  onDragOver);
    list.addEventListener('dragleave', onDragLeave);
    list.addEventListener('drop',      onDrop);
  });
}

function onDragStart(e) {
  dragTaskId = e.currentTarget.dataset.taskId;
  e.currentTarget.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragTaskId);
}

function onDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
  removeGhost();
  document.querySelectorAll('.column').forEach(c => c.classList.remove('drag-over'));
}

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const list = e.currentTarget;
  list.closest('.column').classList.add('drag-over');

  // Ghost positioning
  removeGhost();
  const afterEl = getDragAfterElement(list, e.clientY);
  dragGhost = document.createElement('div');
  dragGhost.className = 'drop-ghost';
  if (afterEl) list.insertBefore(dragGhost, afterEl);
  else list.appendChild(dragGhost);
}

function onDragLeave(e) {
  if (!e.currentTarget.contains(e.relatedTarget)) {
    e.currentTarget.closest('.column')?.classList.remove('drag-over');
    removeGhost();
  }
}

function onDrop(e) {
  e.preventDefault();
  const list = e.currentTarget;
  const newColId = list.dataset.colId;
  removeGhost();
  list.closest('.column')?.classList.remove('drag-over');

  const task = state.tasks.find(t => t.id === dragTaskId);
  if (!task || !newColId) return;

  // Determine new position
  const afterEl = getDragAfterElement(list, e.clientY);
  const afterTaskId = afterEl?.dataset.taskId;

  // Remove task from tasks array
  state.tasks = state.tasks.filter(t => t.id !== task.id);
  task.colId = newColId;

  if (afterTaskId) {
    const idx = state.tasks.findIndex(t => t.id === afterTaskId);
    state.tasks.splice(idx, 0, task);
  } else {
    // Append to end of this column's tasks
    const lastIdx = state.tasks.reduce((acc, t, i) => t.colId === newColId ? i : acc, state.tasks.length - 1);
    state.tasks.splice(lastIdx + 1, 0, task);
  }

  render();
  dragTaskId = null;
}

function getDragAfterElement(list, y) {
  const cards = [...list.querySelectorAll('.card:not(.dragging)')];
  return cards.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) return { offset, element: child };
    return closest;
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function removeGhost() {
  dragGhost?.remove();
  dragGhost = null;
}

// ─────────────────────────────────────────────
//  TASK MODAL
// ─────────────────────────────────────────────

let editingTaskId = null;
let targetColId   = null;
let selectedPrio  = 'medium';
let selectedColor = 'none';

function openModal(taskId = null, colId = null) {
  editingTaskId = taskId;
  targetColId   = colId;

  const overlay = document.getElementById('modalOverlay');
  const titleEl = document.getElementById('modalTitle');
  const taskTitle = document.getElementById('taskTitle');
  const taskDesc  = document.getElementById('taskDesc');

  if (taskId) {
    const task = state.tasks.find(t => t.id === taskId);
    titleEl.textContent = 'Edit Task';
    taskTitle.value = task.title;
    taskDesc.value  = task.description || '';
    setPrio(task.priority);
    setColor(task.color || 'none');
  } else {
    titleEl.textContent = 'New Task';
    taskTitle.value = '';
    taskDesc.value  = '';
    setPrio('medium');
    setColor('none');
  }

  overlay.classList.add('open');
  setTimeout(() => taskTitle.focus(), 150);
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  editingTaskId = null; targetColId = null;
}

function setPrio(p) {
  selectedPrio = p;
  document.querySelectorAll('.prio-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.prio === p);
  });
}

function setColor(c) {
  selectedColor = c;
  document.querySelectorAll('.color-dot').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.color === c);
  });
}

document.getElementById('saveBtn').addEventListener('click', () => {
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) { document.getElementById('taskTitle').focus(); return; }
  const desc = document.getElementById('taskDesc').value.trim();

  if (editingTaskId) {
    const task = state.tasks.find(t => t.id === editingTaskId);
    task.title       = title;
    task.description = desc;
    task.priority    = selectedPrio;
    task.color       = selectedColor;
  } else {
    const colId = targetColId || state.columns[0]?.id;
    state.tasks.push({ id: uid(), colId, title, description: desc, priority: selectedPrio, color: selectedColor, createdAt: Date.now() });
  }
  closeModal(); render();
});

document.getElementById('cancelBtn').addEventListener('click', closeModal);
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeModal();
});

// Priority picker
document.getElementById('priorityPicker').addEventListener('click', e => {
  const btn = e.target.closest('.prio-btn');
  if (btn) setPrio(btn.dataset.prio);
});

// Color picker
document.getElementById('colorPicker').addEventListener('click', e => {
  const btn = e.target.closest('.color-dot');
  if (btn) setColor(btn.dataset.color);
});

// Enter to save in title
document.getElementById('taskTitle').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('saveBtn').click();
});

// ─────────────────────────────────────────────
//  CONFIRM DELETE
// ─────────────────────────────────────────────

let deleteCallback = null;

function openConfirm(taskId, customCallback) {
  deleteCallback = customCallback || (() => {
    state.tasks = state.tasks.filter(t => t.id !== taskId);
    render();
  });
  document.getElementById('confirmOverlay').classList.add('open');
}

document.getElementById('confirmDelete').addEventListener('click', () => {
  deleteCallback?.();
  document.getElementById('confirmOverlay').classList.remove('open');
  deleteCallback = null;
});

document.getElementById('confirmCancel').addEventListener('click', () => {
  document.getElementById('confirmOverlay').classList.remove('open');
  deleteCallback = null;
});

document.getElementById('confirmOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) {
    document.getElementById('confirmOverlay').classList.remove('open');
    deleteCallback = null;
  }
});

// ─────────────────────────────────────────────
//  ADD COLUMN MODAL
// ─────────────────────────────────────────────

document.getElementById('addColumnBtn').addEventListener('click', () => {
  document.getElementById('colNameInput').value = '';
  document.getElementById('colModalOverlay').classList.add('open');
  setTimeout(() => document.getElementById('colNameInput').focus(), 150);
});

document.getElementById('colSaveBtn').addEventListener('click', () => {
  const name = document.getElementById('colNameInput').value.trim();
  if (!name) return;
  state.columns.push({ id: uid(), title: name, dot: '' });
  document.getElementById('colModalOverlay').classList.remove('open');
  render();
});

document.getElementById('colCancelBtn').addEventListener('click', () => {
  document.getElementById('colModalOverlay').classList.remove('open');
});

document.getElementById('colModalClose').addEventListener('click', () => {
  document.getElementById('colModalOverlay').classList.remove('open');
});

document.getElementById('colModalOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget)
    document.getElementById('colModalOverlay').classList.remove('open');
});

document.getElementById('colNameInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('colSaveBtn').click();
});

// ─────────────────────────────────────────────
//  SEARCH & FILTER
// ─────────────────────────────────────────────

document.getElementById('searchInput').addEventListener('input', render);

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', e => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    e.currentTarget.classList.add('active');
    render();
  });
});

// ─────────────────────────────────────────────
//  THEME TOGGLE
// ─────────────────────────────────────────────

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  state.theme = theme;
  saveState();
}

document.getElementById('themeToggle').addEventListener('click', () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
});

// ─────────────────────────────────────────────
//  KEYBOARD SHORTCUT: ⌘K / Ctrl+K → search
// ─────────────────────────────────────────────

document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault();
    document.getElementById('searchInput').focus();
  }
  if (e.key === 'Escape') {
    closeModal();
    document.getElementById('confirmOverlay').classList.remove('open');
    document.getElementById('colModalOverlay').classList.remove('open');
    closeAllMenus();
  }
});

// ─────────────────────────────────────────────
//  INIT
// ─────────────────────────────────────────────

applyTheme(state.theme || 'dark');
render();