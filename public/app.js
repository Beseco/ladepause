import { CATALOG, STARTER } from '/catalog.js';
import { weg, taste, umweg } from '/vollbild.js';
const $ = id => document.getElementById(id);
let cfg, editing = false, cur = null, saving = Promise.resolve(), pairTimer;
// crypto.randomUUID gibt es nur über HTTPS, deshalb getRandomValues
const uid = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');

function toast(t, ms = 3500) { const e = $('toast'); ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(e); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); }
async function api(method, url, body, timeout) {
  let r; try { r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body), signal: timeout ? AbortSignal.timeout?.(timeout) : undefined }); }
  catch { throw new Error('Server nicht erreichbar'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Fehler ' + r.status), { status: r.status });
  return j;
}
function save() {
  render();
  saving = saving.then(async () => {
    try { cfg.rev = (await api('PUT', '/api/config', cfg)).rev; }
    catch (e) {
      toast(e.message);
      if (e.status === 401) return showGate();
      if (e.status) { cfg = await api('GET', '/api/config'); render(); }
    }
  }).catch(e => toast(e.message));
  return saving;
}
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const find = id => { for (const s of cfg.sections) { const i = s.apps.findIndex(a => a.id === id); if (i >= 0) return { s, i, a: s.apps[i] }; } };

/* Anzeige */
function iconEl(a) {
  const box = el('span', { className: 'ico', ariaHidden: 'true' });
  const letter = () => {
    let h = 0; for (const c of a.name) h = (h * 31 + c.codePointAt(0)) % 360;
    box.classList.remove('img'); box.style.background = `hsl(${h} 45% 38%)`; box.replaceChildren([...a.name][0].toUpperCase());
  };
  if (a.icon) { box.classList.add('img'); box.append(el('img', { src: '/icons/' + a.icon, alt: '', draggable: false, onerror: letter })); } else letter();
  return box;
}
const designs = document.querySelectorAll('[name=design]');
// Wo Apps aufgehen, merkt sich jedes Gerät selbst: Im Auto kann etwas anderes sinnvoll sein als am Handy
const neuerTab = () => { try { return localStorage.getItem('oeffnen') === 'neu'; } catch { return false; } };
function render() {
  window.gestalt(cfg.design, cfg.theme); for (const r of designs) r.checked = r.value === cfg.design;
  $('theme').value = cfg.theme; $('redirect').value = cfg.redirect; document.body.classList.toggle('edit', editing);
  const neu = neuerTab(); $('oeffnen').value = neu ? 'neu' : 'selbst';
  const g = $('grid'), y = scrollY; g.replaceChildren();
  if (!cfg.sections.length) {
    g.append(el('div', { className: 'empty' }, el('h2', { textContent: 'Noch keine Apps' }), el('p', { textContent: 'Übernimm eine kleine Auswahl zum Loslegen oder stelle dir alles selbst zusammen.' }),
      el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Startpaket übernehmen', onclick: starter }), el('button', { textContent: 'App hinzufügen', onclick: openAdd }))));
    return;
  }
  for (const s of cfg.sections) {
    const apps = el('div', { className: 'apps' }); apps.dataset.sec = s.id;
    for (const a of s.apps) {
      const t = el('a', { className: 'tile', href: a.url, draggable: false, ...(neu && { target: '_blank', rel: 'noopener' }) }, iconEl(a), el('span', { className: 'name', textContent: a.name }));
      t.dataset.app = a.id; t.onclick = e => { if (editing) { e.preventDefault(); if (!t.moved) openApp(a.id); } }; apps.append(t);
    }
    if (!editing && !s.apps.length) continue;
    const head = el('div', { className: 'sechead' }, el('h2', { textContent: s.name }));
    if (editing) head.append(el('button', { textContent: 'Bereich ändern', ariaLabel: `Bereich ${s.name} ändern`, onclick: () => openSec(s) }));
    g.append(el('section', { className: 'sec' }, head, apps));
  }
  scrollTo(0, y);
}

/* Ziehen und Ablegen (Finger und Maus) */
$('grid').addEventListener('pointerdown', e => {
  const t = e.target.closest('.tile'); if (!editing || !t || e.button) return;
  const r = t.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; let ghost, raf, last = e; t.moved = false;
  const place = () => {
    ghost.style.left = last.clientX - dx + 'px'; ghost.style.top = last.clientY - dy + 'px';
    const o = document.elementFromPoint(last.clientX, last.clientY), over = o?.closest('.tile'), box = o?.closest('.apps');
    if (over && over !== t) { const all = [...over.parentNode.children]; const after = over.parentNode === t.parentNode && all.indexOf(t) < all.indexOf(over); over[after ? 'after' : 'before'](t); }
    else if (box && !over && box !== t.parentNode) box.append(t);
  };
  const tick = () => { const v = last.clientY < 80 ? -9 : last.clientY > innerHeight - 80 ? 9 : 0; if (v) { scrollBy(0, v); place(); } raf = requestAnimationFrame(tick); };
  const move = ev => {
    if (ev.pointerId !== e.pointerId) return; last = ev;
    if (!ghost) {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 10) return;
      ghost = t.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = r.width + 'px'; document.body.append(ghost); t.classList.add('drag'); t.moved = true; tick();
    }
    place();
  };
  const end = ev => {
    if (ev.pointerId !== e.pointerId) return;
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); cancelAnimationFrame(raf);
    if (!ghost) return; ghost.remove(); t.classList.remove('drag');
    const map = new Map(cfg.sections.flatMap(s => s.apps.map(a => [a.id, a])));
    for (const b of document.querySelectorAll('.apps')) cfg.sections.find(s => s.id === b.dataset.sec).apps = [...b.children].map(x => map.get(x.dataset.app));
    setTimeout(save);
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
});

/* Hinzufügen */
const options = (sel, val) => { sel.replaceChildren(...cfg.sections.map(s => el('option', { value: s.id, textContent: s.name }))); if (val) sel.value = val; };
async function loadIcons(list) { // list: [{id, guess}] – guess = Name darf durch Seitentitel ersetzt werden
  const res = await Promise.all(list.map(async x => ({ ...x, r: await api('POST', '/api/resolve', { url: find(x.id).a.url }).catch(() => null) })));
  let ch = false;
  for (const { id, guess, r } of res) { const f = find(id); if (!f || !r) continue; if (r.icon) { f.a.icon = r.icon; ch = true; } if (guess && r.title && f.a.name === guess) { f.a.name = r.title; ch = true; } }
  if (ch) await save(); return res.filter(x => x.r?.icon).length;
}
function addApp(name, url, guess) {
  if (!cfg.sections.length) cfg.sections.push({ id: uid(), name: 'Meine Apps', apps: [] });
  const s = cfg.sections.find(x => x.id === $('target').value) || cfg.sections[0], a = { id: uid(), name, url, icon: null };
  s.apps.push(a); save(); toast(`${name} hinzugefügt`); loadIcons([{ id: a.id, guess: guess && name }]);
}
function toUrl(q) {
  q = q.trim(); if (!q || /\s/.test(q)) return null;
  if (!/^https?:\/\//i.test(q)) { if (/^[a-z][a-z\d+.-]*:\/\//i.test(q) || !/^[^/]+(\.[^/.]{2,}|:\d+|\.\d+)(\/|$|:)/.test(q)) return null; q = 'https://' + q; }
  try { return new URL(q).href; } catch { return null; }
}
const teslaStatus = { laeuft: 'läuft', teilweise: 'läuft teilweise', nicht: 'läuft nicht' };
function drawCatalog() {
  const q = $('q').value.trim().toLowerCase(), have = new Set(cfg.sections.flatMap(s => s.apps.map(a => a.url.replace(/\/$/, '')))), c = $('catalog'); c.replaceChildren();
  $('addurl').hidden = !toUrl($('q').value);
  for (const [cat, list] of Object.entries(CATALOG)) {
    const hit = list.filter(([n, u]) => !q || (n + ' ' + u + ' ' + cat).toLowerCase().includes(q)); if (!hit.length) continue;
    c.append(el('h3', { textContent: cat }));
    for (const [n, u, status, hint] of hit) {
      const url = new URL(u);
      const label = el('span', { textContent: n });
      if (status) label.append(el('span', { className: 'tesla-status',
        textContent: 'Im Tesla: ' + teslaStatus[status] + (hint ? ' – ' + hint : '') }));
      const info = el('small', { textContent: have.has(url.href.replace(/\/$/, '')) ? 'schon vorhanden' : url.hostname.replace(/^www\./, '') });
      c.append(el('button', { type: 'button', onclick: () => {
        addApp(n, url.href);
        info.textContent = 'hinzugefügt';
      } }, label, info));
    }
  }
  if (!c.children.length) c.append(el('p', { className: 'sechead', textContent: 'Nichts im Katalog. Gib die vollständige Adresse ein, um sie direkt hinzuzufügen.' }));
}
function openAdd() { options($('target')); $('q').value = ''; drawCatalog(); $('d-add').showModal(); }
$('q').oninput = drawCatalog;
$('custom').onsubmit = e => { e.preventDefault(); const u = toUrl($('q').value); if (!u) return; addApp(new URL(u).hostname.replace(/^www\./, ''), u, true); $('q').value = ''; options($('target'), $('target').value); drawCatalog(); };
async function starter() {
  const ids = [];
  for (const [cat, list] of Object.entries(CATALOG)) { const apps = list.filter(([n]) => STARTER.includes(n)).map(([n, u]) => { const a = { id: uid(), name: n, url: new URL(u).href, icon: null }; ids.push({ id: a.id }); return a; }); if (apps.length) cfg.sections.push({ id: uid(), name: cat, apps }); }
  await save(); loadIcons(ids);
}

/* App und Bereich bearbeiten */
function openApp(id) { const f = find(id); cur = id; $('a-name').value = f.a.name; $('a-url').value = f.a.url; options($('a-sec'), f.s.id); $('d-app').showModal(); }
$('f-app').onsubmit = e => {
  e.preventDefault(); const f = find(cur), u = toUrl($('a-url').value); if (!u) return toast('Adresse ist ungültig');
  const changed = u !== f.a.url; f.a.name = $('a-name').value.trim() || f.a.name; f.a.url = u; if (changed) f.a.icon = null;
  if ($('a-sec').value !== f.s.id) { f.s.apps.splice(f.i, 1); cfg.sections.find(s => s.id === $('a-sec').value).apps.push(f.a); }
  $('d-app').close(); save(); if (changed) loadIcons([{ id: f.a.id }]);
};
const swap = (arr, i, j) => { if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; save(); };
$('a-prev').onclick = () => { const f = find(cur); swap(f.s.apps, f.i, f.i - 1); };
$('a-next').onclick = () => { const f = find(cur); swap(f.s.apps, f.i, f.i + 1); };
$('a-icon').onclick = async () => { toast('Symbol wird geladen …'); toast(await loadIcons([{ id: cur }]) ? 'Symbol geladen' : 'Kein Symbol gefunden'); };
$('a-del').onclick = () => { const f = find(cur); f.s.apps.splice(f.i, 1); $('d-app').close(); save(); toast(`${f.a.name} entfernt`); };
let sec = null;
function openSec(s) { sec = s?.id || null; $('t-sec').textContent = s ? 'Bereich ändern' : 'Neuer Bereich'; $('s-name').value = s?.name || ''; $('s-del').hidden = $('s-move').hidden = !s; $('d-sec').showModal(); }
const secIdx = () => cfg.sections.findIndex(s => s.id === sec);
$('f-sec').onsubmit = e => { e.preventDefault(); const n = $('s-name').value.trim(); if (!n) return; if (sec) cfg.sections[secIdx()].name = n; else cfg.sections.push({ id: uid(), name: n, apps: [] }); $('d-sec').close(); save(); };
$('s-up').onclick = () => swap(cfg.sections, secIdx(), secIdx() - 1); $('s-down').onclick = () => swap(cfg.sections, secIdx(), secIdx() + 1);
$('s-del').onclick = () => { const i = secIdx(), n = cfg.sections[i].apps.length; if (n && !confirm(`Bereich mit ${n} ${n === 1 ? 'App' : 'Apps'} entfernen?`)) return; cfg.sections.splice(i, 1); $('d-sec').close(); save(); };

/* Einstellungen */
async function drawDevices() {
  const list = await api('GET', '/api/devices');
  $('devices').replaceChildren(...list.map(d => el('li', {}, el('span', {}, d.name + (d.current ? ' (dieses Gerät)' : ''), el('small', { textContent: 'Zuletzt aktiv ' + new Date(d.seen).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) })),
    el('button', { className: 'danger', textContent: 'Abmelden', onclick: async () => { try { await api('POST', '/api/devices/remove', { id: d.id }); d.current ? location.reload() : drawDevices(); } catch (e) { toast(e.message); } } }))));
}
$('settings').onclick = () => { $('d-set').showModal(); version(); drawDevices().catch(e => toast(e.message)); };
for (const r of designs) r.onchange = () => { cfg.design = r.value; save(); };
for (const k of ['theme', 'redirect']) $(k).onchange = e => { cfg[k] = e.target.value; save(); };
$('pair').onclick = $('pair2').onclick = () => { $('d-set').close(); $('pairmsg').textContent = $('code').value = ''; $('pairhost').textContent = location.host; $('d-pair').showModal(); $('code').focus(); };
$('f-pair').onsubmit = async e => {
  e.preventDefault(); const m = $('pairmsg'); m.textContent = ''; m.classList.remove('error');
  try { const { name } = await api('POST', '/api/pair/approve', { code: $('code').value }); $('code').value = ''; m.textContent = `${name} ist freigegeben und öffnet Ladepause gleich von selbst. Falls nicht, dort den Bildschirm einschalten und die Seite neu laden.`; }
  catch (x) { if (x.status === 401) { showGate(); return toast('Dieses Gerät ist nicht mehr angemeldet. Bitte zuerst hier anmelden.'); } m.classList.add('error'); m.textContent = x.status ? x.message : 'Server nicht erreichbar. Bitte Verbindung prüfen und noch einmal versuchen.'; }
};
$('export').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' })), download: `ladepause-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const n = JSON.parse(await f.text()); if (!Array.isArray(n.sections)) throw 0;
    if (!confirm('Aktuelle Apps durch die Sicherung ersetzen?')) return;
    await saving; cfg = await api('PUT', '/api/config', { ...n, rev: cfg.rev }); render(); toast('Sicherung eingespielt');
    loadIcons(cfg.sections.flatMap(s => s.apps.map(a => ({ id: a.id }))));
  } catch (x) { toast(x?.message && x.status ? x.message : 'Datei ist keine gültige Ladepause-Sicherung'); }
};

