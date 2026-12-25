// Interface state that is not a route: theme and notices.
import { get, writable } from 'svelte/store';
import { browser } from '$app/environment';

// ── Tema oscuro/claro ─────────────────────────────────────────────
// La presentación inicial es oscura; una elección guardada tiene prioridad.
function getInitialTheme() {
  if (!browser) return 'dark';
  const saved = localStorage.getItem('ns_theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return 'dark';
}

const _theme = writable(getInitialTheme());

export const theme = {
  subscribe: _theme.subscribe,
  set(value) {
    _theme.set(value);
    if (browser) {
      document.documentElement.setAttribute('data-theme', value);
      localStorage.setItem('ns_theme', value);
    }
  },
  toggle() { theme.set(get(_theme) === 'dark' ? 'light' : 'dark'); }
};

// ── Toast notifications ───────────────────────────────────────────

const _toasts = writable([]);
let _toastId = 0;

export const toasts = {
  subscribe: _toasts.subscribe,

  show({ message, type = 'info', duration = 3500 }) {
    const id = ++_toastId;
    _toasts.update(ts => [...ts, { id, message, type, duration }]);
    if (duration > 0) {
      setTimeout(() => this.dismiss(id), duration);
    }
    return id;
  },

  dismiss(id) {
    _toasts.update(ts => ts.filter(t => t.id !== id));
  },

  // Atajos tipados
  success(message, duration)  { return this.show({ message, type: 'success', duration }); },
  error(message, duration)    { return this.show({ message, type: 'error',   duration: duration ?? 5000 }); },
};
