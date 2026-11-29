/**
 * build.js - tiny static site builder. No dependencies.
 * Reads content/*.json + templates/, writes finished HTML into dist/.
 * Run locally:  node build.js      Vercel runs it on every deploy.
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const json = (p) => JSON.parse(read(p));

/* ---------- tiny template engine ----------
   {{path}} escaped | {{{path}}} raw | {{> partial}}
   {{#each list}}..{{/each}} ({{.}} = item, {{@index}}) | {{#if path}}..{{/if}} */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const get = (ctx, p) => (p === '.' ? ctx['.'] : p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ctx));
const truthy = (v) => (Array.isArray(v) ? v.length > 0 : !!v);
const partials = {};
fs.readdirSync(path.join(ROOT, 'templates/partials')).forEach((f) => (partials[f.replace('.html', '')] = read('templates/partials/' + f)));

function sub(str, ctx) {
  return str
    .replace(/{{>\s*([\w-]+)\s*}}/g, (_, n) => render(partials[n] || '', ctx))
    .replace(/{{{([\w.@]+)}}}|{{([\w.@]+)}}/g, (_, raw, e) => (raw ? String(get(ctx, raw) ?? '') : esc(get(ctx, e))));
}
function render(tpl, ctx) {
  let out = '', pos = 0;
  const open = /{{#(each|if) ([\w.@]+)}}/g;
  for (;;) {
    open.lastIndex = pos;
    const m = open.exec(tpl);
    if (!m) { out += sub(tpl.slice(pos), ctx); break; }
    out += sub(tpl.slice(pos, m.index), ctx);
    let depth = 1, t;
    const tok = /{{#(?:each|if) [\w.@]+}}|{{\/(?:each|if)}}/g;
    tok.lastIndex = open.lastIndex;
    while ((t = tok.exec(tpl))) { depth += t[0].startsWith('{{#') ? 1 : -1; if (!depth) break; }
    const inner = tpl.slice(open.lastIndex, t.index);
    pos = tok.lastIndex;
    const val = get(ctx, m[2]);
    if (m[1] === 'if') { if (truthy(val)) out += render(inner, ctx); }
    else (Array.isArray(val) ? val : []).forEach((item, i) => {
      const c = Object.assign(Object.create(ctx), typeof item === 'object' ? item : {});
      c['.'] = item; c['@index'] = i;
      out += render(inner, c);
    });
  }
  return out;
}

/* ---------- minimal markdown (headings, lists, code, quotes, bold, italics, links, paragraphs) ---------- */
function md(src = '') {
  const blocks = [];
  src = String(src).replace(/\r/g, '').replace(/```[\w-]*\n([\s\S]*?)```/g, (m, code) => {
    blocks.push(`<pre><code>${esc(code.replace(/\n$/, ''))}</code></pre>`);
    return `\n\n@@BLOCK${blocks.length - 1}@@\n\n`;
  });

  const inline = (s) => {
    const images = [];

    // Extract images before escaping the remaining Markdown
    s = String(s).replace(
      /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
      (_, alt, src, title) => {
        images.push(
          `<img src="${esc(src)}" alt="${esc(alt)}"${title ? ` title="${esc(title)}"` : ''} loading="lazy">`
        );

        return `@@IMAGE${images.length - 1}@@`;
      }
    );

    return esc(s)
      .replace(/@@IMAGE(\d+)@@/g, (_, i) => images[Number(i)])
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g,
        '<a href="$2">$1</a>'
      );
  };

  return src.replace(/^(#{1,3} .*)$/gm, '\n$1\n').split(/\n{2,}/).map((b) => {
    b = b.trim();
    if (!b) return '';
    const blk = b.match(/^@@BLOCK(\d+)@@$/);
    if (blk) return blocks[+blk[1]];
    // Tables
    const rows = b.split('\n').map((row) => row.trim());
    if (
      rows.length >= 2 &&
      rows[0].includes('|') &&
      /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(rows[1])
    ) {
      const cells = (row) =>
        row.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

      const headers = cells(rows[0]);
      const body = rows.slice(2);

      return `
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>${headers.map((cell) => `<th>${inline(cell)}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${body.map((row) => `
            <tr>${cells(row).map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
    }
    const h = b.match(/^(#{1,3})\s+(.*)$/);
    if (h) { const lv = Math.max(2, h[1].length); return `<h${lv}>${inline(h[2])}</h${lv}>`; }
    if (/^[-*]\s/.test(b)) return '<ul>' + b.split('\n').map((l) => `<li>${inline(l.replace(/^[-*]\s+/, ''))}</li>`).join('') + '</ul>';
    if (/^\d+\.\s/.test(b)) return '<ol>' + b.split('\n').map((l) => `<li>${inline(l.replace(/^\d+\.\s+/, ''))}</li>`).join('') + '</ol>';
    if (/^>\s/.test(b)) return `<blockquote>${inline(b.replace(/^>\s?/gm, ''))}</blockquote>`;
    return `<p>${inline(b).replace(/\n/g, '<br>')}</p>`;
  }).join('\n');
}

/* ---------- content ---------- */
const settings = json('content/settings.json');
const sortBy = (a, b) => (a.order ?? 99) - (b.order ?? 99);
const projects = json('content/projects.json').projects.sort(sortBy);
const systems = json('content/systems.json').systems.sort(sortBy);
const services = json('content/services.json').services.sort(sortBy);
const experience = json('content/experience.json').experience.sort(sortBy);
const testimonials = json('content/testimonials.json').testimonials;
const stats = json('content/stats.json').stats;
const toolsList = json('content/tools.json').tools;
const iconOf = Object.fromEntries(toolsList.filter((t) => t.icon).map((t) => [t.name, t.icon]));
const posts = fs.readdirSync(path.join(ROOT, 'content/posts')).filter((f) => f.endsWith('.json'))
  .map((f) => ({ ...json('content/posts/' + f), slug: f.replace('.json', '') }))
  .filter((p) => !p.draft)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)))
  .map((p) => ({ ...p, bodyHtml: md(p.body), dateLabel: new Date(p.date).toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' }) }));

// Every project gets a case study page. Websites, systems, then earlier work.
const TONES = ['forest', 'vermilion', 'ink', 'paper'];
const all = [...projects, ...systems.map((s) => ({ ...s, group: 'system' }))];
const sequence = [...all.filter((p) => p.group === 'website'), ...all.filter((p) => p.group === 'system'), ...all.filter((p) => p.group === 'earlier')];
const enriched = sequence.map((p, i) => {
  const toolItems = (p.tools || []).map((name) => ({ name, icon: iconOf[name] || '' }));
  const results = p.results || [];
  const built = p.built || [];
  const match = p.client ? testimonials.find((t) => t.company === p.client) : null;
  return {
    ...p, n: String(i + 1).padStart(2, '0'), tone: TONES[i % TONES.length], caseUrl: `/work/${p.slug}`,
    toolItems, hasTools: toolItems.length > 0, results, resultsTop: results.slice(0, 2), hasResults: results.length > 0,
    built, hasBuilt: built.length > 0, quoteList: match ? [match] : [],
  };
}).map((p, i, arr) => ({ ...p, prev: arr[(i - 1 + arr.length) % arr.length], next: arr[(i + 1) % arr.length] }));
const groupOf = (g) => enriched.filter((p) => p.group === g);

const base = {
  site: settings,
  year: new Date().getFullYear(),
  month: new Date().toLocaleString('en-GB', { month: 'long' }),
  featured: enriched.filter((p) => p.featured),
  websites: groupOf('website'),
  systems: groupOf('system'),
  earlier: groupOf('earlier'),
  allWork: enriched,
  stats,
  toolItems: toolsList.filter((t) => t.featured),
  services, experience, testimonials, posts,
  latestPosts: posts.slice(0, 3),
  noPosts: posts.length === 0,
};

/* ---------- output ---------- */
const sitemap = [];
function write(rel, html, { lastmod, sitemapEntry = true } = {}) {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  if (sitemapEntry) sitemap.push({ loc: rel === 'index.html' ? '/' : '/' + rel.replace(/\.html$/, ''), lastmod });
}
function page(tplName, outName, meta, extra = {}) {
  const url = settings.siteUrl + (outName === 'index.html' ? '/' : '/' + outName.replace(/\.html$/, ''));
  const ctx = { ...base, ...extra, page: { title: meta.title, description: meta.description, url, type: meta.type || 'website', image: settings.siteUrl + (meta.image || settings.ogImage) } };
  ctx.jsonLd = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'ProfessionalService', name: settings.name, url: settings.siteUrl,
    description: settings.description, email: settings.email, areaServed: 'Worldwide',
    sameAs: Object.values(settings.social || {}),
  });
  const crumbs = meta.crumbs ? { '@type': 'BreadcrumbList', itemListElement: meta.crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c[0], item: settings.siteUrl + c[1] })) } : null;
  const extra2 = [crumbs, meta.ld].filter(Boolean);
  ctx.jsonLdExtra = extra2.length ? JSON.stringify({ '@context': 'https://schema.org', '@graph': extra2 }) : '';
  write(outName, render(read(`templates/pages/${tplName}.html`), ctx), { lastmod: meta.lastmod, sitemapEntry: meta.sitemap !== false });
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true });
fs.cpSync(path.join(ROOT, 'admin'), path.join(DIST, 'admin'), { recursive: true });

const T = (t) => `${t} | ${settings.name}`;
page('index', 'index.html', { title: `${settings.name} | ${settings.role}`, description: settings.description });
page('work', 'work.html', { title: T('Work'), description: 'Websites, business systems and ongoing management delivered for clients in Nigeria, Australia and beyond.' });
page('services', 'services.html', { title: T('Services'), description: 'Build, run and grow: websites, business systems, email and SEO, ongoing management and copywriting.' });
page('about', 'about.html', { title: T('About'), description: `About ${settings.name}: web developer and digital operations partner based in Lagos, Nigeria.` });
page('contact', 'contact.html', { title: T('Contact'), description: 'Start a project or ask about ongoing website management. Replies within 24 hours.' });
page('blog', 'blog.html', { title: T('Blog'), description: 'Articles on websites, integrations, email deliverability and growing a business online.' });
page('404', '404.html', { title: T('Page not found'), description: 'Page not found.', sitemap: false });

enriched.forEach((p) => {
  const desc = p.summary.length < 110 ? `${p.summary} Case study by ${settings.name}.` : p.summary;
  page('project', `work/${p.slug}.html`, {
    title: T(p.title), description: desc, image: p.image,
    crumbs: [['Home', '/'], ['Work', '/work'], [p.title, `/work/${p.slug}`]],
  }, { ...p, project: p, storyHtml: md(p.story) });
});
posts.forEach((p) => {
  page('post', `blog/${p.slug}.html`, {
    title: T(p.title), description: p.summary, type: 'article', lastmod: p.date,
    crumbs: [['Home', '/'], ['Blog', '/blog'], [p.title, `/blog/${p.slug}`]],
    ld: { '@type': 'Article', headline: p.title, description: p.summary, datePublished: p.date, author: { '@type': 'Person', name: settings.name, url: settings.siteUrl }, mainEntityOfPage: `${settings.siteUrl}/blog/${p.slug}` },
  }, { post: p });
});

fs.writeFileSync(path.join(DIST, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  sitemap.map((s) => `  <url><loc>${settings.siteUrl}${s.loc}</loc>${s.lastmod ? `<lastmod>${s.lastmod}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n');
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: ${settings.siteUrl}/sitemap.xml\n`);

console.log(`Built ${sitemap.length} pages into dist/`);
