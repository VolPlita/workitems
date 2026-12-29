import { deadlineLabel, estimateLabel, FIELD_LABELS, iconFor, ICONS, isOverdue, priorityLabel, safeGitHubUrl, STATUS_LABELS, statusLabel } from './format.js';
import { groupByWorkstream } from './sort.js';

/** Creates an element. Text is always set with textContent, never as HTML. */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c);
  return node;
}

function tile(item, onOpen) {
  const status = statusLabel(item.status);
  const prio = priorityLabel(item.priority);
  const overdue = isOverdue(item);
  return el('li', {},
    el('button', { type: 'button', class: 'tile', 'data-id': item.id, onclick: () => onOpen(item.id) },
      el('span', { class: 'tile-icon', 'aria-hidden': 'true' }, iconFor(item.icon)),
      el('span', { class: 'tile-title' }, item.title || 'Untitled work item'),
      el('span', { class: 'tile-meta' },
        status && el('span', { class: `badge status-${item.status}` }, status),
        prio && el('span', { class: `badge prio prio-${item.priority}`, title: 'Priority' }, prio),
        'deadline' in item && el('span', { class: overdue ? 'deadline overdue' : 'deadline' }, deadlineLabel(item.deadline), overdue ? ' (overdue)' : ''),
        item.visibility && el('span', { class: `badge vis-${item.visibility}` }, item.visibility === 'public' ? 'Published' : 'Private'),
        item.links?.some((l) => l.stale) && el('span', { class: 'badge stale', title: 'GitHub data could not be refreshed' }, 'Stale'))));
}

export function renderBoard(container, items, onOpen) {
  container.replaceChildren();
  if (!items.length) {
    container.append(el('p', { class: 'empty' }, 'No work items to show.'));
    return;
  }
  for (const group of groupByWorkstream(items)) {
    const headingId = `ws-${Math.random().toString(36).slice(2, 8)}`;
    container.append(el('section', { class: 'workstream', 'aria-labelledby': headingId },
      el('h2', { id: headingId }, group.workstream, el('span', { class: 'count' }, ` (${group.items.length})`)),
      el('ul', { class: 'tiles', role: 'list' }, group.items.map((i) => tile(i, onOpen)))));
  }
}

/** Arrow keys move between tiles. Up and down move one row in the current grid. */
export function enableTileKeyboard(container) {
  container.addEventListener('keydown', (e) => {
    const current = e.target.closest?.('.tile');
    if (!current) return;
    const all = [...container.querySelectorAll('.tile')];
    const i = all.indexOf(current);
    const grid = current.closest('.tiles');
    const inGrid = [...grid.querySelectorAll('.tile')];
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    const gi = inGrid.indexOf(current);
    let next;
    switch (e.key) {
      case 'ArrowRight': next = all[i + 1]; break;
      case 'ArrowLeft': next = all[i - 1]; break;
      case 'ArrowDown': next = inGrid[gi + cols] ?? all[all.indexOf(inGrid.at(-1)) + 1]; break;
      case 'ArrowUp': next = inGrid[gi - cols] ?? all[all.indexOf(inGrid[0]) - 1]; break;
      case 'Home': next = all[0]; break;
      case 'End': next = all.at(-1); break;
      default: return;
    }
    e.preventDefault();
    next?.focus();
  });
}

function row(label, value) {
  return [el('dt', {}, label), el('dd', {}, value)];
}

export function renderDetail(body, item, { isOwner, onEdit, onSync, onClose }) {
  const links = item.links ?? null;
  body.replaceChildren(
    el('header', { class: 'detail-head' },
      el('span', { class: 'tile-icon', 'aria-hidden': 'true' }, iconFor(item.icon)),
      el('h2', { id: 'detail-title' }, item.title || 'Untitled work item')),
    el('dl', { class: 'facts' },
      'status' in item && row('Status', statusLabel(item.status)),
      'priority' in item && row('Priority', priorityLabel(item.priority)),
      'deadline' in item && row('Deadline', deadlineLabel(item.deadline)),
      'estimateHours' in item && row('Expected time to finish', estimateLabel(item.estimateHours)),
      'workstream' in item && row('Workstream', item.workstream),
      isOwner && row('Visibility', item.visibility === 'public' ? `Published (${item.publishedFields.map((f) => FIELD_LABELS[f]).join(', ')})` : 'Private')),
    'description' in item && el('section', {}, el('h3', {}, 'Description'), el('p', { class: 'prewrap' }, item.description || 'No description.')),
    isOwner && el('section', {}, el('h3', {}, 'Notes (private)'), el('p', { class: 'prewrap' }, item.notes || 'No notes.')),
    links && el('section', {}, el('h3', {}, 'Linked issues and PRs'),
      links.length === 0
        ? el('p', {}, 'No GitHub links.')
        : el('ul', { class: 'links' }, links.map((l) => {
          const href = safeGitHubUrl(l.url);
          const label = `${l.kind === 'pull' ? 'PR' : 'Issue'} ${l.label}`;
          return el('li', {},
            href ? el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label) : label,
            l.title && el('span', {}, ` — ${l.title}`),
            l.state && el('span', { class: 'badge' }, l.state),
            l.stale && el('span', { class: 'badge stale', title: l.syncedAt ? `Last updated ${l.syncedAt}` : 'Never synced' },
              l.syncError === 'unavailable' ? 'Repository not available' : l.syncError === 'not-configured' ? 'GitHub not connected' : 'Stale'));
        }))),
    el('div', { class: 'actions' },
      isOwner && el('button', { type: 'button', onclick: onEdit }, 'Edit'),
      isOwner && links?.length > 0 && el('button', { type: 'button', onclick: onSync }, 'Refresh from GitHub'),
      el('button', { type: 'button', class: 'secondary', onclick: onClose }, 'Close')));
}

