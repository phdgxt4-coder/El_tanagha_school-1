import assert from 'node:assert/strict';
import test from 'node:test';
import { createRouteHelpers, resolveAppLink, resolveAppRoute } from '../src/utils/routes.js';

test('المسارات المحلية على جذر النطاق لا تتغير', () => {
  const routes = createRouteHelpers('/', 'https://school.example');
  assert.equal(routes.toUrlPath('/'), '/');
  assert.equal(routes.toUrlPath('/subjects/ar'), '/subjects/ar');
  assert.equal(routes.fromUrlPath('/subjects/ar'), '/subjects/ar');
});

test('المسارات تحت بادئة GitHub Pages تُترجم ذهابًا وإيابًا', () => {
  const routes = createRouteHelpers('/El_tanagha_school-1/', 'https://phdgxt4-coder.github.io');
  assert.equal(routes.toUrlPath('/'), '/El_tanagha_school-1/');
  assert.equal(routes.toUrlPath('/login/student'), '/El_tanagha_school-1/login/student');
  assert.equal(routes.fromUrlPath('/El_tanagha_school-1/login/student'), '/login/student');
  assert.equal(routes.fromUrlPath('/El_tanagha_school-1'), '/');
});

test('تُحل روابط المسارات الداخلية الأصلية قبل إضافة بادئة GitHub Pages', () => {
  const routes = createRouteHelpers('/El_tanagha_school-1/', 'https://phdgxt4-coder.github.io');
  const knownRoutes = [/^\/$/, /^\/login(?:\/(student|parent|teacher|admin))?\/?$/];
  assert.equal(resolveAppRoute('/login/student', routes, knownRoutes), '/login/student');
  assert.equal(resolveAppRoute('/El_tanagha_school-1/login/student', routes, knownRoutes), '/login/student');
  assert.equal(resolveAppRoute('/another-repository/login', routes, knownRoutes), null);
});

test('تُحل روابط HTML النسبية من جذر التطبيق عند إعادة تحميل مسار عميق', () => {
  const routes = createRouteHelpers('/El_tanagha_school-1/', 'https://phdgxt4-coder.github.io');
  const knownRoutes = [/^\/$/, /^\/subjects\/?$/, /^\/login(?:\/(student|parent|teacher|admin))?\/?$/];
  const currentUrl = 'https://phdgxt4-coder.github.io/El_tanagha_school-1/login/student';
  assert.deepEqual(resolveAppLink('./subjects', currentUrl, routes, knownRoutes), {
    route: '/subjects', search: '', hash: ''
  });
  assert.deepEqual(resolveAppLink('./', currentUrl, routes, knownRoutes), {
    route: '/', search: '', hash: ''
  });
});

test('لا تُفسَّر مسارات مستودعات أخرى كأنها من التطبيق', () => {
  const routes = createRouteHelpers('/El_tanagha_school-1/', 'https://phdgxt4-coder.github.io');
  assert.equal(routes.fromUrlPath('/another-repository/login'), null);
});

test('توحيد المسار يجعل صفحة GitHub ذات الشرطة تساوي مسار الراوتر', async () => {
  const { normalizeRoutePath } = await import('../src/utils/routes.js');
  assert.equal(normalizeRoutePath('/dashboard/'), '/dashboard');
  assert.equal(normalizeRoutePath('/dashboard'), '/dashboard');
  assert.equal(normalizeRoutePath('/login/admin/'), '/login/admin');
  assert.equal(normalizeRoutePath('/'), '/');
  assert.equal(normalizeRoutePath(''), '/');
  assert.equal(normalizeRoutePath(undefined), '/');
});
