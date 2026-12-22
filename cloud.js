// Optional cloud sync. localStorage stays the main copy, so the app still works offline.
// Shares data, clean, render, ask, toast and Store with the script in index.html.
const V = 'https://www.gstatic.com/firebasejs/13.5.1/';
const META = 'homiq-sync';
const meta = () => { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch { return {}; } };
const setMeta = m => { try { localStorage.setItem(META, JSON.stringify(m)); } catch {} };

let auth, fs, A, F, user = null, home = '', owner = false, status = '', busy = false, again = false, timer;
let lastJson = JSON.stringify(data);

function show(text){ status = text; const el = document.querySelector('#cloudStatus'); if (el) el.textContent = text; }

const button = (act, text, cls='soft') => `<button type="button" class="btn ${cls}" data-cloud="${act}">${text}</button>`;
const WHY = 'Recommended: use your data on other devices and share it with your household.';

window.cloudCard = () => {
  const body = !window.FIREBASE_CONFIG ? '<p class="muted">Not set up yet.</p>'
    : !auth ? '<p class="muted">Cannot connect. Reopen the app when you are online.</p>'
    : !user ? `<p class="muted" style="margin-bottom:12px">${WHY}</p><div class="btns">${button('open','Sign in','')}</div>`
    : `<p>Signed in as <b>${user.email.replace(/[<>&]/g,'')}</b></p><div class="btns" style="margin-top:10px">${button('now','Sync now')}${button('out','Sign out')}</div>
      <h2>Household sharing</h2>` + (home
      ? `<label>Household code<input readonly value="${home}"></label><p class="muted" style="margin:8px 0">Anyone with this code can see and change this data.</p><div class="btns">${button('copy','Copy code')}${button('leave', owner ? 'Stop sharing' : 'Leave')}</div>`
      : `<div class="btns">${button('share','Share my data','')}</div><label style="margin-top:12px">Have a code?<input id="cloudCode" autocomplete="off" autocapitalize="off"></label><div class="btns" style="margin-top:10px">${button('join','Join household')}</div>`);
  return `<h2>Account</h2><div class="card">${body}<p class="muted" id="cloudStatus" role="status" style="margin-top:8px">${status}</p></div>`;
};

const box = document.body.appendChild(document.createElement('dialog'));
function openSignIn(){
  box.innerHTML = `<div style="text-align:center">${LOGO.replace('<svg ','<svg style="width:72px;height:72px" ')}</div>
    <h2 style="text-align:center;margin:8px 0">Sign in to HomiQ</h2><p class="muted">${WHY}</p>
    <label>Email<input id="cloudEmail" type="email" autocomplete="email"></label><label style="margin-top:10px">Password<input id="cloudPass" type="password" autocomplete="current-password"></label>
    <div class="btns" style="margin-top:14px">${button('in','Sign in','')}${button('up','Create account')}</div>
    <p class="error" id="cloudError" role="alert" style="margin:8px 0 0"></p>
    <div style="text-align:center">${button('reset','Forgot password?').replace('btn soft','link')}${button('later','Not now').replace('btn soft','link')}</div>`;
  box.showModal();
}
let tourDone = false;
function offer(){   // asked once, after the tutorial
  if (user || !auth || step >= 0 || (window.newcomer && !tourDone) || localStorage.getItem('homiq-offered')) return;
  localStorage.setItem('homiq-offered', '1');
  box.innerHTML = `<h2 style="text-align:center;margin:0 0 10px">Set up an account now?</h2>
    <p class="muted">Share your electricity data with your household and see it on your other devices. You can also do this later in Settings.</p>
    <div class="btns">${button('open','Set up now','')}${button('later','Not now')}</div>`;
  box.showModal();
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
    if (joined !== home || snap.data()?.owner) { home = joined; owner = snap.data()?.owner === user.uid; if (tab === 'settings') render(); }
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

const userRef = () => F.doc(fs, 'users', user.uid);
const setHome = code => F.setDoc(userRef(), {home: code || F.deleteField()}, {merge:true});

async function household(act){
  try {
    if (act === 'share') {
      const ref = F.doc(F.collection(fs, 'homes'));
      await F.setDoc(ref, {json:JSON.stringify(data), at:Date.now(), owner:user.uid, members:[user.uid]});
      await setHome(ref.id);
    }
    if (act === 'join') {
      const code = document.querySelector('#cloudCode').value.trim();
      if (!/^\w{20}$/.test(code)) return show('Check the code. It has 20 letters and numbers.');
      if (!await ask('Join this household? This phone will show their data.', 'Join')) return;
      await F.updateDoc(F.doc(fs, 'homes', code), {members:F.arrayUnion(user.uid)});
      try { localStorage.setItem('homiq-before-sync', JSON.stringify(data)); } catch {}
      await setHome(code);
    }
    if (act === 'leave') {
      if (!await ask(owner ? 'Stop sharing? Others will lose access.' : 'Leave this household?', 'Yes')) return;
      const ref = F.doc(fs, 'homes', home);
      if (owner) {
        await F.setDoc(userRef(), {json:JSON.stringify(data), at:Date.now()});
        await F.deleteDoc(ref);
      } else { await F.updateDoc(ref, {members:F.arrayRemove(user.uid)}); await setHome(''); }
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
  if (['share','join','leave'].includes(act)) return household(act);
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
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

if (window.FIREBASE_CONFIG) try {
  const [App, Auth, Fire] = await Promise.all(['app','auth','firestore'].map(n => import(`${V}firebase-${n}.js`)));
  A = Auth; F = Fire;
  const app = App.initializeApp(window.FIREBASE_CONFIG);
  auth = A.getAuth(app); fs = F.getFirestore(app);
  A.onAuthStateChanged(auth, u => {
    user = u; status = ''; home = ''; owner = false;
    if (u) box.close();
    else offer();
    if (tab === 'settings') render();
    sync();
  });
} catch (e) { console.error(e); }
if (tab === 'settings') render();
