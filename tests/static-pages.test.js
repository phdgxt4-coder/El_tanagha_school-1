import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createStaticRoutes } from '../scripts/create-static-routes.mjs';

test('مولّد صفحات GitHub Pages ينشئ مدخل HTML لكل مسار معلن بما فيها المواد', async () => {
  const output = await mkdtemp(join(tmpdir(), 'tanagha-static-routes-'));
  try {
    await writeFile(join(output, 'index.html'), '<main>school-app-entry</main>');
    const routes = await createStaticRoutes(output);
    assert.ok(routes.includes('/subjects/math'));
    assert.ok(routes.includes('/login/parent'));
    assert.ok(routes.includes('/admin/teacher-requests'));
    for (const route of routes.filter(path => path !== '/')) {
      const page = await readFile(join(output, route.slice(1), 'index.html'), 'utf8');
      assert.equal(page, '<main>school-app-entry</main>', `missing entry page for ${route}`);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test('نسخة المسار العميق تستخدم روابط مطلقة ببادئة النشر لا روابط نسبية', async () => {
  const output = await mkdtemp(join(tmpdir(), 'tanagha-static-links-'));
  try {
    await writeFile(join(output, 'index.html'),
      '<a href="./subjects">المواد</a><a href="./">الرئيسية</a><img src="./assets/icons/icon-192.png" alt=""><script type="module" src="/El_tanagha_school-1/assets/main.js"></script>');
    await createStaticRoutes(output);
    const page = await readFile(join(output, 'subjects', 'index.html'), 'utf8');
    assert.match(page, /href="\/El_tanagha_school-1\/subjects"/u);
    assert.match(page, /href="\/El_tanagha_school-1\/"/u);
    assert.match(page, /src="\/El_tanagha_school-1\/assets\/icons\/icon-192\.png"/u);
    assert.ok(!page.includes('href="./'), 'relative links survive in deep route copies');
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test('robots.txt وsitemap.xml يُولّدان ويستثنيان صفحات الحساب', async () => {
  const output = await mkdtemp(join(tmpdir(), 'tanagha-seo-'));
  try {
    await writeFile(join(output, 'index.html'), '<main>entry</main>');
    const routes = await createStaticRoutes(output);
    const robots = await readFile(join(output, 'robots.txt'), 'utf8');
    for (const prefix of ['/dashboard', '/login', '/auth', '/admin']) {
      assert.ok(robots.includes(`Disallow: ${prefix}`), `robots.txt misses ${prefix}`);
    }
    assert.match(robots, /Sitemap: https:\/\/phdgxt4-coder\.github\.io\/sitemap\.xml/u);
    const sitemap = await readFile(join(output, 'sitemap.xml'), 'utf8');
    assert.ok(sitemap.includes('/subjects/math'), 'public subject pages belong in the sitemap');
    assert.ok(sitemap.includes('/contact'));
    for (const route of routes.filter(path => /^\/(?:dashboard|login|auth|admin)/u.test(path))) {
      assert.ok(!sitemap.includes(`${route}<`), `sitemap must exclude ${route}`);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
