import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { compressImage, dataUrlToBlob } from '../lib/files'
import { CATEGORIES } from '../lib/workOrderCategories'
import SignaturePad from '../components/SignaturePad'
import { RESULT, tally, sectionTally, finishProblems, itemRef, photoPath, stampPhoto, fmtDate, fmtDateTime, durationText } from '../lib/inspections'
import { loadInspectionImages, downloadInspectionPdf, downloadInspectionXlsx } from '../lib/inspectionExport'

// One inspection: walk the checklist (Pass / Fail / N/A, comment, reading, camera photos), sign, finish;
// then the report: score, failed items with a "Create work order" button each (never automatic), PDF / Excel.
const hasErr = (e) => e && Object.keys(e).length
const card = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 16, marginBottom: 12 }
const inp = { background: 'var(--input-bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 10px', color: 'var(--text)', fontSize: 13, width: '100%', boxSizing: 'border-box' }
const btn = (bg, color = 'white') => ({ background: bg, color, border: bg === 'transparent' ? '1px solid var(--border)' : 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer' })
const RESULTS = ['pass', 'fail', 'na']

function Thumbs({ paths, urls, onOpen, onRemove }) {
  if (!paths?.length) return null
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
      {paths.map(p => (
        <div key={p} style={{ position: 'relative' }}>
          {urls[p]
            ? <img src={urls[p]} alt="Inspection photo" onClick={() => onOpen(urls[p])} style={{ width: 84, height: 63, objectFit: 'cover', borderRadius: 8, cursor: 'zoom-in', display: 'block' }}/>
            : <div style={{ width: 84, height: 63, borderRadius: 8, background: 'var(--bg)' }}/>}
          {onRemove && <button aria-label="Remove photo" onClick={() => onRemove(p)}
            style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: '50%', background: 'var(--red)', color: 'white', border: 'none', cursor: 'pointer', fontSize: 10 }}>✕</button>}
        </div>
      ))}
    </div>
  )
}

function ItemRow({ it, si, ii, editable, onPatch, onPhotos, onRemovePhoto, urls, onOpen, uploading, problem }) {
  return (
    <div data-item={`${si}.${ii}`} id={`item-${si}-${ii}`}
      style={{ padding: '12px 0', borderTop: ii ? '1px solid var(--border)' : 'none', ...(problem ? { background: 'var(--red-bg, rgba(194,48,47,0.08))', margin: '0 -10px', padding: '12px 10px', borderRadius: 8 } : {}) }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 220px', fontSize: 14 }}><span style={{ color: 'var(--text3)' }}>{ii + 1}.</span> {it.text}</div>
        <div style={{ display: 'flex', gap: 6 }}>
          {RESULTS.map(r => {
            const on = it.result === r, R = RESULT[r]
            return (
              <button key={r} disabled={!editable} aria-pressed={on} onClick={() => onPatch({ result: on ? null : r })}
                style={{ minWidth: 64, padding: '8px 10px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: editable ? 'pointer' : 'default',
                  border: `1px solid ${on ? R.color : 'var(--border)'}`, background: on ? R.bg : 'transparent', color: on ? R.color : 'var(--text2)' }}>
                {R.icon} {R.label}
              </button>
            )
          })}
        </div>
      </div>
      {(editable || it.comment || it.reading) && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <input aria-label="Comment" disabled={!editable} value={it.comment || ''} onChange={e => onPatch({ comment: e.target.value })}
            placeholder={it.result === 'fail' ? 'What is wrong? (required)' : 'Comment (optional)'} style={{ ...inp, flex: '3 1 220px', ...(it.result === 'fail' && !(it.comment || '').trim() ? { borderColor: 'var(--red)' } : {}) }}/>
          <input aria-label="Reading" disabled={!editable} value={it.reading || ''} onChange={e => onPatch({ reading: e.target.value })}
            placeholder="Reading e.g. 4 °C" style={{ ...inp, flex: '1 1 110px' }}/>
          {editable && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--blue-bg)', border: '1px solid var(--blue)', borderRadius: 8, padding: '8px 12px', cursor: 'pointer', color: 'var(--blue)', fontSize: 13, whiteSpace: 'nowrap' }}>
              {uploading ? 'Uploading…' : '📷 Photo'}
              <input type="file" accept="image/*" capture="environment" multiple aria-label="Take photo" disabled={uploading}
                onChange={e => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) onPhotos(f) }} style={{ display: 'none' }}/>
            </label>
          )}
        </div>
      )}
      <Thumbs paths={it.photos} urls={urls} onOpen={onOpen} onRemove={editable ? onRemovePhoto : null}/>
    </div>
  )
}

