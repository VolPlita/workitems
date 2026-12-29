export const ICONS = {
  pin: '📌',
  bug: '🐞',
  feature: '✨',
  investigation: '🔍',
  benchmark: '📊',
  docs: '📄',
  review: '👀',
};

export const STATUS_LABELS = {
  'not-started': 'Not started',
  'in-progress': 'In progress',
  blocked: 'Blocked',
  done: 'Done',
};

export const FIELD_LABELS = {
  title: 'Title',
  status: 'Status',
  priority: 'Priority',
  deadline: 'Deadline',
  estimateHours: 'Estimate',
  workstream: 'Workstream',
  description: 'Description',
  icon: 'Icon',
  links: 'Links',
};

export const iconFor = (name) => ICONS[name] ?? ICONS.pin;
export const statusLabel = (s) => STATUS_LABELS[s] ?? '';
export const priorityLabel = (p) => (Number.isInteger(p) ? `P${p}` : '');

export function deadlineLabel(date) {
  if (!date) return 'No deadline';
  const d = new Date(`${date}T00:00:00`);
  return `Due ${d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}`;
}

export function isOverdue(item, today = new Date().toISOString().slice(0, 10)) {
  return Boolean(item.deadline && item.deadline < today && item.status !== 'done');
}

export function estimateLabel(hours) {
  if (hours === null || hours === undefined) return 'Not set';
  if (hours < 8) return `${hours} h`;
  const days = Math.round((hours / 8) * 10) / 10;
  return `${hours} h (about ${days} working day${days === 1 ? '' : 's'})`;
}

/** Only https://github.com links are rendered as anchors. */
export function safeGitHubUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'github.com' ? u.href : null;
  } catch {
    return null;
  }
}
