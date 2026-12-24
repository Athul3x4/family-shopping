// Two interchangeable stores with the same methods:
// cloud (Firebase, shared by the family) and preview (this device only).
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

export function previewStore() {
  const KEY = 'shopping-preview';
  let items = [], who = null, onItems = () => {}, onUser = () => {};
  try { ({ items = [], who = null } = JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ items, who })); } catch {}
    onItems([...items]);
  };
  const user = () => who ? { state: 'in', name: who } : { state: 'out' };
  return {
    preview: true, newId,
    start(cb) { onUser = cb; cb(user()); },
    signIn(name) { who = name; save(); onUser(user()); },
    signOut() { who = null; save(); onUser(user()); },
    watch(cb) { onItems = cb; cb([...items]); return () => { onItems = () => {}; }; },
    async put(list) { const ids = new Set(list.map(i => i.id)); items = [...items.filter(i => !ids.has(i.id)), ...list]; save(); },
    async patch(id, change) { items = items.map(i => i.id === id ? { ...i, ...change } : i); save(); },
    async remove(ids) { items = items.filter(i => !ids.includes(i.id)); save(); },
  };
}

export async function cloudStore(config) {
  const fb = await import('./vendor/firebase.js');
  const app = fb.initializeApp(config);
  const auth = fb.getAuth(app);
  const db = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
  const ref = id => fb.doc(db, 'items', id);

  async function identify(u) {
    const email = (u.email || '').toLowerCase(), key = 'shopping-name-' + u.uid;
    try {
      const snap = await fb.getDoc(fb.doc(db, 'members', email));
      if (snap.exists() && snap.data().name) {
        const name = String(snap.data().name);
        try { localStorage.setItem(key, name); } catch {}
        return { state: 'in', name, email };
      }
      try { localStorage.removeItem(key); } catch {}
      return { state: 'denied', email };
    } catch (e) {
      if (e.code === 'permission-denied') return { state: 'denied', email };
      let name = null;                       // offline: use the name from last time
      try { name = localStorage.getItem(key); } catch {}
      return name ? { state: 'in', name, email } : { state: 'offline', email };
    }
  }

  return {
    preview: false, newId,
    start(cb) {
      let turn = 0;
      fb.onAuthStateChanged(auth, async u => {
        const mine = ++turn;
        const result = u ? await identify(u) : { state: 'out' };
        if (mine === turn) cb(result);
      });
    },
    signIn() {
      const google = new fb.GoogleAuthProvider();
      google.setCustomParameters({ prompt: 'select_account' });
      return fb.signInWithPopup(auth, google);
    },
    signOut: () => fb.signOut(auth),
    watch: (cb, fail) => fb.onSnapshot(fb.collection(db, 'items'),
      s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), fail),
    put(list) {
      const b = fb.writeBatch(db);
      for (const { id, ...data } of list) b.set(ref(id), data);
      return b.commit();
    },
    patch: (id, change) => fb.updateDoc(ref(id), change),
    remove(ids) {
      const b = fb.writeBatch(db);
      ids.forEach(id => b.delete(ref(id)));
      return b.commit();
    },
  };
}
