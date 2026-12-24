import { browser } from '$app/environment';
import { loadMessages, setLocale } from '$lib/i18n';
import { DEFAULT_LOCALE } from '$lib/i18n/locale.js';

// The server already has every text and a context per request (hooks.server.js).
export async function load({ data }) {
  const i18n = data?.i18n ?? { locale: DEFAULT_LOCALE, tag: DEFAULT_LOCALE };
  if (browser) {
    await loadMessages(i18n.locale);
    setLocale({ locale: i18n.locale, tag: i18n.tag });
  }
  return { i18n };
}
