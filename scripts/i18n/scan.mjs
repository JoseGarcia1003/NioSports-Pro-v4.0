// Finds texts of the interface: which ones go through tr()/trn()/msg() and which
// were left written directly in Spanish. Used by tests/unit/i18n.test.js and by hand:
//   node scripts/i18n/scan.mjs            → summary of problems
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'svelte/compiler';
import { parseAst } from 'vite';

const CALLS = { tr: 1, msg: 1, trn: 3 };
const TEXT_ATTRS = new Set(['title', 'aria-label', 'aria-description', 'aria-roledescription', 'aria-valuetext', 'placeholder', 'alt', 'label', 'text', 'message', 'heading', 'description', 'note', 'caption', 'detail']);
// Brand names, statistics and symbols that are the same in every language.
const SAME = /^(NioSports|Pro|Elite|Premium|Bankroll|NBA|MLB|ATP|WTA|ITF|NFL|Props?|Google|balldontlie|openfootball|Wikipedia|CC BY-SA 4\.0|The Odds API|Tennis|OpenTimestamps|SHA-256|USD|OK|O\/U|vs|v|x|L\d+|PTS|REB|AST|3PM|MIN|DEF|Brier|Log loss|Email|min|h|pts?|FAQ|Total|Ticket|Bitcoin|JSON|ots|Elo|DD-MM|Stripe|Firebase|Supabase|Vercel|ROI|Yield|Beta|N|n|p|vs\.)$/i;
const SPANISH = /[áéíóúñ¿¡]|(?:^|[\s(«"'])(el|la|los|las|un|una|de|del|al|en|con|sin|por|para|que|no|se|su|sus|tu|tus|es|son|hoy|más|menos|y|o|ya|hasta|desde|partidos?|jugador(es)?|equipos?|datos|línea|cuenta|señales)(?=$|[\s,.;:)»"'!?])/i;

export function files(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) files(p, out);
    else if (/\.(svelte|js)$/.test(e.name)) out.push(p);
  }
  return out;
}
const literal = n => (n?.type === 'Literal' && typeof n.value === 'string' ? n.value : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : null);
const words = s => s.replace(/&\w+;/g, ' ').split(/[^\p{L}\p{N}/.-]+/u).filter(w => /\p{L}{2,}/u.test(w) && !SAME.test(w.replace(/[.\-/]+$/, '')));

export function scanSource(source, name) {
  const keys = new Set(), loose = [], frozen = [], dynamic = [];
  const svelte = name.endsWith('.svelte');
  const line = pos => source.slice(0, pos).split('\n').length;
  function walk(node, ctx) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => walk(n, ctx)); return; }
    if (node.type === 'Style') return;
    if (node.type === 'ImportDeclaration' || node.type === 'ExportAllDeclaration') return;
    if (node.type === 'CallExpression') {
      const fn = node.callee.type === 'Identifier' ? node.callee.name : null;
      if (fn && Object.hasOwn(CALLS, fn)) {
        const args = CALLS[fn] === 3 ? node.arguments.slice(1, 3) : node.arguments.slice(0, 1);
        if (fn !== 'msg' && ctx.top) frozen.push({ line: line(node.start) });
        const collect = a => {
          if (a?.type === 'ConditionalExpression') { walk(a.test, ctx); collect(a.consequent); collect(a.alternate); return; }
          const s = literal(a);
          if (s != null) keys.add(s); else { if (a?.type === 'TemplateLiteral') dynamic.push({ line: line(a.start) }); walk(a, ctx); }
        };
        args.forEach(collect);
        node.arguments.filter(a => !args.includes(a)).forEach(a => walk(a, ctx));
        return;
      }
      if (node.callee.type === 'MemberExpression' && node.callee.object.name === 'console') return;
    }
    if (/^(Arrow)?Function/.test(node.type) || node.type === 'MethodDefinition') ctx = { ...ctx, top: false };
    if (node.type === 'Text' && !ctx.attr) {
      const w = words(node.data ?? '');
      if (w.length) loose.push({ line: line(node.start), text: node.data.trim().replace(/\s+/g, ' ') });
      return;
    }
    if (node.type === 'Attribute') {
      const parts = Array.isArray(node.value) ? node.value : [];
      for (const v of parts) {
        if (v.type === 'Text') { if (TEXT_ATTRS.has(node.name) && words(v.data).length) loose.push({ line: line(v.start), text: `${node.name}="${v.data}"` }); }
        else walk(v, { ...ctx, attr: TEXT_ATTRS.has(node.name) });
      }
      return;
    }
    const s = literal(node);
    if (s != null) { if (SPANISH.test(s) && words(s).length) loose.push({ line: line(node.start), text: s }); return; }
    if (node.type === 'TemplateLiteral') {
      const text = node.quasis.map(q => q.value.cooked).join('{}');
      if (SPANISH.test(text) && words(text).length) loose.push({ line: line(node.start), text });
      node.expressions.forEach(e => walk(e, ctx));
      return;
    }
    for (const [k, v] of Object.entries(node)) if (!['parent', 'loc', 'start', 'end', 'leadingComments', 'trailingComments', 'comments'].includes(k)) walk(v, ctx);
  }
  if (svelte) {
    const ast = parse(source);
    walk(ast.html, { top: false });
    if (ast.instance) walk(ast.instance.content, { top: false });
    if (ast.module) walk(ast.module.content, { top: true });
  } else walk(parseAst(source), { top: true });
  return { keys: [...keys], loose, frozen, dynamic };
}

export function scanAll(root = process.cwd()) {
  const out = {};
  for (const f of files(join(root, 'src'))) {
    const name = relative(root, f).replaceAll('\\', '/');
    if (name.startsWith('src/lib/i18n/') || name.startsWith('src/tests/')) continue;
    out[name] = scanSource(readFileSync(f, 'utf8'), name);
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const only = process.argv[2];
  for (const [f, r] of Object.entries(scanAll())) {
    if (only && !f.includes(only)) continue;
    for (const kind of ['loose', 'frozen', 'dynamic']) for (const x of r[kind]) console.log(`${f}:${x.line} [${kind}] ${x.text ?? ''}`);
  }
}
