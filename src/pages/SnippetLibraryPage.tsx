import { Link, useSearchParams } from 'react-router-dom';
import SnippetDetail from '../components/SnippetDetail';
import { filterSnippets, SNIPPET_CATEGORIES } from '../data/qtiSnippets';
import { usePageMeta } from '../hooks/usePageMeta';
import './SnippetLibraryPage.css';

export default function SnippetLibraryPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const categoryParam = params.get('category') ?? 'All';
  const category = SNIPPET_CATEGORIES.some(value => value === categoryParam) ? categoryParam : 'All';
  const previewOnly = params.get('preview') === 'true';
  const results = filterSnippets(query, category, previewOnly);
  const selected = results.find(item => item.id === params.get('snippet')) ?? results[0];

  usePageMeta({
    title: 'QTI 3.0 Snippet Library | XML Templates — QTI Elite',
    description: 'Browse QTI 3.0 XML templates for choice, matching, text, graphics, scoring, feedback, and accessible layouts. Copy, download, or open supported items in the Renderer.',
    canonicalUrl: 'https://qti-player-phi.vercel.app/tools/snippet-library',
    keywords: 'QTI 3.0 snippets, QTI XML templates, QTI interactions, response processing, QTI examples',
  });

  function updateParam(key: string, value: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: key !== 'snippet' });
  }

  function clearFilters() {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      for (const key of ['q', 'category', 'preview']) next.delete(key);
      return next;
    }, { replace: true });
  }

  return (
    <main className="snippet-library">
      <div className="snippet-shell">
        <header className="snippet-page-header">
          <Link to="/" className="x-home" aria-label="Back to homepage" title="Back to homepage">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </Link>
          <h1>QTI 3.0 Snippet Library</h1>
        </header>

        <section className="snippet-filters" aria-label="Filter snippets">
          <div className="snippet-search">
            <label htmlFor="snippet-search">Search templates</label>
            <input id="snippet-search" type="search" value={query} placeholder="Try match, partial credit, or qti-hottext…"
              onChange={event => updateParam('q', event.target.value)} />
          </div>
          <div>
            <label htmlFor="snippet-category">Category</label>
            <select id="snippet-category" value={category} onChange={event => updateParam('category', event.target.value === 'All' ? '' : event.target.value)}>
              <option value="All">All categories</option>
              {SNIPPET_CATEGORIES.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
          <label className="snippet-preview-filter">
            <input type="checkbox" checked={previewOnly} onChange={event => updateParam('preview', event.target.checked ? 'true' : '')} />
            Preview in this Renderer
          </label>
        </section>

        <div className="snippet-workspace">
          <section className="snippet-catalogue" aria-labelledby="snippet-results-heading">
            <div className="snippet-results-bar">
              <h2 id="snippet-results-heading" role="status">{results.length} {results.length === 1 ? 'template' : 'templates'}</h2>
              {(query || category !== 'All' || previewOnly) && <button type="button" onClick={clearFilters}>Clear filters</button>}
            </div>
            {results.length > 0 ? (
              <ul className="snippet-list" aria-label="Templates">
                {results.map(item => (
                  <li key={item.id}>
                    <button type="button" aria-current={selected?.id === item.id ? 'true' : undefined}
                      onClick={() => updateParam('snippet', item.id)} aria-controls="snippet-content">
                      <strong>{item.title}</strong>
                      <span>{item.description}</span>
                      <small>{item.preview ? 'Preview available' : 'Setup / player required'}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="snippet-empty">
                <p>No templates match these filters.</p>
                <button type="button" onClick={clearFilters}>Show all templates</button>
              </div>
            )}
          </section>
          <div id="snippet-content" className="snippet-content">
            {selected ? <SnippetDetail key={selected.id} snippet={selected} /> : <div className="snippet-no-selection">Try another interaction name or clear the filters to find a starting point.</div>}
          </div>
        </div>

        <footer className="snippet-footer">
          <p>Templates are starting points. Check schema conformance and delivery support in your target platform.</p>
          <a href="https://www.imsglobal.org/spec/qti/v3p0/impl" target="_blank" rel="noreferrer">1EdTech QTI implementation guide ↗</a>
        </footer>
      </div>
    </main>
  );
}