$('oeffnen').onchange = e => { try { localStorage.setItem('oeffnen', e.target.value); } catch { toast('Dieser Browser kann die Wahl nicht speichern.'); } render(); };

/* Uhr, Begrüßung und Tageszeit (die Landschaft im Design „Lounge“ richtet sich danach) */
function uhr() {
  const d = new Date(), h = d.getHours();
  $('uhr').textContent = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  $('datum').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  $('gruss').textContent = h < 5 || h >= 22 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
  document.documentElement.dataset.tageszeit = h < 6 || h >= 21 ? 'nacht' : h < 10 ? 'morgen' : h < 17 ? 'tag' : 'abend';
  clearTimeout(uhr.t); uhr.t = setTimeout(uhr, 60050 - d % 60000);
}
uhr();

/* Kopfzeile */
$('edit').onclick = () => { editing = true; render(); }; $('done').onclick = () => { editing = false; render(); };
$('add').onclick = openAdd; $('addsec').onclick = () => openSec(null);
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();

/* Vollbild */
const wurzel = document.documentElement, geraet = { ua: navigator.userAgent, touch: navigator.maxTouchPoints > 0 }, kuerzel = taste(geraet);
const vollStart = wurzel.requestFullscreen || wurzel.webkitRequestFullscreen, vollEnde = document.exitFullscreen || document.webkitExitFullscreen; // webkit…: ältere iPads und Macs
const vollAktiv = () => !!(document.fullscreenElement || document.webkitFullscreenElement), modus = m => matchMedia(`(display-mode: ${m})`).matches;
function vollHilfe(art) {
  for (const x of document.querySelectorAll('#d-voll [data-weg]')) x.hidden = !x.dataset.weg.split(' ').includes(art);
  $('v-taste').hidden = !kuerzel; $('v-kuerzel').textContent = kuerzel; if (!$('d-voll').open) $('d-voll').showModal();
}
function vollbild() {
  // Manche Browser lehnen ab, andere tun einfach nichts: In beiden Fällen erklären, wie es weitergeht
  const gescheitert = () => { clearTimeout(vollbild.t); if (!vollAktiv()) vollHilfe('hinweis'); };
  clearTimeout(vollbild.t); vollbild.t = setTimeout(gescheitert, 2000);
  try { vollStart.call(wurzel)?.catch(gescheitert); } catch { gescheitert(); }
}
function vollStand() {
  const an = vollAktiv(); $('full-text').textContent = an ? 'Beenden' : 'Vollbild'; $('full-bild').setAttribute('href', an ? '#z-voll-aus' : '#z-voll');
  an ? $('full').setAttribute('aria-label', 'Vollbild beenden') : $('full').removeAttribute('aria-label');
  if (!an) return;
  clearTimeout(vollbild.t); $('d-voll').close();
  toast((neuerTab() ? 'Apps im neuen Tab gehen ohne dieses Vollbild auf. ' : 'Vollbild endet, sobald du eine App öffnest. ') + (kuerzel ? `Soll es auch dort anbleiben, nimm statt des Knopfs ${kuerzel}.` : 'Das gibt der Browser so vor.'), 7000);
}
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, vollStand);
const zumUmweg = () => { location.href = umweg(location.origin); };
const kannVoll = () => !!vollStart && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled) !== false;
const knopfWeg = () => weg({ ...geraet, redirect: cfg.redirect, aktiv: vollAktiv(), browserVoll: modus('fullscreen'), ohneLeiste: navigator.standalone === true || modus('standalone'), kannVoll: kannVoll() });
$('full').onclick = () => {
  const art = knopfWeg();
  if (art === 'beenden') vollEnde.call(document);
  else if (art === 'umweg') zumUmweg();
  else if (art === 'vollbild') vollbild();
  else if (art === 'schon') toast(modus('fullscreen') && kuerzel ? `Vollbild ist schon an. Beenden kannst du es mit ${kuerzel}.` : 'Ladepause läuft hier schon ohne Browserleiste.');
  else vollHilfe(art);
};
$('v-umweg').onclick = $('h-umweg').onclick = zumUmweg; $('v-normal').onclick = () => { $('d-voll').close(); vollbild(); };

