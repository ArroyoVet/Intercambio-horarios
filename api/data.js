import { put, list, get, del } from '@vercel/blob';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ADMIN, SLOTS, clean, userId, newToken, tokenHash, TOKEN_RE, sortear, limpiarDatos } from './_core.js';

const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
// El Client ID de Google es público por diseño.
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '103384238838-sgl3harp69sc139oo98c6qb48bdesvgl.apps.googleusercontent.com';
const DAYS = 30;
const OPTS = { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true };

async function read(path) {
  const r = await get(path, { access: 'private', useCache: false });
  return r ? new Response(r.stream).json() : null;
}
const write = (path, obj) => put(path, JSON.stringify(obj), OPTS);
const userPath = id => `users/${id}.json`;
// Horas que ya no existen (p. ej. el antiguo bloque de 12 pm) no se muestran.
const validSlots = s => (s || []).filter(k => SLOTS.has(k));

async function users() {
  const { blobs } = await list({ prefix: 'users/', limit: 200 });
  return (await Promise.all(blobs.map(b => read(b.pathname)))).filter(Boolean);
}

const setCookie = (res, value, maxAge) =>
  res.setHeader('Set-Cookie', `s=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);

function cookieToken(req) {
  const m = /(?:^|;\s*)s=([^;]+)/.exec(req.headers.cookie || '');
  return m && TOKEN_RE.test(m[1]) ? m[1] : null;
}
const sessionPath = t => `sessions/${tokenHash(t)}.json`;

async function sessionId(req) {
  const t = cookieToken(req);
  const s = t && (await read(sessionPath(t)));
  return s && s.exp > Date.now() ? s.id : null;
}

function estado(me, all, config) {
  const admin = me.email === ADMIN;
  const byId = Object.fromEntries(all.map(u => [u.id, u]));
  const pares = config.sorteo?.pares;
  const amigo = pares && byId[pares[me.id]];
  return {
    clientId: CLIENT_ID,
    me: { id: me.id, nombre: me.nombre, slots: validSlots(me.slots), deseos: me.deseos, monto: me.monto, admin },
    personas: all
      .map(u => ({ id: u.id, nombre: u.nombre, slots: validSlots(u.slots), deseos: u.deseos }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    montoFinal: config.montoFinal ?? null,
    sorteo: pares
      ? { fecha: config.sorteo.fecha, participo: !!pares[me.id], amigo: amigo ? { nombre: amigo.nombre, deseos: amigo.deseos } : null }
      : null,
    ...(admin && {
      votos: all.map(u => ({ nombre: u.nombre, monto: u.monto })),
      fueraDelSorteo: pares ? all.filter(u => !pares[u.id]).map(u => u.nombre) : [],
    }),
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  try {
    const body = req.method === 'POST' ? req.body || {} : {};

    if (body.action === 'login') {
      let p;
      try {
        ({ payload: p } = await jwtVerify(String(body.credential || ''), JWKS, {
          issuer: ['https://accounts.google.com', 'accounts.google.com'],
          audience: CLIENT_ID,
        }));
      } catch {
        return res.status(401).json({ error: 'Google no nos dejó confirmar tu cuenta. Prueba otra vez.' });
      }
      if (!p.email_verified) return res.status(401).json({ error: 'Tu correo de Google no está verificado, causa.' });
      const id = userId(p.sub);
      const prev = await read(userPath(id));
      const nombre = prev?.nombre || clean(p.given_name || p.name, 30) || 'Sin nombre';
      await write(userPath(id), { slots: [], deseos: [], monto: null, ...prev, id, email: p.email, nombre });
      const token = newToken();
      await write(sessionPath(token), { id, exp: Date.now() + DAYS * 864e5 });
      setCookie(res, token, DAYS * 86400);
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'logout') {
      const t = cookieToken(req);
      if (t) await del(sessionPath(t));
      setCookie(res, '', 0);
      return res.status(200).json({ ok: true });
    }

    const id = await sessionId(req);
    const me = id && (await read(userPath(id)));
    if (!me) {
      if (cookieToken(req)) setCookie(res, '', 0);
      if (req.method === 'GET') return res.status(200).json({ clientId: CLIENT_ID, me: null });
      return res.status(401).json({ error: 'Se te cerró la sesión. Entra de nuevo con Google.' });
    }

    const config = (await read('config.json')) || {};

    if (req.method === 'GET') return res.status(200).json(estado(me, await users(), config));
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

    if (body.action === 'save') {
      const datos = limpiarDatos(body);
      if (!datos.nombre) return res.status(400).json({ error: 'Pon tu nombre, pe. Si no, nadie sabe quién eres.' });
      await write(userPath(id), { ...me, ...datos });
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'delete') {
      if (config.sorteo?.pares?.[id])
        return res.status(409).json({ error: 'Ya entraste al sorteo. Pídele al organizador que lo rehaga antes de correrte.' });
      await del(userPath(id));
      setCookie(res, '', 0);
      return res.status(200).json({ ok: true });
    }

    if (me.email !== ADMIN) return res.status(403).json({ error: 'Tranquilo, eso solo lo puede hacer el organizador.' });

    if (body.action === 'montoFinal') {
      const { monto } = limpiarDatos({ monto: body.monto });
      await write('config.json', { ...config, montoFinal: monto });
      return res.status(200).json({ ok: true });
    }
    if (body.action === 'sortear') {
      const all = await users();
      let pares;
      try { pares = sortear(all.map(u => u.id)); }
      catch (e) { return res.status(400).json({ error: e.message }); }
      await write('config.json', { ...config, sorteo: { fecha: Date.now(), pares } });
      return res.status(200).json({ ok: true });
    }
    if (body.action === 'borrarSorteo') {
      await write('config.json', { ...config, sorteo: null });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'Acción desconocida' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Algo se malogró de nuestro lado. Prueba otra vez en un ratito.' });
  }
}
