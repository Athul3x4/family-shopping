import { firebaseConfig } from './config.js';
import { cloudStore, previewStore } from './store.js';

const PEOPLE = { Acha: '#1d4ed8', Amma: '#be185d', Ardra: '#7e22ce', Milan: '#c2410c' };
const COPY = {
  wish: { hint: 'Add to wishlist', empty: 'The wishlist is empty. Add anything the family wants to buy some day.', move: 'Next day', moved: 'Moved to Next day' },
  next: { hint: 'Add for the next day', empty: 'Nothing to buy the next day. Add an item, or move one over from the Wishlist.', move: 'Wishlist', moved: 'Moved to Wishlist' },
};
const $ = s => document.querySelector(s);
let store, me = null, items = [], tab = 'next', stop = null, editing = null, timer;
try { if (localStorage.getItem('shopping-tab') === 'wish') tab = 'wish'; } catch {}

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}
function toast(msg, undo) {
  const t = $('#toast'), b = t.querySelector('button');
  t.querySelector('span').textContent = msg;
  b.hidden = !undo;
  b.onclick = () => { t.classList.remove('on'); undo(); };
  t.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('on'), 6000);
}
// Writes show at once and sync when online, so they are never waited for.
const run = p => p.catch(() => toast('That change was not saved. Please try again.'));

function gate(text, actions = []) {
  $('#app').hidden = true;
  $('#gate').hidden = false;
  $('#gate-text').textContent = text;
  $('#gate-actions').replaceChildren(...actions.map(([label, fn, plain]) =>
    el('button', { type: 'button', textContent: label, onclick: fn, className: plain ? 'plain' : '' })));
}
async function googleSignIn() {
  try { await store.signIn(); }
  catch (e) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
    toast(e.code === 'auth/popup-blocked' ? 'Your browser blocked the Google window. Allow pop-ups and try again.'
      : e.code === 'auth/network-request-failed' ? 'No internet connection. Try again when you are online.'
      : e.code === 'auth/unauthorized-domain' ? 'This web address is not yet allowed in Firebase (README, step 3).'
      : 'Google sign-in did not work. Please try again.');
  }
}
function onUser(u) {
  stop?.(); stop = null; me = null; items = [];
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (u.state === 'in') {
    me = u;
    $('#gate').hidden = true;
    $('#app').hidden = false;
    $('#notice').hidden = !store.preview;
    $('#notice').textContent = 'Preview: this list is saved on this device only. Google sign-in and sharing start once Firebase is connected.';
    $('#me').replaceChildren(el('span', { textContent: u.name }), avatar(u.name));
    $('#me').setAttribute('aria-label', `${u.name}, account`);
    stop = store.watch(list => { items = list; render(); }, () => {
      stop = null;
      gate('The list could not be opened. You may no longer have access.', [['Try again', () => location.reload()], ['Sign out', () => store.signOut(), true]]);
    });
    render();
  } else if (u.state === 'denied') {
    gate(`${u.email} is not on the family list. Sign in with the Gmail address that was added for you.`, [['Use another account', () => store.signOut()]]);
  } else if (u.state === 'offline') {
    gate('You need the internet the first time you sign in.', [['Try again', () => location.reload()], ['Sign out', () => store.signOut(), true]]);
  } else if (store.preview) {
    gate('Preview mode. Who are you?', Object.keys(PEOPLE).map(n => [n, () => store.signIn(n)]));
  } else {
    gate('For Acha, Amma, Ardra and Milan. Sign in with your Gmail account.', [['Sign in with Google', googleSignIn]]);
  }
}
function avatar(name) {
  const a = el('span', { className: 'dot', textContent: name[0], ariaHidden: 'true' });
  a.style.setProperty('--c', PEOPLE[name] || '#475569');
  return a;
}

