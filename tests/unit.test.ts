import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinationAfterLogin, loginUrl, safePath } from '../src/lib/authRedirect';
import { priceParcel } from '../src/lib/pricing';
import { addDays, normalizePhone } from '../src/lib/validation';
import { splitDateTime } from '../src/lib/server/pnr';

test('redirects stay on this site', () => {
  for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', '/%5C/../\\evil.com/', '/.//evil.com', 'javascript:alert(1)', '', null, '/auth/login']) assert.equal(safePath(bad), null, String(bad));
  assert.equal(safePath('/dashboard/x?a=1#b'), '/dashboard/x?a=1#b');
  const url = loginUrl('/dashboard/sender/create-request?weight=2&x=a%26b');
  assert.equal(destinationAfterLogin(url.slice(url.indexOf('?')), true), '/dashboard/sender/create-request?weight=2&x=a%26b');
  assert.equal(destinationAfterLogin('?redirect=//evil.com', true), '/dashboard');
  assert.equal(destinationAfterLogin('', false), '/auth/select-role');
});

test('phone numbers are normalised', () => {
  for (const ok of ['9876543210', '+91 98765 43210', '09876543210', '91-9876543210']) assert.equal(normalizePhone(ok), '9876543210');
  for (const bad of ['', '12345', '1234567890', '98765432101']) assert.equal(normalizePhone(bad), null);
});

test('pricing', () => {
  const size = { weight: 2, length: 10, width: 20, height: 5 };
  assert.equal(priceParcel(size, 150).totalFee, 164);
  assert.equal(priceParcel(size, null).distanceIsEstimate, true);
  assert.throws(() => priceParcel({ ...size, weight: NaN }, 1));
});

test('PNR times keep the Indian clock time', () => {
  assert.deepEqual(splitDateTime('Nov 7, 2025 8:05:00 AM'), { date: '2025-11-07', time: '08:05' });
  assert.deepEqual(splitDateTime('Feb 9, 2025 12:30:05 AM'), { date: '2025-02-09', time: '00:30' });
  assert.deepEqual(splitDateTime('nonsense'), { date: '', time: '' });
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
});
