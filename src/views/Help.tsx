import { marked } from 'marked';
import { useEffect, useRef, useState } from 'react';
import manualEn from '../help/manual.md?raw';
import manualDe from '../help/manual.de.md?raw';
import { t, useLang } from '../i18n/i18n';
import { Icon } from '../ui/Icon';

// The manual is our own bundled Markdown (exported from the user-manual doc), so rendering its HTML is safe.
const render = (md: string) => marked.parse(md, { async: false, gfm: true }) as string;
const manualHtml = { en: render(manualEn), de: render(manualDe) };

const slug = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

interface Section { id: string; title: string }

export function Help() {
  const lang = useLang();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<number | null>(null);

  // Group each "##" heading with the content below it into a <section>, give headings ids.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    body.innerHTML = manualHtml[lang];
    body.querySelector('h1')?.remove(); // the page has its own title
    const found: Section[] = [];
    let current: HTMLElement | null = null;
    for (const node of [...body.childNodes]) {
      if (node instanceof HTMLHeadingElement && node.tagName === 'H2') {
        current = document.createElement('section');
        current.className = 'manual-section';
        current.id = `help-${slug(node.textContent ?? '')}`;
        found.push({ id: current.id, title: node.textContent ?? '' });
        body.insertBefore(current, node);
      }
      if (current && node !== current) current.append(node);
    }
    body.querySelectorAll('h3').forEach((h) => { h.id = `help-${slug(h.textContent ?? '')}`; });
    setSections(found);
  }, [lang]);

  // Search: show only the sections that contain every word typed.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    body.querySelectorAll<HTMLElement>('.manual-section').forEach((sec) => {
      const text = sec.textContent?.toLowerCase() ?? '';
      const hit = terms.every((t) => text.includes(t));
      sec.hidden = !hit;
      if (hit) shown++;
    });
    setMatches(terms.length ? shown : null);
  }, [query, sections]);

  const go = (id: string) => {
    setQuery('');
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <main className="page help-page">
      <div className="row" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>{t('User manual')}</h1>
        <span className="spacer" />
        <label className="search" style={{ flex: '0 1 340px' }}>
          <Icon name="search" />
          <span className="sr-only">{t('Search the manual')}</span>
          <input className="input" type="search" placeholder={t('Search the manual…')} value={query}
            onChange={(e) => setQuery(e.target.value)} data-testid="help-search" />
        </label>
      </div>
      <div className="help-layout">
        <nav className="help-toc" aria-label={t('Contents')}>
          <b>{t('Contents')}</b>
          {sections.map((s) => (
            <button key={s.id} className="help-toc-item" onClick={() => go(s.id)}>{s.title}</button>
          ))}
        </nav>
        <div>
          {matches === 0 && <div className="empty">{t('Nothing in the manual matches “{q}”.', { q: query })}</div>}
          <article ref={bodyRef} className="manual" data-testid="manual" />
        </div>
      </div>
    </main>
  );
}
