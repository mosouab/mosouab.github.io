import { makeClient } from './client';
import { h } from './dom';
import { type Drop, dropTargetUrl, getDropBySlug } from './drops';
import { extractShortSlug, fileNameFromPath, isShortlinkPath, shortlinkPath } from './validate';

export type RedirectOutcome = 'ignored' | 'unconfigured' | 'not-found' | 'error' | 'redirected' | 'downloading';

export interface RedirectOptions {
  pathname: string;
  notFoundEl: HTMLElement;
  shortlinkEl: HTMLElement;
  configured: boolean;
  lookup(slug: string): Promise<Drop | null>;
  targetUrl(drop: Drop): string | null;
  navigate(url: string): void;
  setTitle?(title: string): void;
}

export async function resolveShortlink(opts: RedirectOptions): Promise<RedirectOutcome> {
  const { pathname, notFoundEl, shortlinkEl, configured, lookup, targetUrl, navigate } = opts;
  const setTitle = opts.setTitle ?? ((t: string) => (document.title = t));

  if (!isShortlinkPath(pathname)) return 'ignored';

  const slug = extractShortSlug(pathname);
  if (!slug) {
    shortlinkEl.hidden = true;
    notFoundEl.hidden = false;
    setTitle('404 — Mohamed Souab');
    return 'not-found';
  }

  notFoundEl.hidden = true;
  shortlinkEl.hidden = false;
  const path = shortlinkPath(slug);

  if (!configured) {
    setTitle('Shortlinks unavailable — Mohamed Souab');
    shortlinkEl.replaceChildren(
      h('h1', {}, '404'),
      h('p', {}, 'Shortlinks are not configured yet.'),
      h('div', { class: 'lost-actions' }, h('a', { class: 'btn ghost', href: '/' }, 'return_to_launch()')),
    );
    return 'unconfigured';
  }

  setTitle('Redirecting… — Mohamed Souab');
  shortlinkEl.replaceChildren(h('h1', {}, 'Redirecting…'), h('p', {}, `Looking up ${path}…`));

  let drop: Drop | null;
  try {
    drop = await lookup(slug);
  } catch (e) {
    console.error(e);
    setTitle('Connection error — Mohamed Souab');
    shortlinkEl.replaceChildren(
      h('h1', {}, 'Error'),
      h('p', {}, `Could not resolve ${path}. Check your connection and try again.`),
      h(
        'div',
        { class: 'lost-actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => void resolveShortlink(opts) }, 'Try again'),
        h('a', { class: 'btn ghost', href: '/repo' }, 'open_repo()'),
      ),
    );
    return 'error';
  }

  const target = drop ? targetUrl(drop) : null;
  if (!drop || !target) {
    setTitle('404 — Mohamed Souab');
    shortlinkEl.replaceChildren(
      h('h1', {}, '404'),
      h('p', {}, `Shortlink ${path} was not found.`),
      h(
        'div',
        { class: 'lost-actions' },
        h('a', { class: 'btn ghost', href: '/repo' }, 'open_repo()'),
        h('a', { class: 'btn ghost', href: '/' }, 'return_to_launch()'),
      ),
    );
    return 'not-found';
  }

  if (drop.kind === 'file') {
    const label = drop.title || (drop.storage_path ? fileNameFromPath(drop.storage_path) : 'file');
    setTitle(`${label} — Mohamed Souab`);
    shortlinkEl.replaceChildren(
      h('h1', {}, 'Downloading…'),
      h('p', {}, label),
      h(
        'div',
        { class: 'lost-actions' },
        h('a', { class: 'btn', href: target }, 'Download file'),
        h('a', { class: 'btn ghost', href: '/repo' }, 'open_repo()'),
      ),
    );
    navigate(target);
    return 'downloading';
  }

  shortlinkEl.replaceChildren(
    h('h1', {}, 'Redirecting…'),
    h('p', {}, drop.title || target),
    h(
      'div',
      { class: 'lost-actions' },
      h('a', { class: 'btn', href: target, rel: 'noopener noreferrer' }, 'Open link'),
      h('a', { class: 'btn ghost', href: '/repo' }, 'open_repo()'),
    ),
  );
  navigate(target);
  return 'redirected';
}

if (typeof document !== 'undefined') {
  const notFoundEl = document.getElementById('not-found');
  const shortlinkEl = document.getElementById('shortlink-view');
  if (notFoundEl && shortlinkEl && isShortlinkPath(window.location.pathname)) {
    const db = makeClient();
    void resolveShortlink({
      pathname: window.location.pathname,
      notFoundEl,
      shortlinkEl,
      configured: db !== null,
      lookup: (slug) => getDropBySlug(db!, slug),
      targetUrl: (drop) => dropTargetUrl(db!, drop),
      navigate: (url) => window.location.replace(url),
    });
  }
}
