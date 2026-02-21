You are a senior full-stack engineer and SEO specialist.

Project:
- React + Vite app
- Deployed on Vercel
- Current site: https://qti-player-phi.vercel.app/
- It is currently a SPA with mostly client-side rendering.
- Goal: Improve SEO, crawlability, ranking, and keyword relevance.

Your task is to refactor and enhance the project with proper SEO best practices while keeping the existing functionality intact.

-----------------------------------
PART 1 — Improve Homepage SEO
-----------------------------------

1. Update index.html:
   - Add a strong <title>:
     "QTI Converter & Player | Convert CSV to QTI & JSON Online"

   - Add a meta description:
     "Upload CSV, Excel or Google Sheets and instantly convert quiz questions into QTI or structured JSON format. Built for educators and LMS platforms."

   - Add Open Graph tags (og:title, og:description, og:url, og:type).
   - Add Twitter card tags.
   - Add canonical URL.

2. Add structured data (JSON-LD schema):
   Use SoftwareApplication schema with:
   - name
   - description
   - url
   - applicationCategory: EducationApplication
   - operatingSystem: Web

-----------------------------------
PART 2 — Add Crawlable Static Content
-----------------------------------

Add SEO-friendly content to the homepage ABOVE the interactive UI:

Include:
- One <h1>:
  "Convert Question Banks to QTI & JSON Instantly"

- 2–3 descriptive paragraphs explaining:
  - What QTI is
  - Who this tool is for (schools, coaching institutes, edtech companies)
  - Supported formats (CSV, Excel, Google Sheets)

- Add <h2> sections:
  - How It Works
  - Features
  - Why Use This Tool

Make sure this content renders in HTML (not injected after mount).

-----------------------------------
PART 3 — Add New SEO Pages
-----------------------------------

Create new routes:

/features
/how-it-works
/faq
/about

Each page should:
- Have a unique title and meta description
- Have structured headings (h1, h2, h3)
- Contain at least 600 words of meaningful content
- Be SEO optimized for keywords:
  - QTI converter
  - Convert CSV to QTI
  - Online QTI generator
  - QTI quiz tool

Use React Helmet (or equivalent) for dynamic meta tags per route.

-----------------------------------
PART 4 — Sitemap & Robots
-----------------------------------

1. Generate sitemap.xml dynamically or statically including:
   - /
   - /features
   - /how-it-works
   - /faq
   - /about

2. Create robots.txt:
   Allow all crawling
   Reference sitemap URL

-----------------------------------
PART 5 — Performance Improvements
-----------------------------------

- Lazy load heavy components
- Optimize images
- Remove unused JS
- Ensure Lighthouse SEO score > 90

-----------------------------------
PART 6 — Maintain Clean Architecture
-----------------------------------

- Do not break existing QTI functionality
- Keep UI clean and modern
- Ensure accessibility (ARIA labels, alt tags)

-----------------------------------
FINAL GOAL
-----------------------------------

Make the site:
- Crawlable
- SEO optimized
- Content rich
- Professional
- Ready to rank for QTI-related keywords
- Structured like a real SaaS landing page + app

Deliver:
- Updated file structure
- Code changes
- New components
- SEO implementation
- Sitemap & robots