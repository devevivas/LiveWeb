import test from 'node:test';
import assert from 'node:assert/strict';
import { createStreamStore, ValidationError, RateLimitError } from '../src/store.js';

test('stream status transitions track resolution variants and reset cleanly offline', () => {
  let clock = 1000;
  const store = createStreamStore({
    title: 'OBS Live',
    subtitle: '4K Stream',
    chatMaxHistory: 5,
    chatRateLimitMs: 1000,
    now: () => clock,
  });

  assert.equal(store.getSnapshot().status, 'offline');
  assert.equal(store.getSnapshot().startedAt, null);

  assert.equal(store.setStreamStatus('live', {
    bitrateKbps: 18000,
    fps: 60,
    sourceWidth: 3840,
    sourceHeight: 2160,
    variants: [{ id: 'v0', label: '4K', height: 2160 }, { id: 'v1', label: '1080p', height: 1080 }],
  }), true);

  const snap = store.getSnapshot();
  assert.equal(snap.startedAt, 1000);
  assert.equal(snap.sourceWidth, 3840);
  assert.equal(snap.sourceHeight, 2160);
  assert.equal(snap.bitrateKbps, 18000);
  assert.equal(snap.fps, 60);
  assert.equal(snap.variants.length, 2);

  clock = 5000;
  assert.equal(store.setStreamStatus('live', { bitrateKbps: 19000, fps: 60 }), false);
  assert.equal(store.getSnapshot().startedAt, 1000);
  assert.equal(store.getSnapshot().bitrateKbps, 19000);

  assert.equal(store.setStreamStatus('offline'), true);
  const offSnap = store.getSnapshot();
  assert.equal(offSnap.startedAt, null);
  assert.equal(offSnap.bitrateKbps, null);
  assert.equal(offSnap.fps, null);
  assert.equal(offSnap.sourceWidth, null);
  assert.equal(offSnap.sourceHeight, null);
  assert.deepEqual(offSnap.variants, []);
});

test('chat supports validation, rolling history, rate limiting, deletion, and clearing', () => {
  let clock = 10_000;
  const store = createStreamStore({
    title: 'Stream',
    subtitle: '',
    chatMaxHistory: 2,
    chatRateLimitMs: 1500,
    now: () => clock,
  });

  assert.throws(() => store.addChatMessage({ author: ' ', text: 'hi', clientKey: '1.1.1.1' }), ValidationError);
  assert.throws(() => store.addChatMessage({ author: 'Alice', text: 'x'.repeat(301), clientKey: '1.1.1.1' }), ValidationError);
  assert.throws(() => store.updateMeta({ title: '   ' }), ValidationError);

  const m1 = store.addChatMessage({ author: 'Alice', text: '<b>Hi\x00</b>', clientKey: '1.1.1.1' });
  assert.equal(m1.text, '<b>Hi</b>');
  assert.throws(() => store.addChatMessage({ author: 'Alice', text: 'fast', clientKey: '1.1.1.1' }), RateLimitError);

  clock += 1600;
  const m2 = store.addChatMessage({ author: 'Bob', text: 'Hello', clientKey: '2.2.2.2' });
  const m3 = store.addSystemMessage('Stream went live');
  assert.deepEqual(store.getChatHistory().map((m) => m.id), [m2.id, m3.id]);

  assert.equal(store.deleteChatMessage(m2.id), true);
  assert.equal(store.deleteChatMessage('missing-id'), false);
  assert.deepEqual(store.getChatHistory().map((m) => m.id), [m3.id]);

  store.clearChat();
  assert.equal(store.getChatHistory().length, 0);
});
