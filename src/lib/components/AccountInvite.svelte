<script>
  import { page } from '$app/stores';
  import { tr } from '$lib/i18n';
  // What the account adds to an open page, instead of an empty space.
  export let text = '';
  $: next = encodeURIComponent($page?.url?.pathname ?? '/today');
</script>

<aside class="invite">
  <p>{text}</p>
  <a href={`/login?next=${next}`}>{tr('Entrar o crear cuenta')}</a>
</aside>

<style>
  .invite { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px 28px; margin: 26px 0 0; padding: 24px 28px; border: 1px solid var(--nio-gold-border); border-radius: 20px; background: var(--nio-gold-soft); }
  p { flex: 1 1 300px; margin: 0; font-size: 16px; line-height: 1.5; color: var(--nio-ink); }
  a { display: inline-flex; align-items: center; min-height: 48px; padding: 0 20px; border-radius: 12px; background: #f5c04a; color: #111317; font-weight: 700; font-size: 15px; text-decoration: none; }
  a:hover { background: #ffd77a; }
  a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  @media (max-width: 640px) { .invite { padding: 20px 18px; } a { flex: 1; justify-content: center; } }
</style>
