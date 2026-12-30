import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';
import './LandingPage.css';

const tools = [
  {
    name: 'QTI Renderer',
    path: '/render',
    icon: <><rect x="2" y="4" width="20" height="16" rx="3" /><path d="m10 9 5 3-5 3z" /></>,
  },
  {
    name: 'QTI Builder',
    path: '/generate',
    icon: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><path d="M14 17.5h7M17.5 14v7" /></>,
  },
  {
    name: 'HTML Viewer',
    path: '/html',
    icon: <path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />,
  },
];

export default function LandingPage() {
  usePageMeta({
    title: 'QTI Elite | QTI Renderer, QTI Builder and HTML Viewer',
    description: 'Preview QTI XML, build assessment items or view HTML and CSS.',
    keywords: 'QTI renderer, QTI builder, HTML viewer',
  });

  return (
    <main className="tool-home">
      <nav aria-label="Tools">
        {tools.map(({ name, path, icon }) => (
          <Link key={path} to={path}>
            <svg aria-hidden="true" viewBox="0 0 24 24">{icon}</svg>
            {name}
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
          </Link>
        ))}
      </nav>
    </main>
  );
}
