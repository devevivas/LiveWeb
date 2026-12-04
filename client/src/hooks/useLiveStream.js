import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeStreamEvents } from '../platform/events';
import { readStorage, writeStorage } from '../platform/storage';

const ADMIN_TOKEN_KEY = 'liveweb.adminToken';

/**
 * Sends a fetch request and returns parsed JSON alongside status info.
 * @param {string} url
 * @param {RequestInit} [options]
 */
async function requestJson(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

/**
 * Manages live stream state, SSE subscription, passcode gate, chat, and admin actions.
 */
export function useLiveStream() {
  const [stream, setStream] = useState(null);
  const [chat, setChat] = useState([]);
  const [passcodeRequired, setPasscodeRequired] = useState(false);
  const [adminToken, setAdminToken] = useState(() => readStorage(ADMIN_TOKEN_KEY, 'session'));
  const [adminObsInfo, setAdminObsInfo] = useState(null);
  const closeEventsRef = useRef(null);

  const closeEvents = useCallback(() => {
    if (closeEventsRef.current) {
      closeEventsRef.current();
      closeEventsRef.current = null;
    }
  }, []);

  const connectEvents = useCallback(() => {
    closeEvents();
    closeEventsRef.current = subscribeStreamEvents('/api/events', {
      init: (payload) => {
        if (!payload) return;
        setStream(payload.stream);
        setChat(Array.isArray(payload.chat) ? payload.chat : []);
      },
      status: (nextStream) => {
        if (nextStream) setStream(nextStream);
      },
      chat: (msg) => {
        if (msg) setChat((prev) => [...prev, msg]);
      },
      'chat-delete': (payload) => {
        if (payload?.id) {
          setChat((prev) => prev.filter((item) => item.id !== payload.id));
        }
      },
      'chat-clear': () => {
        setChat([]);
      },
    });
  }, [closeEvents]);

  const unlockAdmin = useCallback(async (token, silent = false) => {
    const trimmed = token.trim();
    if (!trimmed) {
      return { ok: false, error: 'Admin token is required' };
    }
    const headers = { authorization: `Bearer ${trimmed}` };
    const res = await requestJson('/api/admin/obs', { headers });
    if (!res.ok) {
      writeStorage(ADMIN_TOKEN_KEY, '', 'session');
      setAdminToken('');
      setAdminObsInfo(null);
      return { ok: false, error: silent ? '' : 'Invalid admin token' };
    }
    writeStorage(ADMIN_TOKEN_KEY, trimmed, 'session');
    setAdminToken(trimmed);
    setAdminObsInfo(res.data);

    const statusRes = await requestJson('/api/status', { headers });
    if (statusRes.ok && statusRes.data) {
      setStream(statusRes.data.stream);
      setChat(Array.isArray(statusRes.data.chat) ? statusRes.data.chat : []);
    }

    return { ok: true, data: res.data };
  }, []);

  const bootstrap = useCallback(async () => {
    const res = await requestJson('/api/status');
    const storedToken = readStorage(ADMIN_TOKEN_KEY, 'session');

    if (res.status === 401) {
      setPasscodeRequired(true);
      if (storedToken) {
        void unlockAdmin(storedToken, true);
      }
      return;
    }
    if (!res.ok || !res.data) return;

    setPasscodeRequired(false);
    setStream(res.data.stream);
    setChat(Array.isArray(res.data.chat) ? res.data.chat : []);
    connectEvents();

    if (storedToken) {
      void unlockAdmin(storedToken, true);
    }
  }, [connectEvents, unlockAdmin]);

  useEffect(() => {
    void bootstrap();
    return () => closeEvents();
  }, [bootstrap, closeEvents]);

  const submitPasscode = useCallback(async (passcode) => {
    const res = await requestJson('/api/auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Incorrect passcode' };
    }
    setPasscodeRequired(false);
    await bootstrap();
    return { ok: true };
  }, [bootstrap]);

  const sendChatMessage = useCallback(async (author, text) => {
    const res = await requestJson('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ author, text }),
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Could not send message' };
    }
    return { ok: true };
  }, []);

  const deleteChatMessage = useCallback(async (id) => {
    if (!adminToken) return;
    await fetch(`/api/admin/chat/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${adminToken}` },
    });
  }, [adminToken]);

  const clearChat = useCallback(async () => {
    if (!adminToken) return;
    await fetch('/api/admin/chat', {
      method: 'DELETE',
      headers: { authorization: `Bearer ${adminToken}` },
    });
  }, [adminToken]);

  const updateStreamMeta = useCallback(async (title, subtitle) => {
    if (!adminToken) return { ok: false, error: 'Admin access locked' };
    const res = await requestJson('/api/admin/meta', {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ title, subtitle }),
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Failed to save stream info' };
    }
    if (res.data) {
      setStream((prev) => (prev ? { ...prev, ...res.data } : res.data));
    }
    return { ok: true };
  }, [adminToken]);

  const lockAdmin = useCallback(() => {
    writeStorage(ADMIN_TOKEN_KEY, '', 'session');
    setAdminToken('');
    setAdminObsInfo(null);
  }, []);

  return {
    stream,
    chat,
    passcodeRequired,
    adminToken,
    adminObsInfo,
    submitPasscode,
    sendChatMessage,
    deleteChatMessage,
    clearChat,
    unlockAdmin,
    lockAdmin,
    updateStreamMeta,
  };
}
