<script>
  // What a Pro plan would add here. Shown only when the server already left the
  // data out: there is nothing hidden behind it.
  import { tr, link } from '$lib/i18n';
  import { ArrowUpRight, LockKeyhole } from 'lucide-svelte';
  export let title;
  export let text;
</script>

<div class="lock">
  <LockKeyhole size={18} aria-hidden="true" />
  <p><b>{title}</b> {text}</p>
  <a href={link('/pricing')}>{tr('Ver Pro')} <ArrowUpRight size={14} aria-hidden="true" /></a>
</div>

<style>
  .lock { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 0 0 16px; padding: 12px 16px; border: 1px dashed var(--nio-gold-border); border-radius: 14px; background: var(--nio-gold-soft); font-size: 14px; line-height: 1.5; }
  .lock > :global(svg) { color: var(--nio-accent); flex: none; }
  p { margin: 0; flex: 1 1 220px; color: var(--nio-muted); }
  b { color: var(--nio-ink); }
  a { display: inline-flex; align-items: center; gap: 5px; min-height: var(--tap, 44px); color: var(--nio-accent); font-weight: 700; text-decoration: none; }
</style>
