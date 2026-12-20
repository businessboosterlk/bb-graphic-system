/* Standing check for Thulaib's two changes of 20 Dec 2026.
   1. "The weekly plan's total shouldn't include the count of post revision": a Post Revision task adds 0 designs to
      every planned and done figure on the Weekly Plan (the footer, the week column, "Designs planned this week" and the
      "Planned this week" box), but stays on the board as a job with its own tick.
   2. "The pipeline review count on the dashboard shouldn't include the count of the designs that has to be uploaded.
      The pending review has to be made 0": a Head Review slot with no picture yet (ticked as sent on WhatsApp, waiting
      for the designer to upload) is left out of the Pending Review card and the Pipeline Overview Head Review tile.
   Opens the real index.html signed in as FARHATH at phone 390 and desk 1440, with every Supabase call answered by
   planted test rows, so nothing reaches the database. Proven both ways: pass the live (old) url as the second argument
   and the same rows must give the OLD numbers there.
   node revision-and-review.check.mjs [base-url] [old-url] */
import { chromium } from '/Users/thulaibhassen/bb-systems/batch/node_modules/playwright/index.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:8861/index.html';
const OLD_URL = process.argv[3] || '';
const rows = []; let bad = 0, total = 0;
const pass = (name, ok, note = '') => { total++; if (!ok) bad++; rows.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? '  (' + note + ')' : ''}`); };

const CLIENTS = [{ id: 41, name: 'SASTHO' }, { id: 42, name: 'SUN ZAPPER' }];
const slot = (id, over) => Object.assign({ id, title: 'Slot ' + id, client_id: 41, client_name: 'SASTHO', assigned_designer: 'FARHATH', assigned_designer_id: null,
  current_stage: 'head_review', priority: 'medium', deadline: '2026-12-30', brief_notes: null, drive_link: null, dimensions: null, type: 'post', target_month: 12, target_year: 2026,
  is_archived: false, created_by: 'FARHATH', created_at: '2026-12-15T04:00:00Z', updated_at: '2026-12-15T04:00:00Z', plan_task_id: 501 }, over);

/* The live shape on 20 Dec: every Head Review slot is empty, waiting for its upload. */
const EMPTY_ONLY = [];
for (let i = 0; i < 6; i++) EMPTY_ONLY.push(slot(7000 + i));
EMPTY_ONLY.push(slot(7100, { current_stage: 'brief' }));
/* Mixed: the same six empty slots, plus two with a picture that a head really has to review. */
const MIXED = EMPTY_ONLY.concat([slot(7200), slot(7201, { plan_task_id: null })]);
const WITH_PIC = [7200, 7201];

/* Weekly plan: Post Design x3 (Mon, open), Post Revision x4 (Tue, open), Story x2 (Wed, done), Post Revision x5 (Thu, done).
   Designs: 3 + 2 = 5 planned, 2 done. The old code says 3+4+2+5 = 14 planned, 7 done. */
const WP = [
  { id: 801, day_of_week: 1, assigned_to: 'FARHATH', client_name: 'SASTHO', task_type: 'post', design_count: 3, status: 'planned' },
  { id: 802, day_of_week: 2, assigned_to: 'FARHATH', client_name: 'SASTHO', task_type: 'revision', design_count: 4, status: 'planned' },
  { id: 803, day_of_week: 3, assigned_to: 'FARHATH', client_name: 'SUN ZAPPER', task_type: 'story', design_count: 2, status: 'done' },
  { id: 804, day_of_week: 4, assigned_to: 'FARHATH', client_name: 'SUN ZAPPER', task_type: 'revision', design_count: 5, status: 'done' },
].map(t => Object.assign({ week_start: null, deadline: null, done_at: null, notes: null, created_at: '2026-12-14T04:00:00Z' }, t));

async function page(b, opts, url, { projects, pics = [], imgFail = false } = {}) {
  const ctx = await b.newContext({ ...opts, colorScheme: 'dark', serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    sessionStorage.setItem('bbgfx_user', JSON.stringify({ name: 'FARHATH' })); sessionStorage.setItem('bbgfx_pass', 'test-pass');
    try { localStorage.setItem('bbgfx_guide_seen', '1'); } catch (e) {}
  });
  const writes = [];
  await ctx.route(/supabase\.co\//, async (route) => {
    const req = route.request(), u = new URL(req.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() !== 'GET' && req.method() !== 'HEAD' && u.pathname !== '/rest/v1/rpc/app_session_check') writes.push(req.method() + ' ' + u.pathname);
    if (u.pathname === '/rest/v1/rpc/app_session_check') return json('FARHATH');
    if (u.pathname === '/rest/v1/clients') return json(CLIENTS);
    if (u.pathname === '/rest/v1/graphic_projects') {
      if (u.search.includes('image_url=not.is.null')) return imgFail ? json({ code: '500', message: 'planted failure' }, 500) : json(pics.map(id => ({ id })));
      if (/[?&]id=eq\./.test(u.search)) return json([]);
      return json(projects);
    }
    if (u.pathname === '/rest/v1/graphic_weekly_plan') {
      const ws = (u.search.match(/week_start=eq\.([0-9-]+)/) || [])[1] || null;
      return json(u.search.includes('order=created_at.asc') ? WP.map(t => Object.assign({}, t, { week_start: ws })) : []);
    }
    if (u.pathname === '/rest/v1/graphic_stage_history') return json([]);
    if (u.pathname.startsWith('/functions/')) return json({});
    return json([]);
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message || e)));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#appShell.active', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(1800);
  return { ctx, p, writes, errs };
}
const readDash = (p) => p.evaluate(() => {
  const txt = (el) => (el ? el.textContent.trim() : '');
  const cards = {}, pipe = {};
  document.querySelectorAll('#dashStats .stat-card').forEach(c => { cards[txt(c.querySelector('.stat-label'))] = Number(txt(c.querySelector('.stat-value'))); });
  document.querySelectorAll('#dashPipeline .pipe-stage').forEach(c => { pipe[txt(c.querySelector('.pipe-name'))] = Number(txt(c.querySelector('.pipe-count'))); });
  return { cards, pipe };
});
const readWeek = async (p) => {
  await p.evaluate(() => navigateTo('weeklyplan'));
  await p.waitForTimeout(1500);
  return p.evaluate(() => {
    const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    const foot = document.querySelectorAll('#wpBoard tr.wp-total-row td');
    const sum = [...document.querySelectorAll('#wpSummary .wp-sum-col.b .wp-sum-total')].map(txt)[0];
    return {
      planned: txt(document.getElementById('wpWeekTotal')),
      footWeek: txt(foot[foot.length - 1]),
      weekCol: txt(document.querySelector('#wpBoard tbody tr:not(.wp-total-row) td.wp-week .wp-week-num')),
      jobs: txt(document.querySelector('#wpBoard tbody tr:not(.wp-total-row) td.wp-week .wp-week-sub')),
      summary: Number(sum),
      revisionsShown: [...document.querySelectorAll('#wpBoard .wp-cell')].filter(c => /Revision|SASTHO|SUN ZAPPER/.test(c.textContent)).length,
      tueCount: txt(document.querySelectorAll('#wpBoard tbody tr:first-child td')[2]?.querySelector('.wp-count')),
    };
  });
};

const b = await chromium.launch();
const SIZES = [['phone 390', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['desk 1440', { viewport: { width: 1440, height: 900 } }]];

for (const [L, opts] of SIZES) {
  /* A. The live shape: only empty slots in Head Review. Pending Review must read 0. */
  { const { ctx, p, writes, errs } = await page(b, opts, BASE, { projects: EMPTY_ONLY, pics: [] });
    const r = await readDash(p);
    pass(`${L}: 6 empty slots waiting for upload, Pending Review reads 0`, r.cards['Pending Review'] === 0, JSON.stringify(r.cards));
    pass(`${L}: Pipeline Overview Head Review reads 0, To do still reads 1`, r.pipe['Head Review'] === 0 && r.pipe['To do'] === 1, JSON.stringify(r.pipe));
    pass(`${L}: Total Active is untouched (7 slots)`, r.cards['Total Active'] === 7, JSON.stringify(r.cards));
    pass(`${L}: the page threw nothing and wrote nothing`, errs.length === 0 && writes.length === 0, errs.concat(writes).join('; '));
    await ctx.close(); }
  /* B. Mixed: two slots have a picture, so exactly two are pending review. */
  { const { ctx, p, writes } = await page(b, opts, BASE, { projects: MIXED, pics: WITH_PIC });
    const r = await readDash(p);
    pass(`${L}: 6 empty + 2 with a picture, Pending Review reads 2`, r.cards['Pending Review'] === 2, JSON.stringify(r.cards));
    pass(`${L}: Pipeline Overview Head Review reads 2`, r.pipe['Head Review'] === 2, JSON.stringify(r.pipe));
    const goal = await p.evaluate(() => (typeof HWG_COUNTS === 'object' && HWG_COUNTS) ? HWG_COUNTS.pending_review : null);
    pass(`${L}: the head's week goal reads the same 2 as the card`, goal === 2, 'HWG_COUNTS.pending_review ' + goal);
    pass(`${L}: nothing written`, writes.length === 0, writes.join('; '));
    await ctx.close(); }
  /* C. The picture list fails to load: no false 0, the old count stands. */
  { const { ctx, p } = await page(b, opts, BASE, { projects: MIXED, imgFail: true });
    const r = await readDash(p);
    pass(`${L}: picture list failed to load, Pending Review falls back to all 8 instead of a false 0`, r.cards['Pending Review'] === 8, JSON.stringify(r.cards));
    await ctx.close(); }
  /* D. Weekly plan totals leave Post Revision out. */
  { const { ctx, p, writes, errs } = await page(b, opts, BASE, { projects: MIXED, pics: WITH_PIC });
    const w = await readWeek(p);
    pass(`${L}: "Designs planned this week" reads 5 (3 posts + 2 stories, revisions 0)`, /: 5$/.test(w.planned), w.planned);
    pass(`${L}: the footer week cell reads 2/5`, w.footWeek === '2/5', w.footWeek);
    pass(`${L}: the designer's week column reads 2/5`, w.weekCol === '2/5', w.weekCol);
    pass(`${L}: revisions still count as jobs: 2 of 4 jobs`, /2 of 4 jobs/.test(w.jobs), w.jobs);
    pass(`${L}: the Planned this week box reads 5`, w.summary === 5, String(w.summary));
    pass(`${L}: all four tasks are still on the board`, w.revisionsShown === 4, w.revisionsShown + ' cells');
    pass(`${L}: the revision-only Tuesday cell shows no design count`, w.tueCount === '', JSON.stringify(w.tueCount));
    pass(`${L}: the page threw nothing and wrote nothing`, errs.length === 0 && writes.length === 0, errs.concat(writes).join('; '));
    await ctx.close(); }
  /* E. Click path: the Head Review tile still opens the Pipeline. */
  { const { ctx, p, writes } = await page(b, opts, BASE, { projects: MIXED, pics: WITH_PIC });
    await p.locator('#dashPipeline .pipe-stage', { hasText: 'Head Review' }).click(); await p.waitForTimeout(800);
    const s = await p.evaluate(() => document.getElementById('section-pipeline').classList.contains('active'));
    pass(`${L}: press the Head Review tile, the Pipeline opens and stays open after 800 ms`, s);
    pass(`${L}: press the Head Review tile, nothing written`, writes.length === 0, writes.join('; '));
    await ctx.close(); }
}

/* F. Proven both ways: the old code gives the old numbers on the same rows, so this check can fail. */
if (OLD_URL) {
  const { ctx, p } = await page(b, SIZES[1][1], OLD_URL, { projects: EMPTY_ONLY, pics: [] });
  const r = await readDash(p);
  pass('on the live (old) build the 6 empty slots read Pending Review 6, so the dashboard check can fail', r.cards['Pending Review'] === 6, JSON.stringify(r.cards));
  const w = await readWeek(p);
  pass('on the live (old) build the weekly plan counts revisions: 14 planned, so the weekly check can fail', /: 14$/.test(w.planned), w.planned);
  await ctx.close();
}
await b.close();
console.log(rows.join('\n'));
console.log(`\nRESULT: ${total - bad} of ${total} PASS${bad ? ', ' + bad + ' FAIL' : ''}`);
process.exit(bad ? 1 : 0);
