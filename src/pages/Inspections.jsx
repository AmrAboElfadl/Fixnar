import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useLive } from '../lib/useLive'
import { freshSections, fmtDateTime } from '../lib/inspections'
import { PageHeader, Btn, StatTiles, Pill } from '../components/lux'
import { Plus, ClipboardCheck } from 'lucide-react'

// Store inspections & audits (fx20): list, start a new one, and (managers) edit the checklists.
const hasErr = (e) => e && Object.keys(e).length
const card = { background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 14, padding: 16, marginBottom: 12 }
const inp = { background: 'var(--input-bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 10px', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }
const btn = (bg, color = 'white') => ({ background: bg, color, border: bg === 'transparent' ? '1px solid var(--border)' : 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer' })
const GRADE_COLOR = { A: 'var(--green)', B: 'var(--green)', C: 'var(--amber)', D: 'var(--red)' }

function NewInspection({ stores, templates, profile, onClose }) {
  const navigate = useNavigate()
  const [storeId, setStoreId] = useState('')
  const [tplId, setTplId] = useState(templates[0]?.id || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { if (!tplId && templates[0]) setTplId(templates[0].id) }, [templates, tplId])

  async function start() {
    const store = stores.find(s => s.id === storeId), tpl = templates.find(t => t.id === tplId)
    if (!store || !tpl) return setErr('Choose a store and a checklist.')
    const sections = freshSections(tpl.sections)
    if (!sections.length) return setErr('This checklist has no items yet.')
    setBusy(true); setErr('')
    const { data, error } = await supabase.from('inspections').insert({
      store_id: store.id, template_id: tpl.id, template_name: tpl.name, sections,
      inspector_name: profile?.full_name || profile?.email || '', manager_name: store.manager_name || '',
    }).select('id').single()
    setBusy(false)
    if (hasErr(error) || !data) return setErr(error?.message || 'Could not start the inspection')
    navigate(`/inspections/${data.id}`)
  }

  return (
    <div style={{ ...card, borderColor: 'var(--green)' }} data-new-inspection>
      <div style={{ fontWeight: 600, marginBottom: 10 }}>New inspection</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <select aria-label="Store" value={storeId} onChange={e => setStoreId(e.target.value)} style={{ ...inp, flex: '1 1 220px' }}>
          <option value="">Choose store…</option>
          {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="Checklist" value={tplId} onChange={e => setTplId(e.target.value)} style={{ ...inp, flex: '1 1 220px' }}>
          {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <button onClick={start} disabled={busy || !storeId} style={{ ...btn('var(--green)'), opacity: busy || !storeId ? 0.6 : 1 }}>{busy ? 'Starting…' : 'Start inspection'}</button>
        <button onClick={onClose} style={btn('transparent', 'var(--text2)')}>Cancel</button>
      </div>
      {err && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 8 }}>{err}</div>}
    </div>
  )
}

// Checklist editor (admin / operations). Changing a checklist never changes inspections already started.
function TemplateEditor({ tpl, onSaved, onCancel }) {
  const [name, setName] = useState(tpl?.name || '')
  const [sections, setSections] = useState(() => (tpl?.sections?.length ? tpl.sections : [{ title: '', items: [{ text: '' }] }]).map(s => ({ title: s.title, items: (s.items || []).map(i => ({ text: i.text })) })))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const setSec = (si, patch) => setSections(prev => prev.map((s, i) => i === si ? { ...s, ...patch } : s))
  const setItem = (si, ii, text) => setSec(si, { items: sections[si].items.map((it, j) => j === ii ? { text } : it) })
  const moveItem = (si, ii, d) => {
    const items = [...sections[si].items], j = ii + d
    if (j < 0 || j >= items.length) return
    ;[items[ii], items[j]] = [items[j], items[ii]]; setSec(si, { items })
  }

  async function save() {
    const clean = sections.map(s => ({ title: s.title.trim(), items: s.items.map(i => ({ text: i.text.trim() })).filter(i => i.text) })).filter(s => s.title && s.items.length)
    if (!name.trim()) return setErr('Give the checklist a name.')
    if (!clean.length) return setErr('Add at least one section with one item.')
    setBusy(true); setErr('')
    const row = { name: name.trim(), sections: clean, updated_at: new Date().toISOString() }
    const q = tpl?.id ? supabase.from('inspection_templates').update(row).eq('id', tpl.id).select('id') : supabase.from('inspection_templates').insert(row).select('id')
    const { data, error } = await q
    setBusy(false)
    if (hasErr(error) || !data?.length) return setErr(error?.message || 'Not allowed')
    onSaved()
  }

  return (
    <div style={card} data-template-editor>
      <input aria-label="Checklist name" placeholder="Checklist name" value={name} onChange={e => setName(e.target.value)} style={{ ...inp, width: '100%', fontWeight: 600, marginBottom: 12 }}/>
      {sections.map((s, si) => (
        <div key={si} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12, marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <input aria-label={`Section ${si + 1} title`} placeholder="Section title" value={s.title} onChange={e => setSec(si, { title: e.target.value })} style={{ ...inp, flex: 1, fontWeight: 600 }}/>
            <button onClick={() => setSections(prev => prev.filter((_, i) => i !== si))} style={btn('transparent', 'var(--red)')}>Remove section</button>
          </div>
          {s.items.map((it, ii) => (
            <div key={ii} style={{ display: 'flex', gap: 6, marginBottom: 6, alignItems: 'center' }}>
              <span style={{ color: 'var(--text3)', fontSize: 12, width: 20, textAlign: 'right' }}>{ii + 1}.</span>
              <input aria-label={`Item ${si + 1}.${ii + 1}`} placeholder="What to check" value={it.text} onChange={e => setItem(si, ii, e.target.value)} style={{ ...inp, flex: 1 }}/>
              <button title="Move up" onClick={() => moveItem(si, ii, -1)} style={btn('transparent', 'var(--text2)')}>↑</button>
              <button title="Move down" onClick={() => moveItem(si, ii, 1)} style={btn('transparent', 'var(--text2)')}>↓</button>
              <button title="Remove" onClick={() => setSec(si, { items: s.items.filter((_, j) => j !== ii) })} style={btn('transparent', 'var(--red)')}>✕</button>
            </div>
          ))}
          <button onClick={() => setSec(si, { items: [...s.items, { text: '' }] })} style={btn('transparent', 'var(--text)')}>+ Item</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button onClick={() => setSections(prev => [...prev, { title: '', items: [{ text: '' }] }])} style={btn('transparent', 'var(--text)')}>+ Section</button>
        <span style={{ flex: 1 }}/>
        <button onClick={onCancel} style={btn('transparent', 'var(--text2)')}>Cancel</button>
        <button onClick={save} disabled={busy} style={btn('var(--green)')}>{busy ? 'Saving…' : 'Save checklist'}</button>
      </div>
      {err && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 8 }}>{err}</div>}
    </div>
  )
}

export default function Inspections() {
  const { profile } = useAuth()
  const role = profile?.role
  const isStaff = role === 'admin' || role === 'operations'
  const [tab, setTab] = useState('list')
  const [rows, setRows] = useState([])
  const [stores, setStores] = useState([])
  const [templates, setTemplates] = useState([])
  const [storeF, setStoreF] = useState('')
  const [statusF, setStatusF] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [editing, setEditing] = useState(null)   // template row, or {} for a new one
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const navigate = useNavigate()

  const load = useCallback(async (silent) => {
    if (!silent) setLoading(true)
    const [i, s, t] = await Promise.all([
      supabase.from('inspections').select('id,report_no,store_id,template_name,status,score,grade,pass_count,fail_count,na_count,photo_count,inspector_name,started_at,completed_at,stores(name)').order('created_at', { ascending: false }).limit(300),
      supabase.from('stores').select('id,name,manager_name').order('name'),
      supabase.from('inspection_templates').select('*').order('name'),
    ])
    if (hasErr(i.error) && /inspections|does not exist|schema cache/i.test(i.error.message || '')) { setMissing(true); setLoading(false); return }
    setRows(i.data || []); setStores(s.data || []); setTemplates(t.data || []); setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])
  useLive('inspections', () => load(true))

  async function setActive(t, is_active) {
    const { error } = await supabase.from('inspection_templates').update({ is_active, updated_at: new Date().toISOString() }).eq('id', t.id)
    if (hasErr(error)) return alert('Error: ' + error.message)
    load(true)
  }

  if (missing) return <div style={card}>Inspections are not set up for this workspace yet (database update fx20 is missing).</div>

  const shown = rows.filter(r => (!storeF || r.store_id === storeF) && (!statusF || r.status === statusF))
  const done = rows.filter(r => r.status === 'completed' && r.score != null)
  const avg = done.length ? Math.round(done.reduce((a, r) => a + Number(r.score), 0) / done.length) : null
  const active = templates.filter(t => t.is_active)
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
  const monthCount = rows.filter(r => r.started_at && new Date(r.started_at) >= monthStart).length
  const latestByStore = {}
  done.forEach(r => { const p = latestByStore[r.store_id]; if (!p || String(r.started_at) > String(p.started_at)) latestByStore[r.store_id] = r })
  const weakest = Object.values(latestByStore).sort((a, b) => Number(a.score) - Number(b.score)).slice(0, 5)

  return (
    <div style={{ maxWidth: 1000, color: 'var(--text)' }}>
      <PageHeader title="Inspections & audits" subtitle="Walk the store with your phone, score every item, and keep the evidence.">
        {tab === 'list' && <Btn kind="primary" icon={Plus} onClick={() => setShowNew(v => !v)}>New inspection</Btn>}
      </PageHeader>
      <div role="tablist" style={{ display: 'flex', gap: 22, borderBottom: '1px solid var(--border)', marginBottom: 16 }}>
        {[['list', 'Inspections'], ['checklists', 'Checklists']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} style={{ background: 'none', border: 'none', borderBottom: `2px solid ${tab === k ? '#C5A572' : 'transparent'}`, padding: '8px 0', marginBottom: -1, fontSize: 13.5, fontWeight: tab === k ? 600 : 500, color: tab === k ? 'var(--text)' : 'var(--text3)', cursor: 'pointer' }}>{l}</button>
        ))}
      </div>

      {tab === 'list' && <>
        {showNew && <NewInspection stores={stores} templates={active} profile={profile} onClose={() => setShowNew(false)}/>}
        <StatTiles items={[
          { label: 'Inspections', value: rows.length, sub: `${monthCount} this month`, active: !statusF, onClick: () => setStatusF('') },
          { label: 'In progress', value: rows.filter(r => r.status === 'draft').length, dot: '#C98A1B', active: statusF === 'draft', onClick: () => setStatusF(f => f === 'draft' ? '' : 'draft') },
          { label: 'Average score', value: avg == null ? '—' : avg + '%', dot: avg == null ? '#9A9488' : avg >= 80 ? '#16805F' : '#C98A1B', sub: done.length ? `${done.length} finished` : 'no finished inspections' },
          { label: 'Failed items', value: done.reduce((a, r) => a + (r.fail_count || 0), 0), dot: '#C2302F', sub: 'across finished inspections' },
        ]}/>
        {weakest.length > 0 && (
          <div style={{ ...card, padding: '14px 16px' }}>
            <div className="fx-cap" style={{ marginBottom: 10 }}>Lowest-scoring stores · latest inspection</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {weakest.map(r => (
                <div key={r.store_id} onClick={() => navigate(`/inspections/${r.id}`)} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 220px) 1fr 52px', gap: 12, alignItems: 'center', cursor: 'pointer', fontSize: 13 }}>
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 500 }}>{r.stores?.name || 'Store'}</span>
                  <div style={{ height: 6, background: 'var(--bg3)', borderRadius: 3, overflow: 'hidden' }}><div style={{ width: `${Number(r.score)}%`, height: '100%', background: Number(r.score) >= 80 ? '#0F5A43' : Number(r.score) >= 60 ? '#C98A1B' : '#C2302F', borderRadius: 3 }}/></div>
                  <span style={{ textAlign: 'right', fontWeight: 600 }}>{Math.round(Number(r.score))}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <select aria-label="Filter store" value={storeF} onChange={e => setStoreF(e.target.value)} style={inp}>
            <option value="">All stores</option>{stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select aria-label="Filter status" value={statusF} onChange={e => setStatusF(e.target.value)} style={inp}>
            <option value="">All</option><option value="draft">In progress</option><option value="completed">Finished</option>
          </select>
        </div>
        {loading ? <div style={{ color: 'var(--text3)', padding: 20 }}>Loading…</div>
          : !shown.length ? <div style={{ ...card, color: 'var(--text3)', textAlign: 'center' }}>No inspections yet. Press “New inspection”, choose the store and walk through the checklist with your phone.</div>
          : shown.map(r => (
            <div key={r.id} onClick={() => navigate(`/inspections/${r.id}`)} data-inspection={r.report_no}
              style={{ ...card, cursor: 'pointer', display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', padding: 14 }}>
              <div style={{ width: 58, textAlign: 'center' }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: r.score == null ? 'var(--text3)' : GRADE_COLOR[r.grade] }}>{r.score == null ? '—' : r.score + '%'}</div>
                <div style={{ fontSize: 11, color: 'var(--text3)' }}>{r.grade ? 'Grade ' + r.grade : ''}</div>
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontWeight: 600 }}>{r.stores?.name || 'Store'} <span style={{ color: 'var(--text3)', fontWeight: 400, fontSize: 12 }}>· {r.report_no}</span></div>
                <div style={{ fontSize: 12, color: 'var(--text2)' }}>{r.template_name} · {r.inspector_name} · {fmtDateTime(r.started_at)}</div>
                <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>Pass {r.pass_count} · Fail {r.fail_count} · N/A {r.na_count} · {r.photo_count} photo{r.photo_count === 1 ? '' : 's'}</div>
              </div>
              <Pill dot={r.status === 'completed' ? '#16805F' : '#C98A1B'}>{r.status === 'completed' ? 'Finished' : 'In progress'}</Pill>
            </div>
          ))}
      </>}

      {tab === 'checklists' && <>
        {editing ? <TemplateEditor tpl={editing.id ? editing : null} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(true) }}/>
          : <>
            {isStaff && <div style={{ marginBottom: 12 }}><Btn kind="primary" icon={ClipboardCheck} onClick={() => setEditing({})}>New checklist</Btn></div>}
            {templates.map(t => (
              <div key={t.id} style={{ ...card, opacity: t.is_active ? 1 : 0.6 }} data-template={t.name}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{t.name} {!t.is_active && <span style={{ fontSize: 11, color: 'var(--text3)' }}>(hidden)</span>}</div>
                    <div style={{ fontSize: 12, color: 'var(--text3)' }}>{(t.sections || []).length} sections · {(t.sections || []).reduce((a, s) => a + (s.items || []).length, 0)} items</div>
                  </div>
                  {isStaff && <button onClick={() => setEditing(t)} style={btn('transparent', 'var(--text)')}>Edit</button>}
                  {isStaff && <button onClick={() => setActive(t, !t.is_active)} style={btn('transparent', 'var(--text2)')}>{t.is_active ? 'Hide' : 'Show'}</button>}
                </div>
                <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text2)' }}>
                  {(t.sections || []).map((s, i) => <div key={i}><b>{s.title}</b> — {(s.items || []).map(x => x.text).join(' · ')}</div>)}
                </div>
              </div>
            ))}
          </>}
      </>}
    </div>
  )
}
