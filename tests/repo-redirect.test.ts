// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { Drop } from '../src/scripts/repo/drops';
import { resolveShortlink } from '../src/scripts/repo/redirect';

const base = { title: '', url: null, body: null, storage_path: null, size_bytes: null, slug: null, created_at: '2026-11-20T10:00:00+00:00' };
const link: Drop = { ...base, id: 'l', kind: 'link', title: 'TP sujet', url: 'https://example.org/tp', slug: 'tp' };
const file: Drop = { ...base, id: 'f', kind: 'file', title: 'rapport.pdf', storage_path: '00000000-0000-0000-0000-000000000000-rapport.pdf', size_bytes: 1200, slug: 'rapport' };

function setup() {
  const notFoundEl = document.createElement('div');
  const shortlinkEl = document.createElement('div');
  shortlinkEl.hidden = true;
  const navigate = vi.fn();
  const setTitle = vi.fn();
  return { notFoundEl, shortlinkEl, navigate, setTitle };
}

describe('resolveShortlink', () => {
  it('ignores non-shortlink paths and leaves 404 visible', async () => {
    const els = setup();
    const lookup = vi.fn();
    const outcome = await resolveShortlink({
      ...els,
      pathname: '/missing-page',
      configured: true,
      lookup,
      targetUrl: () => null,
    });
    expect(outcome).toBe('ignored');
    expect(lookup).not.toHaveBeenCalled();
    expect(els.notFoundEl.hidden).toBe(false);
    expect(els.shortlinkEl.hidden).toBe(true);
  });

  it('redirects link shortlinks directly to the target URL', async () => {
    const els = setup();
    const outcome = await resolveShortlink({
      ...els,
      pathname: '/r/TP/',
      configured: true,
      lookup: async (slug) => (slug === 'tp' ? link : null),
      targetUrl: (d) => d.url,
    });
    expect(outcome).toBe('redirected');
    expect(els.navigate).toHaveBeenCalledWith('https://example.org/tp');
    expect(els.shortlinkEl.hidden).toBe(false);
    expect(els.shortlinkEl.querySelector('a')?.getAttribute('href')).toBe('https://example.org/tp');
  });

  it('starts a direct download for file shortlinks and keeps a fallback download link visible', async () => {
    const els = setup();
    const downloadUrl = 'https://cdn.example/drops/rapport.pdf?download=rapport.pdf';
    const outcome = await resolveShortlink({
      ...els,
      pathname: '/r/rapport',
      configured: true,
      lookup: async () => file,
      targetUrl: () => downloadUrl,
    });
    expect(outcome).toBe('downloading');
    expect(els.navigate).toHaveBeenCalledWith(downloadUrl);
    expect(els.shortlinkEl.textContent).toMatch(/downloading/i);
    expect(els.shortlinkEl.textContent).toContain('rapport.pdf');
    expect(els.shortlinkEl.querySelector('a')?.getAttribute('href')).toBe(downloadUrl);
  });

  it('shows not-found message when slug does not exist', async () => {
    const els = setup();
    const outcome = await resolveShortlink({
      ...els,
      pathname: '/r/unknown-slug',
      configured: true,
      lookup: async () => null,
      targetUrl: () => null,
    });
    expect(outcome).toBe('not-found');
    expect(els.navigate).not.toHaveBeenCalled();
    expect(els.shortlinkEl.textContent).toContain('/r/unknown-slug');
  });

  it('handles lookup errors cleanly', async () => {
    const els = setup();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const outcome = await resolveShortlink({
      ...els,
      pathname: '/r/tp',
      configured: true,
      lookup: async () => {
        throw new Error('Failed to fetch');
      },
      targetUrl: () => null,
    });
    errSpy.mockRestore();
    expect(outcome).toBe('error');
    expect(els.navigate).not.toHaveBeenCalled();
    expect(els.shortlinkEl.querySelector('button')?.textContent).toMatch(/try again/i);
  });
});
