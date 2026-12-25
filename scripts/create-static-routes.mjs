import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { subjects } from '../src/data/catalog.js';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));

/* صفحات حسابية لا تُفهرس ولا تُدرج في خريطة الموقع. */
const PRIVATE_PREFIXES = ['/dashboard', '/login', '/auth', '/admin'];

export function isPublicRoute(route) {
  return !PRIVATE_PREFIXES.some(prefix => route === prefix || route.startsWith(`${prefix}/`));
}

/* روابط index.html نسبية (./subjects) لأن الموقع يعمل على جذر أو تحت مسار مشروع.
   نسخة المسار العميق تُخدم من مجلد مثل /subjects/، فالرابط النسبي فيها يشير إلى
   /subjects/subjects قبل تشغيل JavaScript. نجعلها مطلقة ببادئة الموقع. */
export function rewriteRelativeLinks(html, basePath = '/') {
  return html.replace(/(\b(?:href|src)=")\.\/([^"]*)"/gu, (_match, attribute, rest) => `${attribute}${basePath}${rest}"`);
}

/* بادئة النشر تُقرأ من مسار أول أصل مبني مطلق (/El_tanagha_school-1/assets/...).
   المسارات النسبية مثل ./assets لا تصلح دليلًا، لأنها هي نفسها ما نريد إصلاحه. */
export function detectBasePath(html) {
  const match = html.match(/(?:src|href)="(\/[^"]*?)assets\//u);
  if (!match) return '/';
  const prefix = match[1];
  return prefix.endsWith('/') ? prefix : `${prefix}/`;
}

export function buildRobots(baseUrl) {
  const base = new URL(baseUrl);
  const lines = ['User-agent: *', 'Allow: /'];
  for (const prefix of PRIVATE_PREFIXES) lines.push(`Disallow: ${base.pathname}${prefix.replace(/^\//u, '')}`);
  lines.push('', `Sitemap: ${new URL('sitemap.xml', base).href}`, '');
  return lines.join('\n');
}

export function buildSitemap(routes, baseUrl) {
  const base = new URL(baseUrl);
  const urls = routes
    .filter(isPublicRoute)
    .map(route => `  <url><loc>${new URL(route.replace(/^\//u, ''), base).href}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export async function createStaticRoutes(outputDirectory = 'dist', options = {}) {
  const outputRoot = resolve(repositoryRoot, outputDirectory);
  const entryPage = join(outputRoot, 'index.html');
  const manifest = JSON.parse(await readFile(join(repositoryRoot, 'public/manus-routes.json'), 'utf8'));
  const routes = manifest.routes.flatMap(({ path }) => path.includes(':id')
    ? subjects.map(({ id }) => path.replace(':id', id))
    : [path]);

  const entryHtml = await readFile(entryPage, 'utf8');
  const basePath = options.basePath ?? detectBasePath(entryHtml);
  /* على Vercel نأخذ أصل الموقع من متغيرات البناء نفسها، وعلى GitHub Pages يبقى الأصل الافتراضي. */
  const vercelOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : null;
  const siteOrigin = options.siteOrigin ?? process.env.SITE_ORIGIN ?? vercelOrigin ?? 'https://phdgxt4-coder.github.io';
  const baseUrl = options.baseUrl ?? new URL(basePath, siteOrigin).href;
  const deepLinkHtml = rewriteRelativeLinks(entryHtml, basePath);

  for (const route of routes) {
    if (!route.startsWith('/') || route.includes('..')) throw new Error(`مسار نشر غير صالح: ${route}`);
    if (route === '/') continue;
    const target = join(outputRoot, route.slice(1), 'index.html');
    await mkdir(join(outputRoot, route.slice(1)), { recursive: true });
    await writeFile(target, deepLinkHtml);
  }

  await writeFile(join(outputRoot, 'robots.txt'), buildRobots(baseUrl));
  await writeFile(join(outputRoot, 'sitemap.xml'), buildSitemap(routes, baseUrl));
  return routes;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outputDirectory = process.argv[2] || 'dist';
  const routes = await createStaticRoutes(outputDirectory);
  console.log(`Created static entry pages for ${routes.length} declared routes, plus robots.txt and sitemap.xml.`);
}
