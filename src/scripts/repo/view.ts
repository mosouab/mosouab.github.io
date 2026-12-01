import { h } from './dom';
import type { Drop } from './drops';
import { MAX_SLUG_CHARS, shortlinkPath, shortlinkUrl } from './validate';

export interface DropsViewProps {
  drops: Drop[];
  admin: boolean;
  origin: string;
  fileUrl(drop: Drop): string;
  onDelete(drop: Drop): Promise<void>;
  onCopy(text: string): Promise<void>;
  onSetSlug(drop: Drop, slug: string | null): Promise<boolean>;
}

const KIND_LABEL: Record<Drop['kind'], string> = { link: '[link]', text: '[text]', file: '[file]' };

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

function copyButton(value: string, onCopy: (text: string) => Promise<void>, label = 'Copy', className = 'btn ghost small copy'): HTMLButtonElement {
  const button: HTMLButtonElement = h(
    'button',
    {
      class: className,
      type: 'button',
      onclick: async () => {
        await onCopy(value);
        button.textContent = 'Copied';
        setTimeout(() => (button.textContent = label), 1500);
      },
    },
    label,
  );
  return button;
}

/** Two clicks: the first arms the button, the second deletes. */
function deleteButton(drop: Drop, onDelete: (d: Drop) => Promise<void>): HTMLButtonElement {
  let armed = false;
  const button: HTMLButtonElement = h(
    'button',
    {
      class: 'btn ghost small delete',
      type: 'button',
      onclick: async () => {
        if (!armed) {
          armed = true;
          button.textContent = 'Confirm delete?';
          button.classList.add('armed');
          setTimeout(() => {
            armed = false;
            button.textContent = 'Delete';
            button.classList.remove('armed');
          }, 4000);
          return;
        }
        button.disabled = true;
        await onDelete(drop);
      },
    },
    'Delete',
  );
  return button;
}

function slugEditor(drop: Drop, onSetSlug: DropsViewProps['onSetSlug'], onClose: () => void): HTMLElement {
  const input = h('input', {
    type: 'text',
    value: drop.slug ?? '',
    placeholder: 'Slug (blank = auto)',
    'aria-label': 'Shortlink slug',
    maxlength: MAX_SLUG_CHARS,
    autocomplete: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
  });
  const save = h('button', { class: 'btn small', type: 'submit' }, drop.slug ? 'Save' : 'Create');
  const remove: HTMLButtonElement | null = drop.slug
    ? h(
        'button',
        {
          class: 'btn ghost small remove-short',
          type: 'button',
          onclick: async () => {
            save.disabled = true;
            if (remove) remove.disabled = true;
            const ok = await onSetSlug(drop, null);
            save.disabled = false;
            if (remove) remove.disabled = false;
            if (ok) onClose();
          },
        },
        'Remove',
      )
    : null;
  const form = h(
    'form',
    {
      class: 'slug-editor',
      onsubmit: async (e: Event) => {
        e.preventDefault();
        save.disabled = true;
        if (remove) remove.disabled = true;
        const ok = await onSetSlug(drop, input.value);
        save.disabled = false;
        if (remove) remove.disabled = false;
        if (ok) onClose();
        else input.select();
      },
    },
    h('div', { class: 'slug-field' }, h('span', { class: 'slug-prefix' }, '/r/'), input),
    save,
    remove,
    h('button', { class: 'btn ghost small', type: 'button', onclick: onClose }, 'Cancel'),
  );
  setTimeout(() => input.focus(), 0);
  return form;
}

function renderDrop(drop: Drop, p: DropsViewProps): HTMLElement {
  const actions: (HTMLElement | null)[] = [];
  let content: HTMLElement | null = null;
  let shortRow: HTMLElement | null = null;
  const editorSlot = h('div', { class: 'slug-editor-slot' });
  let title = drop.title;
  const supportsShortlink = drop.kind === 'link' || drop.kind === 'file';

  if (drop.kind === 'link' && drop.url) {
    title ||= drop.url;
    content = h('a', { class: 'drop-url', href: drop.url, target: '_blank', rel: 'noopener noreferrer' }, drop.url);
    actions.push(h('a', { class: 'btn small', href: drop.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open'), copyButton(drop.url, p.onCopy));
  } else if (drop.kind === 'text' && drop.body !== null) {
    content = h('pre', { class: 'drop-text' }, drop.body);
    actions.push(copyButton(drop.body, p.onCopy));
  } else if (drop.kind === 'file') {
    title ||= 'file';
    content = h('span', { class: 'drop-meta' }, drop.size_bytes !== null ? formatSize(drop.size_bytes) : '');
    actions.push(h('a', { class: 'btn small', href: p.fileUrl(drop) }, 'Download'));
  }

  if (supportsShortlink && drop.slug) {
    const path = shortlinkPath(drop.slug);
    const full = shortlinkUrl(drop.slug, p.origin);
    shortRow = h(
      'div',
      { class: 'drop-short' },
      h('span', { class: 'drop-short-label' }, 'short'),
      h(
        'a',
        {
          class: 'drop-short-link',
          href: path,
          title: full,
          ...(drop.kind === 'link' ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
        },
        full.replace(/^https?:\/\//, ''),
      ),
    );
    actions.push(copyButton(full, p.onCopy, 'Copy shortlink', 'btn ghost small copy-short'));
  }

  if (p.admin && supportsShortlink) {
    actions.push(
      h(
        'button',
        {
          class: 'btn ghost small shortlink-btn',
          type: 'button',
          onclick: () => {
            if (editorSlot.childElementCount > 0) editorSlot.replaceChildren();
            else editorSlot.replaceChildren(slugEditor(drop, p.onSetSlug, () => editorSlot.replaceChildren()));
          },
        },
        drop.slug ? 'Edit shortlink' : 'Shortlink',
      ),
    );
  }

  if (p.admin) actions.push(deleteButton(drop, p.onDelete));

  return h(
    'li',
    { class: `drop drop-${drop.kind}`, 'data-id': drop.id },
    h('div', { class: 'drop-head' }, h('span', { class: 'drop-kind' }, KIND_LABEL[drop.kind]), title ? h('span', { class: 'drop-title' }, title) : null, h('span', { class: 'drop-date' }, formatDate(drop.created_at))),
    content,
    shortRow,
    h('div', { class: 'drop-actions' }, actions),
    editorSlot,
  );
}

export function renderDrops(root: HTMLElement, p: DropsViewProps): void {
  root.replaceChildren(p.drops.length ? h('ul', { class: 'drops' }, p.drops.map((d) => renderDrop(d, p))) : h('p', { class: 'drops-empty' }, 'Nothing here yet.'));
}