/* Hilfe bei Problemen: zeigt nur an, damit man es im Auto abfotografieren kann. Nichts davon wird gespeichert oder verschickt. */
const WEGE = { beenden: 'Vollbild beenden', schon: 'Nur eine Meldung: ist schon Vollbild', iphone: 'Anleitung für den Home-Bildschirm', umweg: 'Umweg über YouTube', auswahl: 'Fragt: YouTube-Umweg oder normales Vollbild', vollbild: 'Normales Vollbild', hinweis: 'Erklärung, weil kein Vollbild möglich ist' };
function hilfe() {
  if (!$('hilfe').open) return;
  $('h-kennung').textContent = geraet.ua; $('h-touch').textContent = geraet.touch ? 'ja' : 'nein';
  $('h-schirm').textContent = `${screen.width} × ${screen.height} (Faktor ${Math.round(devicePixelRatio * 100) / 100})`; $('h-fenster').textContent = `${innerWidth} × ${innerHeight}`;
  $('h-voll').textContent = kannVoll() ? 'ja' : 'nein'; $('h-weg').textContent = WEGE[knopfWeg()];
}
$('hilfe').ontoggle = () => { hilfe(); if ($('hilfe').open) $('hilfe').scrollIntoView({ block: 'nearest' }); };
addEventListener('resize', hilfe); $('redirect').addEventListener('change', hilfe);
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, hilfe);

