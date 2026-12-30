import { Link, useParams } from 'react-router-dom';
import { TOOLS } from '../data/tools';
import { usePageMeta } from '../hooks/usePageMeta';
import './ComingSoonPage.css';

export default function ComingSoonPage() {
  const { slug } = useParams<{ slug: string }>();
  const tool = TOOLS.find(t => t.slug === slug);

  usePageMeta({
    title: tool ? `${tool.name} (Coming Soon) | QTI Elite` : 'Tool Coming Soon | QTI Elite',
    description: tool?.description || 'This QTI & rendering tool is currently in development.',
    canonicalUrl: `https://qti-player-phi.vercel.app/tools/${slug || ''}`,
    robots: 'noindex, follow',
  });

  return (
    <div className="coming-soon-root">
      <div className="coming-soon-shell">
        <header className="coming-soon-header">
          <Link to="/" className="x-home" aria-label="Back to homepage" title="Back to homepage">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </Link>
          <h1>QTI Elite Tools</h1>
        </header>

        <article className="coming-soon-card">
          <div className="coming-soon-badges">
            <span className="coming-soon-pill is-status">Coming Soon</span>
            {tool && <span className="coming-soon-pill">{tool.category}</span>}
          </div>

          <h2>{tool ? tool.name : 'Tool Coming Soon'}</h2>
          <p className="coming-soon-desc">
            {tool
              ? tool.description
              : 'This tool is on our roadmap and will be available soon.'}
          </p>

          {tool?.highlights && tool.highlights.length > 0 && (
            <div className="coming-soon-list">
              <h3>Planned Capabilities</h3>
              <ul>
                {tool.highlights.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="coming-soon-actions">
            <Link to="/" className="coming-soon-btn is-primary">Back to all tools</Link>
            <Link to="/render" className="coming-soon-btn">Open QTI Renderer</Link>
            <Link to="/html" className="coming-soon-btn">Open HTML Viewer</Link>
          </div>
        </article>
      </div>
    </div>
  );
}
