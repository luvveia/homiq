// Optional cloud sync. localStorage stays the main copy, so the app still works offline.
// Shares data, clean, render, ask, toast and Store with the script in index.html.
const V = 'https://www.gstatic.com/firebasejs/13.5.1/';
const META = 'homiq-sync';
// used if firebase-config.js is missing or has the wrong format
window.FIREBASE_CONFIG ||= {
  apiKey: "AIzaSyAinpayjZ36wPgwHrCbZKGk79UropeSoAQ",
  authDomain: "homiq-e0ae6.firebaseapp.com",
  projectId: "homiq-e0ae6",
  storageBucket: "homiq-e0ae6.firebasestorage.app",
  messagingSenderId: "769210951912",
  appId: "1:769210951912:web:bcffc82ac030c4746d815d"
};
const meta = () => { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch { return {}; } };
const setMeta = m => { try { localStorage.setItem(META, JSON.stringify(m)); } catch {} };

let auth, fs, A, F, user = null, home = '', owner = false, ownerId = '', members = [], names = {}, watched = '', unwatch, status = '', busy = false, again = false, timer;
let lastJson = JSON.stringify(data);

function show(text){ status = text; const el = document.querySelector('#cloudStatus'); if (el) el.textContent = text; }

const button = (act, text, cls='soft', attr='') => `<button type="button" class="btn ${cls}" data-cloud="${act}" ${attr}>${text}</button>`;
const stack = html => `<div style="display:grid;gap:10px;margin-top:12px">${html}</div>`;
const safe = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const WHY = 'Recommended: use your data on other devices and share it with your household.';

function people(){
  return `<h2 style="margin:18px 0 4px">People (${members.length})</h2><div style="margin-bottom:4px">${members.map(id => `<div class="row"><div class="grow"><b>${safe(names[id] || 'Member')}</b><div class="muted">${id === ownerId ? 'Owner' : 'Member'}${id === user.uid ? ', you' : ''}</div></div>${owner && id !== user.uid ? `<button type="button" class="small danger" data-cloud="remove" data-uid="${safe(id)}">Remove</button>` : ''}</div>`).join('')}</div>`;
}

window.cloudCard = () => {
  const body = !window.FIREBASE_CONFIG ? '<p class="muted">Not set up yet.</p>'
    : !auth ? '<p class="muted">Cannot connect. Reopen the app when you are online.</p>'
    : !user ? `<p class="muted">${WHY} To join a household, sign in first, then enter its code here.</p>${stack(button('open','Sign in or create account',''))}`
    : `<p>Signed in as <b>${safe(user.email)}</b></p>` + (home
      ? people() + `<label style="margin-top:12px">Household code<input readonly value="${safe(home)}"></label>
        <p class="muted" style="margin-top:8px">Anyone with this code can join, see and edit.</p>${stack(button('copy','Copy code','') + button('leave', owner ? 'Stop sharing' : 'Leave household','soft danger'))}`
      : `${stack(button('share','Share my household',''))}<label style="margin-top:16px">Or join with a code<input id="cloudCode" autocomplete="off" autocapitalize="off"></label>${stack(button('join','Join household'))}`)
      + stack(button('now','Sync now') + button('out','Sign out'));
  return `<h2>Account</h2><div class="card">${body}<p class="muted" id="cloudStatus" role="status" style="margin-top:8px">${status}</p></div>`;
};

