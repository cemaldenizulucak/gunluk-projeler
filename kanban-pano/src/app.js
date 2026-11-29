import { addCard, updateCard, deleteCard, moveCard, shiftCard, filterCards, allTags, isOverdue, stats, parseBoard, sampleBoard, findCardColumn } from './board.js';

const STORAGE_KEY = 'kanban-board:v1';
const THEME_KEY = 'kanban-board:theme';
const $ = sel => document.querySelector(sel);

// ---------- State ----------
let board = load();
let history = [];             // undo stack (only used for delete)
let editing = null;           // { mode: 'new', columnId } | { mode: 'edit', cardId }
let filters = { query: '', priority: '', tag: '' };

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? parseBoard(raw) : sampleBoard();
  } catch {
    return sampleBoard();      // corrupted storage should never break the app
  }
}
function commit(next, { remember = false } = {}) {
  if (remember) history = [board, ...history].slice(0, 20);
  board = next;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
  render();
}

// ---------- Rendering ----------
const escapeHtml = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function cardHtml(card) {
  const due = card.due ? `<span class="due ${isOverdue(card) ? 'overdue' : ''}">📅 ${card.due}${isOverdue(card) ? ' · overdue' : ''}</span>` : '';
  return `<article class="card p-${card.priority}" draggable="true" tabindex="0" data-id="${card.id}" aria-label="${escapeHtml(card.title)}, ${card.priority} priority">
    <h3>${escapeHtml(card.title)}</h3>
    ${card.description ? `<p>${escapeHtml(card.description)}</p>` : ''}
    <div class="meta">${card.tags.map(t => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}${due}</div>
  </article>`;
}

function render() {
  const visible = filterCards(board, filters);
  const filtering = filters.query || filters.priority || filters.tag;
  $('#board').innerHTML = board.columns.map(col => {
    const ids = col.cardIds.filter(id => visible.has(id));
    return `<section class="column" data-column="${col.id}" aria-label="${escapeHtml(col.title)}">
      <header><h2>${escapeHtml(col.title)}<span class="count">${ids.length}</span></h2>
        <button class="add-btn" data-add="${col.id}" aria-label="Add card to ${escapeHtml(col.title)}">+</button></header>
      <div class="cards">${ids.length ? ids.map(id => cardHtml(board.cards[id])).join('') : `<div class="empty">${filtering ? 'No matching cards' : 'Drop cards here'}</div>`}</div>
    </section>`;
  }).join('');

  const s = stats(board);
  $('#progressBar').style.width = `${s.percent}%`;
  $('#progressText').textContent = `${s.done}/${s.total} done · ${s.percent}%`;

  const tagSelect = $('#tagFilter');
  tagSelect.innerHTML = '<option value="">All tags</option>' + allTags(board).map(t => `<option ${t === filters.tag ? 'selected' : ''} value="${escapeHtml(t)}">#${escapeHtml(t)}</option>`).join('');
}

// ---------- Drag & drop (native HTML5 API) ----------
let draggedId = null;
const placeholder = Object.assign(document.createElement('div'), { className: 'placeholder' });

function dropIndex(cardsEl, y) {
  const cards = [...cardsEl.querySelectorAll('.card:not(.dragging)')];
  const i = cards.findIndex(el => { const r = el.getBoundingClientRect(); return y < r.top + r.height / 2; });
  return i === -1 ? cards.length : i;
}

$('#board').addEventListener('dragstart', e => {
  const card = e.target.closest('.card'); if (!card) return;
  draggedId = card.dataset.id; card.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', draggedId);
});
$('#board').addEventListener('dragend', () => { draggedId = null; placeholder.remove(); document.querySelectorAll('.drag-over,.dragging').forEach(el => el.classList.remove('drag-over', 'dragging')); });
$('#board').addEventListener('dragover', e => {
  const col = e.target.closest('.column'); if (!col || !draggedId) return;
  e.preventDefault();
  document.querySelectorAll('.drag-over').forEach(el => el !== col && el.classList.remove('drag-over'));
  col.classList.add('drag-over');
  const cardsEl = col.querySelector('.cards'), i = dropIndex(cardsEl, e.clientY), cards = cardsEl.querySelectorAll('.card:not(.dragging)');
  cards[i] ? cardsEl.insertBefore(placeholder, cards[i]) : cardsEl.appendChild(placeholder);
});
$('#board').addEventListener('drop', e => {
  const col = e.target.closest('.column'); if (!col || !draggedId) return;
  e.preventDefault();
  // Index is computed on visible cards; map it back to the full column so filtering never corrupts order.
  const visibleIds = [...col.querySelectorAll('.card:not(.dragging)')].map(el => el.dataset.id);
  const i = dropIndex(col.querySelector('.cards'), e.clientY);
  const column = board.columns.find(c => c.id === col.dataset.column);
  const anchor = visibleIds[i];
  const fullIndex = anchor ? column.cardIds.filter(id => id !== draggedId).indexOf(anchor) : column.cardIds.filter(id => id !== draggedId).length;
  commit(moveCard(board, draggedId, column.id, fullIndex));
});

