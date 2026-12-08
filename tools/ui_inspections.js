// Inspections & audits (fx20), production build, Supabase mocked (stateful).  npm run build && node tools/ui_inspections.js build [outDir]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const BUILD = path.resolve(process.argv[2] || 'build'); const OUT = process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'insp-')); const REF = 'haielakcqbsvtpkcszud';
const ADMIN = '00000000-0000-0000-0000-0000000000aa', OPS = '22222222-2222-2222-2222-222222222222', TECH = '11111111-1111-1111-1111-111111111111', VEN = '33333333-3333-3333-3333-333333333333';
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAMABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwBaKKK4jtP/2Q==', 'base64');
const TPL = { id:'t1', name:'Store HSE & Maintenance Audit', is_active:true, sections:[
  { title:'Kitchen equipment', items:[{ text:'Fryers clean' }, { text:'Exhaust hood baffle filters clean' }] },
  { title:'Refrigeration & cold storage', items:[{ text:'Freezer ≤ −18 °C' }] } ] };
const STORE = { id:'s1', name:'Mirdif City Centre', address:'Food Court L1, Dubai', manager_name:'Sara Khan' };
const blank = () => TPL.sections.map(s => ({ title:s.title, items:s.items.map(i => ({ text:i.text, result:null, comment:'', reading:'', photos:[] })) }));
function counts(row) {
  let p = 0, f = 0, n = 0, ph = 0
  for (const s of row.sections) for (const it of s.items) { if (it.result === 'pass') p++; if (it.result === 'fail') f++; if (it.result === 'na') n++; ph += (it.photos || []).length }
  const score = p + f ? Math.round(p * 100 / (p + f)) : null
  Object.assign(row, { pass_count:p, fail_count:f, na_count:n, photo_count:ph, score, grade: score == null ? null : score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : 'D' })
  return row
}
let ME, CALLS, DB;
function reset(status = 'draft') {
  DB = { insp: counts({ id:'i1', report_no:'INS-2026-0007', store_id:'s1', template_id:'t1', template_name:TPL.name, sections:blank(), status, inspector_id:TECH, inspector_name:'Nazir',
    manager_name:'Sara Khan', inspector_signature:null, manager_signature:null, started_at:new Date(Date.now() - 50 * 6e4).toISOString(), completed_at:null }), wos:[] }
}
const srv = http.createServer((q, r) => { let f = path.join(BUILD, q.url.split('?')[0]); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(BUILD, 'index.html');
  r.setHeader('Content-Type', ({ '.js':'application/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json' })[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ' | ' + m); c ? pass++ : fail++; };
(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port; const browser = await chromium.launch();
  async function open(url, me, opts = {}) {
    ME = me; CALLS = [];
    const ctx = await browser.newContext({ serviceWorkers:'block', acceptDownloads:true, viewport: opts.phone ? { width:390, height:844 } : { width:1300, height:950 }, hasTouch: !!opts.phone });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept());
    await ctx.route('**/fonts.googleapis.com/**', r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
    await ctx.route('**/*.supabase.co/**', async route => {
      const req = route.request(), u = new URL(req.url()), m = req.method(), seg = u.pathname.split('/'), t = seg[seg.length - 1], q = decodeURIComponent(u.search);
      const J = (b, s = 200) => route.fulfill({ status:s, contentType:'application/json', headers:{ 'content-range':'0-0/*' }, body:JSON.stringify(b) });
      if (u.pathname.startsWith('/auth/')) return J({ id:ME.id, email:'u@x.com', aud:'authenticated', role:'authenticated' });
      if (u.pathname.startsWith('/storage/')) {
        CALLS.push({ m, path:u.pathname })
        if (u.pathname.includes('/object/sign/')) { const b = JSON.parse(req.postData() || '{}'); return J((b.paths || []).map(p => ({ path:p, signedURL:'/object/public/img/' + p, error:null }))) }
        if (m === 'POST' || m === 'PUT') return J({ Key:'attachments/x' })
        if (m === 'DELETE') return J([])
        return route.fulfill({ status:200, contentType:'image/jpeg', body:JPG })
      }
      const single = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '');
      const body = req.postData() ? JSON.parse(req.postData()) : null;
      if (m !== 'GET') CALLS.push({ m, t, q, body });
      if (t === 'profiles') return J(single ? { id:ME.id, full_name:ME.name, role:ME.role, store_id:null, email:'u@x.com', vendor_id:null } : [{ id:TECH, full_name:'Nazir' }]);
      if (t === 'inspection_templates') { if (m !== 'GET') return J([{ id:'t2' }], 201); return J([TPL]) }
      if (t === 'inspections') {
        if (m === 'POST') return J(single ? { id:'i-new' } : [{ id:'i-new' }], 201)
        if (m === 'PATCH') {
          if (ME.role === 'technician' && DB.insp.status === 'completed') return J([])
          Object.assign(DB.insp, body); if (body.status === 'completed') DB.insp.completed_at = new Date().toISOString(); counts(DB.insp); return J([DB.insp])
        }
        if (m === 'DELETE') return J([])
        if (/id=eq\.i1/.test(q)) return J(single ? { ...DB.insp, stores:STORE } : [{ ...DB.insp, stores:STORE }])
        return J([{ ...DB.insp, stores:{ name:STORE.name } }, { ...counts({ id:'i0', report_no:'INS-2026-0006', store_id:'s1', template_name:TPL.name, status:'completed', inspector_name:'Amr', started_at:new Date(Date.now() - 864e5).toISOString(), sections:blank().map(s => ({ ...s, items:s.items.map(i => ({ ...i, result:'pass' })) })) }), stores:{ name:STORE.name } }])
      }
      if (t === 'work_orders') {
        if (m === 'POST') { const w = { id:'w-new', report_no:'WO-1043', priority:body.priority, source_ref:body.source_ref, assigned_to:TECH, scheduled_date:'2026-12-09', status:'open' }; DB.wos.push(w); return J(single ? { id:'w-new' } : [{ id:'w-new' }], 201) }
        return J(DB.wos)
      }
      if (t === 'stores') return J([STORE]);
      return J(single ? {} : []);
    });
    await page.addInitScript(([ref, uid]) => { localStorage.setItem('sb-' + ref + '-auth-token', JSON.stringify({ access_token:'x.eyJzdWIiOiIxIn0.x', refresh_token:'r', token_type:'bearer', expires_in:3600, expires_at:Math.floor(Date.now()/1000)+3600, user:{ id:uid, email:'u@x.com', aud:'authenticated' } })); }, [REF, me.id]);
    await page.goto('http://localhost:' + port + url); await page.waitForTimeout(2000);
    return { page, ctx, errs };
  }
  async function sign(page, idx) {
    const c = page.locator('canvas').nth(idx); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox();
    await page.mouse.move(b.x + 20, b.y + 40); await page.mouse.down()
    for (let i = 1; i < 12; i++) await page.mouse.move(b.x + 20 + i * 18, b.y + 40 + (i % 2 ? 25 : -10))
    await page.mouse.up(); await page.waitForTimeout(300)
  }
  const patches = () => CALLS.filter(c => c.m === 'PATCH' && c.t === 'inspections')
  const admin = { id:ADMIN, role:'admin', name:'Amr' }, ops = { id:OPS, role:'operations', name:'Omar' }, tech = { id:TECH, role:'technician', name:'Nazir' }, ven = { id:VEN, role:'vendor', name:'Vendor' };

  // ── technician: list + start a new inspection ──
  reset()
  let { page, ctx, errs } = await open('/inspections', tech, { phone:true });
  ok(await page.locator('nav >> text=Inspections').count() + await page.locator('a[href="/inspections"]').count() > 0, 'menu has Inspections');
  ok(await page.locator('[data-inspection]').count() === 2, 'list shows the inspections');
  await page.locator('button', { hasText:'New inspection' }).click()
  await page.locator('[data-new-inspection] select[aria-label="Store"]').selectOption('s1')
  await page.locator('[data-new-inspection] button', { hasText:'Start inspection' }).click(); await page.waitForTimeout(500)
  const ins = CALLS.find(c => c.m === 'POST' && c.t === 'inspections')
  ok(ins && ins.body.store_id === 's1' && ins.body.template_id === 't1' && ins.body.sections.length === 2 && ins.body.sections[0].items[0].result === null && ins.body.manager_name === 'Sara Khan' && ins.body.inspector_name === 'Nazir', 'Start: checklist copied blank, inspector + store manager filled in');
  ok(/\/inspections\/i-new$/.test(page.url()), 'opens the new inspection');
  ok(errs.length === 0, 'list: no page errors' + (errs.length ? ' — ' + errs.join(' | ') : ''));
  await ctx.close();

  // ── technician on the phone: walk the checklist ──
  ;({ page, ctx, errs } = await open('/inspections/i1', tech, { phone:true }));
  ok(await page.locator('[data-item]').count() === 3, 'checklist shows all 3 items');
  await page.locator('[data-item="0.0"] button', { hasText:'Pass' }).click(); await page.waitForTimeout(300)
  ok(patches().some(c => c.body.sections[0].items[0].result === 'pass'), 'Pass saves straight away');
  await page.locator('[data-item="0.1"] button', { hasText:'Fail' }).click(); await page.waitForTimeout(300)
  ok(await page.locator('[data-item="0.1"] input[placeholder*="required"]').count() === 1, 'Fail asks for a comment');
  await page.locator('[data-signoff] button', { hasText:'Finish inspection' }).click(); await page.waitForTimeout(400)
  ok(await page.locator('[role="status"]', { hasText:/still need/ }).count() === 1 && !patches().some(c => c.body.status === 'completed'), 'Finish blocked: unanswered item + fail without comment');
  await page.locator('[data-item="0.1"] input[aria-label="Comment"]').fill('Heavy grease — fire risk'); await page.waitForTimeout(900)
  ok(patches().some(c => c.body.sections[0].items[1].comment === 'Heavy grease — fire risk'), 'comment autosaves');
  await page.locator('[data-item="1.0"] button', { hasText:'N/A' }).click()
  await page.locator('[data-item="1.0"] input[aria-label="Reading"]').fill('-14 °C'); await page.waitForTimeout(900)
  ok(await page.locator('[data-item="0.1"] input[type=file][capture="environment"]').count() === 1, 'photo button opens the back camera (capture=environment)');
  await page.locator('[data-item="0.1"] input[type=file]').setInputFiles([{ name:'a.jpg', mimeType:'image/jpeg', buffer:JPG }, { name:'b.jpg', mimeType:'image/jpeg', buffer:JPG }]); await page.waitForTimeout(1500)
  const ups = CALLS.filter(c => c.m === 'POST' && /\/storage\/v1\/object\/attachments\/store\/s1\/inspections\/i1\//.test(c.path))
  ok(ups.length === 2, 'two photos uploaded to store/<store>/inspections/<id>/');
  ok(DB.insp.sections[0].items[1].photos.length === 2 && await page.locator('[data-item="0.1"] img').count() === 2, 'photos saved on the item and shown');
  await sign(page, 0); await sign(page, 1)
  ok(!!DB.insp.inspector_signature && !!DB.insp.manager_signature && /^data:image\/png/.test(DB.insp.manager_signature), 'both signatures saved');
  ok(await page.locator('[data-score]', { hasText:'50%' }).count() === 1, 'live score 50% (1 pass, 1 fail, N/A not counted)');
  await page.locator('[data-signoff] button', { hasText:'Finish inspection' }).click(); await page.waitForTimeout(1200)
  ok(DB.insp.status === 'completed', 'Finish marks the inspection completed');
  ok(!CALLS.some(c => c.m === 'POST' && c.t === 'work_orders'), 'NO work order created automatically');
  ok(await page.locator('[data-actions]').count() === 1 && await page.locator('[data-fail="0.1"] button', { hasText:'Create work order' }).count() === 1, 'report shows the failed item with "Create work order"');
  ok(await page.locator('[data-signoff]').count() === 0, 'finished: checklist no longer editable');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'inspection-report-phone.png'), fullPage:true });
  ok(errs.length === 0, 'run: no page errors' + (errs.length ? ' — ' + errs.join(' | ') : ''));
  await ctx.close();

  // ── operations: report → manual work order, downloads ──
  ;({ page, ctx, errs } = await open('/inspections/i1', ops));
  ok(await page.locator('button', { hasText:'Reopen' }).count() === 0, 'operations cannot reopen a finished inspection');
  await page.locator('[data-fail="0.1"] button', { hasText:'Create work order' }).click()
  await page.locator('[data-wo-maker] select[aria-label="Priority"]').selectOption('P2')
  await page.locator('[data-wo-maker] select[aria-label="Category"]').selectOption({ index:1 })
  await page.locator('[data-wo-maker] button', { hasText:'Create' }).click(); await page.waitForTimeout(600)
  const wo = CALLS.find(c => c.m === 'POST' && c.t === 'work_orders')
  ok(wo && wo.body.source_ref === 'inspection:i1:0.1' && wo.body.priority === 'P2' && wo.body.store_id === 's1' && /INS-2026-0007: Exhaust hood/.test(wo.body.title) && /Heavy grease/.test(wo.body.description), 'Create work order: linked to the item, chosen priority, comment in the description');
  ok(await page.locator('[data-fail="0.1"] a', { hasText:'WO-1043' }).count() === 1, 'failed item now links to its work order');
  let [dl] = await Promise.all([page.waitForEvent('download', { timeout:20000 }), page.locator('button', { hasText:'⬇ PDF' }).click()])
  const pdf = path.join(OUT, await dl.suggestedFilename()); await dl.saveAs(pdf)
  ok(/^INS-2026-0007_Mirdif-City-Centre\.pdf$/.test(path.basename(pdf)) && fs.readFileSync(pdf).slice(0, 5).toString() === '%PDF-', 'PDF downloads with the report number + store as name');
  const txt = execFileSync('pdftotext', ['-layout', pdf, '-']).toString()
  ok(['Store Inspection & Audit Report', 'INS-2026-0007', 'Summary by section', 'Actions - failed items', 'WO-1043', 'Checklist results', 'Photos (2)', 'Sign-off', 'Sara Khan', 'Freezer <= -18 °C', 'Reading: -14 °C'].every(s => txt.includes(s)), 'PDF has every section of the approved layout');
  const imgs = execFileSync('pdfimages', ['-list', pdf]).toString().trim().split('\n').length - 2
  ok(imgs >= 4, `PDF embeds photos + both signatures (${imgs} images)`);
  ;[dl] = await Promise.all([page.waitForEvent('download', { timeout:20000 }), page.locator('button', { hasText:'⬇ Excel' }).click()])
  const xl = path.join(OUT, await dl.suggestedFilename()); await dl.saveAs(xl)
  ok(/\.xlsx$/.test(xl) && fs.readFileSync(xl).slice(0, 2).toString() === 'PK', 'Excel downloads');
  ok(errs.length === 0, 'operations: no page errors' + (errs.length ? ' — ' + errs.join(' | ') : ''));
  await ctx.close();

  // ── admin: reopen / delete, checklist editor ──
  ;({ page, ctx, errs } = await open('/inspections/i1', admin));
  ok(await page.locator('button', { hasText:'Reopen' }).count() === 1 && await page.locator('button', { hasText:'Delete' }).count() === 1, 'admin can reopen and delete');
  await ctx.close();
  ;({ page, ctx, errs } = await open('/inspections', ops));
  await page.locator('button', { hasText:'Checklists' }).click()
  ok(await page.locator('[data-template]').count() === 1, 'checklists tab lists the checklist');
  await page.locator('button', { hasText:'New checklist' }).click()
  await page.locator('input[aria-label="Checklist name"]').fill('Night closing check')
  await page.locator('input[aria-label="Section 1 title"]').fill('Kitchen')
  await page.locator('input[aria-label="Item 1.1"]').fill('Gas valves closed')
  await page.locator('[data-template-editor] button', { hasText:'+ Item' }).click()
  await page.locator('input[aria-label="Item 1.2"]').fill('Fryers off')
  await page.locator('button', { hasText:'Save checklist' }).click(); await page.waitForTimeout(400)
  const tp = CALLS.find(c => c.m === 'POST' && c.t === 'inspection_templates')
  ok(tp && tp.body.name === 'Night closing check' && tp.body.sections[0].items.length === 2, 'operations creates a checklist');
  ok(errs.length === 0, 'checklists: no page errors' + (errs.length ? ' — ' + errs.join(' | ') : ''));
  await ctx.close();
  ;({ page, ctx, errs } = await open('/inspections', tech));
  await page.locator('button', { hasText:'Checklists' }).click()
  ok(await page.locator('button', { hasText:/New checklist|^Edit$/ }).count() === 0, 'technician cannot edit checklists');
  await ctx.close();

  // ── vendor: no access ──
  ;({ page, ctx, errs } = await open('/inspections', ven));
  ok(!/\/inspections/.test(page.url()) && await page.locator('a[href="/inspections"]').count() === 0, 'vendor: no Inspections page or menu');
  await ctx.close();

  console.log('files in ' + OUT)
  await browser.close(); srv.close(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