const box = document.body.appendChild(document.createElement('dialog'));
box.tabIndex = -1; box.setAttribute('autofocus', '');   // nothing is highlighted until tapped
function openSignIn(){
  box.innerHTML = `<div style="text-align:center">${LOGO.replace('<svg ','<svg style="width:72px;height:72px" ')}</div>
    <h2 style="text-align:center;margin:8px 0">Sign in to HomiQ</h2><p class="muted">${WHY}</p>
    <label>Email<input id="cloudEmail" type="email" autocomplete="email"></label><label style="margin-top:10px">Password<input id="cloudPass" type="password" autocomplete="current-password"></label>
    ${stack(button('in','Sign in','') + button('up','Create account'))}
    <p class="error" id="cloudError" role="alert" style="margin:8px 0 0"></p>
    <div style="display:flex;justify-content:space-between">${button('reset','Forgot password?').replace('btn soft','link')}${button('later','Not now').replace('btn soft','link')}</div>`;
  if (!box.open) box.showModal(); box.focus();
}
let tourDone = false;
function offer(){   // asked once, after the tutorial
  if (user || !auth || step >= 0 || (window.newcomer && !tourDone) || localStorage.getItem('homiq-offered')) return;
  localStorage.setItem('homiq-offered', '1');
  box.innerHTML = `<h2 style="text-align:center;margin:0 0 10px">Set up an account now?</h2>
    <p class="muted">Share your electricity data with your household and see it on your other devices. You can also do this later in Settings.</p>
    ${stack(button('open','Set up now') + button('later','Not now'))}`;
  box.showModal(); box.focus();
}
document.addEventListener('click', e => { if (e.target.closest('[data-guide="-1"]')) { tourDone = true; offer(); } });
const fail = text => { const el = box.querySelector('#cloudError'); if (el) el.textContent = text; };

window.cloudChanged = () => {
  const json = JSON.stringify(data);
  if (json === lastJson) return;
  lastJson = json;
  setMeta({...meta(), dirty:true});
  clearTimeout(timer); timer = setTimeout(sync, 1500);
};

function pull(cloud){
  const {theme, color, strength} = data;          // each phone keeps its own look
  data = {...clean(JSON.parse(cloud.json)), theme, color, strength};
  lastJson = JSON.stringify(data);
  Store.save(data); openKey = null; render();
}

async function sync(){
  if (!user) return;
  if (busy) { again = true; return; }
  busy = true; show('Syncing…');
  try {
    const mine = await F.getDocFromServer(userRef());
    const joined = mine.data()?.home || '';
    const ref = joined ? F.doc(fs, 'homes', joined) : userRef();
    const snap = joined ? await F.getDocFromServer(ref) : mine;
    const info = joined ? snap.data() || {} : {};
    const seen = JSON.stringify([home, members, names]);
    home = joined; ownerId = info.owner || ''; owner = ownerId === user.uid; members = info.members || []; names = info.names || {};
    if (joined && snap.data() && !names[user.uid]) await F.updateDoc(ref, {[`names.${user.uid}`]: user.email});
    if (tab === 'settings' && seen !== JSON.stringify([home, members, names])) render();
    watch();
    const cloud = snap.data()?.json ? snap.data() : null;
    let m = meta();
    if (m.uid !== user.uid) m = {uid:user.uid, at:0, dirty:!data.sample, home};
    if (m.home !== home) m = {uid:user.uid, at:0, dirty:false, home};   // moved to another household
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
      await F.setDoc(ref, {json, at}, {merge:true});
      m = {uid:user.uid, home, at, dirty:JSON.stringify(data) !== json};
    }
    setMeta(m); show('Up to date.');
  } catch (e) {
    console.error(e);
    if (home && e.code === 'permission-denied') { await setHome(''); again = true; }   // sharing was stopped
    show(e.code === 'permission-denied' ? 'Cloud refused access. Check your Firestore rules.' : 'Not synced. Your data is safe on this phone.');
  }
  busy = false;
  if (again) { again = false; sync(); }
}

function watch(){          // live updates from the rest of the household
  const code = user ? home : '';
  if (code === watched) return;
  unwatch?.(); watched = code;
  unwatch = code ? F.onSnapshot(F.doc(fs, 'homes', code), () => sync(), () => sync()) : null;
}
const userRef = () => F.doc(fs, 'users', user.uid);
const setHome = code => F.setDoc(userRef(), {home: code || F.deleteField()}, {merge:true});

