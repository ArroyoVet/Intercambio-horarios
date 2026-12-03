import assert from 'node:assert/strict';
import { DIAS, SLOTS, sign, verify, sortear, limpiarDatos } from './api/_core.js';

assert.equal(DIAS.length, 15);
assert.equal(DIAS[0], '2026-12-22');
assert.equal(DIAS.at(-1), '2027-01-05');
assert.equal(SLOTS.size, 15 * 12);

const t = sign('abc', 'secreto');
assert.equal(verify(t, 'secreto'), 'abc');
assert.equal(verify(t, 'otro'), null);
assert.equal(verify(t.replace('abc', 'xyz'), 'secreto'), null);
assert.equal(verify('', 'secreto'), null);

for (let n = 3; n < 12; n++) {
  const ids = Array.from({ length: n }, (_, i) => 'u' + i);
  const p = sortear(ids);
  assert.deepEqual(Object.keys(p).sort(), [...ids].sort());
  assert.deepEqual(Object.values(p).sort(), [...ids].sort());
  for (const [a, b] of Object.entries(p)) assert.notEqual(a, b);
}
assert.throws(() => sortear(['a', 'b']));

const d = limpiarDatos({ nombre: '  Ana   María ', slots: ['2026-12-22-12', '2026-12-22-12', '2026-12-21-12', 'x'], deseos: ['  libro ', '', 'a', 'b'], monto: '50.4' });
assert.deepEqual(d, { nombre: 'Ana María', slots: ['2026-12-22-12'], deseos: ['libro', 'a'], monto: 50 });
assert.equal(limpiarDatos({ monto: 0 }).monto, null);
assert.equal(limpiarDatos({ monto: '' }).monto, null);
console.log('ok');
