/*
 * Widget chat mengambang Gupala AI Assistant.
 * Desain mengikuti gupala_ai_floating_chatbot.tsx dengan palet warna tema Gupala (gold/cokelat).
 * Memanggil layanan AI langsung: POST {VITE_AI_API_URL}/chat (default http://localhost:8000).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  FileSpreadsheet,
  Layers,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext.jsx';

// Development memakai proxy Vite /ai (lihat vite.config.js) agar bebas CORS.
// Untuk build produksi, set VITE_AI_API_URL ke URL layanan AI (mis. https://ai.gupala.id).
const AI_BASE_URL = (import.meta.env.VITE_AI_API_URL || '/ai')
  .trim()
  .replace(/\/$/, '');
const AI_INTERNAL_KEY = (import.meta.env.VITE_AI_INTERNAL_KEY || '').trim();

// ID sesi disimpan di browser agar riwayat chat bisa dipulihkan saat widget dibuka lagi.
const SESSION_STORAGE_KEY = 'gupala.ai.sessionId';

function createSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getStoredSessionId() {
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9._-]{1,64}$/.test(existing)) {return existing;}
    const fresh = createSessionId();
    window.localStorage.setItem(SESSION_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return createSessionId();
  }
}

function storeSessionId(value) {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, value);
  } catch {
    // Abaikan bila localStorage tidak tersedia.
  }
}

const SUGGESTED_PROMPTS = [
  { label: 'Ringkasan penjualan November 2026', icon: FileSpreadsheet, accent: 'gold' },
  { label: 'Produk terlaris Oktober 2026', icon: Layers, accent: 'amber' },
  { label: 'Biaya platform Oktober 2026', icon: ShieldCheck, accent: 'emerald' },
  { label: 'Dana yang belum cair?', icon: Wallet, accent: 'clay' },
];

const formatTime = (date) =>
  new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function FormattedText({ text }) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={idx} className="gai-strong">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

function ChatMessage({ message, onFeedback }) {
  const { t } = useLanguage();
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Abaikan bila izin clipboard tidak tersedia.
    }
  };

  if (message.isError) {
    return (
      <div className="gai-row gai-row-bot">
        <div className="gai-avatar gai-avatar-error">
          <Bot size={14} />
        </div>
        <div className="gai-bubble-wrap">
          <div className="gai-bubble gai-bubble-error">{message.content}</div>
          <div className="gai-meta">
            <span className="gai-time">{formatTime(message.timestamp)}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`gai-row ${isUser ? 'gai-row-user' : 'gai-row-bot'}`}>
      {!isUser && (
        <div className="gai-avatar">
          <Bot size={14} />
        </div>
      )}

      <div className={`gai-bubble-wrap ${isUser ? 'is-user' : ''}`}>
        <div className={`gai-bubble ${isUser ? 'is-user' : 'is-bot'}`}>
          {isUser ? message.content : <FormattedText text={message.content} />}
          {message.isStreaming && <span className="gai-caret" />}
        </div>

        {!isUser && !message.isStreaming && message.sources?.length > 0 && (
          <div className="gai-sources">
            {message.sources.slice(0, 4).map((item, index) => (
              <div key={`${item.id || index}`} className="gai-source">
                <b>[{index + 1}]</b>{' '}
                {item.title || item.id || t('Sumber')}
                {item.source ? ` — ${item.source}` : ''}
              </div>
            ))}
          </div>
        )}

        {!isUser && !message.isStreaming && message.notice && (
          <div className="gai-notice">{message.notice}</div>
        )}

        <div className="gai-meta">
          <span className="gai-time">{formatTime(message.timestamp)}</span>

          {!isUser && !message.isStreaming && (
            <div className="gai-message-actions">
              <button
                type="button"
                onClick={handleCopy}
                title={copied ? t('Disalin!') : t('Salin jawaban')}
                aria-label={t('Salin jawaban')}
                className="gai-action-btn"
              >
                {copied ? (
                  <Check size={13} className="gai-icon-ok" />
                ) : (
                  <Copy size={13} />
                )}
              </button>
              <button
                type="button"
                onClick={() => onFeedback?.(message.id, 'up')}
                title={t('Jawaban membantu')}
                aria-label={t('Jawaban membantu')}
                className={`gai-action-btn ${message.feedback === 'up' ? 'is-up' : ''}`}
              >
                <ThumbsUp size={13} />
              </button>
              <button
                type="button"
                onClick={() => onFeedback?.(message.id, 'down')}
                title={t('Kurang membantu')}
                aria-label={t('Kurang membantu')}
                className={`gai-action-btn ${message.feedback === 'down' ? 'is-down' : ''}`}
              >
                <ThumbsDown size={13} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const COMPOSER_MAX_HEIGHT = 108;

function ChatComposer({ onSend, disabled }) {
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [isMultiline, setIsMultiline] = useState(false);
  const textareaRef = useRef(null);

  const adjustHeight = (reset = false) => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    if (reset) {
      el.style.height = '';
      setIsMultiline(false);
      return;
    }
    el.style.height = 'auto';
    const next = Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT);
    el.style.height = `${next}px`;
    setIsMultiline(next > 32);
  };

  useEffect(() => {
    adjustHeight(text.length === 0);
  }, [text]);

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) {
      return;
    }
    onSend(trimmed);
    setText('');
    setIsMultiline(false);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = (event) => {
    setText(event.target.value);
  };

  const canSend = text.trim().length > 0 && !disabled;

  return (
    <div className="gai-composer">
      <div className={`gai-input-wrap ${isMultiline ? 'is-multiline' : ''}`}>
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          maxLength={1000}
          placeholder={t('Tanya Gupala AI...')}
          aria-label={t('Tulis pertanyaan untuk Gupala AI')}
          className="gai-textarea"
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSend}
          aria-label={t('Kirim pesan')}
          className={`gai-send ${canSend ? 'is-active' : ''}`}
        >
          <Send size={16} />
        </button>
      </div>
      <div className="gai-composer-foot">
        <span>{t('Shift + Enter untuk baris baru')}</span>
        <span className="gai-powered">Powered by Gupala AI</span>
      </div>
    </div>
  );
}

export default function GupalaAiChat() {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [isThinking, setIsThinking] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const streamTimerRef = useRef(null);
  const scrollRef = useRef(null);
  const inputWrapRef = useRef(null);
  const sessionIdRef = useRef(getStoredSessionId());
  const historyLoadedRef = useRef(false);

  // Pulihkan riwayat sesi dari layanan AI saat panel pertama kali dibuka.
  useEffect(() => {
    if (!isOpen || historyLoadedRef.current) {return;}
    historyLoadedRef.current = true;
    const sessionId = sessionIdRef.current;

    const restore = async () => {
      try {
        const headers = {};
        if (AI_INTERNAL_KEY) {headers['X-Internal-Key'] = AI_INTERNAL_KEY;}
        const response = await fetch(
          `${AI_BASE_URL}/history/chat/${encodeURIComponent(sessionId)}`,
          { headers },
        );
        if (!response.ok) {return;}
        const payload = await response.json().catch(() => null);
        const rows = payload?.data;
        if (payload?.status !== 'success' || !Array.isArray(rows) || rows.length === 0) {
          return;
        }

        const restored = [];
        rows.forEach((row, index) => {
          let sources = [];
          if (typeof row.sources === 'string' && row.sources.trim()) {
            try {
              const parsed = JSON.parse(row.sources);
              if (Array.isArray(parsed)) {sources = parsed;}
            } catch {
              sources = [];
            }
          } else if (Array.isArray(row.sources)) {
            sources = row.sources;
          }
          const timestamp = row.created_at ? new Date(row.created_at) : new Date();
          restored.push({
            id: `hist-u-${row.id ?? index}`,
            role: 'user',
            content: row.question || '',
            timestamp,
          });
          restored.push({
            id: `hist-a-${row.id ?? index}`,
            role: 'assistant',
            content: row.answer || '',
            timestamp,
            sources,
            notice: null,
            feedback: null,
          });
        });

        if (restored.length > 0) {
          setMessages((prev) => (prev.length === 0 ? restored : prev));
        }
      } catch {
        // Gagal memulihkan riwayat tidak mengganggu percakapan baru.
      }
    };

    restore();
  }, [isOpen]);

  // Bersihkan timer streaming saat komponen dilepas.
  useEffect(
    () => () => {
      if (streamTimerRef.current) {clearInterval(streamTimerRef.current);}
    },
    [],
  );

  // Auto-scroll saat pesan baru / indikator mengetik muncul.
  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: isStreaming ? 'auto' : 'smooth',
      });
    }
  }, [messages, isThinking, isStreaming, isOpen]);

  // Fokus ke input saat panel dibuka dan tutup dengan Escape.
  useEffect(() => {
    if (!isOpen) {return undefined;}
    const timer = setTimeout(() => {
      const el = inputWrapRef.current?.querySelector('textarea');
      el?.focus();
    }, 180);
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {setIsOpen(false);}
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const streamAssistantMessage = useCallback((fullText, extra = {}) => {
    const msgId = `ai-${Date.now()}`;
    setIsStreaming(true);

    setMessages((prev) => [
      ...prev,
      {
        id: msgId,
        role: 'assistant',
        content: '',
        timestamp: new Date(),
        isStreaming: true,
        feedback: null,
        ...extra,
      },
    ]);

    let index = 0;
    const chunkSize = Math.max(3, Math.ceil(fullText.length / 140));

    streamTimerRef.current = setInterval(() => {
      index += chunkSize;
      const done = index >= fullText.length;
      const nextSlice = done ? fullText : fullText.slice(0, index);

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId ? { ...m, content: nextSlice, isStreaming: !done } : m,
        ),
      );

      if (done) {
        clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
        setIsStreaming(false);
      }
    }, 16);
  }, []);

  const handleSendMessage = async (content) => {
    if (isThinking || isStreaming) {return;}

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsThinking(true);

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (AI_INTERNAL_KEY) {headers['X-Internal-Key'] = AI_INTERNAL_KEY;}

      const response = await fetch(`${AI_BASE_URL}/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: content,
          model: 'auto',
          sessionId: sessionIdRef.current,
        }),
      });
      const payload = await response.json().catch(() => null);
      setIsThinking(false);

      if (!response.ok || !payload || payload.status !== 'success' || !payload.data) {
        const message =
          payload?.message || `Gagal menghubungi layanan AI (HTTP ${response.status}).`;
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            isError: true,
            content: message,
            timestamp: new Date(),
          },
        ]);
        return;
      }

      streamAssistantMessage(payload.data.answer || t('Tidak ada jawaban.'), {
        sources: Array.isArray(payload.data.sources) ? payload.data.sources : [],
        notice: payload.data.notice || null,
      });
    } catch {
      setIsThinking(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          isError: true,
          content: t(
            'Tidak dapat terhubung ke layanan AI. Pastikan layanan AI sedang berjalan, lalu coba lagi.',
          ),
          timestamp: new Date(),
        },
      ]);
    }
  };

  const handleClearChat = () => {
    if (streamTimerRef.current) {
      clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    setIsThinking(false);
    setIsStreaming(false);
    setMessages([]);

    // Hapus riwayat sesi lama di server, lalu mulai sesi baru.
    const previousSession = sessionIdRef.current;
    const nextSession = createSessionId();
    sessionIdRef.current = nextSession;
    storeSessionId(nextSession);
    historyLoadedRef.current = true;

    try {
      const headers = {};
      if (AI_INTERNAL_KEY) {headers['X-Internal-Key'] = AI_INTERNAL_KEY;}
      fetch(`${AI_BASE_URL}/history/chat/${encodeURIComponent(previousSession)}`, {
        method: 'DELETE',
        headers,
      }).catch(() => {});
    } catch {
      // Abaikan kegagalan cleanup di server.
    }
  };

  const handleFeedback = (messageId, type) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, feedback: m.feedback === type ? null : type } : m,
      ),
    );
  };

  const busy = isThinking || isStreaming;

  return (
    <>
      <div
        role="dialog"
        aria-label="Gupala AI Assistant"
        aria-hidden={!isOpen}
        className={`gai-popup ${isOpen ? 'is-open' : ''}`}
      >
        <div className="gai-header">
          <div className="gai-blob gai-blob-a" />
          <div className="gai-blob gai-blob-b" />
          <div className="gai-header-row">
            <div className="gai-header-id">
              <div className="gai-orb">
                <Sparkles size={20} />
                <span className="gai-orb-dot" />
              </div>
              <div>
                <h2 className="gai-title">Gupala AI Assistant</h2>
                <div className="gai-status">
                  <span className="gai-live-dot" />
                  <span>{t('Online • Gupala AI')}</span>
                </div>
              </div>
            </div>

            <div className="gai-header-actions">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  title={t('Mulai percakapan baru')}
                  aria-label={t('Hapus percakapan')}
                  className="gai-icon-btn"
                >
                  <Trash2 size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={t('Tutup jendela chat')}
                className="gai-icon-btn"
              >
                <X size={20} />
              </button>
            </div>
          </div>
        </div>

        <div ref={scrollRef} className="gai-messages" aria-live="polite">
          {messages.length === 0 ? (
            <div className="gai-empty">
              <div className="gai-hero">
                <div className="gai-hero-glow" />
                <div className="gai-hero-icon">
                  <Sparkles size={28} />
                </div>
              </div>
              <h3 className="gai-empty-title">{t('Halo! Ada yang bisa dibantu?')}</h3>
              <p className="gai-empty-desc">
                {t(
                  'Asisten bisnis internal Gupala Business Hub untuk penjualan, pesanan, produk, dan keuangan toko.',
                )}
              </p>

              <div className="gai-prompts">
                {SUGGESTED_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleSendMessage(item.label)}
                      disabled={busy}
                      className="gai-prompt"
                    >
                      <span className="gai-prompt-left">
                        <span className={`gai-prompt-icon gai-accent-${item.accent}`}>
                          <Icon size={15} />
                        </span>
                        <span className="gai-prompt-label">{t(item.label)}</span>
                      </span>
                      <ArrowUpRight size={15} className="gai-prompt-arrow" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <ChatMessage key={msg.id} message={msg} onFeedback={handleFeedback} />
              ))}

              {isThinking && (
                <div className="gai-row gai-row-bot">
                  <div className="gai-avatar">
                    <Bot size={14} />
                  </div>
                  <div className="gai-bubble gai-bubble-thinking">
                    <div className="gai-dots">
                      <span className="gai-dot gai-dot-1" />
                      <span className="gai-dot gai-dot-2" />
                      <span className="gai-dot gai-dot-3" />
                    </div>
                    <span className="gai-thinking-text">{t('Sedang menyusun jawaban...')}</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div ref={inputWrapRef}>
          <ChatComposer onSend={handleSendMessage} disabled={busy} />
        </div>
      </div>

      <div className="gai-launcher-wrap">
        {!isOpen && (
          <div role="tooltip" className="gai-tooltip">
            <span className="gai-tooltip-dot" />
            {t('Gupala AI')}
          </div>
        )}
        <div className={`gai-glow ${isOpen ? 'is-open' : ''}`} />
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={isOpen ? t('Tutup Gupala AI') : t('Buka Gupala AI')}
          aria-expanded={isOpen}
          className="gai-launcher"
        >
          <span className="gai-gloss" />
          <span className={`gai-launcher-icon ${isOpen ? 'is-hidden-rot' : 'is-visible'}`}>
            <Sparkles size={24} strokeWidth={2.2} />
          </span>
          <span className={`gai-launcher-icon ${isOpen ? 'is-visible' : 'is-hidden-rot-inv'}`}>
            <X size={24} strokeWidth={2.2} />
          </span>
        </button>
      </div>
    </>
  );
}