/* Version: gezeigt wird immer der Stand, mit dem diese Seite geladen wurde – auch wenn auf dem Server inzwischen ein neuerer läuft */
const geladen = new URL(import.meta.url).searchParams.get('v') || '';
let nummer = '', geprueft = 0;
async function version() {
  geprueft = Date.now();
  let v; try { v = await api('GET', '/api/version', undefined, 10000); } catch { return; /* offline oder abgemeldet: nächstes Mal */ }
  const neu = v.stand !== geladen, hinweis = document.querySelector('.neuladen').hidden && neu;
  if (!neu) nummer = v.nummer;
  const text = (nummer ? `Version ${nummer} · ` : 'Stand ') + geladen.slice(0, 6);
  for (const e of document.querySelectorAll('.version')) e.textContent = text;
  for (const e of document.querySelectorAll('.neuladen')) e.hidden = !neu;
  // Kurze Meldung nur, wenn der Knopf unten gerade nicht zu sehen ist – sonst würde sie ihn verdecken
  if (hinweis && document.querySelector('main .neuladen').getBoundingClientRect().top > innerHeight - 200) toast('Neue Version, bitte neu laden', 7000);
}
for (const b of document.querySelectorAll('.neuladen')) b.onclick = () => location.reload();
// Auch ein Tab, der im Auto einfach offen bleibt, erfährt so von einem Update
setInterval(() => { if (!document.hidden && !$('app').hidden && Date.now() - geprueft > 9e5) version(); }, 6e4);

