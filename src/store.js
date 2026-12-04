import crypto from 'node:crypto';

/** Error thrown when client-supplied input violates schema or length bounds. */
export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** Error thrown when a client posts chat messages faster than the rate limit. */
export class RateLimitError extends Error {
  constructor(message = 'Please wait a moment before sending another message') {
    super(message);
    this.name = 'RateLimitError';
  }
}

/**
 * Strips ASCII control characters and trims surrounding whitespace.
 * @param {unknown} value
 * @returns {string}
 */
function sanitizeText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x1f\x7f]/g, '').trim();
}

/**
 * Creates the in-memory stream state, ABR variant metadata, and chat store.
 * @param {{ title: string, subtitle: string, chatMaxHistory: number, chatRateLimitMs: number, now?: () => number }} options
 */
export function createStreamStore(options) {
  const now = options.now ?? (() => Date.now());
  const chatMaxHistory = options.chatMaxHistory;
  const chatRateLimitMs = options.chatRateLimitMs;

  let status = 'offline';
  let title = sanitizeText(options.title) || 'Live OBS Broadcast';
  let subtitle = sanitizeText(options.subtitle);
  let startedAt = null;
  let viewerCount = 0;
  let bitrateKbps = null;
  let fps = null;
  let sourceWidth = null;
  let sourceHeight = null;
  let variants = [];

  /** @type {Array<{ id: string, kind: 'user' | 'system', author: string, text: string, timestamp: number }>} */
  const chatHistory = [];
  const lastPostByClient = new Map();

  function pushChat(entry) {
    chatHistory.push(entry);
    if (chatHistory.length > chatMaxHistory) {
      chatHistory.splice(0, chatHistory.length - chatMaxHistory);
    }
  }

  return {
    getSnapshot() {
      return {
        status,
        title,
        subtitle,
        startedAt,
        viewerCount,
        bitrateKbps,
        fps,
        sourceWidth,
        sourceHeight,
        variants: variants.map((v) => ({ ...v })),
      };
    },

    setStreamStatus(nextStatus, details = {}) {
      if (nextStatus !== 'offline' && nextStatus !== 'starting' && nextStatus !== 'live') {
        throw new ValidationError(`Invalid stream status: ${nextStatus}`);
      }
      const changed = status !== nextStatus;
      status = nextStatus;

      if (nextStatus === 'offline') {
        startedAt = null;
        bitrateKbps = null;
        fps = null;
        sourceWidth = null;
        sourceHeight = null;
        variants = [];
        return changed;
      }

      if (nextStatus === 'live' && startedAt === null) {
        startedAt = now();
      }
      if ('bitrateKbps' in details) bitrateKbps = details.bitrateKbps ?? null;
      if ('fps' in details) fps = details.fps ?? null;
      if ('sourceWidth' in details) sourceWidth = details.sourceWidth ?? null;
      if ('sourceHeight' in details) sourceHeight = details.sourceHeight ?? null;
      if (Array.isArray(details.variants)) {
        variants = details.variants.map((v) => ({ id: v.id, label: v.label, height: v.height }));
      }
      return changed;
    },

    updateMeta(patch = {}) {
      if ('title' in patch) {
        const nextTitle = sanitizeText(patch.title);
        if (nextTitle.length < 1 || nextTitle.length > 100) {
          throw new ValidationError('Title must be between 1 and 100 characters');
        }
        title = nextTitle;
      }
      if ('subtitle' in patch) {
        const nextSubtitle = sanitizeText(patch.subtitle);
        if (nextSubtitle.length > 200) {
          throw new ValidationError('Subtitle must be 200 characters or fewer');
        }
        subtitle = nextSubtitle;
      }
      return { title, subtitle };
    },

    setViewerCount(count) {
      viewerCount = Math.max(0, Number.isFinite(count) ? Math.floor(count) : 0);
    },

    getChatHistory() {
      return chatHistory.map((m) => ({ ...m }));
    },

    addChatMessage({ author, text, clientKey }) {
      const cleanAuthor = sanitizeText(author);
      const cleanText = sanitizeText(text);
      if (cleanAuthor.length < 1 || cleanAuthor.length > 24) {
        throw new ValidationError('Display name must be between 1 and 24 characters');
      }
      if (cleanText.length < 1 || cleanText.length > 300) {
        throw new ValidationError('Message must be between 1 and 300 characters');
      }

      const timestamp = now();
      const last = lastPostByClient.get(clientKey);
      if (last !== undefined && timestamp - last < chatRateLimitMs) {
        throw new RateLimitError();
      }
      lastPostByClient.set(clientKey, timestamp);

      const message = {
        id: crypto.randomUUID(),
        kind: 'user',
        author: cleanAuthor,
        text: cleanText,
        timestamp,
      };
      pushChat(message);
      return { ...message };
    },

    addSystemMessage(text) {
      const cleanText = sanitizeText(text);
      if (!cleanText) {
        throw new ValidationError('System message cannot be empty');
      }
      const message = {
        id: crypto.randomUUID(),
        kind: 'system',
        author: 'System',
        text: cleanText,
        timestamp: now(),
      };
      pushChat(message);
      return { ...message };
    },

    deleteChatMessage(id) {
      const idx = chatHistory.findIndex((m) => m.id === id);
      if (idx === -1) return false;
      chatHistory.splice(idx, 1);
      return true;
    },

    clearChat() {
      chatHistory.length = 0;
    },
  };
}
