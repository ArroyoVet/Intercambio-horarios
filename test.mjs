import assert from 'node:assert/strict';
import { DIAS, SLOTS, newToken, tokenHash, TOKEN_RE, sortear, limpiarDatos } from './api/_core.js';

assert.equal(DIAS.length, 15);
assert.equal(DIAS[0], '2026-12-22');
assert.equal(DIAS.at(-1), '2027-01-05');
assert.equal(SLOTS.size, 15 * 11);
assert.ok(!SLOTS.has('2026-12-22-12'));
assert.ok(SLOTS.has('2026-12-22-13') && SLOTS.has('2027-01-05-23'));

const t = newToken();
assert.ok(TOKEN_RE.test(t));
assert.notEqual(newToken(), t);
assert.equal(tokenHash(t).length, 64);
assert.ok(!TOKEN_RE.test('../x'));

for (let n = 3; n < 12; n++) {
  const ids = Array.from({ length: n }, (_, i) => 'u' + i);
  const p = sortear(ids);
  assert.deepEqual(Object.keys(p).sort(), [...ids].sort());
  assert.deepEqual(Object.values(p).sort(), [...ids].sort());
  for (const [a, b] of Object.entries(p)) assert.notEqual(a, b);
}
assert.throws(() => sortear(['a', 'b']));

const d = limpiarDatos({ nombre: '  Ana   María ', slots: ['2026-12-22-13', '2026-12-22-13', '2026-12-22-12', '2026-12-21-13', 'x'], deseos: ['  libro ', '', 'a', 'b', 'c', 'd'], monto: '50.4' });
assert.deepEqual(d, { nombre: 'Ana María', slots: ['2026-12-22-13'], deseos: ['libro', 'a', 'b', 'c'], monto: 50 });
assert.equal(limpiarDatos({ monto: 0 }).monto, null);
assert.equal(limpiarDatos({ monto: '' }).monto, null);
console.log('ok');