async function household(act, uid){
  try {
    if (act === 'share') {
      const ref = F.doc(F.collection(fs, 'homes'));
      await F.setDoc(ref, {json:JSON.stringify(data), at:Date.now(), owner:user.uid, members:[user.uid], names:{[user.uid]:user.email}, blocked:[]});
      await setHome(ref.id);
    }
    if (act === 'join') {
      const code = document.querySelector('#cloudCode').value.trim();
      if (!/^\w{20}$/.test(code)) return show('Check the code. It has 20 letters and numbers.');
      if (!await ask('Join this household? This phone will show their data.', 'Join')) return;
      await F.updateDoc(F.doc(fs, 'homes', code), {members:F.arrayUnion(user.uid), [`names.${user.uid}`]:user.email});
      try { localStorage.setItem('homiq-before-sync', JSON.stringify(data)); } catch {}
      await setHome(code);
    }
    if (act === 'leave') {
      if (!await ask(owner ? 'Stop sharing? Others will lose access.' : 'Leave this household?', 'Yes')) return;
      const ref = F.doc(fs, 'homes', home);
      if (owner) {
        await F.setDoc(userRef(), {json:JSON.stringify(data), at:Date.now()});
        await F.deleteDoc(ref);
      } else { await F.updateDoc(ref, {members:F.arrayRemove(user.uid), [`names.${user.uid}`]:F.deleteField()}); await setHome(''); }
    }
    if (act === 'remove') {
      if (!await ask(`Remove ${names[uid] || 'this person'} from the household?`, 'Remove')) return;
      await F.updateDoc(F.doc(fs, 'homes', home), {members:F.arrayRemove(uid), [`names.${uid}`]:F.deleteField(), blocked:F.arrayUnion(uid)});
    }
    await sync();
    if (tab === 'settings') render();
  } catch (e) { console.error(e); show(act === 'join' ? 'Could not join. Check the code.' : 'Could not do that. Try again.'); }
}

const MESSAGES = {
  'auth/invalid-credential':'Wrong email or password.', 'auth/invalid-email':'Check the email address.',
  'auth/email-already-in-use':'That email already has an account.', 'auth/weak-password':'Use at least 6 characters.',
  'auth/missing-password':'Enter your password.', 'auth/network-request-failed':'No internet connection.'
};

document.addEventListener('click', async e => {
  const act = e.target.closest('[data-cloud]')?.dataset.cloud;
  if (!act) return;
  if (act === 'open') return openSignIn();
  if (act === 'later') return box.close();
  if (act === 'copy') return navigator.clipboard.writeText(home).then(() => show('Code copied.'), () => show('Press and hold the code to copy it.'));
  if (['share','join','leave','remove'].includes(act)) return household(act, e.target.closest('[data-uid]')?.dataset.uid);
  if (act === 'now') return sync();
  if (act === 'out') return A.signOut(auth);
  const email = document.querySelector('#cloudEmail').value.trim(), pass = document.querySelector('#cloudPass').value;
  try {
    if (act === 'in') await A.signInWithEmailAndPassword(auth, email, pass);
    if (act === 'up') await A.createUserWithEmailAndPassword(auth, email, pass);
    if (act === 'reset') { await A.sendPasswordResetEmail(auth, email); fail('If that account exists, a reset email is on its way.'); }
  } catch (err) { fail(MESSAGES[err.code] || 'Could not do that. Try again.'); }
});

addEventListener('online', sync);
document.addEventListener('click', e => { if (e.target.closest('[data-tab="settings"]')) sync(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

if (window.FIREBASE_CONFIG) try {
  const [App, Auth, Fire] = await Promise.all(['app','auth','firestore'].map(n => import(`${V}firebase-${n}.js`)));
  A = Auth; F = Fire;
  const app = App.initializeApp(window.FIREBASE_CONFIG);
  auth = A.getAuth(app); fs = F.getFirestore(app);
  A.onAuthStateChanged(auth, u => {
    user = u; status = ''; home = ''; owner = false; members = []; names = {}; watch();
    if (u) box.close();
    else offer();
    if (tab === 'settings') render();
    sync();
  });
} catch (e) { console.error(e); }
if (tab === 'settings') render();
