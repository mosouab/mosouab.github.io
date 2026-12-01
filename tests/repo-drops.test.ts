import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { addFile, addLink, dropTargetUrl, setDropSlug, type Drop } from '../src/scripts/repo/drops';
import { AppError, toAppError } from '../src/scripts/repo/errors';

const sampleDrop: Drop = {
  id: 'd1',
  kind: 'link',
  title: 'TP',
  url: 'https://example.org/tp',
  body: null,
  storage_path: null,
  size_bytes: null,
  slug: 'tp',
  created_at: '2026-12-01T00:00:00Z',
};

function mockUpdateDb(results: Array<{ data: Drop[] | null; error: unknown }>) {
  const select = vi.fn(() => Promise.resolve(results.shift() ?? { data: [], error: null }));
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ update }));
  return { db: { from } as unknown as SupabaseClient, update, eq, select };
}

describe('shortlink data operations', () => {
  it('maps Postgres unique violation 23505 to slug-taken', () => {
    expect(toAppError({ code: '23505', message: 'duplicate key value' }).code).toBe('slug-taken');
  });

  it('rejects invalid slugs before touching Supabase in addLink and addFile', async () => {
    const upload = vi.fn();
    const from = vi.fn();
    const db = { from, storage: { from: () => ({ upload }) } } as unknown as SupabaseClient;

    await expect(addLink(db, { title: '', url: 'example.org', slug: 'bad slug!' })).rejects.toMatchObject({ code: 'bad-slug' });
    await expect(addFile(db, { title: '', file: new Blob(['hi']), fileName: 'a.txt', slug: '-bad' })).rejects.toMatchObject({ code: 'bad-slug' });
    expect(from).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('retries auto-generated slugs on collision and succeeds', async () => {
    const { db, update } = mockUpdateDb([
      { data: null, error: { code: '23505', message: 'duplicate' } },
      { data: [{ ...sampleDrop, slug: 'k7m2p' }], error: null },
    ]);
    const gen = vi.fn().mockReturnValueOnce('taken').mockReturnValueOnce('k7m2p');
    const updated = await setDropSlug(db, 'd1', '', gen);
    expect(updated.slug).toBe('k7m2p');
    expect(update).toHaveBeenNthCalledWith(1, { slug: 'taken' });
    expect(update).toHaveBeenNthCalledWith(2, { slug: 'k7m2p' });
  });

  it('throws not-allowed when RLS blocks slug update (0 rows returned)', async () => {
    const { db } = mockUpdateDb([{ data: [], error: null }]);
    await expect(setDropSlug(db, 'd1', 'tp')).rejects.toThrow(AppError);
    await expect(setDropSlug(db, 'd1', 'tp')).rejects.toMatchObject({ code: 'not-allowed' });
  });

  it('clears a slug when passed null', async () => {
    const { db, update } = mockUpdateDb([{ data: [{ ...sampleDrop, slug: null }], error: null }]);
    const updated = await setDropSlug(db, 'd1', null);
    expect(update).toHaveBeenCalledWith({ slug: null });
    expect(updated.slug).toBeNull();
  });

  it('computes safe redirect targets for links and files only', () => {
    const getPublicUrl = vi.fn(() => ({ data: { publicUrl: 'https://cdn.example/drops/f?download=a.pdf' } }));
    const db = { storage: { from: () => ({ getPublicUrl }) } } as unknown as SupabaseClient;

    expect(dropTargetUrl(db, sampleDrop)).toBe('https://example.org/tp');
    expect(dropTargetUrl(db, { ...sampleDrop, url: 'javascript:alert(1)' })).toBeNull();
    expect(
      dropTargetUrl(db, {
        ...sampleDrop,
        kind: 'file',
        url: null,
        storage_path: '00000000-0000-0000-0000-000000000000-a.pdf',
        size_bytes: 10,
      }),
    ).toBe('https://cdn.example/drops/f?download=a.pdf');
    expect(dropTargetUrl(db, { ...sampleDrop, kind: 'text', url: null, body: 'hi' })).toBeNull();
  });
});
