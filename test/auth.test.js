import test from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyBearerToken,
  signViewerCookie,
  verifyViewerCookie,
  parseCookies,
} from '../src/auth.js';

test('verifyBearerToken performs constant-time match', () => {
  assert.equal(verifyBearerToken('Bearer my-token', 'my-token'), true);
  assert.equal(verifyBearerToken('bearer my-token', 'my-token'), true);
  assert.equal(verifyBearerToken('Bearer wrong', 'my-token'), false);
  assert.equal(verifyBearerToken('Basic my-token', 'my-token'), false);
  assert.equal(verifyBearerToken(undefined, 'my-token'), false);
});

test('viewer passcode cookies validate HMAC signatures and handle disabled passcode', () => {
  assert.equal(verifyViewerCookie(undefined, null, 'sec'), true);
  assert.equal(verifyViewerCookie(undefined, 'room123', 'sec'), false);

  const setCookie = signViewerCookie('room123', 'sec');
  const cookiePair = setCookie.split(';')[0];
  assert.ok(setCookie.includes('HttpOnly'));
  assert.ok(setCookie.includes('SameSite=Lax'));
  assert.equal(verifyViewerCookie(cookiePair, 'room123', 'sec'), true);
  assert.equal(verifyViewerCookie(`other=1; ${cookiePair}`, 'room123', 'sec'), true);
  assert.equal(verifyViewerCookie(`${cookiePair}x`, 'room123', 'sec'), false);
  assert.equal(verifyViewerCookie(cookiePair, 'changed-passcode', 'sec'), false);
  assert.deepEqual(parseCookies('a=1; b=hello%20world'), { a: '1', b: 'hello world' });
});
