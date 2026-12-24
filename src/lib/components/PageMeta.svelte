<script>
  import { page } from '$app/stores';
  import { pageMeta, SHARE_IMAGE } from '$lib/product/page-meta.js';
  $: meta = pageMeta($page.route?.id, $page.url.pathname);
</script>

<svelte:head>
  <meta name="description" content={meta.description} />
  {#if meta.index}<link rel="canonical" href={meta.url} />{:else}<meta name="robots" content="noindex" />{/if}
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="NioSports Pro" />
  <meta property="og:locale" content="es_EC" />
  <meta property="og:title" content={meta.title} />
  <meta property="og:description" content={meta.description} />
  <meta property="og:url" content={meta.url} />
  <meta property="og:image" content={SHARE_IMAGE} />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="NioSports Pro: el partido, explicado con datos" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={meta.title} />
  <meta name="twitter:description" content={meta.description} />
  <meta name="twitter:image" content={SHARE_IMAGE} />
</svelte:head>
