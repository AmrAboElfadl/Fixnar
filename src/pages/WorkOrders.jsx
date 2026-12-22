import { useEffect, useState, useRef } from 'react'
import { supabase, fetchAllRows } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import SLABadge from '../components/SLABadge'
import { getSLAStatus } from '../lib/sla'
import { useLive } from '../lib/useLive'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { PageHeader, Btn, StatTiles, Pill, P_DOT, TH } from '../components/lux'
import { Download, Plus, Search, SlidersHorizontal, X, ClipboardList, List, Columns3 } from 'lucide-react'

const STATUSES = ['open','travelling','arrived','in_progress','on_hold','completed','closed']
const P_COLORS = { P1:'#C2302F', P2:'#C98A1B', P3:'#6B8573', P4:'#16805F' }
const STATUS_LABELS = {
  open:'Open', travelling:'On the Way', arrived:'Arrived',
  in_progress:'In Progress', on_hold:'On Hold', completed:'Completed', closed:'Closed'
}
const PRIORITY_COLORS = {
  P1:{ bg:'#FBEAE8', text:'#C2302F' },
  P2:{ bg:'#FBF2E2', text:'#C98A1B' },
  P3:{ bg:'#EEF3EF', text:'#6B8573' },
  P4:{ bg:'#E8F0EB', text:'#16805F' },
}

// ── CATEGORIES (embedded) ──
const CATEGORIES = {
  'HVAC': { icon:'', subcategories: {
    'Air Conditioning': { faults:[{name:'Not Cooling',priority:'P2'},{name:'Water Leaking',priority:'P2'},{name:'Strange Noise',priority:'P3'},{name:'Unit Not Starting',priority:'P1'},{name:'Filter Clogged',priority:'P3'},{name:'Remote Not Working',priority:'P4'}]},
    'Exhaust System':   { faults:[{name:'Fan Not Working',priority:'P1'},{name:'Excessive Noise',priority:'P2'},{name:'Weak Airflow',priority:'P2'},{name:'Motor Fault',priority:'P1'},{name:'Belt Broken',priority:'P2'}]},
    'Ventilation':      { faults:[{name:'Duct Blocked',priority:'P2'},{name:'Damper Stuck',priority:'P3'},{name:'Grille Damaged',priority:'P4'}]},
  }},
  'Plumbing': { icon:'', subcategories: {
    'Drainage':     { faults:[{name:'Drain Blocked',priority:'P1'},{name:'Slow Drainage',priority:'P2'},{name:'Bad Odor',priority:'P2'},{name:'Grease Trap Full',priority:'P1'},{name:'Overflow',priority:'P1'}]},
    'Water Supply': { faults:[{name:'No Water',priority:'P1'},{name:'Low Pressure',priority:'P2'},{name:'Pipe Leaking',priority:'P1'},{name:'Tap Dripping',priority:'P4'}]},
    'Grease Trap':  { faults:[{name:'Needs Cleaning',priority:'P2'},{name:'Overflow',priority:'P1'},{name:'Bad Odor',priority:'P2'}]},
  }},
  'Electrical': { icon:'', subcategories: {
    'Lighting':   { faults:[{name:'Light Not Working',priority:'P3'},{name:'Flickering',priority:'P3'},{name:'Bulb Replacement',priority:'P4'},{name:'Emergency Light Fault',priority:'P1'}]},
    'Power':      { faults:[{name:'No Power',priority:'P1'},{name:'Tripping Breaker',priority:'P1'},{name:'Socket Not Working',priority:'P3'},{name:'Voltage Fluctuation',priority:'P2'}]},
    'Generator':  { faults:[{name:'Not Starting',priority:'P1'},{name:'Low Fuel',priority:'P2'},{name:'Overheating',priority:'P1'},{name:'Service Due',priority:'P3'}]},
  }},
  'Kitchen Equipment': { icon:'', subcategories: {
    'Cooking Equipment': { faults:[{name:'Not Heating',priority:'P1'},{name:'Gas Leak',priority:'P1'},{name:'Temperature Issue',priority:'P2'},{name:'Ignition Fault',priority:'P2'}]},
    'Refrigeration':     { faults:[{name:'Not Cooling',priority:'P1'},{name:'Temperature High',priority:'P1'},{name:'Door Seal Broken',priority:'P3'},{name:'Ice Build Up',priority:'P2'},{name:'Compressor Noise',priority:'P2'}]},
    'Dishwasher':        { faults:[{name:'Not Starting',priority:'P2'},{name:'Not Draining',priority:'P2'},{name:'Water Leaking',priority:'P1'},{name:'Poor Cleaning',priority:'P3'}]},
  }},
  'Fire & Safety': { icon:'', subcategories: {
    'Fire Suppression': { faults:[{name:'System Fault',priority:'P1'},{name:'Nozzle Blocked',priority:'P1'},{name:'Pressure Low',priority:'P1'},{name:'Service Due',priority:'P2'}]},
    'Fire Alarm':       { faults:[{name:'False Alarm',priority:'P2'},{name:'Detector Fault',priority:'P1'},{name:'Panel Error',priority:'P1'},{name:'Battery Low',priority:'P2'}]},
    'Emergency Exit':   { faults:[{name:'Door Blocked',priority:'P1'},{name:'Sign Not Lit',priority:'P2'},{name:'Lock Fault',priority:'P1'}]},
  }},
  'Civil & Structure': { icon:'', subcategories: {
    'Flooring':        { faults:[{name:'Tile Broken',priority:'P3'},{name:'Floor Slippery',priority:'P2'},{name:'Water Seepage',priority:'P2'}]},
    'Walls & Ceiling': { faults:[{name:'Paint Peeling',priority:'P4'},{name:'Crack in Wall',priority:'P3'},{name:'Ceiling Damaged',priority:'P2'},{name:'Water Stain',priority:'P3'}]},
    'Doors & Windows': { faults:[{name:'Door Not Closing',priority:'P3'},{name:'Lock Broken',priority:'P2'},{name:'Glass Cracked',priority:'P3'},{name:'Hinge Broken',priority:'P3'}]},
  }},
  'Pest Control': { icon:'', subcategories: {
    'Infestation': { faults:[{name:'Cockroach Sighting',priority:'P1'},{name:'Rodent Activity',priority:'P1'},{name:'Fly Infestation',priority:'P2'},{name:'Ant Infestation',priority:'P3'}]},
    'Preventive':  { faults:[{name:'Scheduled Treatment',priority:'P3'},{name:'Bait Station Check',priority:'P4'}]},
  }},
  'LPG & Gas': { icon:'', subcategories: {
    'Gas System': { faults:[{name:'Gas Leak',priority:'P1'},{name:'Low Pressure',priority:'P1'},{name:'Valve Fault',priority:'P1'},{name:'Meter Issue',priority:'P2'},{name:'Service Due',priority:'P3'}]},
  }},
}

