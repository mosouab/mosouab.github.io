import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const GET: APIRoute = async ({ site }) => {
  const base = (site?.toString() ?? 'https://mosouab.me').replace(/\/$/, '');
  const posts = (await getCollection('blog')).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());

  const items = posts
    .map((p) => {
      const link = `${base}/blog/${p.id}/`;
      return [
        '    <item>',
        `      <title>${escapeXml(p.data.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${p.data.date.toUTCString()}</pubDate>`,
        `      <description>${escapeXml(p.data.description)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Mohamed Souab — Notes</title>',
    `    <link>${escapeXml(`${base}/blog/`)}</link>`,
    '    <description>Technical notes by Mohamed Souab on autonomous drones (PX4), ROS 2 robotics, edge AI, and industrial automation.</description>',
    '    <language>en</language>',
    `    <atom:link href="${escapeXml(`${base}/rss.xml`)}" rel="self" type="application/rss+xml" />`,
    items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