function WoMaker({ busy, onCreate, onCancel }) {
  const [priority, setPriority] = useState('P3')
  const [category, setCategory] = useState('')
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }} data-wo-maker>
      <select aria-label="Priority" value={priority} onChange={e => setPriority(e.target.value)} style={{ ...inp, width: 'auto' }}>
        {['P1', 'P2', 'P3', 'P4'].map(p => <option key={p}>{p}</option>)}
      </select>
      <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)} style={{ ...inp, width: 'auto' }}>
        <option value="">Category…</option>{Object.keys(CATEGORIES).map(c => <option key={c}>{c}</option>)}
      </select>
      <button disabled={busy || !category} onClick={() => onCreate({ priority, category })} style={{ ...btn('var(--green)'), opacity: busy || !category ? 0.6 : 1 }}>{busy ? 'Creating…' : 'Create'}</button>
      <button onClick={onCancel} style={btn('transparent', 'var(--text2)')}>Cancel</button>
    </div>
  )
}

export default function InspectionRun() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const role = profile?.role, isAdmin = role === 'admin', isStaff = isAdmin || role === 'operations'
  const [insp, setInsp] = useState(null)
  const [store, setStore] = useState(null)
  const [links, setLinks] = useState({})
  const [urls, setUrls] = useState({})
  const [loading, setLoading] = useState(true)
  const [saveState, setSaveState] = useState('')
  const [uploading, setUploading] = useState('')
  const [problems, setProblems] = useState([])
  const [msg, setMsg] = useState(null)
  const [lightbox, setLightbox] = useState(null)
  const [woFor, setWoFor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState(null)   // 'run' | 'report'
  const timer = useRef(null), latest = useRef(null)

  const flash = (text, kind = 'ok') => { setMsg({ text, kind }); setTimeout(() => setMsg(null), 4000) }

  const loadLinks = useCallback(async () => {
    const { data } = await supabase.from('work_orders').select('id,report_no,priority,scheduled_date,sla_due_at,assigned_to,vendor_name,source_ref,status').like('source_ref', `inspection:${id}:%`)
    const ids = [...new Set((data || []).map(w => w.assigned_to).filter(Boolean))]
    const names = {}
    if (ids.length) { const { data: p } = await supabase.from('profiles').select('id,full_name').in('id', ids); (p || []).forEach(x => { names[x.id] = x.full_name }) }
    const map = {}
    ;(data || []).forEach(w => { map[w.source_ref] = { id: w.id, code: w.report_no || 'WO-' + w.id.slice(0, 6).toUpperCase(), priority: w.priority, due: w.scheduled_date || w.sla_due_at, assignee: names[w.assigned_to] || w.vendor_name || '', status: w.status } })
    setLinks(map)
  }, [id])

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('inspections').select('*,stores(id,name,address,manager_name)').eq('id', id).maybeSingle()
    if (hasErr(error) || !data) { setLoading(false); return }
    const { stores: st, ...row } = data
    setInsp(row); latest.current = row; setStore(st); setLoading(false)
    setView(v => v || (row.status === 'completed' ? 'report' : 'run'))
    loadLinks()
  }, [id, loadLinks])
  useEffect(() => { load() }, [load])

  // signed links for the photos we do not have yet
  useEffect(() => {
    if (!insp) return
    const paths = [...new Set((insp.sections || []).flatMap(s => (s.items || []).flatMap(i => i.photos || [])))].filter(p => !urls[p])
    if (!paths.length) return
    supabase.storage.from('attachments').createSignedUrls(paths, 3600).then(({ data }) => {
      const add = {}; (data || []).forEach((s, i) => { if (s?.signedUrl) add[paths[i]] = s.signedUrl })
      if (Object.keys(add).length) setUrls(u => ({ ...u, ...add }))
    })
  }, [insp, urls])

  const editable = !!insp && insp.status === 'draft' && (isStaff || insp.inspector_id === profile?.id)

  async function persist(row) {
    setSaveState('Saving…')
    const { data, error } = await supabase.from('inspections').update({
      sections: row.sections, inspector_name: row.inspector_name, manager_name: row.manager_name,
      inspector_signature: row.inspector_signature, manager_signature: row.manager_signature,
    }).eq('id', id).select('pass_count,fail_count,na_count,photo_count,score,grade')
    if (hasErr(error) || !data?.length) { setSaveState('Not saved'); flash(hasErr(error) ? error.message : 'Not allowed to change this inspection', 'error'); return false }
    setSaveState('Saved'); return true
  }
  function change(patch, now) {
    const next = { ...latest.current, ...patch }
    latest.current = next; setInsp(next)
    clearTimeout(timer.current)
    if (now) return persist(next)
    setSaveState('…'); timer.current = setTimeout(() => persist(latest.current), 700)
  }
  useEffect(() => () => { clearTimeout(timer.current) }, [])
  const patchItem = (si, ii, patch, now) => change({
    sections: latest.current.sections.map((s, i) => i !== si ? s : { ...s, items: s.items.map((it, j) => j !== ii ? it : { ...it, ...patch }) }),
  }, now)

  async function addPhotos(si, ii, files) {
    setUploading(`${si}.${ii}`)
    const it = latest.current.sections[si].items[ii], added = []
    try {
      for (const f of files) {
        const small = await compressImage(f, 1600, 0.8)
        const stamped = await stampPhoto(small, [`${store?.name || ''} · ${fmtDateTime(new Date())}`, `${insp.report_no} · ${it.text}`])
        const path = photoPath(insp.store_id, id)
        const { error } = await supabase.storage.from('attachments').upload(path, dataUrlToBlob(stamped), { contentType: 'image/jpeg', upsert: false })
        if (hasErr(error)) { flash('Photo not saved: ' + error.message, 'error'); continue }
        added.push(path); setUrls(u => ({ ...u, [path]: stamped }))
      }
    } catch { flash('Could not read that photo', 'error') }
    if (added.length) await patchItem(si, ii, { photos: [...(latest.current.sections[si].items[ii].photos || []), ...added] }, true)
    setUploading('')
  }
  async function removePhoto(si, ii, path) {
    if (!window.confirm('Remove this photo?')) return
    await patchItem(si, ii, { photos: (latest.current.sections[si].items[ii].photos || []).filter(p => p !== path) }, true)
    supabase.storage.from('attachments').remove([path])   // best effort; the report no longer shows it either way
  }

  async function finish() {
    const pr = finishProblems(latest.current.sections)
    setProblems(pr)
    if (pr.length) {
      flash(`${pr.length} item${pr.length > 1 ? 's' : ''} still need${pr.length > 1 ? '' : 's'} an answer${pr.some(p => p.why.includes('comment')) ? ' or a comment' : ''}`, 'error')
      document.getElementById(`item-${pr[0].si}-${pr[0].ii}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    const r = latest.current
    if (!r.inspector_name?.trim() || !r.manager_name?.trim()) return flash('Type the inspector and store manager names', 'error')
    if (!r.inspector_signature || !r.manager_signature) return flash('Both signatures are needed to finish', 'error')
    clearTimeout(timer.current); setBusy(true)
    const ok = await persist(r)
    if (!ok) { setBusy(false); return }
    const { data, error } = await supabase.from('inspections').update({ status: 'completed' }).eq('id', id).select('id')
    setBusy(false)
    if (hasErr(error) || !data?.length) return flash(error?.message || 'Not allowed', 'error')
    setView('report'); await load(); flash('Inspection finished. The report is ready.')
  }

  async function createWo(si, ii, { priority, category }) {
    const s = insp.sections[si], it = s.items[ii]
    setBusy(true)
    const { data, error } = await supabase.from('work_orders').insert({
      title: `Inspection ${insp.report_no}: ${it.text}`.slice(0, 200),
      description: [`Failed in inspection ${insp.report_no} (${s.title}).`, it.comment, it.reading && `Reading: ${it.reading}`, (it.photos || []).length ? `${it.photos.length} photo(s) in the inspection report.` : ''].filter(Boolean).join('\n'),
      priority, status: 'open', store_id: insp.store_id, category, created_by: profile?.id, source_ref: itemRef(id, si, ii),
    }).select('id').single()
    setBusy(false)
    if (hasErr(error) || !data) return flash('Error: ' + (error?.message || 'could not create the work order'), 'error')
    setWoFor(null); await loadLinks(); flash('Work order created')
  }

  async function download(kind) {
    setBusy(true); flash(kind === 'pdf' ? 'Preparing PDF…' : 'Preparing Excel…')
    try {
      const images = await loadInspectionImages(supabase, latest.current)
      const args = { insp: latest.current, store, images, links }
      if (kind === 'pdf') await downloadInspectionPdf(args); else await downloadInspectionXlsx(args)
    } catch (e) { flash('Could not make the file: ' + e.message, 'error') }
    setBusy(false)
  }

  async function reopen() {
    if (!window.confirm('Reopen this inspection for changes? Its signatures stay until you change them.')) return
    const { error } = await supabase.from('inspections').update({ status: 'draft', completed_at: null }).eq('id', id)
    if (hasErr(error)) return flash(error.message, 'error')
    setView('run'); load()
  }
  async function remove() {
    if (!window.confirm(`Delete inspection ${insp.report_no}? This cannot be undone.`)) return
    const { error } = await supabase.from('inspections').delete().eq('id', id)
    if (hasErr(error)) return flash(error.message, 'error')
    navigate('/inspections')
  }

  if (loading) return <div style={{ color: 'var(--text3)', padding: 40, textAlign: 'center' }}>Loading inspection…</div>
  if (!insp) return <div style={{ color: 'var(--red)', padding: 40, textAlign: 'center' }}>Inspection not found, or you don't have access to it.</div>

  const t = tally(insp.sections)
  const answered = t.total - t.open
  const isProblem = (si, ii) => problems.some(p => p.si === si && p.ii === ii)
  const fails = []
  ;(insp.sections || []).forEach((s, si) => s.items.forEach((it, ii) => { if (it.result === 'fail') fails.push({ s, it, si, ii }) }))

  return (
    <div style={{ maxWidth: 900, color: 'var(--text)' }}>
      {lightbox && <div onClick={() => setLightbox(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, cursor: 'zoom-out' }}>
        <img src={lightbox} alt="" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8 }}/></div>}
      {msg && <div role="status" style={{ position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 2500, background: msg.kind === 'error' ? 'var(--red)' : 'var(--green)', color: 'white', padding: '10px 18px', borderRadius: 10, fontSize: 13, boxShadow: '0 4px 16px rgba(0,0,0,0.2)' }}>{msg.text}</div>}

      <Link to="/inspections" style={{ color: 'var(--text2)', fontSize: 13, textDecoration: 'none' }}>← Inspections</Link>
      <div style={{ ...card, marginTop: 10, display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 12, color: 'var(--text3)' }}>{insp.report_no} · {insp.template_name}</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{store?.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>{fmtDateTime(insp.started_at)}{insp.completed_at ? ` · ${durationText(insp.started_at, insp.completed_at)}` : ''} · {insp.inspector_name}</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div data-score style={{ fontSize: 26, fontWeight: 700, color: t.score == null ? 'var(--text3)' : t.score >= 80 ? 'var(--green)' : 'var(--amber)' }}>{t.score == null ? '—' : t.score + '%'}</div>
          <div style={{ fontSize: 11, color: 'var(--text3)' }}>{t.grade ? 'Grade ' + t.grade : 'Score'}</div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text2)', minWidth: 120 }}>
          <div>✓ {t.pass} passed · ✗ {t.fail} failed</div><div>N/A {t.na} · 📷 {t.photos}</div>
          {insp.status === 'draft' && <div style={{ color: 'var(--text3)' }}>{answered} / {t.total} answered {saveState && `· ${saveState}`}</div>}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {insp.status === 'draft' && <button onClick={() => setView('run')} style={btn(view === 'run' ? 'var(--text)' : 'transparent', view === 'run' ? 'var(--surface)' : 'var(--text)')}>Checklist</button>}
        <button onClick={() => setView('report')} style={btn(view === 'report' ? 'var(--text)' : 'transparent', view === 'report' ? 'var(--surface)' : 'var(--text)')}>Report</button>
        <span style={{ flex: 1 }}/>
        <button disabled={busy} onClick={() => download('pdf')} style={btn('transparent', 'var(--text)')}>⬇ PDF</button>
        <button disabled={busy} onClick={() => download('xlsx')} style={btn('transparent', 'var(--text)')}>⬇ Excel</button>
        {isAdmin && insp.status === 'completed' && <button onClick={reopen} style={btn('transparent', 'var(--amber)')}>Reopen</button>}
        {isAdmin && <button onClick={remove} style={btn('transparent', 'var(--red)')}>Delete</button>}
      </div>

      {view === 'run' && <>
        <div style={{ height: 6, background: 'var(--border)', borderRadius: 3, marginBottom: 12, overflow: 'hidden' }}>
          <div style={{ width: `${t.total ? answered * 100 / t.total : 0}%`, height: '100%', background: 'var(--green)', transition: 'width .2s' }}/>
        </div>
        {(insp.sections || []).map((s, si) => {
          const st = sectionTally(s)
          return (
            <div key={si} style={card} data-section={s.title}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                <div style={{ fontWeight: 700, color: 'var(--green)' }}>{s.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text3)' }}>{st.total - st.open}/{st.total}{st.score != null ? ` · ${st.score}%` : ''}</div>
              </div>
              {s.items.map((it, ii) => (
                <ItemRow key={ii} it={it} si={si} ii={ii} editable={editable} urls={urls} onOpen={setLightbox}
                  uploading={uploading === `${si}.${ii}`} problem={isProblem(si, ii)}
                  onPatch={(p) => { patchItem(si, ii, p, 'result' in p); if (problems.length) setProblems(pr => pr.filter(x => !(x.si === si && x.ii === ii))) }}
                  onPhotos={(f) => addPhotos(si, ii, f)} onRemovePhoto={(p) => removePhoto(si, ii, p)}/>
              ))}
            </div>
          )
        })}
        {editable && (
          <div style={{ ...card, borderColor: 'var(--green)' }} data-signoff>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Sign-off</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div>
                <input aria-label="Inspector name" placeholder="Inspector name" value={insp.inspector_name || ''} onChange={e => change({ inspector_name: e.target.value })} style={{ ...inp, marginBottom: 8 }}/>
                <SignaturePad label="Inspector signature" value={insp.inspector_signature} onChange={v => change({ inspector_signature: v }, true)}/>
              </div>
              <div>
                <input aria-label="Store manager name" placeholder="Store manager name" value={insp.manager_name || ''} onChange={e => change({ manager_name: e.target.value })} style={{ ...inp, marginBottom: 8 }}/>
                <SignaturePad label="Store manager signature" value={insp.manager_signature} onChange={v => change({ manager_signature: v }, true)}/>
              </div>
            </div>
            <button onClick={finish} disabled={busy} style={{ ...btn('var(--green)'), marginTop: 14, width: '100%', padding: 12, fontSize: 14 }}>{busy ? 'Finishing…' : '✓ Finish inspection'}</button>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 6 }}>Every item needs Pass, Fail or N/A; a failed item needs a comment. Work orders are not created automatically — you choose them on the report.</div>
          </div>
        )}
      </>}

      {view === 'report' && <>
        {insp.status === 'draft' && <div style={{ ...card, borderColor: 'var(--amber)', color: 'var(--amber)', fontSize: 13 }}>Draft — this inspection is not finished yet.</div>}
        <div style={card}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Summary by section</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr style={{ color: 'var(--text3)', textAlign: 'left' }}><th style={{ padding: 6 }}>Section</th><th>Pass</th><th>Fail</th><th>N/A</th><th>Score</th></tr></thead>
            <tbody>{insp.sections.map((s, i) => { const st = sectionTally(s); return (
              <tr key={i} style={{ borderTop: '1px solid var(--border)' }}><td style={{ padding: 6 }}>{s.title}</td><td>{st.pass}</td><td style={{ color: st.fail ? 'var(--red)' : undefined }}>{st.fail}</td><td>{st.na}</td><td>{st.score == null ? '—' : st.score + '%'}</td></tr>) })}</tbody>
          </table>
        </div>

        <div style={card} data-actions>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Failed items ({fails.length})</div>
          <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 8 }}>Create a work order only for the items that need one.</div>
          {!fails.length && <div style={{ color: 'var(--text3)', fontSize: 13 }}>Nothing failed. 👍</div>}
          {fails.map(({ s, it, si, ii }) => {
            const ref = itemRef(id, si, ii), wo = links[ref]
            return (
              <div key={ref} data-fail={`${si}.${ii}`} style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontWeight: 600 }}>✗ {it.text}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>{s.title}{it.comment ? ' — ' + it.comment : ''}{it.reading ? ` · Reading: ${it.reading}` : ''}</div>
                  </div>
                  {wo
                    ? <Link to={`/work-orders/${wo.id}`} style={{ ...btn('var(--green)'), textDecoration: 'none' }}>{wo.code} · {wo.priority} →</Link>
                    : woFor !== ref && <button onClick={() => setWoFor(ref)} style={btn('var(--green)')}>+ Create work order</button>}
                </div>
                {woFor === ref && !wo && <WoMaker busy={busy} onCreate={(o) => createWo(si, ii, o)} onCancel={() => setWoFor(null)}/>}
                <Thumbs paths={it.photos} urls={urls} onOpen={setLightbox}/>
              </div>
            )
          })}
        </div>

        <div style={card}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Checklist results</div>
          {insp.sections.map((s, si) => (
            <div key={si} style={{ marginBottom: 12 }}>
              <div style={{ background: 'var(--green)', color: 'white', padding: '6px 10px', borderRadius: '8px 8px 0 0', fontWeight: 600, fontSize: 13 }}>{s.title}</div>
              {s.items.map((it, ii) => { const R = RESULT[it.result]; return (
                <div key={ii} style={{ display: 'flex', gap: 10, padding: '8px 10px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap', fontSize: 13 }}>
                  <div style={{ flex: '2 1 200px' }}>{ii + 1}. {it.text}</div>
                  <div style={{ width: 70, fontWeight: 700, color: R ? R.color : 'var(--text3)' }}>{R ? `${R.icon} ${R.label}` : '—'}</div>
                  <div style={{ flex: '2 1 160px', color: 'var(--text2)' }}>{it.comment || ''}{it.reading ? <div style={{ color: 'var(--blue)' }}>Reading: {it.reading}</div> : null}</div>
                  {(it.photos || []).length > 0 && <div style={{ flexBasis: '100%' }}><Thumbs paths={it.photos} urls={urls} onOpen={setLightbox}/></div>}
                </div>) })}
            </div>
          ))}
        </div>

        <div style={card}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Sign-off</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            {[['Inspector', insp.inspector_name, insp.inspector_signature], ['Store manager', insp.manager_name, insp.manager_signature]].map(([k, n, sig]) => (
              <div key={k}>
                {sig ? <img src={sig} alt={`${k} signature`} style={{ height: 54, background: 'white', borderRadius: 6, padding: 4 }}/> : <div style={{ height: 54, color: 'var(--text3)', fontSize: 12 }}>Not signed</div>}
                <div style={{ fontWeight: 600, fontSize: 13 }}>{k}</div><div style={{ fontSize: 13, color: 'var(--text2)' }}>{n || '—'}</div>
              </div>
            ))}
          </div>
          {insp.completed_at && <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 8 }}>Finished {fmtDateTime(insp.completed_at)} · report date {fmtDate(insp.started_at)}</div>}
        </div>
      </>}
    </div>
  )
}
