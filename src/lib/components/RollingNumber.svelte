<script>
  /** A figure that rolls to its new value when it changes; still on first paint. */
  export let value;
  let shown = value, changed = false;
  $: if (value !== shown) { shown = value; changed = true; }
</script>

{#key shown}<span class:roll={changed}>{shown}</span>{/key}

<style>
  span { display: inline-block; }
  .roll { animation: roll .5s var(--ease-out) both; }
  @keyframes roll { from { transform: translateY(.45em); opacity: 0; color: var(--nio-gold); } }
  @media (prefers-reduced-motion: reduce) { .roll { animation: none; } }
</style>
