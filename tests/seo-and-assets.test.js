import assert from 'node:assert/strict';
import { stat, readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('الخط مستضاف معنا: لا طلب إلى Google Fonts من الصفحة', async () => {
  const html = await read('index.html');
  assert.ok(!html.includes('fonts.googleapis.com'), 'index.html still requests Google Fonts');
  assert.ok(!html.includes('fonts.gstatic.com'), 'index.html still preconnects to gstatic');
  assert.match(html, /styles\/main\.css/u);
});

test('أنماط الخط تشير إلى ملفات محلية موجودة فعلًا', async () => {
  const css = await read('styles/fonts.css');
  const files = [...css.matchAll(/url\('([^']+\.woff2)'\)/gu)].map(match => match[1]);
  assert.equal(files.length, 3, 'expected the three Cairo subsets');
  for (const file of files) {
    assert.match(file, /^\/fonts\/[a-z-]+\.woff2$/u, `unexpected font path ${file}`);
    const info = await stat(new URL(`public${file}`, root));
    assert.ok(info.size > 4000, `${file} looks empty`);
  }
  const mainCss = await read('styles/main.css');
  assert.match(mainCss, /@import url\('\.\/fonts\.css'\);/u, 'main.css must import fonts.css');
});

test('أيقونات PWA تبقى خفيفة', async () => {
  for (const [file, budget] of [['public/assets/icons/icon-512.png', 200_000], ['public/assets/icons/icon-192.png', 60_000]]) {
    const info = await stat(new URL(file, root));
    assert.ok(info.size <= budget, `${file} is ${info.size} bytes, over the ${budget} budget`);
  }
});

test('الصفحة تعلن سياسة الفهرسة، وصفحات الحساب تُستثنى وقت التشغيل', async () => {
  const html = await read('index.html');
  assert.match(html, /<meta name="robots" content="index, follow">/u);
  const app = await read('src/app.js');
  assert.match(app, /function applyRobotsMeta\(path\)/u);
  assert.match(app, /dashboard\|login\|auth\|admin/u, 'private routes must be listed');
  assert.match(app, /noindex, follow/u);
});

test('لوحة الحساب تقارن المسار بعد توحيد الشرطة الأخيرة', async () => {
  const app = await read('src/app.js');
  assert.ok(app.includes("normalizeRoutePath(currentRoutePath())!=='/dashboard'"), 'dashboard guard must normalize');
  assert.ok(app.includes("normalizeRoutePath(currentRoutePath())==='/login/admin'"), 'admin login guard must normalize');
});

test('لوحة الحساب بلا جلسة تعطي رابط دخول بدل انتظار بلا نهاية', async () => {
  const page = await read('src/pages/dashboard-pages.js');
  assert.match(page, /يجب تسجيل الدخول للوصول إلى اللوحة\./u);
  assert.match(page, /routes\.toUrlPath\('\/login'\)/u);
});

test('السمة hidden لا يغلبها أي display من الأنماط', async () => {
  const css = await read('styles/main.css');
  assert.match(css, /\[hidden\]\{display:none!important\}/u, 'a hidden button was rendering on the account page');
});

test('عنوان لوحة الحساب لا يبقى نص تحميل بعد التحميل', async () => {
  const page = await read('src/pages/dashboard-pages.js');
  assert.match(page, /sectionHeading\('حسابك','لوحة الحساب'/u);
  assert.ok(!page.includes("sectionHeading('لوحة الحساب','جاري تحميل الحساب"), 'the h1 still says it is loading');
});

test('بطاقات الأرقام في الوضع الفاتح معتمة فلا تنفذ صورة الهيرو من تحتها', async () => {
  const css = await read('styles/main.css');
  assert.match(css, /:root\[data-theme="light"\] \.stats>div\{background:var\(--glass-bg\),#fff\}/u);
  assert.ok(!css.includes(':root[data-theme="light"] .stats>div{background:var(--glass-bg),#fffc}'),
    'the translucent light-theme stats card is back');
  // صفحة شبه بيضاء + بطاقة بيضاء: لازم حد وظل واضحين يفرّقوا البطاقة عن الخلفية.
  assert.match(css, /:root\[data-theme="light"\] \.card,\n:root\[data-theme="light"\] \.stats>div\{border-color:#c9d2e0/u);
});

test('المانيفست واحد، مخدوم من جذر الموقع، وأيقوناته موجودة', async () => {
  const html = await read('index.html');
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/u,
    'a relative manifest link gets hashed into /assets/ and its icon paths break');
  await assert.rejects(stat(new URL('manifest.webmanifest', root)),
    'a stale duplicate manifest at the project root would win the link resolution');
  const manifest = JSON.parse(await read('public/manifest.webmanifest'));
  assert.equal(manifest.scope, './');
  for (const icon of manifest.icons) {
    const info = await stat(new URL(`public/${icon.src}`, root));
    assert.ok(info.size > 1000, `${icon.src} missing or empty`);
  }
});

test('إعداد Vercel يطابق بناء GitHub Pages: نفس الأمر ونفس مجلد الإخراج', async () => {
  const config = JSON.parse(await read('vercel.json'));
  assert.equal(config.outputDirectory, 'dist');
  assert.match(config.buildCommand, /pnpm build/u);
  assert.match(config.buildCommand, /create-static-routes\.mjs/u);
  assert.match(config.installCommand, /--frozen-lockfile/u);
  assert.deepEqual(config.rewrites, [{ source: '/(.*)', destination: '/index.html' }],
    'the app is a single page; unknown paths must reach the router, as 404.html does on Pages');
});