// ---------- Clicks & keyboard ----------
$('#board').addEventListener('click', e => {
  const add = e.target.closest('[data-add]'); if (add) return openDialog({ mode: 'new', columnId: add.dataset.add });
  const card = e.target.closest('.card'); if (card) openDialog({ mode: 'edit', cardId: card.dataset.id });
});
$('#board').addEventListener('keydown', e => {
  const card = e.target.closest('.card'); if (!card) return;
  const id = card.dataset.id;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault(); commit(shiftCard(board, id, e.key === 'ArrowRight' ? 1 : -1));
    document.querySelector(`.card[data-id="${id}"]`)?.focus();
    announce(`Moved to ${findCardColumn(board, id).title}`);
  } else if (e.key === 'Enter') openDialog({ mode: 'edit', cardId: id });
  else if (e.key === 'Delete' || e.key === 'Backspace') removeCard(id);
});
document.addEventListener('keydown', e => {
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#search').focus(); }
});

// ---------- Dialog ----------
const dialog = $('#cardDialog'), form = $('#cardForm');
function openDialog(state) {
  editing = state; form.reset(); $('#formError').textContent = '';
  const card = state.mode === 'edit' ? board.cards[state.cardId] : null;
  $('#dialogTitle').textContent = card ? 'Edit card' : 'New card';
  $('#deleteBtn').hidden = !card;
  if (card) { form.title.value = card.title; form.description.value = card.description; form.priority.value = card.priority; form.due.value = card.due; form.tags.value = card.tags.join(', '); }
  dialog.showModal(); form.title.focus();
}
form.addEventListener('submit', e => {
  e.preventDefault();
  const data = { title: form.title.value, description: form.description.value, priority: form.priority.value, due: form.due.value, tags: form.tags.value };
  try {
    commit(editing.mode === 'new' ? addCard(board, editing.columnId, data) : updateCard(board, editing.cardId, data));
    dialog.close();
  } catch (err) { $('#formError').textContent = err.message; }
});
$('#cancelBtn').onclick = () => dialog.close();
$('#deleteBtn').onclick = () => { dialog.close(); removeCard(editing.cardId); };

function removeCard(id) {
  const title = board.cards[id]?.title;
  commit(deleteCard(board, id), { remember: true });
  toast(`Deleted “${title}”`, 'Undo', () => { if (history.length) { const [prev, ...rest] = history; history = rest; commit(prev); } });
}

// ---------- Toolbar ----------
$('#search').addEventListener('input', e => { filters.query = e.target.value; render(); });
$('#priorityFilter').addEventListener('change', e => { filters.priority = e.target.value; render(); });
$('#tagFilter').addEventListener('change', e => { filters.tag = e.target.value; render(); });

$('#exportBtn').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: `kanban-${new Date().toISOString().slice(0, 10)}.json` }).click();
  URL.revokeObjectURL(url);
};
$('#importInput').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try { commit(parseBoard(await file.text()), { remember: true }); toast('Board imported'); }
  catch (err) { toast(`Import failed: ${err.message}`); }
  e.target.value = '';
};
$('#resetBtn').onclick = () => { commit(sampleBoard(), { remember: true }); toast('Board reset to sample', 'Undo', () => { const [prev, ...rest] = history; history = rest; commit(prev); }); };

// ---------- Theme ----------
function setTheme(dark) { document.documentElement.classList.toggle('dark', dark); $('#themeBtn').textContent = dark ? '☀️' : '🌙'; localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); }
$('#themeBtn').onclick = () => setTheme(!document.documentElement.classList.contains('dark'));
setTheme((localStorage.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');

// ---------- Toast ----------
let toastTimer;
function toast(msg, actionLabel, action) {
  const t = $('#toast'); t.textContent = msg;
  if (actionLabel) { const b = document.createElement('button'); b.textContent = actionLabel; b.onclick = () => { action(); t.classList.remove('show'); }; t.append(b); }
  t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 5000);
}
const announce = msg => { $('#toast').textContent = msg; };

render();
