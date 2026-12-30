/* Photos admin shared by the seven sample sites.
   Each site's photos.html sets window.PHOTOS_ADMIN before loading this file:
   { dir, business, accent, storeTitle, storeHint, products: [[id, name], ...], productTitle, extraLink: [href, text] }
   Data is saved to <dir>/media.json and photos to <dir>/media/ in the GitHub repo:
   { "store": [{ "id", "photo", "caption" }], "products": { "<id>": { "photo" } } } */
(() => {
  const C = window.PHOTOS_ADMIN;
  const REPO = 'jay87-jpg/' + C.repo, BRANCH = 'main', DIR = C.dir || '';
  const PRE = DIR ? DIR + '/' : '';
  const API = `https://api.github.com/repos/${REPO}/contents/`;
  const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${PRE}`;
  const KEY = 'photos-token-' + C.repo;
  const MAX_STORE = 12;
  let token = '', data = { store: [], products: {} }, sha = '', busy = false;
  const previews = {};
  try { token = localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || ''; } catch (_) {}

  document.documentElement.style.setProperty('--accent', C.accent || '#1F2A44');
  document.title = `${C.business} photos admin (sample)`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  document.body.innerHTML = `
  <a class="skip" href="#main">Skip to the admin</a>
  <header class="top"><b>${esc(C.business)}</b><span>Photos admin, for the business only</span><nav>${C.extraLink ? `<a href="${esc(C.extraLink[0])}">${esc(C.extraLink[1])}</a>` : ''}<a href="./">Back to the site</a></nav></header>
  <main class="wrap" id="main">
    <h1>Photos</h1>
    <p class="lead">Add photos of your business, and if you like, of your products. Changes reach the live site about a minute after you save.</p>
    <section class="box" id="login" aria-labelledby="h-login">
      <h2 id="h-login">Connect to GitHub</h2>
      <p>This page saves photos into the site's GitHub repo, so it needs a GitHub access token once.</p>
      <ol class="steps">
        <li>On GitHub, open Settings, then Developer settings, then Fine-grained tokens, and choose Generate new token.</li>
        <li>Under Repository access, choose Only select repositories, then pick <b>thread-room-tailor</b>.</li>
        <li>Under Permissions, set Contents to Read and write. Nothing else is needed.</li>
        <li>Copy the token and paste it below. Don't send it to anyone.</li>
      </ol>
      <label class="f" for="tok">Access token<input id="tok" type="password" autocomplete="off" spellcheck="false"></label>
      <label class="chk"><input type="checkbox" id="remember"> Remember on this device</label>
      <button class="btn solid" id="connect" type="button">Connect</button>
      <p class="msg" id="lmsg" role="status"></p>
    </section>
    <div id="app" hidden>
      <div class="row between"><p class="msg" id="msg" role="status"></p><button class="btn warn" type="button" id="logout">Forget token</button></div>
      <section class="box" aria-labelledby="h-store">
        <h2 id="h-store">${esc(C.storeTitle || 'Business photos')}</h2>
        <p>${esc(C.storeHint || 'Photos of your shop, team or work space. They show in their own section on the site.')} Up to ${MAX_STORE} photos.</p>
        <form id="sf" novalidate>
          <label class="f" for="s-photo">Photo<input type="file" id="s-photo" accept="image/*"></label>
          <label class="f" for="s-cap">Caption <small>(optional, customers see it)</small><input type="text" id="s-cap" maxlength="80" placeholder="The front counter in the morning"></label>
          <button class="btn solid" type="submit">Add photo</button>
        </form>
        <div class="grid" id="store"></div>
      </section>
      ${C.products && C.products.length ? `<section class="box" aria-labelledby="h-prod">
        <h2 id="h-prod">${esc(C.productTitle || 'Product photos')} <small>(optional)</small></h2>
        <p>Add a photo for any item you like. Items without a photo keep the drawing on the site.</p>
        <div class="grid" id="products"></div>
      </section>` : ''}
    </div>
  </main>`;
  const $ = id => document.getElementById(id);

  const b64 = s => btoa(unescape(encodeURIComponent(s)));
  const unb64 = s => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));
  const gh = async (path, opts = {}) => {
    const r = await fetch(API + path, { ...opts, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (r.status === 401 || r.status === 403) throw new Error('GitHub refused the token. Check it has Contents: Read and write on thread-room-tailor, and has not expired.');
    if (r.status === 409 || (r.status === 422 && opts.method === 'PUT')) throw new Error('The photo list changed somewhere else. Reload this page and try again.');
    if (!r.ok && r.status !== 404) throw new Error('GitHub answered with error ' + r.status + '. Try again in a minute.');
    return r;
  };
  const say = (text, kind, el = 'msg') => { const m = $(el); m.textContent = text; m.className = 'msg' + (kind ? ' ' + kind : ''); };
  const load = async () => {
    const r = await gh(`${PRE}media.json?ref=${BRANCH}`);
    if (r.status === 404) { data = { store: [], products: {} }; sha = ''; return; }
    const j = await r.json(); sha = j.sha;
    const d = JSON.parse(unb64(j.content)) || {};
    data = { store: Array.isArray(d.store) ? d.store : [], products: d.products && typeof d.products === 'object' ? d.products : {} };
  };
  const save = async msg => {
    const body = { message: msg, content: b64(JSON.stringify(data, null, 2) + '\n'), branch: BRANCH };
    if (sha) body.sha = sha;
    const j = await (await gh(`${PRE}media.json`, { method: 'PUT', body: JSON.stringify(body) })).json(); sha = j.content.sha;
  };
  // Shrink in the browser before upload (max 1600 px, JPEG).
  const shrink = file => new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => rej(new Error('That file could not be read as a picture. Try a JPG or PNG photo.'));
    img.src = url;
  });
  const putPhoto = async (name, dataUrl, label) => {
    const path = `media/${name}-${Date.now().toString(36)}.jpg`;
    await gh(`${PRE}${path}`, { method: 'PUT', body: JSON.stringify({ message: 'Add photo: ' + label, content: dataUrl.split(',')[1], branch: BRANCH }) });
    return path;
  };
  const delPhoto = async path => {
    if (!path || !path.startsWith('media/')) return;
    const r = await gh(`${PRE}${path}?ref=${BRANCH}`); if (r.status === 404) return;
    const j = await r.json();
    await gh(`${PRE}${path}`, { method: 'DELETE', body: JSON.stringify({ message: 'Remove photo ' + path, sha: j.sha, branch: BRANCH }) });
  };
  const lock = on => { busy = on; document.querySelectorAll('#app button, #app input').forEach(b => b.disabled = on); };
  const src = (key, path) => previews[key] || RAW + path;
  const run = async (label, fn) => {
    if (busy) return; lock(true); say(label);
    try { await load(); await fn(); }
    catch (e) { say(e.message, 'err'); }
    lock(false); render();
  };

  const render = () => {
    const sg = $('store'); sg.innerHTML = '';
    if (!data.store.length) sg.innerHTML = '<p class="empty">No business photos yet. The section stays hidden on the site until you add one.</p>';
    data.store.forEach((p, i) => {
      const card = document.createElement('article'); card.className = 'card';
      const img = new Image(); img.alt = p.caption || 'Business photo ' + (i + 1); img.src = src(p.id, p.photo);
      const cap = document.createElement('label'); cap.className = 'f sm'; cap.textContent = 'Caption';
      const ci = document.createElement('input'); ci.type = 'text'; ci.maxLength = 80; ci.value = p.caption || ''; cap.appendChild(ci);
      const acts = document.createElement('div'); acts.className = 'acts';
      const mk = (t, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + cls; b.textContent = t; b.onclick = fn; acts.appendChild(b); };
      mk('Save caption', '', () => run('Saving…', async () => { const x = data.store.find(s => s.id === p.id); if (!x) return; x.caption = ci.value.trim(); await save('Update caption'); say('Caption saved. The live site updates in about a minute.', 'ok'); }));
      if (i > 0) mk('Move up', '', () => run('Saving…', async () => { const k = data.store.findIndex(s => s.id === p.id); if (k > 0) { data.store.splice(k - 1, 0, data.store.splice(k, 1)[0]); await save('Reorder business photos'); } say('Order saved.', 'ok'); }));
      mk('Remove', 'warn', () => { if (!confirm('Remove this photo from the site?')) return; run('Removing…', async () => { const k = data.store.findIndex(s => s.id === p.id); if (k < 0) return; const [x] = data.store.splice(k, 1); await save('Remove business photo'); await delPhoto(x.photo).catch(() => {}); say('Photo removed.', 'ok'); }); });
      card.append(img, cap, acts); sg.appendChild(card);
    });
    const pg = $('products'); if (!pg) return; pg.innerHTML = '';
    C.products.forEach(([id, name]) => {
      const p = data.products[id];
      const card = document.createElement('article'); card.className = 'card';
      card.innerHTML = `<div class="pic">${p ? '' : '<span>No photo. The drawing is shown.</span>'}</div><b>${esc(name)}</b><div class="acts"><input type="file" accept="image/*" id="pf-${esc(id)}" class="vh"><label class="btn solid" for="pf-${esc(id)}" role="button" tabindex="0">${p ? 'Replace photo' : 'Add photo'}</label></div>`;
      if (p) { const img = new Image(); img.alt = 'Current photo of ' + name; img.src = src('p-' + id, p.photo); card.querySelector('.pic').appendChild(img); }
      const input = card.querySelector('input'), lab = card.querySelector('label');
      lab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
      input.addEventListener('change', () => { const f = input.files[0]; if (!f) return; run(`Uploading the ${name} photo…`, async () => {
        const url = await shrink(f), path = await putPhoto('product-' + id, url, name), old = data.products[id] && data.products[id].photo;
        data.products[id] = { photo: path }; await save('Set product photo: ' + name);
        if (old && old !== path) await delPhoto(old).catch(() => {});
        previews['p-' + id] = url; say(`${name} photo saved. The site shows it in about a minute.`, 'ok');
      }); });
      if (p) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn warn'; b.textContent = 'Remove photo'; b.onclick = () => { if (!confirm(`Remove the ${name} photo? The drawing comes back.`)) return; run('Removing…', async () => { const old = data.products[id] && data.products[id].photo; delete data.products[id]; await save('Remove product photo: ' + name); await delPhoto(old).catch(() => {}); delete previews['p-' + id]; say(`${name} photo removed.`, 'ok'); }); }; card.querySelector('.acts').appendChild(b); }
      pg.appendChild(card);
    });
  };

  $('sf').addEventListener('submit', e => {
    e.preventDefault();
    const f = $('s-photo').files[0], caption = $('s-cap').value.trim();
    if (!f) { say('Choose a photo first.', 'err'); $('s-photo').focus(); return; }
    run('Uploading the photo…', async () => {
      if (data.store.length >= MAX_STORE) throw new Error(`There are already ${MAX_STORE} photos. Remove one first.`);
      const url = await shrink(f), id = 's' + Date.now().toString(36), path = await putPhoto('business', url, caption || 'business photo');
      data.store.push({ id, photo: path, caption }); await save('Add business photo');
      previews[id] = url; $('sf').reset(); say('Photo added. The site shows it in about a minute.', 'ok');
    });
  });
  const start = async () => {
    say('Connecting…', '', 'lmsg');
    try { await load(); $('login').hidden = true; $('app').hidden = false; render(); }
    catch (e) { say(e.message, 'err', 'lmsg'); $('login').hidden = false; $('app').hidden = true; }
  };
  $('connect').onclick = () => {
    token = $('tok').value.trim(); if (!token) { say('Paste the access token first.', 'err', 'lmsg'); return; }
    try { ($('remember').checked ? localStorage : sessionStorage).setItem(KEY, token); } catch (_) {}
    $('tok').value = ''; start();
  };
  $('logout').onclick = () => { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (_) {} token = ''; $('app').hidden = true; $('login').hidden = false; say('Token removed from this device.', 'ok', 'lmsg'); };
  if (token) start();
})();
