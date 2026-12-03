import crypto from 'node:crypto';

export const ADMIN = 'gersonarroyo8@gmail.com';
export const HOURS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];

export const DIAS = [];
for (let t = Date.UTC(2026, 11, 22); t <= Date.UTC(2027, 0, 5); t += 864e5)
  DIAS.push(new Date(t).toISOString().slice(0, 10));

export const SLOTS = new Set(DIAS.flatMap(d => HOURS.map(h => `${d}-${h}`)));

export const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Id público: no exponemos el "sub" de Google.
export const userId = sub => crypto.createHash('sha256').update('hg:' + sub).digest('hex').slice(0, 16);

const mac = (p, secret) => crypto.createHmac('sha256', secret).update(p).digest('base64url');

export function sign(id, secret, days = 30) {
  const p = `${id}.${Date.now() + days * 864e5}`;
  return `${p}.${mac(p, secret)}`;
}

export function verify(token, secret) {
  const [id, exp, sig] = String(token || '').split('.');
  if (!id || !exp || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(mac(`${id}.${exp}`, secret));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b) || +exp < Date.now()) return null;
  return id;
}

// Un solo ciclo aleatorio: nadie se regala a sí mismo.
export function sortear(ids, rand = Math.random) {
  if (ids.length < 3) throw new Error('Se necesitan al menos 3 personas para el sorteo');
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return Object.fromEntries(a.map((id, i) => [id, a[(i + 1) % a.length]]));
}

export function limpiarDatos(body) {
  const nombre = clean(body.nombre, 30);
  const slots = [...new Set(Array.isArray(body.slots) ? body.slots : [])].filter(s => SLOTS.has(s));
  const deseos = (Array.isArray(body.deseos) ? body.deseos : []).slice(0, 3).map(d => clean(d, 80)).filter(Boolean);
  const m = body.monto === null || body.monto === '' || body.monto === undefined ? null : Math.round(Number(body.monto));
  const monto = Number.isFinite(m) && m >= 1 && m <= 2000 ? m : null;
  return { nombre, slots, deseos, monto };
}
