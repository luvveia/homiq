// Optional cloud sync. localStorage stays the main copy, so the app still works offline.
// Shares data, clean, render, ask, toast and Store with the script in index.html.
const V = 'https://www.gstatic.com/firebasejs/13.5.1/';
const META = 'homiq-sync';
const meta = () => { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch { return {}; } };
const setMeta = m => { try { localStorage.setItem(META, JSON.stringify(m)); } catch {} };

let auth, fs, A, F, user = null, status = '', busy = false, again = false, timer;
let lastJson = JSON.stringify(data);

function show(text){ status = text; const el = document.querySelector('#cloudStatus'); if (el) el.textContent = text; }

window.cloudCard = () => {
  const body = !window.FIREBASE_CONFIG ? '<p class="muted">Not set up yet. See FIREBASE_SETUP.md.</p>'
    : !auth ? '<p class="muted">Cannot connect. Reopen the app when you are online.</p>'
    : user ? `<p>Signed in as <b>${user.email.replace(/[<>&]/g,'')}</b></p><div class="btns" style="margin-top:10px"><button type="button" class="btn soft" data-cloud="now">Sync now</button><button type="button" class="btn soft" data-cloud="out">Sign out</button></div>`
    : `<label>Email<input id="cloudEmail" type="email" autocomplete="email"></label><label style="margin-top:10px">Password<input id="cloudPass" type="password" autocomplete="current-password"></label><div class="btns" style="margin-top:12px"><button type="button" class="btn" data-cloud="in">Sign in</button><button type="button" class="btn soft" data-cloud="up">Create account</button><button type="button" class="btn soft" data-cloud="reset">Forgot password</button></div>`;
  return `<h2>Cloud sync</h2><div class="card">${body}<p class="muted" id="cloudStatus" role="status" style="margin-top:8px">${status}</p></div>`;
};

window.cloudChanged = () => {
  const json = JSON.stringify(data);
  if (json === lastJson) return;
  lastJson = json;
  setMeta({...meta(), dirty:true});
  clearTimeout(timer); timer = setTimeout(sync, 1500);
};

function pull(cloud){
  data = clean(JSON.parse(cloud.json));
  lastJson = JSON.stringify(data);
  Store.save(data); openKey = null; render();
}

async function sync(){
  if (!user) return;
  if (busy) { again = true; return; }
  busy = true; show('Syncing…');
  try {
    const ref = F.doc(fs, 'users', user.uid);
    const snap = await F.getDocFromServer(ref);
    const cloud = snap.exists() ? snap.data() : null;
    let m = meta();
    if (m.uid !== user.uid) m = {uid:user.uid, at:0, dirty:!data.sample};
    let upload = !data.sample && (m.dirty || !cloud);
    if (cloud && cloud.at !== m.at) {          // the cloud changed since this phone last saw it
      const conflict = m.dirty && !data.sample && cloud.json !== JSON.stringify(data);
      const useCloud = !conflict || await ask('This phone and the cloud both have changes. Use the cloud copy? Cancel keeps this phone’s data.', 'Use cloud');
      if (conflict) try { localStorage.setItem('homiq-before-sync', useCloud ? JSON.stringify(data) : cloud.json); } catch {}
      if (useCloud) { pull(cloud); upload = false; m.dirty = false; }
      m.at = cloud.at;
    }
    if (upload) {
      const json = JSON.stringify(data), at = Date.now();
      await F.setDoc(ref, {json, at});
      m = {uid:user.uid, at, dirty:JSON.stringify(data) !== json};
    }
    setMeta(m); show('Up to date.');
  } catch (e) {
    console.error(e);
    show(e.code === 'permission-denied' ? 'Cloud refused access. Check your Firestore rules.' : 'Not synced. Your data is safe on this phone.');
  }
  busy = false;
  if (again) { again = false; sync(); }
}

const MESSAGES = {
  'auth/invalid-credential':'Wrong email or password.', 'auth/invalid-email':'Check the email address.',
  'auth/email-already-in-use':'That email already has an account.', 'auth/weak-password':'Use at least 6 characters.',
  'auth/missing-password':'Enter your password.', 'auth/network-request-failed':'No internet connection.'
};

document.addEventListener('click', async e => {
  const act = e.target.closest('[data-cloud]')?.dataset.cloud;
  if (!act) return;
  if (act === 'now') return sync();
  if (act === 'out') return A.signOut(auth);
  const email = document.querySelector('#cloudEmail').value.trim(), pass = document.querySelector('#cloudPass').value;
  try {
    if (act === 'in') await A.signInWithEmailAndPassword(auth, email, pass);
    if (act === 'up') await A.createUserWithEmailAndPassword(auth, email, pass);
    if (act === 'reset') { await A.sendPasswordResetEmail(auth, email); show('If that account exists, a reset email is on its way.'); }
  } catch (err) { show(MESSAGES[err.code] || 'Could not do that. Try again.'); }
});

addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

if (window.FIREBASE_CONFIG) try {
  const [App, Auth, Fire] = await Promise.all(['app','auth','firestore'].map(n => import(`${V}firebase-${n}.js`)));
  A = Auth; F = Fire;
  const app = App.initializeApp(window.FIREBASE_CONFIG);
  auth = A.getAuth(app); fs = F.getFirestore(app);
  A.onAuthStateChanged(auth, u => { user = u; status = ''; if (tab === 'settings') render(); sync(); });
} catch (e) { console.error(e); }
if (tab === 'settings') render();
