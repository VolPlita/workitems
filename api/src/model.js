import { randomUUID } from 'node:crypto';

export const STATUSES = ['not-started', 'in-progress', 'blocked', 'done'];
export const ICONS = ['pin', 'bug', 'feature', 'investigation', 'benchmark', 'docs', 'review'];
export const PUBLISHABLE_FIELDS = ['title', 'status', 'priority', 'deadline', 'estimateHours', 'workstream', 'description', 'icon', 'links'];
export const DEFAULT_PUBLISHED_FIELDS = ['title', 'status', 'priority', 'deadline', 'workstream', 'icon'];

const DEFAULT_OWNED = {
  title: null,
  status: null,
  priority: 2,
  deadline: null,
  estimateHours: null,
  workstream: 'General',
  description: '',
  notes: '',
  icon: 'pin',
  visibility: 'private',
  publishedFields: DEFAULT_PUBLISHED_FIELDS,
};

const GITHUB_URL = /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})\/(issues|pull)\/(\d{1,9})(?:[/?#].*)?$/;

export function parseGitHubUrl(url) {
  const m = GITHUB_URL.exec(String(url ?? '').trim());
  if (!m) return null;
  const [, owner, repo, kindPart, number] = m;
  const kind = kindPart === 'pull' ? 'pull' : 'issue';
  return {
    key: `${owner}/${repo}#${number}`.toLowerCase(),
    url: `https://github.com/${owner}/${repo}/${kindPart}/${number}`,
    owner,
    repo,
    kind,
    number: Number(number),
  };
}

function text(value, max, field, errors) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string' || value.length > max) {
    errors.push(`${field} must be text up to ${max} characters`);
    return undefined;
  }
  return value;
}

const VALIDATORS = {
  title(v, e) {
    if (v === null || v === undefined || v === '') return null;
    const t = text(v, 200, 'title', e);
    return t === undefined ? undefined : t.trim() || null;
  },
  status(v, e) {
    if (v === null || v === undefined || v === '') return null;
    if (!STATUSES.includes(v)) { e.push(`status must be one of ${STATUSES.join(', ')}`); return undefined; }
    return v;
  },
  priority(v, e) {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 3) { e.push('priority must be 0, 1, 2, or 3'); return undefined; }
    return n;
  },
  deadline(v, e) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
      e.push('deadline must be a date (YYYY-MM-DD)');
      return undefined;
    }
    return v;
  },
  estimateHours(v, e) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 10000) { e.push('estimateHours must be a number from 0 to 10000'); return undefined; }
    return n;
  },
  workstream(v, e) {
    const t = text(v, 80, 'workstream', e);
    return t === undefined ? undefined : t.trim() || 'General';
  },
  description: (v, e) => text(v, 5000, 'description', e),
  notes: (v, e) => text(v, 5000, 'notes', e),
  icon(v, e) {
    if (v === null || v === undefined || v === '') return 'pin';
    if (!ICONS.includes(v)) { e.push(`icon must be one of ${ICONS.join(', ')}`); return undefined; }
    return v;
  },
  visibility(v, e) {
    if (v === null || v === undefined || v === '') return 'private';
    if (v !== 'private' && v !== 'public') { e.push('visibility must be private or public'); return undefined; }
    return v;
  },
  publishedFields(v, e) {
    if (v === null || v === undefined) return DEFAULT_PUBLISHED_FIELDS;
    if (!Array.isArray(v) || v.some((f) => !PUBLISHABLE_FIELDS.includes(f))) {
      e.push(`publishedFields may contain only ${PUBLISHABLE_FIELDS.join(', ')}`);
      return undefined;
    }
    return [...new Set(v)];
  },
};

export const OWNED_FIELDS = Object.keys(VALIDATORS);

/** Validates owner-editable fields. With a base object, only fields present in input change. */
export function validateOwned(input, base = DEFAULT_OWNED) {
  const errors = [];
  const value = { ...DEFAULT_OWNED, ...base };
  if (input === null || typeof input !== 'object') return { errors: ['body must be a JSON object'] };
  for (const field of OWNED_FIELDS) {
    if (!(field in input)) continue;
    const v = VALIDATORS[field](input[field], errors);
    if (v !== undefined) value[field] = v;
  }
  return { value, errors };
}

/** Builds a link list from pasted URLs. Existing links keep their last synced GitHub data. */
export function mergeLinks(existing, urls) {
  if (!Array.isArray(urls)) return { errors: ['links must be a list of GitHub issue or PR URLs'] };
  if (urls.length > 20) return { errors: ['an item can have at most 20 links'] };
  const errors = [];
  const byKey = new Map(existing.map((l) => [l.key, l]));
  const links = [];
  for (const url of urls) {
    const parsed = parseGitHubUrl(url);
    if (!parsed) { errors.push(`not a GitHub issue or PR URL: ${String(url).slice(0, 200)}`); continue; }
    if (links.some((l) => l.key === parsed.key)) continue;
    links.push(byKey.get(parsed.key) ?? { ...parsed, github: null, syncedAt: null, stale: false, syncError: null });
  }
  return { links, errors };
}

export function newItem(owned, links, now) {
  return { id: randomUUID(), publicId: null, createdAt: now, updatedAt: now, owned, links };
}

export function linkLabel(link) {
  return `${link.owner}/${link.repo}#${link.number}`;
}

export function effectiveTitle(item) {
  if (item.owned.title) return item.owned.title;
  const primary = item.links[0];
  if (primary?.github?.title) return primary.github.title;
  if (primary) return linkLabel(primary);
  return 'Untitled work item';
}

export function effectiveStatus(item) {
  if (item.owned.status) return item.owned.status;
  const gh = item.links[0]?.github;
  if (!gh) return 'not-started';
  return gh.state === 'open' ? 'in-progress' : 'done';
}

export function toOwnerView(item) {
  const { owned } = item;
  return {
    id: item.id,
    title: effectiveTitle(item),
    manualTitle: owned.title,
    status: effectiveStatus(item),
    manualStatus: owned.status,
    priority: owned.priority,
    deadline: owned.deadline,
    estimateHours: owned.estimateHours,
    workstream: owned.workstream,
    description: owned.description,
    notes: owned.notes,
    icon: owned.icon,
    visibility: owned.visibility,
    publishedFields: owned.publishedFields,
    links: item.links.map((l) => ({
      url: l.url,
      kind: l.kind,
      label: linkLabel(l),
      title: l.github?.title ?? null,
      state: l.github?.state ?? null,
      syncedAt: l.syncedAt,
      stale: l.stale,
      syncError: l.syncError,
    })),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

/** The public copy: only approved fields of a public item. Notes are never published. */
export function toPublicCopy(item) {
  if (item.owned.visibility !== 'public' || !item.publicId) return null;
  const copy = { id: item.publicId };
  for (const field of item.owned.publishedFields) {
    if (field === 'title') copy.title = effectiveTitle(item);
    else if (field === 'status') copy.status = effectiveStatus(item);
    else if (field === 'links') copy.links = item.links.map((l) => ({ url: l.url, kind: l.kind, label: linkLabel(l) }));
    else copy[field] = item.owned[field];
  }
  return copy;
}