function field(label, control, hint) {
  return el('label', { class: 'field' }, el('span', {}, label), control, hint && el('small', {}, hint));
}

export function renderEditor(body, item, { workstreams, onSave, onDelete, onCancel }) {
  const isNew = !item;
  const v = item ?? { priority: 2, workstream: 'General', icon: 'pin', visibility: 'private', publishedFields: ['title', 'status', 'priority', 'deadline', 'workstream', 'icon'], links: [] };
  const form = el('form', { class: 'editor', novalidate: true });
  const listId = 'workstream-list';
  const published = new Set(v.publishedFields);
  const errors = el('p', { class: 'errors', role: 'alert' });

  form.append(
    el('h2', { id: 'detail-title' }, isNew ? 'New work item' : 'Edit work item'),
    field('Title', el('input', { name: 'title', maxLength: 200, value: v.manualTitle ?? '' }), 'Leave empty to use the title of the first GitHub link.'),
    field('GitHub issue and PR links', el('textarea', { name: 'links', rows: 3, value: v.links.map((l) => l.url).join('\n') }), 'One URL per line. The first link is the primary link.'),
    el('div', { class: 'grid2' },
      field('Status', el('select', { name: 'status' },
        el('option', { value: '' }, 'From primary link'),
        Object.entries(STATUS_LABELS).map(([k, label]) => el('option', { value: k, selected: v.manualStatus === k }, label)))),
      field('Priority', el('select', { name: 'priority' }, [0, 1, 2, 3].map((p) => el('option', { value: p, selected: v.priority === p }, `P${p}`)))),
      field('Deadline', el('input', { name: 'deadline', type: 'date', value: v.deadline ?? '' })),
      field('Estimate (hours)', el('input', { name: 'estimateHours', type: 'number', min: 0, step: 0.5, value: v.estimateHours ?? '' })),
      field('Workstream', el('input', { name: 'workstream', maxLength: 80, value: v.workstream ?? '', list: listId })),
      field('Icon', el('select', { name: 'icon' }, Object.entries(ICONS).map(([k, e]) => el('option', { value: k, selected: v.icon === k }, `${e} ${k}`))))),
    el('datalist', { id: listId }, workstreams.map((w) => el('option', { value: w }))),
    field('Description', el('textarea', { name: 'description', rows: 3, maxLength: 5000, value: v.description ?? '' })),
    field('Notes (never published)', el('textarea', { name: 'notes', rows: 3, maxLength: 5000, value: v.notes ?? '' })),
    el('fieldset', {},
      el('legend', {}, 'Visibility'),
      field('Visibility', el('select', { name: 'visibility' },
        el('option', { value: 'private', selected: v.visibility !== 'public' }, 'Private (only you)'),
        el('option', { value: 'public', selected: v.visibility === 'public' }, 'Published'))),
      el('p', { class: 'hint' }, 'Fields to publish when the item is published:'),
      el('div', { class: 'checks' }, Object.entries(FIELD_LABELS).map(([k, label]) =>
        el('label', {}, el('input', { type: 'checkbox', name: 'publishedFields', value: k, checked: published.has(k) }), ` ${label}`)))),
    errors,
    el('div', { class: 'actions' },
      el('button', { type: 'submit' }, 'Save'),
      !isNew && el('button', { type: 'button', class: 'danger', onclick: () => { if (window.confirm('Delete this work item?')) onDelete(); } }, 'Delete'),
      el('button', { type: 'button', class: 'secondary', onclick: onCancel }, 'Cancel')));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const payload = {
      title: data.get('title'),
      status: data.get('status'),
      priority: Number(data.get('priority')),
      deadline: data.get('deadline'),
      estimateHours: data.get('estimateHours'),
      workstream: data.get('workstream'),
      icon: data.get('icon'),
      description: data.get('description'),
      notes: data.get('notes'),
      visibility: data.get('visibility'),
      publishedFields: data.getAll('publishedFields'),
      links: String(data.get('links')).split('\n').map((s) => s.trim()).filter(Boolean),
    };
    try {
      errors.textContent = '';
      await onSave(payload);
    } catch (err) {
      errors.textContent = err.message;
    }
  });

  body.replaceChildren(form);
  form.querySelector('input[name=title]').focus();
}