// Category icon map for display
const CAT_ICONS = {
  'HVAC':'','Plumbing':'','Electrical':'','Kitchen Equipment':'',
  'Fire & Safety':'','Civil & Structure':'','Pest Control':'','LPG & Gas':'',
  'Exhaust-System':'','Refrigeration':'','Equipment':'','Fixture':'',
  'Fire-Safety':'','General-Building':'','Pest-Control':'','default':'',
}

function getCatIcon(cat) {
  if (!cat) return ''
  return CAT_ICONS[cat] || CAT_ICONS['default']
}

function getCity(storeName) {
  if (!storeName) return ''
  const name = storeName.toLowerCase()
  if (name.includes('abu dhabi') || name.includes('auh') || name.includes('raha') || name.includes('reem') || name.includes('shmkha') || name.includes('adnoc')) return 'Abu Dhabi'
  if (name.includes('al ain') || name.includes('jimi') || name.includes('hili')) return 'Al Ain'
  return 'Dubai'
}

function getSLADeadline(priority, createdAt) {
  const SLA_HOURS = { P1:4, P2:8, P3:12, P4:63 }
  const hours = SLA_HOURS[priority] || 8
  const WORK_START = 9, WORK_END = 18
  let cursor = new Date(createdAt)
  let remaining = hours * 60
  while (remaining > 0) {
    const h = cursor.getHours()
    if (h < WORK_START) { cursor.setHours(WORK_START,0,0,0) }
    else if (h >= WORK_END) { cursor.setDate(cursor.getDate()+1); cursor.setHours(WORK_START,0,0,0) }
    const dayEnd = new Date(cursor); dayEnd.setHours(WORK_END,0,0,0)
    const minLeft = Math.min(remaining, (dayEnd - cursor) / 60000)
    cursor = new Date(cursor.getTime() + minLeft * 60000)
    remaining -= minLeft
  }
  return cursor
}

function getTimeToExpire(priority, createdAt, status) {
  if (['closed','completed'].includes(status)) return 'Completed'
  const deadline = getSLADeadline(priority, createdAt)
  const now = new Date()
  const diff = deadline - now
  if (diff <= 0) return 'BREACHED'
  const hrs = Math.floor(diff / 3600000)
  const mins = Math.floor((diff % 3600000) / 60000)
  if (hrs >= 24) return Math.floor(hrs/24) + ' day(s) left'
  return hrs + 'h ' + mins + 'm left'
}

function parseTitleParts(title) {
  if (!title) return { category:'', subcategory:'', fault:'' }
  const parts = title.split(' - ').join('—').split('—').map(p => p.trim())
  return {
    category:    parts[0] || '',
    subcategory: parts[1] || '',
    fault:       parts[2] || '',
  }
}