function row(i) {
  const tick = el('button', { type: 'button', className: 'tick', onclick: () => run(store.patch(i.id, { done: !i.done, doneBy: i.done ? '' : me.name })) }, el('i'));
  tick.setAttribute('role', 'checkbox');
  tick.setAttribute('aria-checked', i.done);
  tick.setAttribute('aria-label', `${i.text}, bought`);
  tick.dataset.k = 't' + i.id;
  const what = el('button', { type: 'button', className: 'what', onclick: () => openEdit(i) },
    el('b', { textContent: i.text }),
    el('small', { textContent: i.done && i.doneBy ? `Bought by ${i.doneBy}` : `Added by ${i.by}` }));
  what.dataset.k = 'w' + i.id;
  const li = el('li', {}, tick, what);
  if (!i.done) {
    const c = COPY[i.list];
    const mv = el('button', { type: 'button', className: 'move', textContent: '→ ' + c.move, onclick: () => {
      run(store.patch(i.id, { list: i.list === 'wish' ? 'next' : 'wish' }));
      toast(c.moved, () => run(store.patch(i.id, { list: i.list })));
    } });
    mv.setAttribute('aria-label', `Move ${i.text} to ${c.move}`);
    mv.dataset.k = 'm' + i.id;
    li.append(mv);
  }
  return li;
}
function render() {
  const focus = document.activeElement?.dataset?.k;
  for (const b of document.querySelectorAll('[role=tab]')) {
    const on = b.dataset.list === tab;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
    b.querySelector('.n').textContent = items.filter(i => i.list === b.dataset.list && !i.done).length;
  }
  $('#panel').setAttribute('aria-labelledby', 'tab-' + tab);
  const c = COPY[tab], mine = items.filter(i => i.list === tab).sort((a, b) => b.at - a.at);
  const open = mine.filter(i => !i.done), done = mine.filter(i => i.done);
  $('#text').placeholder = c.hint;
  $('#text').setAttribute('aria-label', c.hint);
  $('#open').replaceChildren(...open.map(row));
  $('#done').replaceChildren(...done.map(row));
  $('#bought').hidden = !done.length;
  $('#empty').hidden = open.length > 0;
  $('#empty').textContent = done.length ? 'Everything here is bought.' : c.empty;
  if (focus) document.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}
function setTab(t) {
  tab = t;
  try { localStorage.setItem('shopping-tab', t); } catch {}
  render();
  scrollTo(0, 0);
}
function removeWithUndo(list, msg) {
  run(store.remove(list.map(i => i.id)));
  toast(msg, () => run(store.put(list)));
}
function openEdit(i) {
  editing = i;
  $('#edit').returnValue = '';
  $('#edit-text').value = i.text;
  $('#edit').showModal();
}

document.querySelectorAll('[role=tab]').forEach(b => {
  b.onclick = () => setTab(b.dataset.list);
  b.onkeydown = e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    setTab(tab === 'wish' ? 'next' : 'wish');
    $('#tab-' + tab).focus();
  };
});
$('#add').onsubmit = e => {
  e.preventDefault();
  const text = $('#text').value.trim();
  if (!text) return $('#text').focus();
  const twin = items.find(i => i.list === tab && !i.done && i.text.toLowerCase() === text.toLowerCase());
  if (twin) toast(`${twin.text} is already on this list`);
  else run(store.put([{ id: store.newId(), text, list: tab, done: false, by: me.name, doneBy: '', at: Date.now() }]));
  $('#text').value = '';
  $('#text').focus();
};
$('#clear').onclick = () => {
  const list = items.filter(i => i.list === tab && i.done);
  removeWithUndo(list, `${list.length} bought ${list.length === 1 ? 'item' : 'items'} cleared`);
};
// Enter in the text field must save, not press the first button (Delete).
$('#edit-text').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#edit-save').click(); } };
$('#edit-cancel').onclick = () => $('#edit').close('cancel');
$('#edit').onclose = () => {
  const i = items.find(x => x.id === editing?.id), text = $('#edit-text').value.trim(), act = $('#edit').returnValue;
  editing = null;
  if (!i || !me) return;
  if (act === 'delete') removeWithUndo([i], `${i.text} deleted`);
  if (act === 'save' && text && text !== i.text) run(store.patch(i.id, { text }));
};
$('#me').onclick = () => {
  $('#acc-title').textContent = me.name;
  $('#acc-text').textContent = store.preview ? 'Preview mode, saved on this device only.' : `Signed in as ${me.email}`;
  $('#signout').textContent = store.preview ? 'Switch person' : 'Sign out';
  $('#account').showModal();
};
$('#acc-close').onclick = () => $('#account').close();
$('#signout').onclick = () => { $('#account').close(); store.signOut(); };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
try {
  store = firebaseConfig ? await cloudStore(firebaseConfig) : previewStore();
  store.start(onUser);
} catch {
  gate('The app could not start. Check your connection and try again.', [['Try again', () => location.reload()]]);
}
