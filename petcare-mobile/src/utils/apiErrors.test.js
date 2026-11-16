import test from 'node:test';
import assert from 'node:assert/strict';
import { errorMessage, fieldErrors, retryAfterSeconds } from './apiErrors.js';

test('cooldown uses Retry-After seconds, dates, and a safe fallback', () => {
  const error = (value) => ({ response: { status: 429, headers: { 'retry-after': value } } });
  assert.equal(retryAfterSeconds(error('12')), 12);
  assert.equal(retryAfterSeconds(error('bad')), 60);
  assert.equal(retryAfterSeconds(error(undefined)), 60);
  assert.equal(retryAfterSeconds(error('Thu, 01 Jan 1970 00:01:00 GMT'), 30000), 30);
  assert.equal(retryAfterSeconds({ response: { status: 422 } }), 0);
});

test('server errors hide internal details while field validation stays useful', () => {
  const internal = { response: { status: 500, data: { message: 'SQLSTATE secret', errors: { email: ['internal'] } } } };
  assert.equal(errorMessage(internal), 'Something went wrong. Please try again.');
  assert.deepEqual(fieldErrors(internal), {});
  assert.equal(errorMessage({ response: { status: 422, data: { errors: { email: ['Enter a valid email.'] } } } }), 'Enter a valid email.');
  assert.equal(errorMessage({ code: 'DEVELOPER_ERROR' }, 'Google sign-in failed.'), 'Google sign-in failed.');
});