function exportToExcel(data) {
  const headers = [
    'WO No.','Brand','Store Name','Priority','Work Order Status',
    'Category','Sub Category','Fault','Vendor / Technician',
    'SLA (hours)','City','Work Description','Assigned To','Time to Expire','Created Date',
  ]
  const SLA_MAP = { P1:'4 hours', P2:'8 hours', P3:'12 hours', P4:'7 days' }
  const BRAND_MAP = {
    'JJ Chicken':'JJ Chicken','JJ Derawandi':'JJ Derawandi',
    'JV ':'Juan Valdez','Solidare':'Solidare','Derwandi':'JJ Derawandi',
  }
  function getBrand(storeName) {
    if (!storeName) return ''
    for (const [key, val] of Object.entries(BRAND_MAP)) {
      if (storeName.includes(key)) return val
    }
    return storeName.split(' ')[0]
  }
  const rows = data.map((wo, i) => {
    const parts = parseTitleParts(wo.title)
    const storeName = wo.stores?.name || ''
    return [
      String(i + 1).padStart(4, '0'),
      getBrand(storeName),
      storeName,
      wo.priority || '',
      (wo.status || '').replace(/_/g,' ').replace(/\w/g, c => c.toUpperCase()),
      wo.category || parts.category,
      parts.subcategory,
      parts.fault,
      wo.vendor_name || '',
      SLA_MAP[wo.priority] || '',
      getCity(storeName),
      wo.description || parts.fault,
      wo.tech_name || 'Unassigned',
      getTimeToExpire(wo.priority, wo.created_at, wo.status),
      wo.created_at ? new Date(wo.created_at).toLocaleDateString('en-GB') : '',
    ]
  })
  const csvContent = '\uFEFF' + [headers, ...rows]
    .map(row => row.map(cell => {
      const clean = String(cell).replace(/—/g,'-').replace(/–/g,'-').replace(/â€"/g,'-')
      return '"' + clean.replace(/"/g, '""') + '"'
    }).join(',')).join('\r\n')
  const blob = new Blob([csvContent], { type:'text/csv;charset=utf-8;' })
  const url  = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', 'EPD_WorkOrders_' + new Date().toISOString().split('T')[0] + '.csv')
  document.body.appendChild(link); link.click()
  document.body.removeChild(link); URL.revokeObjectURL(url)
}

// SLA state of one job: 'breached' | 'warning' | 'ok' | 'completed'
function slaState(w) {
  const r = getSLAStatus(w.priority, w.created_at, w.status, w.sla_due_at)
  return r ? r.status : 'ok'
}

// Board view: one column per stage, newest first
const BOARD_COLS = [
  { key:'open',        label:'Open',        statuses:['open'],                 dot:'#C98A1B' },
  { key:'onway',       label:'On the way',  statuses:['travelling','arrived'], dot:'#7A8B6F' },
  { key:'in_progress', label:'In progress', statuses:['in_progress'],          dot:'#16805F' },
  { key:'on_hold',     label:'On hold',     statuses:['on_hold'],              dot:'#C2302F' },
  { key:'completed',   label:'Completed',   statuses:['completed'],            dot:'#C5A572' },
  { key:'closed',      label:'Closed',      statuses:['closed'],               dot:'#9A9488' },
]

function BoardCard({ wo, onOpen }) {
  const st = slaState(wo)
  return (
    <div onClick={onOpen} style={{ background:'var(--card-bg)', border:'1px solid var(--border)', borderLeft:`3px solid ${st==='breached' ? 'var(--red)' : st==='warning' ? 'var(--amber)' : 'var(--border)'}`, borderRadius:10, padding:'11px 12px', cursor:'pointer', marginBottom:8 }}
      onMouseEnter={e => e.currentTarget.style.boxShadow='0 6px 18px rgba(26,26,23,0.07)'}
      onMouseLeave={e => e.currentTarget.style.boxShadow='none'}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, marginBottom:6 }}>
        <Pill dot={P_DOT[wo.priority]}>{wo.priority}</Pill>
        <span style={{ fontSize:11, color:'var(--text3)' }}>{new Date(wo.created_at).toLocaleDateString('en-GB', { day:'numeric', month:'short' })}</span>
      </div>
      <div style={{ fontSize:13, fontWeight:600, color:'var(--text)', lineHeight:1.35, display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{wo.title}</div>
      <div style={{ fontSize:12, color:'var(--text3)', marginTop:4, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{wo.stores?.name || '—'}</div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:8, gap:8 }}>
        <span style={{ fontSize:12, color: wo.tech_name ? 'var(--text2)' : 'var(--text3)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{wo.tech_name || wo.vendor_name || 'Unassigned'}</span>
        {st === 'breached' && <span style={{ fontSize:11.5, fontWeight:600, color:'var(--red)' }}>Breached</span>}
        {st === 'warning' && <span style={{ fontSize:11.5, fontWeight:600, color:'var(--amber)' }}>At risk</span>}
      </div>
    </div>
  )
}

function Board({ list, onOpen }) {
  return (
    <div style={{ display:'grid', gridTemplateColumns:`repeat(${BOARD_COLS.length}, minmax(220px, 1fr))`, gap:12, overflowX:'auto', paddingBottom:6 }}>
      {BOARD_COLS.map(c => {
        const items = list.filter(w => c.statuses.includes(w.status))
        const shown = c.key === 'closed' ? items.slice(0, 20) : items
        return (
          <div key={c.key} style={{ background:'var(--bg3)', borderRadius:12, padding:10, minHeight:200 }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'2px 4px 10px' }}>
              <span className="fx-cap" style={{ display:'flex', alignItems:'center', gap:6, color:'var(--text2)' }}><i style={{ width:7, height:7, borderRadius:'50%', background:c.dot, display:'inline-block' }}/>{c.label}</span>
              <span style={{ fontSize:12, fontWeight:600, color:'var(--text3)' }}>{items.length}</span>
            </div>
            {shown.map(w => <BoardCard key={w.id} wo={w} onOpen={() => onOpen(w.id)}/>)}
            {items.length === 0 && <div style={{ fontSize:12, color:'var(--text3)', padding:'14px 4px' }}>Nothing here</div>}
            {shown.length < items.length && <div style={{ fontSize:12, color:'var(--text3)', padding:'4px' }}>+{items.length - shown.length} older — use the list view</div>}
          </div>
        )
      })}
    </div>
  )
}

const EMPTY = {
  category:'', subcategory:'', fault:'',
  asset_id:'', store_id:'', assigned_to:'',
  priority:'', description:'', status:'open',
  scheduled_date:'', duration_hours:1, vendor_id:''
}

export default function WorkOrders() {
  const { profile, isAdmin, isTechnician } = useAuth()
  const isVendor = profile?.role === 'vendor'
  const [vendors,  setVendors]  = useState([])
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const [wos,      setWos]      = useState([])
  const [stores,   setStores]   = useState([])
  const [assets,   setAssets]   = useState([])
  const [filteredAssets, setFilteredAssets] = useState([])
  const [techs,    setTechs]    = useState([])
  const [loading,  setLoading]  = useState(true)
  const [showForm, setShowForm] = useState(!!searchParams.get('new'))
  const [form,     setForm]     = useState(EMPTY)
  const [saving,   setSaving]   = useState(false)
  // Draft autosave (from FBOS): a half-written work order survives a closed tab or lost signal
  const draftKey = profile?.id ? `fixnar_wo_draft_${profile.id}` : null
  const [draftOffer, setDraftOffer] = useState(null)

  // Filters
  const [search,          setSearch]          = useState('')
  const [filterStatus,    setFilterStatus]    = useState('all')
  const [filterPriority,  setFilterPriority]  = useState('all')
  const [filterTech,      setFilterTech]      = useState('all')
  const [filterStore,     setFilterStore]     = useState(searchParams.get('store') || 'all')
  const [filterVendor,    setFilterVendor]    = useState('all')   // ← NEW
  const [filterCategory,  setFilterCategory]  = useState('all')   // ← NEW
  const [filterDateFrom,  setFilterDateFrom]  = useState('')
  const [filterDateTo,    setFilterDateTo]    = useState('')
  const [filterSla,       setFilterSla]       = useState('all')   // all | risk | breached
  const [view,            setView]            = useState(() => { try { return localStorage.getItem('fixnar_wo_view') || 'list' } catch { return 'list' } })
  function pickView(v) { setView(v); try { localStorage.setItem('fixnar_wo_view', v) } catch { /* private mode */ } }
  const [showFilters,     setShowFilters]     = useState(false)

  useEffect(() => {
    fetchAll()
    const assetId = searchParams.get('asset_id')
    const storeId = searchParams.get('store_id')
    if (assetId || storeId) {
      setForm(f => ({...f, asset_id: assetId||'', store_id: storeId||''}))
      setShowForm(true)
    }
  }, [])

  useEffect(() => {
    if (!form.store_id) { setFilteredAssets([]); return }
    let storeAssets = assets.filter(a => a.store_id === form.store_id)
    if (form.subcategory) {
      const keywordMap = {
        'Air Conditioning':['ac','air con'],'Exhaust System':['hood','exhaust','mist'],
        'Drainage':['sink','drain','grease'],'Water Supply':['heater','water','sink'],
        'Grease Trap':['grease','sink'],'Lighting':['light'],'Power':['electrical','power'],
        'Generator':['generator'],'Cooking Equipment':['fryer','grill','shawarma','microwave','toaster','holding','coffee','grinder','mod bar','bbq','oven','salamander','alto'],
        'Refrigeration':['chiller','freezer','fridge','counter','salad','display'],
        'Dishwasher':['dish','sink','wash'],'Fire Suppression':['fire','suppression','hood'],
        'Fire Alarm':['alarm','detector'],'Emergency Exit':['door','exit'],
        'Flooring':['floor'],'Walls & Ceiling':['wall','ceiling'],
        'Doors & Windows':['door','glass','window'],'Infestation':['insect','killer'],
        'Preventive':['insect','killer'],'Gas System':['lpg','gas','shawarma'],
      }
      const keywords = keywordMap[form.subcategory] || []
      if (keywords.length > 0) {
        const filtered = storeAssets.filter(a => keywords.some(kw => a.name.toLowerCase().includes(kw)))
        if (filtered.length > 0) storeAssets = filtered
      }
    }
    setFilteredAssets(storeAssets)
  }, [form.store_id, form.subcategory, assets])

  // Offer a saved draft when the form opens empty
  useEffect(() => {
    if (!showForm || !draftKey) return
    if (JSON.stringify(form) !== JSON.stringify(EMPTY)) return
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || 'null')
      if (d && d.form && (d.form.category || d.form.description || d.form.store_id)) setDraftOffer(d)
    } catch (e) {}
  }, [showForm, draftKey])

  // Save the draft while typing
  useEffect(() => {
    if (!showForm || !draftKey || draftOffer) return
    if (JSON.stringify(form) === JSON.stringify(EMPTY)) return
    try { localStorage.setItem(draftKey, JSON.stringify({ form, at: Date.now() })) } catch (e) {}
  }, [form, showForm, draftKey, draftOffer])

  function clearDraft() { try { if (draftKey) localStorage.removeItem(draftKey) } catch (e) {} setDraftOffer(null) }

  // Any change to a work order anywhere (board, detail page, phone) refreshes this list
  useLive('work_orders', () => fetchAll(true))

  async function fetchAll(silent = false) {
    if (!silent) setLoading(true)
    const [woRes, storeRes, assetRes, techRes, vendRes] = await Promise.all([
      fetchAllRows(() => supabase.from('work_orders').select('*,stores(name),assets(name)').order('created_at', { ascending:false })),
      supabase.from('stores').select('id,name').order('name'),
      fetchAllRows(() => supabase.from('assets').select('id,name,store_id').order('name')),
      supabase.from('profiles').select('id,full_name').eq('role','technician'),
      supabase.from('vendors').select('id,name').eq('is_active', true).order('name'),
    ])
    if (woRes.error) console.error('Work order load error:', woRes.error)
    setVendors(vendRes.data || [])
    const wosData = woRes.data || []
    const techMap = {}
    ;(techRes.data||[]).forEach(t => { techMap[t.id] = t.full_name })
    const wosWithTech = wosData.map(wo => ({
      ...wo, tech_name: wo.assigned_to ? [techMap[wo.assigned_to] || 'Unknown', ...(wo.helper_ids || []).filter(h => h !== wo.assigned_to).map(h => techMap[h] || 'helper')].join(' + ') : null
    }))
    setWos(wosWithTech)
    setStores(storeRes.data || [])
    setAssets(assetRes.data || [])
    setTechs(techRes.data || [])
    setLoading(false)
  }

  function handleCategoryChange(cat) { setForm({...form, category:cat, subcategory:'', fault:'', priority:''}) }
  function handleSubcategoryChange(sub) { setForm({...form, subcategory:sub, fault:'', priority:''}) }
  function handleFaultChange(faultName) {
    const sub = CATEGORIES[form.category]?.subcategories[form.subcategory]
    const fault = sub?.faults.find(f => f.name === faultName)
    setForm({...form, fault:faultName, priority: fault?.priority || ''})
  }

  async function handleSave() {
    if (!form.category || !form.fault || !form.priority || !form.store_id) return
    if (duplicates.length && !window.confirm(
      `${duplicates.length === 1 ? 'A similar job is' : duplicates.length + ' similar jobs are'} already open for this store:\n\n` +
      duplicates.slice(0, 3).map(w => `• ${w.title} (${STATUS_LABELS[w.status] || w.status})`).join('\n') +
      '\n\nCreate a new work order anyway?')) return
    setSaving(true)
    const title = `${form.category} — ${form.subcategory} — ${form.fault}`
    const { data, error } = await supabase.from('work_orders').insert({
      title, description: form.description||null, priority: form.priority,
      status: 'open', store_id: form.store_id, asset_id: form.asset_id||null,
      category: form.category, vendor_id: form.vendor_id||null,
      assigned_to: form.assigned_to||null, created_by: profile.id,
      scheduled_date: form.scheduled_date||null, duration_hours: form.duration_hours||1,
      schedule_locked: !!form.scheduled_date,   // a date picked by hand is kept; otherwise auto-plan places it
    }).select().single()
    if (!(error && Object.keys(error).length) && data) {
      clearDraft(); setShowForm(false); setForm(EMPTY); fetchAll()
      navigate(isAdmin || profile?.role === 'operations' ? '/schedule' : `/work-orders/${data.id}`)
    }
    else alert('Error: ' + (error?.message || 'Could not create the work order'))
    setSaving(false)
  }

  // Status change from the list: same rules as the work order page, so every screen stays consistent
  async function updateStatus(id, status, e) {
    if (e) e.stopPropagation()
    const wo = wos.find(w => w.id === id)
    if (!wo || wo.status === status) return
    if (status === 'closed') {            // closing needs the store manager's signature
      alert('To close a job, the store manager must sign. Opening the work order…')
      return navigate(`/work-orders/${id}`)
    }
    if (wo.status === 'closed') {
      if (!isAdmin) { alert('Only an admin can re-open a closed job.'); return fetchAll(true) }
      if (!window.confirm('This job is closed and signed. Re-open it?')) return fetchAll(true)
    }
    let reason = null
    if (status === 'on_hold') {
      reason = window.prompt('Reason for putting this job on hold:')
      if (!reason) return fetchAll(true)
    }
    const now = new Date().toISOString()
    const patch = { status, updated_at: now }
    if (status === 'travelling') patch.trip_started_at = now
    if (status === 'arrived')    patch.arrived_at = now
    if (status === 'in_progress' && !wo.work_started_at) patch.work_started_at = now
    if (status === 'completed')  patch.completed_at = now
    if (status === 'on_hold')    patch.hold_reason = reason
    if (wo.status === 'closed')  { patch.closed_at = null; patch.signed_at = null; patch.signed_by = null; patch.signature_url = null }
    const { error } = await supabase.from('work_orders').update(patch).eq('id', id)
    if (error && Object.keys(error).length) alert('Error: ' + error.message)
    else supabase.from('wo_updates').insert({ work_order_id: id, user_id: profile.id, type:'status_change',
      content: `Status changed to ${status}${reason ? ' — ' + reason : ''} (from work order list)` }).then(() => {}, () => {})
    fetchAll(true)
  }

  // ── Derived filter options ──────────────────────────────────────────────
  const uniqueVendors = [...new Set(
    wos.map(w => w.vendor_name).filter(Boolean)
  )].sort()

  const uniqueCategories = [...new Set(
    wos.map(w => w.category).filter(Boolean)
  )].sort()

  // ── FILTER ──
  const filtered = wos.filter(w => {
    if (search && !w.title?.toLowerCase().includes(search.toLowerCase()) &&
        !w.stores?.name?.toLowerCase().includes(search.toLowerCase()) &&
        !w.vendor_name?.toLowerCase().includes(search.toLowerCase())) return false
    if (filterStatus !== 'all' && w.status !== filterStatus) return false
    if (filterPriority !== 'all' && w.priority !== filterPriority) return false
    if (filterTech !== 'all') {
      if (filterTech === 'unassigned' && w.assigned_to) return false
      if (filterTech !== 'unassigned' && w.assigned_to !== filterTech && !(w.helper_ids || []).includes(filterTech)) return false
    }
    if (filterStore !== 'all' && w.store_id !== filterStore) return false
    if (filterVendor !== 'all' && w.vendor_name !== filterVendor) return false   // ← NEW
    if (filterCategory !== 'all' && w.category !== filterCategory) return false  // ← NEW
    if (filterSla !== 'all') { const st = slaState(w); if (filterSla === 'breached' ? st !== 'breached' : st !== 'warning') return false }
    if (filterDateFrom) {
      const created = new Date(w.created_at)
      if (created < new Date(filterDateFrom)) return false
    }
    if (filterDateTo) {
      const created = new Date(w.created_at)
      const to = new Date(filterDateTo); to.setHours(23,59,59)
      if (created > to) return false
    }
    return true
  })

  // Summary counts
  const counts = {
    total:      wos.length,
    open:       wos.filter(w=>w.status==='open').length,
    inProgress: wos.filter(w=>w.status==='in_progress').length,
    onHold:     wos.filter(w=>w.status==='on_hold').length,
    completed:  wos.filter(w=>['completed','closed'].includes(w.status)).length,
    assigned:   wos.filter(w=>w.assigned_to).length,
    breached:   wos.filter(w=>slaState(w)==='breached').length,
    atRisk:     wos.filter(w=>slaState(w)==='warning').length,
  }

  const activeFilters = [filterStatus,filterPriority,filterTech,filterStore,filterVendor,filterCategory,filterDateFrom,filterDateTo,filterSla]
    .filter(f=>f&&f!=='all').length

  const subcategories = form.category ? Object.keys(CATEGORIES[form.category]?.subcategories || {}) : []
  const faults = form.subcategory ? CATEGORIES[form.category]?.subcategories[form.subcategory]?.faults || [] : []
  const suggestedPriority = form.fault ? faults.find(f => f.name === form.fault)?.priority : null
  // Priority comes from the fault; only an admin may change it (from FBOS R490)
  const canSetPriority = isAdmin
  // Open jobs at the same store for the same asset, or the same fault (from FBOS duplicate guard)
  const draftTitle = form.fault ? `${form.category} — ${form.subcategory} — ${form.fault}` : ''
  const duplicates = form.store_id ? wos.filter(w =>
    w.store_id === form.store_id && !['completed','closed'].includes(w.status) &&
    ((form.asset_id && w.asset_id === form.asset_id) || (draftTitle && w.title === draftTitle))
  ) : []
  const canSave = form.category && form.subcategory && form.fault && form.priority && form.store_id

  const inp = { background:'var(--input-bg)', border:'1px solid var(--border)', borderRadius:8, padding:'8px 12px', color:'var(--text)', fontSize:13, width:'100%', boxSizing:'border-box', outline:'none' }
  const sel = { ...inp, cursor:'pointer' }

  return (
    <div style={{ fontFamily:"'Inter Variable', 'Inter', sans-serif" }}>

      {/* ── HEADER ── */}
      <PageHeader title={isVendor ? 'My Jobs' : 'Work Orders'}
        subtitle={<>{filtered.length} of {wos.length} shown{activeFilters > 0 && ` · ${activeFilters} filter${activeFilters>1?'s':''} active`}</>}>
        <Btn icon={Download} onClick={() => exportToExcel(filtered)}>Export Excel</Btn>
        {!isVendor && <Btn kind="primary" icon={Plus} onClick={() => setShowForm(true)}>New work order</Btn>}
      </PageHeader>

      {/* ── SUMMARY CARDS ── */}
      <StatTiles min={118} items={[
        { label:'Total',       value: counts.total,      active: filterStatus==='all' && filterTech==='all' && filterSla==='all', onClick: () => { setFilterStatus('all'); setFilterTech('all'); setFilterSla('all') } },
        { label:'Open',        value: counts.open,       dot:'#C98A1B', active: filterStatus==='open',        onClick: () => setFilterStatus(f => f === 'open' ? 'all' : 'open') },
        { label:'In progress', value: counts.inProgress, dot:'#16805F', active: filterStatus==='in_progress', onClick: () => setFilterStatus(f => f === 'in_progress' ? 'all' : 'in_progress') },
        { label:'On hold',     value: counts.onHold,     dot:'#C2302F', active: filterStatus==='on_hold',     onClick: () => setFilterStatus(f => f === 'on_hold' ? 'all' : 'on_hold') },
        { label:'At risk',     value: counts.atRisk,     dot:'#C98A1B', sub:'75%+ of SLA used', active: filterSla==='risk',     onClick: () => setFilterSla(f => f === 'risk' ? 'all' : 'risk') },
        { label:'Breached',    value: counts.breached,   dot:'#C2302F', sub:'past SLA, still open', active: filterSla==='breached', onClick: () => setFilterSla(f => f === 'breached' ? 'all' : 'breached') },
        { label:'Completed',   value: counts.completed,  dot:'#9A9488', active: filterStatus==='completed',   onClick: () => setFilterStatus(f => f === 'completed' ? 'all' : 'completed') },
        { label:'Unassigned',  value: wos.length - counts.assigned, active: filterTech==='unassigned', onClick: () => setFilterTech(f => f === 'unassigned' ? 'all' : 'unassigned') },
      ]}/>

      {/* ── FILTER BAR ── */}
      <div style={{ background:'var(--card-bg)', border:'1px solid var(--border)', borderRadius:12, padding:16, marginBottom:16 }}>
        <div style={{ display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ position:'relative', width:280, maxWidth:'100%' }}>
            <Search size={16} strokeWidth={1.75} color="var(--text3)" style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)' }}/>
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search title, store, vendor…"
              style={{ ...inp, width:'100%', paddingLeft:34 }}/>
          </div>

          <button onClick={() => setShowFilters(f => !f)}
            style={{ background: activeFilters > 0 ? 'var(--green-bg)' : 'var(--bg3)', color: activeFilters > 0 ? 'var(--green)' : 'var(--text2)', border:`1px solid ${activeFilters > 0 ? 'var(--green)' : 'var(--border)'}`, borderRadius:8, padding:'8px 14px', fontSize:13, cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}>
            <SlidersHorizontal size={15} strokeWidth={1.75}/> Filters {activeFilters > 0 && <span style={{ background:'var(--green)', color:'white', borderRadius:10, padding:'1px 6px', fontSize:11 }}>{activeFilters}</span>}
          </button>

          {activeFilters > 0 && (
            <button onClick={() => { setFilterStatus('all'); setFilterPriority('all'); setFilterTech('all'); setFilterStore('all'); setFilterVendor('all'); setFilterCategory('all'); setFilterDateFrom(''); setFilterDateTo(''); setFilterSla('all') }}
              style={{ background:'transparent', color:'var(--red)', border:'1px solid var(--red)', borderRadius:8, padding:'8px 12px', fontSize:12, cursor:'pointer', display:'flex', alignItems:'center', gap:5 }}>
              <X size={14}/> Clear all
            </button>
          )}

          <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:12 }}>
            <span style={{ color:'var(--text3)', fontSize:12 }}>{filtered.length} result{filtered.length !== 1 ? 's' : ''}</span>
            <div role="radiogroup" aria-label="View" style={{ display:'flex', gap:2, background:'var(--bg3)', border:'1px solid var(--border)', borderRadius:9, padding:2 }}>
              {[['list','List',List],['board','Board',Columns3]].map(([v,l,I]) => (
                <button key={v} role="radio" aria-checked={view===v} onClick={() => pickView(v)}
                  style={{ display:'flex', alignItems:'center', gap:6, border:'none', borderRadius:7, padding:'6px 11px', cursor:'pointer', fontSize:12.5, fontWeight: view===v ? 600 : 500,
                    background: view===v ? 'var(--card-bg)' : 'transparent', color: view===v ? 'var(--text)' : 'var(--text3)', boxShadow: view===v ? 'var(--shadow)' : 'none' }}>
                  <I size={15} strokeWidth={1.75}/>{l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Expanded filters */}
        {showFilters && (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(180px,1fr))', gap:10, marginTop:14, paddingTop:14, borderTop:'1px solid var(--border)' }}>
            <div>
              <label style={{ color:'var(--text3)', fontSize:11, display:'block', marginBottom:4 }}>Status</label>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={sel}>
                <option value="all">All statuses</option>
                {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:11, display:'block', marginBottom:4 }}>Priority</label>
              <select value={filterPriority} onChange={e => setFilterPriority(e.target.value)} style={sel}>
                <option value="all">All priorities</option>
                <option value="P1">P1 — Critical</option>
                <option value="P2">P2 — High</option>
                <option value="P3">P3 — Medium</option>
                <option value="P4">P4 — Low</option>
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:11, display:'block', marginBottom:4 }}>Category</label>
              <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)} style={sel}>
                <option value="all">All categories</option>
                {uniqueCategories.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:11, display:'block', marginBottom:4 }}>Vendor / Technician</label>
              <select value={filterVendor} onChange={e => setFilterVendor(e.target.value)} style={sel}>
                <option value="all">All vendors</option>
                {uniqueVendors.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:11, display:'block', marginBottom:4 }}>Technician</label>
              <select value={filterTech} onChange={e => setFilterTech(e.target.value)} style={sel}>
                <option value="all">All technicians</option>
                <option value="unassigned">Unassigned</option>
                {techs.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:11, display:'block', marginBottom:4 }}>Store</label>
              <select value={filterStore} onChange={e => setFilterStore(e.target.value)} style={sel}>
                <option value="all">All stores</option>
                {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:11, display:'block', marginBottom:4 }}>From Date</label>
              <input type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} style={{ ...inp, cursor:'pointer' }}/>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:11, display:'block', marginBottom:4 }}>To Date</label>
              <input type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} style={{ ...inp, cursor:'pointer' }}/>
            </div>
          </div>
        )}
      </div>

      {/* ── NEW WO FORM ── */}
      {showForm && (
        <div style={{ background:'var(--card-bg)', border:'1px solid var(--green)', borderRadius:12, padding:24, marginBottom:20, boxShadow:'0 2px 12px rgba(29,158,117,0.1)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
            <h3 style={{ color:'var(--text)', fontSize:15, fontWeight:600, margin:0 }}>Create New Work Order</h3>
            <button onClick={() => { setShowForm(false); setForm(EMPTY) }} style={{ background:'transparent', border:'none', color:'var(--text3)', cursor:'pointer', fontSize:20 }}>✕</button>
          </div>

          {draftOffer && (
            <div style={{ background:'var(--amber-bg)', border:'1px solid var(--amber)', borderRadius:8, padding:'8px 14px', marginBottom:14, fontSize:12, color:'var(--amber)', display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
              <span>You have an unsent work order from {new Date(draftOffer.at).toLocaleString()}.</span>
              <button onClick={() => { setForm({ ...EMPTY, ...draftOffer.form }); setDraftOffer(null) }} style={{ background:'var(--amber)', color:'white', border:'none', borderRadius:6, padding:'4px 12px', fontSize:12, cursor:'pointer' }}>Restore</button>
              <button onClick={clearDraft} style={{ background:'transparent', color:'var(--amber)', border:'1px solid var(--amber)', borderRadius:6, padding:'4px 12px', fontSize:12, cursor:'pointer' }}>Discard</button>
            </div>
          )}

          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(200px, 1fr))', gap:12, marginBottom:16 }}>
            <div>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>1. Category *</label>
              <select style={sel} value={form.category} onChange={e => handleCategoryChange(e.target.value)}>
                <option value="">Select category</option>
                {Object.entries(CATEGORIES).map(([cat,val]) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>2. Subcategory *</label>
              <select style={{ ...sel, opacity:!form.category?0.5:1 }} value={form.subcategory} onChange={e => handleSubcategoryChange(e.target.value)} disabled={!form.category}>
                <option value="">Select subcategory</option>
                {subcategories.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>3. Fault *</label>
              <select style={{ ...sel, opacity:!form.subcategory?0.5:1 }} value={form.fault} onChange={e => handleFaultChange(e.target.value)} disabled={!form.subcategory}>
                <option value="">Select fault</option>
                {faults.map(f => <option key={f.name} value={f.name}>{f.name}</option>)}
              </select>
            </div>
          </div>

          {form.fault && (
            <div style={{ background:'var(--bg3)', border:'1px solid var(--border)', borderRadius:8, padding:'10px 14px', marginBottom:14, display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
              <span style={{ color:'var(--text3)', fontSize:12 }}>Priority:</span>
              {['P1','P2','P3','P4'].map(p => (
                <button key={p} onClick={() => { if (canSetPriority || p === suggestedPriority) setForm({...form, priority:p}) }}
                  disabled={!canSetPriority && p !== suggestedPriority} title={!canSetPriority && p !== suggestedPriority ? 'Only an admin can change the priority' : ''}
                  style={{ background: form.priority===p ? PRIORITY_COLORS[p].bg : 'transparent', color: form.priority===p ? PRIORITY_COLORS[p].text : 'var(--text3)', border:`1px solid ${form.priority===p ? PRIORITY_COLORS[p].text : 'var(--border)'}`, borderRadius:6, padding:'4px 14px', fontSize:12, fontWeight:600, cursor:'pointer', outline: suggestedPriority===p&&form.priority!==p ? `2px dashed ${PRIORITY_COLORS[p].text}` : 'none' }}>
                  {p}{suggestedPriority===p?' · suggested':''}
                </button>
              ))}
              <span style={{ color:'var(--text3)', fontSize:11 }}>{canSetPriority ? 'Suggested from the fault' : 'Set from the fault — only an admin can change it'}</span>
            </div>
          )}

          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(220px, 1fr))', gap:12, marginBottom:14 }}>
            <div>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>Store *</label>
              <select style={sel} value={form.store_id} onChange={e => setForm({...form, store_id:e.target.value, asset_id:''})}>
                <option value="">Select store</option>
                {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>Asset</label>
              <select style={{ ...sel, opacity:!form.store_id?0.5:1 }} value={form.asset_id} onChange={e => setForm({...form, asset_id:e.target.value})} disabled={!form.store_id}>
                <option value="">Select asset</option>
                {filteredAssets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>Assign Technician</label>
              <select style={sel} value={form.assigned_to} onChange={e => setForm({...form, assigned_to:e.target.value})}>
                <option value="">Unassigned</option>
                {techs.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>Or send to Vendor</label>
              <select style={sel} value={form.vendor_id} onChange={e => setForm({...form, vendor_id:e.target.value})}>
                <option value="">In-house (no vendor)</option>
                {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>Duration</label>
              <select style={sel} value={form.duration_hours} onChange={e => setForm({...form, duration_hours:parseFloat(e.target.value)})}>
                {[0.5,1,1.5,2,3,4,8].map(h => <option key={h} value={h}>{h<1?'30 min':`${h}h`}</option>)}
              </select>
            </div>
            <div style={{ gridColumn:'1/-1' }}>
              <label style={{ color:'var(--text3)', fontSize:12, display:'block', marginBottom:5 }}>Notes</label>
              <input style={inp} value={form.description} onChange={e => setForm({...form, description:e.target.value})} placeholder="Additional details..."/>
            </div>
          </div>

          {duplicates.length > 0 && (
            <div style={{ background:'var(--amber-bg)', border:'1px solid var(--amber)', borderRadius:8, padding:'8px 14px', marginBottom:14, fontSize:12, color:'var(--amber)' }}>
              {duplicates.length === 1 ? 'A similar job is' : `${duplicates.length} similar jobs are`} already open for this store:
              {duplicates.slice(0, 3).map(w => (
                <div key={w.id}><a href={`/work-orders/${w.id}`} onClick={e => { e.preventDefault(); navigate(`/work-orders/${w.id}`) }} style={{ color:'var(--amber)' }}>{w.title}</a> · {STATUS_LABELS[w.status] || w.status}</div>
              ))}
            </div>
          )}

          {form.fault && (
            <div style={{ background:'var(--blue-bg)', border:'1px solid var(--blue)', borderRadius:8, padding:'8px 14px', marginBottom:14, fontSize:12, color:'var(--blue)' }}>
              Title: <strong>{form.category} — {form.subcategory} — {form.fault}</strong>
            </div>
          )}

          <div style={{ display:'flex', gap:10 }}>
            <button onClick={handleSave} disabled={saving||!canSave}
              style={{ background:saving||!canSave?'#ccc':'#16805F', color:saving||!canSave?'#999':'white', border:'none', borderRadius:8, padding:'10px 20px', fontSize:13, fontWeight:500, cursor:saving||!canSave?'not-allowed':'pointer' }}>
              {saving ? 'Creating…' : 'Create & go to dispatch board'}
            </button>
            <button onClick={() => { setShowForm(false); setForm(EMPTY) }}
              style={{ background:'transparent', color:'var(--text2)', border:'1px solid var(--border)', borderRadius:8, padding:'10px 16px', fontSize:13, cursor:'pointer' }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {view === 'board' && !loading && <Board list={filtered} onOpen={id => navigate(`/work-orders/${id}`)}/>}

      {/* ── TABLE ── */}
      {view === 'list' && (
      <div style={{ background:'var(--card-bg)', border:'1px solid var(--border)', borderRadius:14, overflowX:'auto' }}>
        {loading ? (
          <div style={{ padding:48, textAlign:'center', color:'var(--text3)' }}>Loading work orders...</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding:48, textAlign:'center', color:'var(--text3)' }}>
            <ClipboardList size={30} strokeWidth={1.5} color="var(--gold-text)" style={{ marginBottom:8 }}/>
            No work orders match your filters
          </div>
        ) : (
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr>
                {['#','Priority','Category','Title / Description','Store','Vendor / Tech','Assigned To','Status','Scheduled','Created','SLA'].map(h => (
                  <th key={h} style={{ ...TH, padding:'11px 14px' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((wo, i) => (
                <tr key={wo.id}
                  onClick={() => navigate(`/work-orders/${wo.id}`)}
                  style={{ borderBottom:'1px solid var(--border)', cursor:'pointer' }}
                  onMouseEnter={e => e.currentTarget.style.background='var(--hover-bg)'}
                  onMouseLeave={e => e.currentTarget.style.background='transparent'}>

                  {/* # */}
                  <td style={{ padding:'11px 14px', color:'var(--text3)', fontSize:12 }}>#{String(i+1).padStart(4,'0')}</td>

                  {/* Priority */}
                  <td style={{ padding:'11px 14px' }}>
                    <Pill dot={P_DOT[wo.priority]}>{wo.priority}</Pill>
                  </td>

                  {/* Category ← NEW */}
                  <td style={{ padding:'11px 14px', whiteSpace:'nowrap' }}>
                    {wo.category ? (
                      <span style={{ color:'var(--text2)', fontSize:12 }}>{wo.category}</span>
                    ) : <span style={{ color:'var(--text3)', fontSize:11 }}>—</span>}
                  </td>

                  {/* Title */}
                  <td style={{ padding:'11px 14px', color:'var(--text)', fontSize:13, maxWidth:260 }}>
                    <div style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{wo.title}</div>
                    {wo.assets?.name && <div style={{ color:'var(--text3)', fontSize:11, marginTop:2 }}>{wo.assets.name}</div>}
                    {wo.source_ref && <div style={{ color:'var(--text3)', fontSize:10, marginTop:1, opacity:0.6 }}>{wo.source_ref}</div>}
                  </td>

                  {/* Store */}
                  <td style={{ padding:'11px 14px', color:'var(--text2)', fontSize:12, whiteSpace:'nowrap' }}>{wo.stores?.name || '—'}</td>

                  {/* Vendor / Tech ← NEW */}
                  <td style={{ padding:'11px 14px', fontSize:12 }}>
                    {wo.vendor_name ? (
                      <span style={{ color:'var(--text2)', fontSize:12, fontWeight:500, whiteSpace:'nowrap' }}>{wo.vendor_name}</span>
                    ) : (
                      <span style={{ color:'var(--text3)', fontSize:11 }}>—</span>
                    )}
                  </td>

                  {/* Assigned To */}
                  <td style={{ padding:'11px 14px', fontSize:12 }}>
                    {wo.tech_name ? (
                      <span style={{ color:'var(--text)', fontSize:12.5, fontWeight:500, whiteSpace:'nowrap' }}>{wo.tech_name}</span>
                    ) : (
                      <span style={{ color:'var(--text3)', fontSize:11 }}>Unassigned</span>
                    )}
                  </td>

                  {/* Status */}
                  <td style={{ padding:'11px 14px' }}>
                    <select value={wo.status}
                      onChange={e => updateStatus(wo.id, e.target.value, e)}
                      onClick={e => e.stopPropagation()}
                      style={{ background:'var(--input-bg)', border:'1px solid var(--border)', borderRadius:6, padding:'4px 8px', color:'var(--text)', fontSize:12, cursor:'pointer' }}>
                      {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                    </select>
                  </td>

                  {/* Scheduled */}
                  <td style={{ padding:'11px 14px', fontSize:11, whiteSpace:'nowrap', color: wo.scheduled_date ? 'var(--text)' : 'var(--text3)' }}>
                    {wo.scheduled_date
                      ? <>{new Date(wo.scheduled_date + 'T00:00:00').toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short' })}{wo.scheduled_time ? ' · ' + wo.scheduled_time.slice(0,5) : ''}</>
                      : '—'}
                  </td>

                  {/* Created */}
                  <td style={{ padding:'11px 14px', color:'var(--text3)', fontSize:11, whiteSpace:'nowrap' }}>
                    {new Date(wo.created_at).toLocaleDateString()}
                  </td>

                  {/* SLA */}
                  <td style={{ padding:'11px 14px', minWidth:150 }}>
                    <SLABadge priority={wo.priority} createdAt={wo.created_at} status={wo.status} dueAt={wo.sla_due_at}/>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      )}

      {/* Footer count */}
      {view === 'list' && filtered.length > 0 && (
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:12, color:'var(--text3)', fontSize:12 }}>
          <span>Showing {filtered.length} of {wos.length} work orders</span>
          <button onClick={() => exportToExcel(filtered)}
            style={{ background:'transparent', color:'var(--green)', border:'none', fontSize:12, cursor:'pointer', textDecoration:'underline', fontWeight:600 }}>
            Export {filtered.length} rows to Excel
          </button>
        </div>
      )}
    </div>
  )
}
