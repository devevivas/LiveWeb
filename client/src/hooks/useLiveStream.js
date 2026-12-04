import { useCallback, useEffect, useRef, useState } from 'react';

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

function readStoredAdminToken() {
  try {
    return window.sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function writeStoredAdminToken(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // Ignore restricted storage environments
  }
}

/**
 * Manages live stream state, SSE subscription, passcode gate, chat, and admin actions.
 */
export function useLiveStream() {
  const [stream, setStream] = useState(null);
  const [chat, setChat] = useState([]);
  const [passcodeRequired, setPasscodeRequired] = useState(false);
  const [adminToken, setAdminToken] = useState(readStoredAdminToken);
  const [adminObsInfo, setAdminObsInfo] = useState(null);
  const eventSourceRef = useRef(null);

  const closeEvents = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  const connectEvents = useCallback(() => {
    closeEvents();
    const es = new EventSource('/api/events');
    eventSourceRef.current = es;

    es.addEventListener('init', (ev) => {
      const payload = JSON.parse(ev.data);
      setStream(payload.stream);
      setChat(Array.isArray(payload.chat) ? payload.chat : []);
    });

    es.addEventListener('status', (ev) => {
      setStream(JSON.parse(ev.data));
    });

    es.addEventListener('chat', (ev) => {
      const msg = JSON.parse(ev.data);
      setChat((prev) => [...prev, msg]);
    });

    es.addEventListener('chat-delete', (ev) => {
      const { id } = JSON.parse(ev.data);
      setChat((prev) => prev.filter((item) => item.id !== id));
    });

    es.addEventListener('chat-clear', () => {
      setChat([]);
    });
  }, [closeEvents]);

  const unlockAdmin = useCallback(async (token, silent = false) => {
    const trimmed = token.trim();
    if (!trimmed) {
      return { ok: false, error: 'Admin token is required' };
    }
    const res = await requestJson('/api/admin/obs', {
      headers: { authorization: `Bearer ${trimmed}` },
    });
    if (!res.ok) {
      writeStoredAdminToken('');
      setAdminToken('');
      setAdminObsInfo(null);
      return { ok: false, error: silent ? '' : 'Invalid admin token' };
    }
    writeStoredAdminToken(trimmed);
    setAdminToken(trimmed);
    setAdminObsInfo(res.data);
    return { ok: true, data: res.data };
  }, []);

  const bootstrap = useCallback(async () => {
    const res = await requestJson('/api/status');
    if (res.status === 401) {
      setPasscodeRequired(true);
      return;
    }
    if (!res.ok || !res.data) return;
    setPasscodeRequired(false);
    setStream(res.data.stream);
    setChat(Array.isArray(res.data.chat) ? res.data.chat : []);
    connectEvents();

    const storedToken = readStoredAdminToken();
    if (storedToken) {
      void unlockAdmin(storedToken, true);
    }
  }, [connectEvents, unlockAdmin]);

  useEffect(() => {
    void bootstrap();
    return () => closeEvents();
  }, [bootstrap, closeEvents]);

  useEffect(() => {
    if (stream?.title) {
      document.title = `${stream.title} — LiveWeb`;
    }
  }, [stream?.title]);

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
    return { ok: true };
  }, [adminToken]);

  const lockAdmin = useCallback(() => {
    writeStoredAdminToken('');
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
