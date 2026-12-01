import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const GET: APIRoute = async ({ site }) => {
  const base = (site?.toString() ?? 'https://mosouab.me').replace(/\/$/, '');
  const [projects, posts] = await Promise.all([getCollection('projects'), getCollection('blog')]);

  const entries: Array<{ loc: string; lastmod?: string }> = [
    { loc: `${base}/` },
    { loc: `${base}/blog/` },
    ...projects
      .sort((a, b) => a.data.order - b.data.order)
      .map((p) => ({ loc: `${base}/projects/${p.id}/` })),
    ...posts
      .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())
      .map((p) => ({ loc: `${base}/blog/${p.id}/`, lastmod: p.data.date.toISOString().slice(0, 10) })),
  ];

  const body = entries
    .map((e) => `  <url>\n    <loc>${escapeXml(e.loc)}</loc>${e.lastmod ? `\n    <lastmod>${e.lastmod}</lastmod>` : ''}\n  </url>`)
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
