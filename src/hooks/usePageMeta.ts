import { useEffect } from 'react';

interface PageMetaConfig {
  title: string;
  description: string;
  canonicalUrl?: string;
  ogImage?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogType?: string;
  keywords?: string;
  robots?: string;
  twitterCard?: string;
  twitterSite?: string;
  twitterCreator?: string;
}

/**
 * Hook to update page meta tags for SEO
 * Updates document title and meta tags dynamically
 */
export const usePageMeta = ({
  title,
  description,
  canonicalUrl,
  ogImage = 'https://qti-player-phi.vercel.app/logo.png',
  ogTitle,
  ogDescription,
  ogType = 'website',
  keywords,
  robots = 'index, follow, max-image-preview:large, max-snippet:-1',
  twitterCard = 'summary_large_image',
  twitterSite,
  twitterCreator
}: PageMetaConfig) => {
  useEffect(() => {
    // Update document title
    document.title = title;

    // Update or create meta description
    let descMeta = document.querySelector('meta[name="description"]');
    if (!descMeta) {
      descMeta = document.createElement('meta');
      descMeta.setAttribute('name', 'description');
      document.head.appendChild(descMeta);
    }
    descMeta.setAttribute('content', description);

    const resolvedCanonical =
      canonicalUrl ||
      `https://qti-player-phi.vercel.app${typeof window !== 'undefined' ? window.location.pathname : '/'}`;

    // Update canonical URL
    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', resolvedCanonical);

    // Update robots meta tag
    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', robots);

    // Update keywords if provided
    if (keywords) {
      let keywordsMeta = document.querySelector('meta[name="keywords"]');
      if (!keywordsMeta) {
        keywordsMeta = document.createElement('meta');
        keywordsMeta.setAttribute('name', 'keywords');
        document.head.appendChild(keywordsMeta);
      }
      keywordsMeta.setAttribute('content', keywords);
    }

    // Update Open Graph tags
    const updateOGTag = (property: string, content: string) => {
      let tag = document.querySelector(`meta[property="${property}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute('property', property);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };

    updateOGTag('og:title', ogTitle || title);
    updateOGTag('og:description', ogDescription || description);
    updateOGTag('og:image', ogImage);
    updateOGTag('og:url', resolvedCanonical);
    updateOGTag('og:type', ogType);

    // Update Twitter Card tags
    const updateTwitterTag = (name: string, content: string) => {
      let tag = document.querySelector(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute('name', name);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };

    updateTwitterTag('twitter:card', twitterCard);
    updateTwitterTag('twitter:title', ogTitle || title);
    updateTwitterTag('twitter:description', ogDescription || description);
    updateTwitterTag('twitter:image', ogImage);

    if (twitterSite) {
      updateTwitterTag('twitter:site', twitterSite);
    }

    if (twitterCreator) {
      updateTwitterTag('twitter:creator', twitterCreator);
    }
  }, [
    title,
    description,
    canonicalUrl,
    ogImage,
    ogTitle,
    ogDescription,
    ogType,
    keywords,
    robots,
    twitterCard,
    twitterSite,
    twitterCreator
  ]);
};
