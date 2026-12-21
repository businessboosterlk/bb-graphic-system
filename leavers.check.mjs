/* Standing check for Thulaib's "Yes, remove her" (Dec 2026): a designer who has left BB has no way in and no place
   in the lists. Cast from revision-and-review.check.mjs. Opens the real index.html at phone 390 and desk 1440 with
   every Supabase call answered by planted rows, so nothing reaches the database.
   The fake server ACCEPTS any PIN and any pass, so a refusal can only come from the page itself.
   The planted rows hold the leaver's OLD work (a finished post and an open one), so a list built from data would show it.
   Proven both ways: pass the old build as the second argument and there the leaver must still get in and be listed.
   node leavers.check.mjs [base-url] [old-url] */
import { chromium } from '/Users/thulaibhassen/bb-systems/batch/node_modules/playwright/index.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8861/index.html';
const OLD_URL = process.argv[3] || '';
const LEFT = { key: 'SUHANA', label: 'Suhana', id: 3 };
const TEAM = ['Farhath', 'Amjath'];
const rows = []; let bad = 0, total = 0;
const pass = (name, ok, note = '') => { total++; if (!ok) bad++; rows.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? '  (' + note + ')' : ''}`); };

const proj = (id, over) => Object.assign({ id, title: 'Post ' + id, client_id: 41, client_name: 'SASTHO', assigned_designer: 'Farhath', assigned_designer_id: 17,
  current_stage: 'brief', priority: 'medium', deadline: '2026-12-30', brief_notes: null, drive_link: null, dimensions: null, type: 'post', target_month: 12, target_year: 2026,
  is_archived: false, created_by: 'FARHATH', created_at: '2026-12-15T04:00:00Z', updated_at: '2026-12-15T04:00:00Z', plan_task_id: null }, over);
const PROJECTS = [proj(1), proj(2, { assigned_designer: 'Amjath', assigned_designer_id: 18 }),
  proj(3, { assigned_designer: LEFT.label, assigned_designer_id: LEFT.id, current_stage: 'approved', created_by: LEFT.key }),
  proj(4, { assigned_designer: LEFT.label, assigned_designer_id: LEFT.id, created_by: LEFT.key })];
/* This week has work for the current team only, which is the live shape. */
const WEEK = [{ id: 801, day_of_week: 1, assigned_to: 'Farhath' }, { id: 802, day_of_week: 2, assigned_to: 'Amjath' }]
  .map(t => Object.assign({ client_name: 'SASTHO', task_type: 'post', design_count: 2, status: 'planned', deadline: null, done_at: null, notes: null, created_at: '2026-12-14T04:00:00Z' }, t));

async function open(b, opts, url, saved) {
  const ctx = await b.newContext({ ...opts, colorScheme: 'dark', serviceWorkers: 'block' });
  await ctx.addInitScript((name) => {
    if (name) { sessionStorage.setItem('bbgfx_user', JSON.stringify({ name })); sessionStorage.setItem('bbgfx_pass', 'test-pass'); }
    try { localStorage.setItem('bbgfx_guide_seen', '1'); } catch (e) {}
  }, saved || null);
  const writes = [], pinCalls = [], errs = [];
  await ctx.route(/supabase\.co\//, async (route) => {
    const req = route.request(), u = new URL(req.url());
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (u.pathname === '/rest/v1/rpc/app_pin_login') { const n = JSON.parse(req.postData()).p_name; pinCalls.push(n); return json({ ok: true, name: n, token: 'test-pass' }); }
    if (u.pathname === '/rest/v1/rpc/app_session_check') return json(saved);
    /* The sign-in log is the one write a real sign-in makes; anything else is counted. */
    if (req.method() !== 'GET' && req.method() !== 'HEAD' && u.pathname !== '/rest/v1/team_login_logs') writes.push(req.method() + ' ' + u.pathname);
    if (u.pathname === '/rest/v1/clients') return json([{ id: 41, name: 'SASTHO' }]);
    if (u.pathname === '/rest/v1/graphic_projects') return json(u.search.includes('image_url=not.is.null') || /[?&]id=eq\./.test(u.search) ? [] : PROJECTS);
    if (u.pathname === '/rest/v1/graphic_weekly_plan') {
      const ws = (u.search.match(/week_start=eq\.([0-9-]+)/) || [])[1] || null;
      return json(u.search.includes('order=created_at.asc') ? WEEK.map(t => ({ ...t, week_start: ws })) : []);
    }
    return json(u.pathname.startsWith('/functions/') ? {} : []);
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(String(e.message || e)));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(saved ? 1800 : 600);
  return { ctx, p, writes, pinCalls, errs };
}
const inside = (p) => p.evaluate(() => document.getElementById('appShell').classList.contains('active'));
async function signIn(p, name) {
  await p.fill('#loginName', name); await p.fill('#loginPin', '0000'); await p.click('#loginBtn'); await p.waitForTimeout(1500);
  return { inn: await inside(p), msg: await p.evaluate(() => document.getElementById('loginError').textContent.trim()) };
}
/* Everything a planner can pick or read: the options of every designer list, plus the words on the three screens. */
async function lists(p) {
  await p.evaluate(() => navigateTo('weeklyplan')); await p.waitForTimeout(1200);
  const plan = await p.evaluate(() => document.getElementById('section-weeklyplan').textContent);
  const rowNames = await p.evaluate(() => [...document.querySelectorAll('#wpBoard tbody tr:not(.wp-total-row)')].map(tr => tr.querySelector('th,td').textContent.trim().split('\n')[0].trim()));
  await p.evaluate(() => wpOpenAdd(1)); await p.waitForTimeout(400);
  const add = await p.evaluate(() => [...document.getElementById('wpAssigned').options].slice(1).map(o => o.textContent));
  await p.evaluate(() => wpOpenBulk()); await p.waitForTimeout(400);
  const opts = await p.evaluate(() => { const o = {}; document.querySelectorAll('select[data-designers]').forEach(s => { o[s.id || s.className] = [...s.options].slice(1).map(x => x.textContent); }); return o; });
  return { plan, rowNames, add, opts };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hit = (s) => new RegExp(LEFT.label, 'i').test(typeof s === 'string' ? s : JSON.stringify(s));

const b = await chromium.launch();
const SIZES = [['phone 390', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['desk 1440', { viewport: { width: 1440, height: 900 } }]];
for (const [L, o] of SIZES) {
  { const { ctx, p, pinCalls, writes } = await open(b, o, BASE);
    const r = await signIn(p, LEFT.key);
    pass(`${L}: the leaver cannot sign in, even with a PIN the server would accept`, !r.inn && /not found/.test(r.msg) && pinCalls.length === 0, r.msg);
    pass(`${L}: the refused sign-in wrote nothing`, writes.length === 0, writes.join('; '));
    await ctx.close(); }
  { const { ctx, p } = await open(b, o, BASE, LEFT.key);
    pass(`${L}: a tab left open by the leaver does not come back in on reload`, !(await inside(p)));
    await ctx.close(); }
  for (const who of ['FARHATH', 'AMJATH']) {
    const { ctx, p, writes, errs } = await open(b, o, BASE);
    const r = await signIn(p, who);
    pass(`${L}: ${who} signs in`, r.inn, r.msg);
    const l = await lists(p);
    pass(`${L}: ${who}, Weekly Plan rows are right`, same(l.rowNames, who === 'FARHATH' ? TEAM : ['Amjath']), l.rowNames.join(', '));
    pass(`${L}: ${who}, the leaver is nowhere in the Weekly Plan page`, !hit(l.plan));
    pass(`${L}: ${who}, Add Task offers the current team only`, same(l.add, TEAM), l.add.join(', '));
    pass(`${L}: ${who}, all ${Object.keys(l.opts).length} designer lists hold the current team only`, Object.keys(l.opts).length >= 6 && Object.values(l.opts).every(x => same(x, TEAM)), Object.keys(l.opts).join(', '));
    await p.evaluate(() => navigateTo('pipeline')); await p.waitForTimeout(800);
    const f = await p.evaluate(() => [...document.querySelectorAll('#section-pipeline select option')].map(x => x.textContent).join('|'));
    pass(`${L}: ${who}, the leaver is in no Pipeline filter`, f.length > 0 && !hit(f));
    if (who === 'FARHATH') {
      const n = await p.evaluate(() => projects.filter(x => x.assigned_designer_id === 3).length);
      pass(`${L}: the leaver's two old posts are still loaded, nothing hidden or lost`, n === 2, n + ' posts');
    }
    pass(`${L}: ${who}, the page threw nothing and wrote nothing`, errs.length === 0 && writes.length === 0, errs.concat(writes).join('; '));
    await ctx.close();
  }
}
if (OLD_URL) {
  const A = await open(b, SIZES[1][1], OLD_URL); const r = await signIn(A.p, LEFT.key);
  pass('old build: the leaver still gets in, so the sign-in check can fail', r.inn, r.msg); await A.ctx.close();
  const B = await open(b, SIZES[1][1], OLD_URL, 'FARHATH'); const l = await lists(B.p);
  pass('old build: the leaver still has a Weekly Plan row and is in Add Task, so the list check can fail', hit(l.rowNames) && hit(l.add), l.rowNames.join(', ')); await B.ctx.close();
}
await b.close();
console.log(rows.join('\n'));
console.log(`\nRESULT: ${total - bad} of ${total} PASS${bad ? ', ' + bad + ' FAIL' : ''}`);
process.exit(bad ? 1 : 0);
