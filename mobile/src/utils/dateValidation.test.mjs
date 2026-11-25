import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDates } from './dateValidation.mjs';

test('allows valid dates including policy boundaries', () => {
  assert.equal(validateDates({ incidentDate: '2026-05-01', validFrom: '2026-05-01', validTo: '2026-05-31', today: '2026-05-01' }), '');
});

test('rejects future incidents and invalid policy periods', () => {
  assert.match(validateDates({ incidentDate: '2026-05-02', today: '2026-05-01' }), /future/);
  assert.match(validateDates({ validFrom: '2026-05-02', validTo: '2026-05-02' }), /after/);
});

test('requires incident date to fall within known policy dates', () => {
  assert.match(validateDates({ incidentDate: '2026-04-30', validFrom: '2026-05-01', validTo: '2026-05-31' }), /before/);
  assert.match(validateDates({ incidentDate: '2026-06-01', validFrom: '2026-05-01', validTo: '2026-05-31' }), /after/);
});
