import { createApi } from './api.js';
import { createAuth } from './auth.js';
import { enableTileKeyboard, renderBoard, renderDetail, renderEditor } from './render.js';

const $ = (sel) => document.querySelector(sel);
const board = $('#board');
const dialog = $('#detail');
const dialogBody = $('#detail-body');
const banner = $('#banner');
const authButton = $('#auth-button');
const newButton = $('#new-button');

const state = { mode: 'public', items: [], api: null, auth: null, opener: null };

function showBanner(text, kind = 'info') {
  banner.textContent = text;
  banner.className = `banner ${kind}`;
  banner.hidden = !text;
}

function render() {
  renderBoard(board, state.items, openItem);
  newButton.hidden = state.mode !== 'owner';
  if (!state.auth) authButton.hidden = true;
  else authButton.textContent = state.auth.signedIn ? `Sign out ${state.auth.userName}` : 'Sign in';
}

function openDialog() {
  if (!dialog.open) {
    state.opener = document.activeElement;
    dialog.showModal();
  }
}

function closeDialog() {
  dialog.close();
}

dialog.addEventListener('close', () => {
  const id = state.opener?.dataset?.id;
  const target = (id && board.querySelector(`.tile[data-id="${CSS.escape(id)}"]`)) || state.opener;
  target?.focus?.();
});

function openItem(id) {
  const item = state.items.find((i) => i.id === id);
  if (!item) return;
  openDialog();
  renderDetail(dialogBody, item, {
    isOwner: state.mode === 'owner',
    onEdit: () => openEditor(item),
    onSync: async () => replaceItem(await state.api.sync(item.id), true),
    onClose: closeDialog,
  });
  dialogBody.querySelector('.actions button')?.focus();
}

function replaceItem(updated, reopen) {
  state.items = state.items.filter((i) => i.id !== updated.id).concat(updated);
  render();
  if (reopen) openItem(updated.id);
}

function openEditor(item) {
  openDialog();
  const workstreams = [...new Set(state.items.map((i) => i.workstream).filter(Boolean))].sort();
  renderEditor(dialogBody, item, {
    workstreams,
    onSave: async (payload) => {
      const saved = item ? await state.api.update(item.id, payload) : await state.api.create(payload);
      replaceItem(saved, true);
    },
    onDelete: async () => {
      await state.api.remove(item.id);
      state.items = state.items.filter((i) => i.id !== item.id);
      state.opener = null;
      closeDialog();
      render();
      board.querySelector('.tile')?.focus();
    },
    onCancel: () => (item ? openItem(item.id) : closeDialog()),
  });
}

async function loadPublic() {
  state.mode = 'public';
  state.items = await state.api.publicItems();
}

async function load() {
  if (state.auth?.signedIn) {
    try {
      state.items = await state.api.items();
      state.mode = 'owner';
      showBanner('Signed in. You see all your work items, including private ones.');
      return;
    } catch (err) {
      if (err.status === 403) showBanner('This account is not allowed to see private work items. You see only published items.', 'warn');
      else if (err.status === 401) showBanner('Your sign-in expired. Sign in again.', 'warn');
      else throw err;
    }
  } else {
    showBanner('');
  }
  await loadPublic();
}

async function main() {
  enableTileKeyboard(board);
  const config = await (await fetch('config.json', { cache: 'no-store' })).json();

  if (config.mode !== 'api') {
    state.mode = 'demo';
    state.items = (await (await fetch('sample-data.json')).json()).items;
    showBanner('Demo mode: fictional sample data. The live API is not connected yet.');
    render();
    return;
  }

  state.auth = await createAuth(config.auth);
  state.api = createApi(config.apiBaseUrl ?? '', () => state.auth.getToken());

  authButton.hidden = !state.auth;
  authButton.addEventListener('click', async () => {
    try {
      if (state.auth.signedIn) await state.auth.signOut();
      else await state.auth.signIn();
      await load();
    } catch (err) {
      showBanner(`Sign-in failed: ${err.message}`, 'warn');
    }
    render();
  });
  newButton.addEventListener('click', () => openEditor(null));

  await load();
  render();
}

main().catch((err) => {
  showBanner(`Could not load work items: ${err.message}`, 'warn');
});