/* Anmeldung */
// Code und Geheimnis überstehen ein Neuladen: Handys verwerfen Seiten im Hintergrund, oft genau während man den Code am PC eintippt.
const pairStore = {
  get() { try { return JSON.parse(sessionStorage.getItem('pair')); } catch { return null; } },
  set(p) { try { p ? sessionStorage.setItem('pair', JSON.stringify(p)) : sessionStorage.removeItem('pair'); } catch { /* Speicher gesperrt: geht auch ohne */ } }
};
let pair = null, pairRun = 0;
function stopPair() { pairRun++; clearTimeout(pairTimer); }
function showGate() {
  $('app').hidden = true; $('gate').hidden = false; document.body.append($('toast')); document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('pairnew').hidden = true; pair = pairStore.get(); pairLoop();
}
// Immer nur eine Abfrage zur Zeit: Eine verspätete Antwort darf ein schon gekoppeltes Gerät nicht zurückwerfen.
async function pairLoop() {
  stopPair(); const run = pairRun; let wait = 2500;
  try {
    if (!pair) {
      const p = await api('POST', '/api/pair/start', {}, 10000); if (run !== pairRun) return;
      if (p.https && location.protocol === 'http:') return location.replace('https://' + location.host + location.pathname);
      pair = { code: p.code, secret: p.secret }; pairStore.set(pair);
    }
    const { state } = await api('POST', '/api/pair/poll', { secret: pair.secret }, 10000); if (run !== pairRun) return;
    if (state === 'ok') { stopPair(); pair = null; pairStore.set(null); return start(true); }
    if (state === 'expired') {
      const shown = $('paircode').textContent !== '······'; pair = null; pairStore.set(null); wait = 0;
      if (shown) $('pairnew').hidden = false;
    } else { $('paircode').textContent = pair.code.slice(0, 3) + ' ' + pair.code.slice(3); $('pairstate').textContent = 'Wartet auf die Eingabe. Danach öffnet sich Ladepause hier von selbst.'; }
  } catch (e) {
    if (run !== pairRun) return;
    const busy = e.status === 429; wait = busy ? 30000 : 4000; $('pairstate').textContent = busy ? e.message : 'Keine Verbindung zum Server. Neuer Versuch läuft.';
  }
  pairTimer = setTimeout(pairLoop, wait);
}
$('login').onsubmit = async e => { e.preventDefault(); if (/^\d{3}\s?\d{3}$/.test($('pw').value)) { $('loginerr').textContent = 'Das ist der Kopplungscode. Gib ihn nicht hier ein, sondern auf einem Gerät, das schon angemeldet ist: dort auf „Gerät koppeln“ tippen.'; return; }
  try { await api('POST', '/api/login', { password: $('pw').value }); $('pw').value = $('loginerr').textContent = ''; stopPair(); pair = null; pairStore.set(null); start(true); } catch (x) { $('loginerr').textContent = x.message; } };
async function start(fresh) {
  try { cfg = await api('GET', '/api/config'); $('gate').hidden = true; $('app').hidden = false; render(); version(); }
  catch (e) { if (e.status === 401) { showGate(); if (fresh) $('loginerr').textContent = 'Anmeldung war richtig, aber dieser Browser hat sie nicht gespeichert. Bitte Cookies erlauben und die Seite über https öffnen.'; } else { toast(e.message + ', neuer Versuch …'); setTimeout(start, 4000); } }
}
document.addEventListener('visibilitychange', async () => { if (!document.hidden) uhr(); if (!document.hidden && !$('app').hidden) version(); if (!document.hidden && !$('gate').hidden) return pairLoop(); if (!document.hidden && cfg && !editing) { try { const n = await api('GET', '/api/config'); if (n.rev > cfg.rev) { cfg = n; render(); } } catch { /* offline */ } } });
start();
