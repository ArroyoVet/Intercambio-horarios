'use strict';

const HOURS = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const ROWS = [
  { t: 'Tarde', r: '1 a 7 pm', h: [13, 14, 15, 16, 17, 18] },
  { t: 'Noche', r: '7 a 12', h: [19, 20, 21, 22, 23] },
];
const DIAS = [];
for (let t = Date.UTC(2026, 11, 22); t <= Date.UTC(2027, 0, 5); t += 864e5) DIAS.push(new Date(t).toISOString().slice(0, 10));
const SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const FEST = { '2026-12-24': 'Nochebuena', '2026-12-25': 'Navidad', '2026-12-31': 'Fin de año', '2027-01-01': 'Año Nuevo' };
const NIVEL = [
  { t: 'Nadie puede', c: 'n0' },
  { t: 'Algunos pueden', c: 'n1' },
  { t: 'Casi todos', c: 'n2' },
  { t: 'Todos pueden', c: 'n3' },
];
const NS = 'http://www.w3.org/2000/svg';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = id => document.getElementById(id);
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...kids.filter(k => k != null));
  return e;
}
function icon(id, cls = 'ico') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', cls); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use'); u.setAttribute('href', '#' + id);
  s.append(u);
  return s;
}
const fecha = d => { const t = new Date(d + 'T12:00:00Z'); return { dia: t.getUTCDate(), sem: SEM[t.getUTCDay()], mes: MES[t.getUTCMonth()] }; };
const largo = d => { const f = fecha(d); return `${f.sem} ${f.dia} de ${f.mes}`; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const hora = h => (h === 12 ? '12 pm' : h === 24 ? '12 am' : `${h - 12} pm`);
const tramo = h => `${h - 12}-${h - 11}`;
const rango = (a, b) => `de ${hora(a)} a ${hora(b)}`;
const inicial = s => (s || '?').trim().charAt(0).toUpperCase();
const nivel = (c, n) => (!c ? 0 : c === n ? 3 : c / n >= 0.75 ? 2 : 1);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

let S = null, draft = null, dirty = false, tab = 'horario';

async function api(body) {
  const r = await fetch('/api/data', {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'No hay conexión. Revisa tu internet y prueba otra vez.');
  return j;
}

let toastT;
function toast(text, err) {
  const t = $('toast');
  t.textContent = text; t.classList.toggle('err', !!err); t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200);
}

function setDraft() {
  draft = { nombre: S.me.nombre, slots: new Set(S.me.slots), deseos: [...S.me.deseos], monto: S.me.monto };
}
function markDirty() { dirty = true; $('savebar').classList.add('show'); }

// Doble toque para acciones delicadas (no hay confirm() en móviles embebidos).
function confirmable(btn, label, ask, fn) {
  let armed = 0;
  btn.addEventListener('click', async () => {
    if (!armed) {
      btn.textContent = ask;
      armed = setTimeout(() => { armed = 0; btn.textContent = label; }, 4000);
      return;
    }
    clearTimeout(armed); armed = 0; btn.textContent = label;
    btn.disabled = true;
    try { await fn(); } finally { btn.disabled = false; }
  });
}

/* ---------------- Arranque y sesión ---------------- */
async function boot() {
  try { S = await api(); }
  catch (e) { $('loading').querySelector('p').textContent = e.message; return; }
  $('loading').hidden = true;
  if (!S.me) { $('app').hidden = true; $('login').hidden = false; loadGoogle(); return; }
  $('login').hidden = true; $('app').hidden = false;
  if (!dirty) setDraft();
  renderAll(true);
}

async function refresh() {
  S = await api();
  if (!S.me) return location.reload();
  if (!dirty) setDraft();
  renderAll(false);
}

function loadGoogle() {
  const msg = t => ($('loginMsg').textContent = t);
  if (!S.clientId) return msg('El acceso con Google todavía no está listo. Vuelve en un rato.');
  const init = () => {
    google.accounts.id.initialize({
      client_id: S.clientId,
      callback: async ({ credential }) => {
        msg('Entrando...');
        try {
          await api({ action: 'login', credential });
          msg('');
          $('login').hidden = true; $('loading').hidden = false;
          await boot();
          if (S.me) toast(`Habla, ${S.me.nombre}. Ya era hora.`);
        } catch (e) { msg(e.message); }
      },
    });
    google.accounts.id.renderButton($('gbtn'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'es-419', width: 280 });
  };
  if (window.google?.accounts?.id) return init();
  const s = el('script', { src: 'https://accounts.google.com/gsi/client', async: '' });
  s.onload = init;
  s.onerror = () => msg('No cargó el botón de Google. Revisa tu internet y recarga la página.');
  document.head.append(s);
}

/* ---------------- Render ---------------- */
function renderAll(full) {
  $('hola').textContent = draft.nombre || S.me.nombre;
  $('avatar').textContent = inicial(draft.nombre || S.me.nombre);
  if (full) renderHorario();
  renderCoinc();
  renderInter();
}

function renderHorario() {
  if (document.activeElement !== $('nombre')) $('nombre').value = draft.nombre;
  $('days').replaceChildren(...DIAS.map(d => {
    const f = fecha(d);
    return el('div', { class: 'day' + (FEST[d] ? ' fest' : ''), 'data-d': d },
      el('div', { class: 'day-head' },
        el('div', { class: 'day-date', 'aria-hidden': 'true' }, el('b', { text: f.dia }), el('small', { text: f.mes.slice(0, 3) })),
        el('div', { class: 'day-name' },
          el('strong', { text: f.sem }, FEST[d] ? el('span', { class: 'tag', text: FEST[d] }) : null),
          el('span', { class: 'day-sub' })),
        el('div', { class: 'day-actions' },
          el('button', { type: 'button', class: 'btn ghost small', 'data-all': d, text: 'Todo el día' }),
          el('button', { type: 'button', class: 'btn ghost small', 'data-clear': d, text: 'Limpiar' }))),
      el('div', { class: 'hours' }, ...ROWS.map((row, i) => el('div', { class: 'hrow' },
        el('button', { type: 'button', class: 'rowlbl', 'data-row': `${d}|${i}`, 'aria-label': `Marcar o quitar la ${row.t.toLowerCase()} del ${largo(d)}` },
          el('b', { text: row.t }), el('small', { text: row.r })),
        ...row.h.map(h => el('button', {
          type: 'button', class: 'h', 'data-k': `${d}-${h}`, 'aria-pressed': 'false',
          'aria-label': `${largo(d)}, ${rango(h, h + 1)}`,
        }, tramo(h)))))));
  }));
  DIAS.forEach(updateDay);
  updateCount(false);
}

function updateDay(d) {
  const box = $('days').querySelector(`[data-d="${d}"]`);
  let n = 0;
  box.querySelectorAll('.h').forEach(b => {
    const on = draft.slots.has(b.dataset.k);
    if (on) n++;
    if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', on);
  });
  box.classList.toggle('has', n > 0);
  box.querySelectorAll('.rowlbl').forEach(l => l.classList.toggle('full', ROWS[l.dataset.row.split('|')[1]].h.every(h => draft.slots.has(`${d}-${h}`))));
  box.querySelector('.day-sub').textContent = n === HOURS.length ? 'Libre todo el día' : n ? plural(n, 'hora marcada', 'horas marcadas') : 'Nada marcado todavía';
}
function updateCount(pop = true) {
  const p = $('miConteo');
  p.textContent = plural(draft.slots.size, 'hora', 'horas');
  if (pop) { p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop'); }
}

// Tocar o deslizar el dedo: el primer bloque decide si se marca o se desmarca.
let paint = null;
function pintar(b) {
  if (!b?.dataset.k || !paint) return;
  paint.on ? draft.slots.add(b.dataset.k) : draft.slots.delete(b.dataset.k);
  updateDay(b.dataset.k.slice(0, 10)); updateCount(); markDirty();
}
$('days').addEventListener('pointerdown', e => {
  const b = e.target.closest('.h');
  if (!b) return;
  e.preventDefault();
  paint = { on: !draft.slots.has(b.dataset.k) };
  pintar(b);
});
$('days').addEventListener('pointermove', e => {
  if (paint) pintar(document.elementFromPoint(e.clientX, e.clientY)?.closest('.h'));
});
['pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => (paint = null)));

$('days').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  let d;
  if (b.dataset.k) {
    if (e.detail !== 0) return; // el puntero ya lo marcó; esto es solo para teclado
    draft.slots.has(b.dataset.k) ? draft.slots.delete(b.dataset.k) : draft.slots.add(b.dataset.k);
    d = b.dataset.k.slice(0, 10);
  } else if (b.dataset.row) {
    const [dd, i] = b.dataset.row.split('|');
    d = dd;
    const keys = ROWS[i].h.map(h => `${d}-${h}`);
    const all = keys.every(k => draft.slots.has(k));
    keys.forEach(k => (all ? draft.slots.delete(k) : draft.slots.add(k)));
  } else if (b.dataset.all) {
    d = b.dataset.all; HOURS.forEach(h => draft.slots.add(`${d}-${h}`));
  } else if (b.dataset.clear) {
    d = b.dataset.clear; HOURS.forEach(h => draft.slots.delete(`${d}-${h}`));
  } else return;
  updateDay(d); updateCount(); markDirty();
});
$('nombre').addEventListener('input', e => {
  draft.nombre = e.target.value; markDirty();
  $('hola').textContent = draft.nombre || S.me.nombre; $('avatar').textContent = inicial(draft.nombre);
});

/* ---------------- Coincidencias ---------------- */
function countTo(node, v) {
  const from = +node.textContent || 0;
  if (REDUCED || from === v) { node.textContent = v; return; }
  const t0 = performance.now();
  const step = t => {
    const k = Math.min(1, (t - t0) / 700);
    node.textContent = Math.round(from + (v - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderCoinc() {
  const P = S.personas, n = P.length;
  const map = {};
  P.forEach(p => new Set(p.slots).forEach(k => (map[k] ??= []).push(p)));
  const who = k => map[k] || [];

  const counts = Object.values(map).map(a => a.length);
  countTo($('stResp'), P.filter(p => p.slots.length).length);
  countTo($('stTodos'), n ? counts.filter(c => c === n).length : 0);
  countTo($('stMax'), counts.length ? Math.max(...counts) : 0);

  // Bloques seguidos de horas con exactamente el mismo grupo.
  const blocks = [];
  DIAS.forEach(d => {
    let cur = null;
    HOURS.forEach(h => {
      const g = who(`${d}-${h}`), key = g.map(p => p.id).join();
      if (cur && g.length && cur.key === key) cur.end = h + 1;
      else { cur = g.length ? { d, start: h, end: h + 1, key, g } : null; if (cur) blocks.push(cur); }
    });
  });
  const top = blocks
    .sort((a, b) => b.g.length - a.g.length || (b.end - b.start) - (a.end - a.start) || (a.d + a.start).localeCompare(b.d + b.start))
    .slice(0, 5);
  $('best').replaceChildren(...(top.length ? top.map(b => {
    const lv = NIVEL[nivel(b.g.length, n)];
    const li = el('li', { tabindex: '0', role: 'button' },
      el('div', {}, el('strong', { text: cap(largo(b.d)) }),
        el('p', { text: `${rango(b.start, b.end)} · ${b.g.map(p => p.nombre).join(', ')}` })),
      el('span', { class: `badge ${lv.c}`, text: `${b.g.length} de ${n}` }));
    const open = () => openSheet(`${cap(largo(b.d))}, ${rango(b.start, b.end)}`, b.g, P.filter(p => !b.g.includes(p)));
    li.addEventListener('click', open);
    li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    return li;
  }) : [el('li', { class: 'empty', text: 'Nadie ha marcado nada todavía. Típico. Sé el primero y que los demás se avergüencen.' })]));
  $('best').querySelector('.empty')?.style.setProperty('cursor', 'default');

  $('legend').replaceChildren(...NIVEL.slice().reverse().map(l => el('li', {}, el('i', { class: l.c }), l.t)));

  let i = 0;
  $('heat').replaceChildren(
    el('span', { class: 'hh', text: 'pm' }),
    ...HOURS.map(h => el('span', { class: 'hh', text: String(h - 12) })),
    ...DIAS.flatMap(d => {
      const f = fecha(d);
      return [
        el('span', { class: 'hd' }, `${f.sem.slice(0, 3)} ${f.dia}`, el('small', { text: f.mes.slice(0, 3) })),
        ...HOURS.map(h => {
          const k = `${d}-${h}`, g = who(k), lv = NIVEL[nivel(g.length, n)];
          const b = el('button', {
            type: 'button', class: `cell ${lv.c}`, text: g.length || '',
            'aria-label': `${largo(d)}, ${rango(h, h + 1)}: ${lv.t.toLowerCase()} (${g.length} de ${n})`,
          });
          b.style.animationDelay = `${Math.min(i++ * 4, 700)}ms`;
          b.addEventListener('click', () => openSheet(`${cap(largo(d))}, ${rango(h, h + 1)}`, g, P.filter(p => !g.includes(p))));
          return b;
        }),
      ];
    }));
}

let lastFocus;
function openSheet(title, yes, no) {
  lastFocus = document.activeElement;
  $('sheetTitle').textContent = title;
  const chips = (arr, cls, vacio) => el('div', { class: 'chips' },
    ...(arr.length ? arr.map(p => el('span', { class: cls, text: p.nombre })) : [el('span', { class: 'no', text: vacio })]));
  $('sheetBody').replaceChildren(
    el('h4', { text: `Pueden (${yes.length})` }), chips(yes, 'yes', 'Nadie, qué roche'),
    el('h4', { text: `Se corren (${no.length})` }), chips(no, 'no', 'Nadie, milagro navideño'));
  $('sheet').hidden = false; $('sheetBg').hidden = false;
  $('sheetX').focus();
}
function closeSheet() {
  $('sheet').hidden = true; $('sheetBg').hidden = true;
  lastFocus?.focus?.();
}
$('sheetX').addEventListener('click', closeSheet);
$('sheetBg').addEventListener('click', closeSheet);
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

/* ---------------- Intercambio ---------------- */
const BOX = `
<svg class="lid" viewBox="0 0 150 70" style="top:0;height:70px" aria-hidden="true">
  <path d="M75 46c-8-18-34-28-39-15s18 18 39 15zM75 46c8-18 34-28 39-15s-18 18-39 15z" fill="#f2b632"/>
  <rect x="8" y="42" width="134" height="26" rx="7" fill="#e23b3b"/>
  <rect x="65" y="42" width="20" height="26" fill="#f2b632"/>
  <circle cx="75" cy="45" r="7" fill="#d99a12"/>
</svg>
<svg class="base" viewBox="0 0 150 86" style="top:64px;height:86px" aria-hidden="true">
  <rect x="16" y="0" width="118" height="84" rx="9" fill="#c62828"/>
  <rect x="16" y="0" width="118" height="10" fill="#000" opacity=".12"/>
  <rect x="65" y="0" width="20" height="84" fill="#f2b632"/>
</svg>`;

function confetti(host) {
  if (REDUCED) return;
  const wrap = el('div', { class: 'confetti', 'aria-hidden': 'true' });
  const colors = ['#f2b632', '#ffffff', '#e23b3b', '#7fd3a0'];
  for (let i = 0; i < 46; i++) {
    const c = el('i');
    c.style.left = Math.random() * 100 + '%';
    c.style.background = colors[i % colors.length];
    c.style.animationDelay = Math.random() * 0.4 + 's';
    c.style.animationDuration = 1.4 + Math.random() * 1.2 + 's';
    wrap.append(c);
  }
  host.append(wrap);
  setTimeout(() => wrap.remove(), 3000);
}

function renderSecret() {
  const box = $('secret'), so = S.sorteo;
  if (!so) {
    box.replaceChildren(
      el('h2', { text: 'Amigo secreto' }),
      el('p', { text: 'Todavía no hay sorteo. Cuando todos se dignen a entrar, se sortea y aquí ves a quién le toca tu regalo.' }));
    const g = el('div', { class: 'box', 'aria-hidden': 'true' }); g.innerHTML = BOX;
    box.prepend(g);
    return;
  }
  if (!so.amigo) {
    box.replaceChildren(
      el('h2', { text: 'Llegaste tarde, como siempre' }),
      el('p', { text: 'El sorteo ya se hizo sin ti. Avísale al organizador pa\' que lo rehaga contigo.' }));
    return;
  }
  const btn = el('button', { type: 'button', class: 'box', 'aria-label': 'Abrir el regalo para ver a quién le regalas' });
  btn.innerHTML = BOX;
  const reveal = el('div', { class: 'reveal', hidden: '' },
    el('p', { text: 'Te toca regalarle a' }),
    el('p', { class: 'who', text: so.amigo.nombre }),
    so.amigo.deseos.length
      ? el('ul', {}, ...so.amigo.deseos.map(d => el('li', { text: d })))
      : el('p', { text: 'No ha puesto su lista todavía. Pregúntale piola o vuelve a mirar luego.' }));
  const hint = el('p', { text: 'Toca el regalo pa\' ver a quién le regalas. Fíjate que nadie esté chismoseando tu pantalla.' });
  btn.addEventListener('click', () => {
    const open = !btn.classList.contains('open');
    btn.classList.toggle('open', open);
    reveal.hidden = !open; hint.hidden = open;
    btn.setAttribute('aria-label', open ? 'Cerrar el regalo' : 'Abrir el regalo para ver a quién le regalas');
    if (open) confetti(box);
  });
  box.replaceChildren(el('h2', { text: 'Tu amigo secreto ya está listo' }), btn, hint, reveal);
}

function renderInter() {
  renderSecret();

  const mf = S.montoFinal;
  $('montoFinal').replaceChildren(
    el('p', { text: 'Monto acordado' }),
    el('span', { class: 'big', text: mf ? `S/ ${mf}` : 'Por definir' }),
    el('p', { text: mf ? 'Un toque más o menos, pero no te pases de misio.' : 'Se anuncia cuando todos hayan propuesto. O sea, quién sabe cuándo.' }));
  if (document.activeElement !== $('monto')) $('monto').value = draft.monto ?? '';
  document.querySelectorAll('.wish').forEach((w, i) => { if (document.activeElement !== w) w.value = draft.deseos[i] || ''; });

  $('people').replaceChildren(...S.personas.map(p => el('li', {},
    el('div', { class: 'pn' }, el('span', { class: 'avatar', text: inicial(p.nombre) }), p.nombre,
      p.id === S.me.id ? el('span', { class: 'tag', text: 'Tú' }) : null),
    p.deseos.length ? el('ul', {}, ...p.deseos.map(d => el('li', { text: d })))
      : el('p', { class: 'muted', text: 'No ha escrito nada. Después que no se queje.' }))));

  renderAdmin();
}

$('monto').addEventListener('input', e => { draft.monto = e.target.value === '' ? null : +e.target.value; markDirty(); });
document.querySelectorAll('.wish').forEach((w, i) => w.addEventListener('input', () => {
  draft.deseos = [...document.querySelectorAll('.wish')].map(x => x.value); markDirty();
}));

/* ---------------- Panel de quien organiza ---------------- */
async function adminDo(body, ok) {
  try { await api(body); toast(ok); await refresh(); }
  catch (e) { toast(e.message, true); }
}

function renderAdmin() {
  const box = $('admin');
  box.hidden = !S.me.admin;
  if (!S.me.admin) return;

  const votos = S.votos.slice().sort((a, b) => (b.monto ?? -1) - (a.monto ?? -1));
  const con = votos.filter(v => v.monto != null).map(v => v.monto);
  const max = Math.max(1, ...con);
  const prom = con.length ? Math.round(con.reduce((a, b) => a + b, 0) / con.length) : null;
  const ord = con.slice().sort((a, b) => a - b);
  const med = ord.length ? (ord.length % 2 ? ord[(ord.length - 1) / 2] : Math.round((ord[ord.length / 2 - 1] + ord[ord.length / 2]) / 2)) : null;
  const freq = {}; con.forEach(v => (freq[v] = (freq[v] || 0) + 1));
  const moda = con.length ? +Object.entries(freq).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : null;

  const finalInput = el('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '1', max: '2000', placeholder: 'Monto final', 'aria-label': 'Monto final en soles' });
  finalInput.value = S.montoFinal ?? '';
  const saveFinal = el('button', { type: 'button', class: 'btn green small', text: 'Anunciar monto' });
  saveFinal.addEventListener('click', () => {
    if (!finalInput.value) return toast('Pon un monto antes de anunciarlo.', true);
    adminDo({ action: 'montoFinal', monto: +finalInput.value }, 'Monto anunciado. Ya no hay excusa.');
  });
  const clearFinal = el('button', { type: 'button', class: 'btn ghost small', text: 'Quitar monto' });
  clearFinal.addEventListener('click', () => adminDo({ action: 'montoFinal', monto: null }, 'Monto quitado.'));

  const n = S.personas.length, so = S.sorteo;
  const sortBtn = el('button', { type: 'button', class: 'btn primary small', text: so ? 'Rehacer sorteo' : 'Hacer el sorteo' });
  if (n < 3) sortBtn.disabled = true;
  confirmable(sortBtn, sortBtn.textContent, 'Toca otra vez para confirmar', () =>
    adminDo({ action: 'sortear' }, 'Sorteo listo. Ya cada uno ve a quién le regala.'));
  const undoBtn = so ? el('button', { type: 'button', class: 'btn ghost small', text: 'Anular sorteo' }) : null;
  if (undoBtn) confirmable(undoBtn, 'Anular sorteo', 'Toca otra vez para anular', () => adminDo({ action: 'borrarSorteo' }, 'Sorteo anulado.'));

  box.replaceChildren(
    el('span', { class: 'tag', text: 'Solo tú ves esto' }),
    el('h2', { text: 'Panel del organizador' }),
    el('p', { class: 'muted', text: 'Aquí ves las propuestas de monto y manejas el sorteo.' }),

    el('div', { class: 'admin-sec' },
      el('h3', { text: `Propuestas de monto (${con.length} de ${n})` }),
      el('div', { class: 'summary' },
        el('span', { text: `Promedio: ${prom != null ? 'S/ ' + prom : '-'}` }),
        el('span', { text: `Mediana: ${med != null ? 'S/ ' + med : '-'}` }),
        el('span', { text: `Más repetido: ${moda != null ? 'S/ ' + moda : '-'}` })),
      el('ul', { class: 'votes' }, ...votos.map(v => {
        const bar = el('i'); bar.style.width = v.monto ? (v.monto / max) * 100 + '%' : '0';
        return el('li', {}, el('span', { text: v.nombre }), el('div', { class: 'bar' }, bar),
          el('b', { text: v.monto != null ? `S/ ${v.monto}` : 'Sin propuesta' }));
      })),
      el('div', { class: 'row' }, el('div', { class: 'money' }, el('span', { text: 'S/' }), finalInput), saveFinal, S.montoFinal ? clearFinal : null)),

    el('div', { class: 'admin-sec' },
      el('h3', { text: 'Sorteo de amigo secreto' }),
      el('p', { class: 'muted', text: so
        ? `Lo hiciste el ${new Date(so.fecha).toLocaleDateString('es-PE', { dateStyle: 'long' })}. Ni tú puedes ver las parejas: es secreto para todos.`
        : n < 3 ? 'Se necesitan al menos 3 patas inscritas para sortear.' : `Hay ${n} inscritos. Cuando estén todos (si es que algún día), haz el sorteo.` }),
      S.fueraDelSorteo.length
        ? el('p', { class: 'warn', text: `Se unieron después del sorteo: ${S.fueraDelSorteo.join(', ')}. Rehaz el sorteo para incluirlos.` })
        : null,
      el('div', { class: 'row' }, sortBtn, undoBtn)));
}

/* ---------------- Guardar, salir, borrar ---------------- */
$('save').addEventListener('click', async () => {
  if (!draft.nombre.trim()) {
    toast('Pon tu nombre antes de guardar, pe.', true);
    switchTab('horario'); $('nombre').focus(); return;
  }
  const btn = $('save');
  btn.disabled = true; btn.textContent = 'Guardando...';
  try {
    await api({ action: 'save', nombre: draft.nombre, slots: [...draft.slots], deseos: draft.deseos, monto: draft.monto });
    dirty = false; $('savebar').classList.remove('show');
    toast('Listo, guardado.');
    await refresh();
  } catch (e) { toast(e.message, true); }
  finally { btn.disabled = false; btn.textContent = 'Guardar'; }
});
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

$('logout').addEventListener('click', async () => {
  if (dirty && !$('logout').dataset.armed) {
    $('logout').dataset.armed = '1'; $('logout').textContent = 'No guardaste. ¿Salir igual?';
    return;
  }
  await api({ action: 'logout' }).catch(() => {});
  window.google?.accounts?.id?.disableAutoSelect();
  dirty = false; location.reload();
});

confirmable($('borrar'), 'Borrar mis datos', 'Toca otra vez si de verdad te corres', async () => {
  try { await api({ action: 'delete' }); dirty = false; location.reload(); }
  catch (e) { toast(e.message, true); }
});

/* ---------------- Pestañas ---------------- */
const TABS = ['horario', 'coinc', 'inter'];
function switchTab(name) {
  tab = name;
  const i = TABS.indexOf(name);
  TABS.forEach(t => {
    const on = t === name;
    $('t-' + t).setAttribute('aria-selected', on);
    $('t-' + t).tabIndex = on ? 0 : -1;
    const p = $('p-' + t);
    p.hidden = !on;
    if (on) { p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); }
  });
  document.querySelector('.tab-ink').style.transform = `translateX(${i * 100}%)`;
}
TABS.forEach((t, i) => {
  const b = $('t-' + t);
  b.addEventListener('click', () => { switchTab(t); if (t !== 'horario') refresh().catch(() => {}); });
  b.addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const nt = TABS[(i + d + TABS.length) % TABS.length];
    switchTab(nt); $('t-' + nt).focus();
  });
});
setInterval(() => { if (S?.me && tab === 'coinc' && !document.hidden) refresh().catch(() => {}); }, 45000);

/* ---------------- Decoración: luces y nieve ---------------- */
(function lights() {
  const host = $('lights'), colors = ['#ffd34d', '#6ee59b', '#ffffff', '#8fd8ff'];
  const n = Math.max(8, Math.round(innerWidth / 46));
  for (let i = 0; i < n; i++) {
    const b = el('span', { class: 'bulb' });
    b.style.setProperty('--c', colors[i % colors.length]);
    b.style.setProperty('--d', `${(i % 5) * 0.35}s`);
    host.append(b);
  }
})();

(function snow() {
  if (REDUCED) return;
  const c = $('snow'), ctx = c.getContext('2d');
  let w, h, flakes;
  const size = () => {
    const r = devicePixelRatio || 1;
    w = c.clientWidth; h = c.clientHeight;
    c.width = w * r; c.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0);
    flakes = Array.from({ length: Math.round(w / 14) }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.6,
      s: 0.3 + Math.random() * 0.9, o: Math.random() * Math.PI * 2, a: 0.4 + Math.random() * 0.5,
    }));
  };
  size(); addEventListener('resize', size);
  const tick = () => {
    if (!document.hidden) {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.s; f.o += 0.01; f.x += Math.sin(f.o) * 0.4;
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
        ctx.globalAlpha = f.a; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
      }
    }
    requestAnimationFrame(tick);
  };
  tick();
})();

boot();
