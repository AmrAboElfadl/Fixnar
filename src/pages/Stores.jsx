import { useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import QRLabels from '../components/QRLabels'
import { useNavigate } from 'react-router-dom'

// ── Auto-schedule config ──
// Higher priority = scheduled sooner. Days to push out the scheduled date from today.
const SCHED_PUSH_DAYS = { P1: 0, P2: 0, P3: 1, P4: 3 }
const SCHED_DURATION  = { P1: 1, P2: 1, P3: 1, P4: 1 } // hours blocked on board (default 1h, adjustable later)
const WORK_START = 9, WORK_END = 18

// Move a date into the next valid working slot (Mon–Sat, 9am–6pm, Sunday off)
// (the server's auto-plan then places the job properly on the dispatch board)
function nextWorkingSlot(date) {
  const d = new Date(date)
  if (d.getDay() === 0) { d.setDate(d.getDate() + 1); d.setHours(WORK_START, 0, 0, 0) }
  if (d.getHours() < WORK_START) d.setHours(WORK_START, 0, 0, 0)
  if (d.getHours() >= WORK_END) {
    d.setDate(d.getDate() + 1); d.setHours(WORK_START, 0, 0, 0)
    while (d.getDay() === 0) d.setDate(d.getDate() + 1)
  }
  return d
}

// Given a priority, return { scheduled_date 'YYYY-MM-DD', scheduled_time 'HH:MM', duration_hours }
function autoSchedule(priority) {
  const push = SCHED_PUSH_DAYS[priority] ?? 1
  let base = new Date()
  base.setDate(base.getDate() + push)
  const slot = nextWorkingSlot(base)
  const yyyy = slot.getFullYear()
  const mm = String(slot.getMonth() + 1).padStart(2, '0')
  const dd = String(slot.getDate()).padStart(2, '0')
  const hh = String(slot.getHours()).padStart(2, '0')
  const mi = String(slot.getMinutes()).padStart(2, '0')
  return {
    scheduled_date: `${yyyy}-${mm}-${dd}`,
    scheduled_time: `${hh}:${mi}`,
    duration_hours: SCHED_DURATION[priority] ?? 1,
  }
}

const FIELDS = [
  { key:'name',          label:'Store Name *',    type:'text',   col:2 },
  { key:'address',       label:'Address',          type:'text',   col:2 },
  { key:'city',          label:'City',             type:'text',   col:1 },
  { key:'manager_name',  label:'Manager Name',     type:'text',   col:1 },
  { key:'phone',         label:'Phone',            type:'tel',    col:1 },
  { key:'email',         label:'Email',            type:'email',  col:1 },
  { key:'latitude',      label:'Latitude',         type:'text',   col:1 },
  { key:'longitude',     label:'Longitude',        type:'text',   col:1 },
  { key:'opening_hours', label:'Opening Hours',    type:'text',   col:1 },
  { key:'notes',         label:'Notes',            type:'text',   col:2 },
]

const EMPTY = { name:'', address:'', city:'', manager_name:'', phone:'', email:'', latitude:'', longitude:'', opening_hours:'', notes:'' }

const PRIORITY_COLOR = { P1:'#C2302F', P2:'#C98A1B', P3:'#6B8573', P4:'#16805F' }
const STATUS_COLOR = {
  open:        { bg:'#FBEAE8', text:'#B42E2D', label:'Open' },
  in_progress: { bg:'#FBF2E2', text:'#8F5A06', label:'In Progress' },
  on_hold:     { bg:'#ECEFF1', text:'#455A64', label:'On Hold' },
  closed:      { bg:'#E8F0EB', text:'#0F5A43', label:'Closed' },
}
const ASSET_STATUS_COLOR = {
  operational: { bg:'#E8F0EB', text:'#0F5A43' },
  maintenance: { bg:'#FBF2E2', text:'#8F5A06' },
  inactive:    { bg:'#ECEFF1', text:'#455A64' },
  retired:     { bg:'#FBEAE8', text:'#B42E2D' },
}
const CAT_ICON = {
  'Kitchen Equipment':'', 'Office Equipment':'', 'Furniture & Fittings':'',
  'Operational Equipment':'', 'Vehicles':'', 'HVAC':'', 'Electrical':'', 'Plumbing':'',
}
const AED = (n) => `AED ${Number(n||0).toLocaleString(undefined,{minimumFractionDigits:0, maximumFractionDigits:2})}`

// ── Work order category → subcategory → faults (with suggested priority) ──
const CATEGORIES = {
  'HVAC': { icon:'', subcategories: {
    'Air Conditioning': { faults:[
      { name:'Not Cooling', priority:'P2' }, { name:'Water Leaking', priority:'P2' },
      { name:'Strange Noise', priority:'P3' }, { name:'Unit Not Starting', priority:'P1' },
      { name:'Filter Clogged', priority:'P3' }, { name:'Remote Not Working', priority:'P4' } ] },
    'Exhaust System': { faults:[
      { name:'Fan Not Working', priority:'P1' }, { name:'Excessive Noise', priority:'P2' },
      { name:'Weak Airflow', priority:'P2' }, { name:'Motor Fault', priority:'P1' },
      { name:'Belt Broken', priority:'P2' } ] },
    'Ventilation': { faults:[
      { name:'Duct Blocked', priority:'P2' }, { name:'Damper Stuck', priority:'P3' },
      { name:'Grille Damaged', priority:'P4' } ] } } },
  'Plumbing': { icon:'', subcategories: {
    'Drainage': { faults:[
      { name:'Drain Blocked', priority:'P1' }, { name:'Slow Drainage', priority:'P2' },
      { name:'Bad Odor', priority:'P2' }, { name:'Grease Trap Full', priority:'P1' },
      { name:'Overflow', priority:'P1' } ] },
    'Water Supply': { faults:[
      { name:'No Water', priority:'P1' }, { name:'Low Pressure', priority:'P2' },
      { name:'Pipe Leaking', priority:'P1' }, { name:'Tap Dripping', priority:'P4' } ] },
    'Grease Trap': { faults:[
      { name:'Needs Cleaning', priority:'P2' }, { name:'Overflow', priority:'P1' },
      { name:'Bad Odor', priority:'P2' } ] } } },
  'Electrical': { icon:'', subcategories: {
    'Lighting': { faults:[
      { name:'Light Not Working', priority:'P3' }, { name:'Flickering', priority:'P3' },
      { name:'Bulb Replacement', priority:'P4' }, { name:'Emergency Light Fault', priority:'P1' } ] },
    'Power': { faults:[
      { name:'No Power', priority:'P1' }, { name:'Tripping Breaker', priority:'P1' },
      { name:'Socket Not Working', priority:'P3' }, { name:'Voltage Fluctuation', priority:'P2' } ] },
    'Generator': { faults:[
      { name:'Not Starting', priority:'P1' }, { name:'Low Fuel', priority:'P2' },
      { name:'Overheating', priority:'P1' }, { name:'Service Due', priority:'P3' } ] } } },
  'Kitchen Equipment': { icon:'', subcategories: {
    'Cooking Equipment': { faults:[
      { name:'Not Heating', priority:'P1' }, { name:'Gas Leak', priority:'P1' },
      { name:'Temperature Issue', priority:'P2' }, { name:'Ignition Fault', priority:'P2' } ] },
    'Refrigeration': { faults:[
      { name:'Not Cooling', priority:'P1' }, { name:'Temperature High', priority:'P1' },
      { name:'Door Seal Broken', priority:'P3' }, { name:'Ice Build Up', priority:'P2' },
      { name:'Compressor Noise', priority:'P2' } ] },
    'Dishwasher': { faults:[
      { name:'Not Starting', priority:'P2' }, { name:'Not Draining', priority:'P2' },
      { name:'Water Leaking', priority:'P1' }, { name:'Poor Cleaning', priority:'P3' } ] } } },
  'Fire & Safety': { icon:'', subcategories: {
    'Fire Suppression': { faults:[
      { name:'System Fault', priority:'P1' }, { name:'Nozzle Blocked', priority:'P1' },
      { name:'Pressure Low', priority:'P1' }, { name:'Service Due', priority:'P2' } ] },
    'Fire Alarm': { faults:[
      { name:'False Alarm', priority:'P2' }, { name:'Detector Fault', priority:'P1' },
      { name:'Panel Error', priority:'P1' }, { name:'Battery Low', priority:'P2' } ] },
    'Emergency Exit': { faults:[
      { name:'Door Blocked', priority:'P1' }, { name:'Sign Not Lit', priority:'P2' },
      { name:'Lock Fault', priority:'P1' } ] } } },
  'Civil & Structure': { icon:'', subcategories: {
    'Flooring': { faults:[
      { name:'Tile Broken', priority:'P3' }, { name:'Floor Slippery', priority:'P2' },
      { name:'Water Seepage', priority:'P2' } ] },
    'Walls & Ceiling': { faults:[
      { name:'Paint Peeling', priority:'P4' }, { name:'Crack in Wall', priority:'P3' },
      { name:'Ceiling Damaged', priority:'P2' }, { name:'Water Stain', priority:'P3' } ] },
    'Doors & Windows': { faults:[
      { name:'Door Not Closing', priority:'P3' }, { name:'Lock Broken', priority:'P2' },
      { name:'Glass Cracked', priority:'P3' }, { name:'Hinge Broken', priority:'P3' } ] } } },
  'Pest Control': { icon:'', subcategories: {
    'Infestation': { faults:[
      { name:'Cockroach Sighting', priority:'P1' }, { name:'Rodent Activity', priority:'P1' },
      { name:'Fly Infestation', priority:'P2' }, { name:'Ant Infestation', priority:'P3' } ] },
    'Preventive': { faults:[
      { name:'Scheduled Treatment', priority:'P3' }, { name:'Bait Station Check', priority:'P4' } ] } } },
  'LPG & Gas': { icon:'', subcategories: {
    'Gas System': { faults:[
      { name:'Gas Leak', priority:'P1' }, { name:'Low Pressure', priority:'P1' },
      { name:'Valve Fault', priority:'P1' }, { name:'Meter Issue', priority:'P2' },
      { name:'Service Due', priority:'P3' } ] } } },
  'General': { icon:'', subcategories: {
    'Other': { faults:[
      { name:'Inspection', priority:'P3' }, { name:'Repair', priority:'P3' },
      { name:'Replacement', priority:'P3' }, { name:'Other Issue', priority:'P3' } ] } } },
}

import StoreDocuments from '../components/StoreDocuments'
import { AssetForm, EMPTY_ASSET } from './AssetRegister'
import { CircleCheck, Map, Pencil, Trash2, TriangleAlert } from 'lucide-react'

export default function Stores() {
  const { profile } = useAuth()
  const navigate    = useNavigate()
  const isAdmin     = profile?.role === 'admin'
  const isStaffUser = ['admin','operations'].includes(profile?.role)
  const [docCount,  setDocCount]  = useState(0)
  const [addAsset,  setAddAsset]  = useState(null)

  const [stores,   setStores]   = useState([])
  const [woCounts, setWoCounts] = useState({})
  const [loading,  setLoading]  = useState(true)
  const [search,   setSearch]   = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing,  setEditing]  = useState(null)
  const [form,     setForm]     = useState(EMPTY)
  const [saving,   setSaving]   = useState(false)
  const [msg,      setMsg]      = useState({ text:'', type:'' })
  const [confirmDel, setConfirmDel] = useState(null)
  const [view,     setView]     = useState('grid')

  const [detailStore,   setDetailStore]   = useState(null)
  const [detailTab,     setDetailTab]     = useState('assets')
  const [detailAssets,  setDetailAssets]  = useState([])
  const [detailWOs,     setDetailWOs]     = useState([])
  const [detailLoading, setDetailLoading] = useState(false)

  const [assetSearch,  setAssetSearch]  = useState('')
  const [assetCat,     setAssetCat]     = useState('all')
  const [assetStatus,  setAssetStatus]  = useState('all')
  const [collapsed,    setCollapsed]    = useState({})

  const [selectedAsset,  setSelectedAsset]  = useState(null)
  const [assetWOs,       setAssetWOs]       = useState([])
  const [assetWOLoading, setAssetWOLoading] = useState(false)

  // ── Inline ticket form ──
  const [technicians,  setTechnicians]  = useState([])
  const [ticketAsset,  setTicketAsset]  = useState(null)   // asset the ticket is for (null = closed)
  const [ticketForm,   setTicketForm]   = useState({ category:'', subcategory:'', fault:'', title:'', priority:'P3', description:'' })
  const [ticketSaving, setTicketSaving] = useState(false)
  const [ticketDone,   setTicketDone]   = useState(null)   // created WO id
  const [qrAssets,     setQrAssets]     = useState(null)   // assets to print QR labels for

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    const [storeRes, woRes] = await Promise.all([
      supabase.from('stores').select('*').order('name'),
      supabase.from('work_orders').select('store_id, status').neq('status','closed'),
    ])
    setStores(storeRes.data || [])
    const counts = {}
    ;(woRes.data || []).forEach(wo => { counts[wo.store_id] = (counts[wo.store_id] || 0) + 1 })
    setWoCounts(counts)
    setLoading(false)
  }

  async function openDetail(store) {
    setDetailStore(store)
    setDetailTab('assets')
    setDetailAssets([]); setDetailWOs([])
    setSelectedAsset(null)
    setAssetSearch(''); setAssetCat('all'); setAssetStatus('all'); setCollapsed({})
    setDetailLoading(true)

    const [assetRes, woRes, techRes] = await Promise.all([
      supabase.from('assets')
        .select('id, asset_code, name, category, subcategory, location, serial_number, status, brand, model, purchase_date, notes')
        .eq('store_id', store.id)
        .order('name'),
      supabase.from('work_orders')
        .select('id, title, priority, status, asset_id, created_at, closed_at')
        .eq('store_id', store.id)
        .order('created_at', { ascending:false }),
      supabase.from('profiles').select('id, full_name').eq('role','technician').order('full_name'),
      supabase.from('store_documents').select('id', { count:'exact', head:true }).eq('store_id', store.id),
    ]).then(r => { setDocCount(r[3]?.count || 0); return r })
    if (assetRes.error && Object.keys(assetRes.error).length) console.error('Asset load error:', assetRes.error)
    if (woRes.error && Object.keys(woRes.error).length) console.error('WO load error:', woRes.error)
    setDetailAssets(assetRes.data || [])
    setDetailWOs(woRes.data || [])
    setTechnicians(techRes.data || [])
    setDetailLoading(false)
  }

  function closeDetail() {
    setDetailStore(null); setDetailAssets([]); setDetailWOs([]); setSelectedAsset(null)
  }

  async function openAsset(asset) {
    setSelectedAsset(asset)
    setAssetWOs([])
    setAssetWOLoading(true)
    const { data, error } = await supabase.from('work_orders')
      .select('id, title, priority, status, category, vendor_name, cost, work_update, created_at, completed_at, closed_at, signature_url, photos')
      .eq('asset_id', asset.id)
      .order('created_at', { ascending:false })
    if (error && Object.keys(error).length) console.error('Asset WO load error:', error)
    setAssetWOs(data || [])
    setAssetWOLoading(false)
  }

  // ── Open inline ticket form for an asset ──
  function openTicketForm(asset) {
    setTicketAsset(asset)
    setTicketDone(null)
    // Default category to the asset's category if it exists in our fault tree, else 'General'
    const cat = CATEGORIES[asset.category] ? asset.category : 'General'
    setTicketForm({
      category: cat,
      subcategory: '',
      fault: '',
      title: asset.category ? `${asset.category} — ${asset.name}` : asset.name,
      priority: 'P3',
      description: '',
    })
  }

  function closeTicketForm() {
    setTicketAsset(null)
    setTicketDone(null)
    setTicketSaving(false)
  }

  // When category changes: reset subcategory + fault
  function selectCategory(cat) {
    setTicketForm(f => ({ ...f, category:cat, subcategory:'', fault:'' }))
  }
  // When subcategory changes: reset fault
  function selectSubcategory(sub) {
    setTicketForm(f => ({ ...f, subcategory:sub, fault:'' }))
  }
  // Priority comes from the fault; only an admin may pick another (same rule as Work Orders + fx10 guard)
  const faultPri = CATEGORIES[ticketForm.category]?.subcategories[ticketForm.subcategory]?.faults
    .find(x => x.name === ticketForm.fault)?.priority || 'P3'

  // When fault changes: auto-set priority + build title
  function selectFault(faultName) {
    setTicketForm(f => {
      const faultObj = CATEGORIES[f.category]?.subcategories[f.subcategory]?.faults
        .find(x => x.name === faultName)
      const pr = faultObj?.priority || f.priority
      const assetName = ticketAsset?.name || ''
      const title = [f.category, f.subcategory, faultName].filter(Boolean).join(' — ')
        + (assetName ? ` (${assetName})` : '')
      return { ...f, fault:faultName, priority:pr, title }
    })
  }

  // ── Create the work order: auto-assign + auto-schedule ──
  async function createTicket() {
    if (!ticketForm.title.trim()) return flash('Ticket title is required', 'error')
    setTicketSaving(true)

    const techId = technicians[0]?.id || null   // auto-assign to first technician
    const priority = isAdmin ? ticketForm.priority : faultPri
    const sched  = autoSchedule(priority)

    const payload = {
      title: ticketForm.title.trim(),
      description: ticketForm.description.trim() || null,
      priority,
      status: 'open',
      store_id: detailStore.id,
      asset_id: ticketAsset.id,
      category: ticketForm.category || ticketAsset.category || null,
      assigned_to: techId,
      created_by: profile?.id || null,
      scheduled_date: sched.scheduled_date,
      scheduled_time: sched.scheduled_time,
      duration_hours: sched.duration_hours,
    }

    const { data, error } = await supabase.from('work_orders').insert(payload).select('id').single()

    if (error && Object.keys(error).length) {
      console.error('Create ticket error:', error)
      flash('' + (error.message || 'Could not create ticket'), 'error')
      setTicketSaving(false)
      return
    }

    setTicketDone(data?.id || true)
    setTicketSaving(false)

    // Refresh asset service history + store WO list in the background
    if (selectedAsset && selectedAsset.id === ticketAsset.id) openAsset(selectedAsset)
    supabase.from('work_orders')
      .select('id, title, priority, status, asset_id, created_at, closed_at')
      .eq('store_id', detailStore.id)
      .order('created_at', { ascending:false })
      .then(({ data }) => { if (data) setDetailWOs(data) })
  }

  const flashTimer = useRef(null)
  function flash(text, type='success') {
    if (flashTimer.current) clearTimeout(flashTimer.current)
    setMsg({ text, type })
    flashTimer.current = setTimeout(() => setMsg({ text:'', type:'' }), 4000)
  }

  function openNew() { setEditing(null); setForm(EMPTY); setShowForm(true) }
  function openEdit(store) { setEditing(store); setForm({ ...EMPTY, ...store }); setShowForm(true) }

  async function save() {
    if (!form.name.trim()) return flash('Store name is required', 'error')
    setSaving(true)
    const payload = { ...form }
    if (!payload.latitude) delete payload.latitude
    if (!payload.longitude) delete payload.longitude
    const { error } = editing
      ? await supabase.from('stores').update(payload).eq('id', editing.id)
      : await supabase.from('stores').insert(payload)
    if (error && Object.keys(error).length) flash('' + (error.message || 'Could not save'), 'error')
    else { flash(editing ? 'Store updated' : 'Store added'); setShowForm(false); loadAll() }
    setSaving(false)
  }

  async function deleteStore(store) {
    setSaving(true)
    const { error } = await supabase.from('stores').delete().eq('id', store.id)
    if (error && Object.keys(error).length) flash('' + (error.message || 'Could not save'), 'error')
    else flash(`"${store.name}" deleted`)
    setConfirmDel(null); loadAll(); setSaving(false)
  }

  const filtered = stores.filter(s =>
    s.name?.toLowerCase().includes(search.toLowerCase()) ||
    s.city?.toLowerCase().includes(search.toLowerCase()) ||
    s.manager_name?.toLowerCase().includes(search.toLowerCase())
  )

  const assetCategories = [...new Set(detailAssets.map(a => a.category).filter(Boolean))].sort()
  const filteredAssets = detailAssets.filter(a => {
    if (assetCat !== 'all' && a.category !== assetCat) return false
    if (assetStatus !== 'all' && (a.status || 'operational') !== assetStatus) return false
    if (assetSearch) {
      const q = assetSearch.toLowerCase()
      const hay = [a.name, a.brand, a.model, a.serial_number, a.subcategory, a.location].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
  const grouped = {}
  filteredAssets.forEach(a => {
    const cat = a.category || 'Uncategorized'
    const sub = a.subcategory || '—'
    if (!grouped[cat]) grouped[cat] = {}
    if (!grouped[cat][sub]) grouped[cat][sub] = []
    grouped[cat][sub].push(a)
  })

  const breakdownCount  = assetWOs.length
  const totalRepairCost = assetWOs.reduce((sum, wo) => sum + Number(wo.cost || 0), 0)

  function renderDrawerBody() {
    if (selectedAsset) {
      const sc = ASSET_STATUS_COLOR[selectedAsset.status] || ASSET_STATUS_COLOR.operational
      return (
        <div>
          <button onClick={() => setSelectedAsset(null)} style={{ background:'none', border:'none', color:'var(--green)', fontSize:13, fontWeight:600, cursor:'pointer', padding:0, marginBottom:16 }}>← Back to assets</button>

          <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, padding:18 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:10 }}>
              <div>
                <div style={{ fontSize:18, fontWeight:700 }}>{selectedAsset.name}</div>
                <div style={{ fontSize:12, color:'var(--text3)', marginTop:3 }}>
                  {[CAT_ICON[selectedAsset.category], selectedAsset.category, selectedAsset.subcategory].filter(Boolean).join(' · ')}
                </div>
              </div>
              <span style={{ background:sc.bg, color:sc.text, borderRadius:20, padding:'3px 12px', fontSize:11, fontWeight:700, textTransform:'capitalize', flexShrink:0 }}>{selectedAsset.status || 'operational'}</span>
            </div>

            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginTop:16 }}>
              <Spec label="Brand"         value={selectedAsset.brand}/>
              <Spec label="Model"         value={selectedAsset.model}/>
              <Spec label="Serial No."    value={selectedAsset.serial_number}/>
              <Spec label="Location"      value={selectedAsset.location}/>
              <Spec label="Purchase Date" value={selectedAsset.purchase_date ? new Date(selectedAsset.purchase_date).toLocaleDateString() : null}/>
              <Spec label="Category"      value={selectedAsset.category}/>
            </div>
            {selectedAsset.notes && (
              <div style={{ marginTop:12, fontSize:13, color:'var(--text2)', background:'var(--bg)', border:'1px solid var(--border)', borderRadius:8, padding:'10px 12px' }}>{selectedAsset.notes}</div>
            )}
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginTop:14 }}>
            <StatCard label="No. of Breakdowns" value={breakdownCount} accent="#C2302F"/>
            <StatCard label="Total Repair Cost" value={AED(totalRepairCost)} accent="#16805F"/>
          </div>

          <button onClick={() => setQrAssets([selectedAsset])}
            style={{ width:'100%', marginTop:14, padding:'10px', background:'var(--surface)', color:'var(--text)', border:'1px solid var(--border)', borderRadius:9, fontSize:13, fontWeight:600, cursor:'pointer' }}>
            Print QR label for this asset
          </button>
          <button onClick={() => openTicketForm(selectedAsset)}
            style={{ width:'100%', marginTop:8, padding:'10px', background:'var(--green)11', color:'var(--green)', border:'1px solid var(--green)44', borderRadius:9, fontSize:13, fontWeight:600, cursor:'pointer' }}>
            + Open New Ticket for this Asset
          </button>

          <h4 style={{ margin:'22px 0 12px', fontSize:14, fontWeight:700 }}>Service History / Reports</h4>
          {assetWOLoading ? (
            <div style={{ textAlign:'center', padding:30, color:'var(--text3)' }}>Loading service history…</div>
          ) : assetWOs.length === 0 ? (
            <Empty>No service reports yet — this asset has had no work orders.</Empty>
          ) : (
            <div style={{ display:'grid', gap:10 }}>
              {assetWOs.map(wo => {
                const st = STATUS_COLOR[wo.status] || STATUS_COLOR.open
                return (
                  <div key={wo.id} onClick={() => { closeDetail(); navigate(`/work-orders/${wo.id}`) }}
                    style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:'12px 14px', cursor:'pointer' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:8 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
                        <span style={{ width:8, height:8, borderRadius:'50%', background:PRIORITY_COLOR[wo.priority]||'#888', flexShrink:0 }}/>
                        <span style={{ fontWeight:600, fontSize:13, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{wo.title}</span>
                      </div>
                      <span style={{ background:st.bg, color:st.text, borderRadius:20, padding:'2px 10px', fontSize:11, fontWeight:700, flexShrink:0 }}>{st.label}</span>
                    </div>
                    {wo.work_update && (
                      <div style={{ fontSize:12, color:'var(--text2)', marginTop:6, lineHeight:1.5 }}>{wo.work_update}</div>
                    )}
                    <div style={{ display:'flex', flexWrap:'wrap', gap:10, marginTop:8, fontSize:12, color:'var(--text3)' }}>
                      {wo.vendor_name && <span>{wo.vendor_name}</span>}
                      {wo.category && <span>{wo.category}</span>}
                      {Number(wo.cost) > 0 && <span style={{ color:'var(--green)', fontWeight:700 }}>{AED(wo.cost)}</span>}
                      {wo.created_at && <span>{new Date(wo.created_at).toLocaleDateString()}</span>}
                      {wo.completed_at && <span>{new Date(wo.completed_at).toLocaleDateString()}</span>}
                      {wo.signature_url && <span>Signed</span>}
                      {Array.isArray(wo.photos) && wo.photos.length > 0 && <span>{wo.photos.length}</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )
    }

    if (detailLoading) {
      return <div style={{ textAlign:'center', padding:40, color:'var(--text3)' }}>Loading…</div>
    }

    if (detailTab === 'documents') {
      return <StoreDocuments store={detailStore} canManage={isStaffUser} onCount={setDocCount}/>
    }

    if (detailTab === 'assets') {
      return (
        <div>
          {isStaffUser && (
            <div style={{ display:'flex', justifyContent:'flex-end', marginBottom:10 }}>
              <button onClick={() => setAddAsset({ ...EMPTY_ASSET, store_id: detailStore.id })}
                style={{ background:'var(--green)', color:'white', border:'none', borderRadius:8, padding:'8px 14px', fontSize:13, fontWeight:600, cursor:'pointer' }}>+ Add asset</button>
            </div>
          )}
          <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:16 }}>
            <input value={assetSearch} onChange={e => setAssetSearch(e.target.value)} placeholder="Search assets, brand, serial…"
              style={{ flex:1, minWidth:180, padding:'8px 12px', borderRadius:8, border:'1px solid var(--border)', background:'var(--surface)', color:'var(--text)', fontSize:13, boxSizing:'border-box' }}/>
            <select value={assetCat} onChange={e => setAssetCat(e.target.value)}
              style={{ padding:'8px 12px', borderRadius:8, border:'1px solid var(--border)', background:'var(--surface)', color:'var(--text)', fontSize:13, cursor:'pointer' }}>
              <option value="all">All categories</option>
              {assetCategories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={assetStatus} onChange={e => setAssetStatus(e.target.value)}
              style={{ padding:'8px 12px', borderRadius:8, border:'1px solid var(--border)', background:'var(--surface)', color:'var(--text)', fontSize:13, cursor:'pointer' }}>
              <option value="all">All status</option>
              <option value="operational">Operational</option>
              <option value="maintenance">Maintenance</option>
              <option value="inactive">Inactive</option>
              <option value="retired">Retired</option>
            </select>
          </div>

          <div style={{ fontSize:12, color:'var(--text3)', marginBottom:12 }}>
            {`Showing ${filteredAssets.length} of ${detailAssets.length} assets`}
          </div>

          {filteredAssets.length === 0 ? (
            <Empty>No assets match your filters.</Empty>
          ) : (
            Object.keys(grouped).sort().map(cat => {
              const subs = grouped[cat]
              const catCount = Object.values(subs).reduce((n, arr) => n + arr.length, 0)
              const isCollapsed = collapsed[cat]
              return (
                <div key={cat} style={{ marginBottom:16 }}>
                  <div onClick={() => setCollapsed(c => ({ ...c, [cat]: !c[cat] }))}
                    style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 12px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, cursor:'pointer', userSelect:'none' }}>
                    <span style={{ fontSize:16 }}>{CAT_ICON[cat] || ''}</span>
                    <span style={{ fontWeight:700, fontSize:14 }}>{cat}</span>
                    <span style={{ background:'var(--green)11', color:'var(--green)', borderRadius:20, padding:'1px 9px', fontSize:11, fontWeight:700 }}>{catCount}</span>
                    <span style={{ marginLeft:'auto', color:'var(--text3)', fontSize:13 }}>{isCollapsed ? '▸' : '▾'}</span>
                  </div>

                  {!isCollapsed && Object.keys(subs).sort().map(sub => (
                    <div key={sub} style={{ marginTop:8 }}>
                      {sub !== '—' && (
                        <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', letterSpacing:'0.04em', textTransform:'uppercase', margin:'8px 0 6px 4px' }}>{sub}</div>
                      )}
                      <div style={{ display:'grid', gap:8 }}>
                        {subs[sub].map(a => {
                          const sc = ASSET_STATUS_COLOR[a.status] || ASSET_STATUS_COLOR.operational
                          return (
                            <div key={a.id}
                              style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:'11px 14px' }}>
                              <div onClick={() => openAsset(a)} style={{ cursor:'pointer' }}>
                                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:8 }}>
                                  <div style={{ fontWeight:600, fontSize:13.5 }}>{a.name}</div>
                                  <span style={{ background:sc.bg, color:sc.text, borderRadius:20, padding:'2px 10px', fontSize:10.5, fontWeight:700, flexShrink:0, textTransform:'capitalize' }}>{a.status || 'operational'}</span>
                                </div>
                                <div style={{ display:'flex', flexWrap:'wrap', gap:10, marginTop:5, fontSize:11.5, color:'var(--text3)' }}>
                                  {a.brand && <span>{a.brand}</span>}
                                  {a.model && <span>{a.model}</span>}
                                  {a.serial_number && <span>#️⃣ {a.serial_number}</span>}
                                  {a.location && <span>{a.location}</span>}
                                </div>
                              </div>
                              <div style={{ display:'flex', gap:8, marginTop:9 }}>
                                <button onClick={() => openAsset(a)}
                                  style={{ padding:'5px 12px', background:'var(--bg)', border:'1px solid var(--border)', borderRadius:7, fontSize:11.5, cursor:'pointer', color:'var(--text2)', fontWeight:600 }}>
                                  Details
                                </button>
                                <button onClick={() => openTicketForm(a)}
                                  style={{ padding:'5px 12px', background:'var(--green)11', color:'var(--green)', border:'1px solid var(--green)44', borderRadius:7, fontSize:11.5, cursor:'pointer', fontWeight:600 }}>
                                  + Ticket
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )
            })
          )}
        </div>
      )
    }

    // Work orders tab
    const newWoBtn = (
      <div style={{ display:'flex', justifyContent:'flex-end', marginBottom:10 }}>
        <button onClick={() => { const id = detailStore.id; closeDetail(); navigate(`/work-orders?new=1&store_id=${id}`) }}
          style={{ background:'var(--green)', color:'white', border:'none', borderRadius:8, padding:'8px 14px', fontSize:13, fontWeight:600, cursor:'pointer' }}>+ New work order</button>
      </div>
    )
    return (
      detailWOs.length === 0 ? (
        <>{newWoBtn}<Empty>No work orders for this store yet.</Empty></>
      ) : (
        <div style={{ display:'grid', gap:10 }}>
          {newWoBtn}
          {detailWOs.map(wo => {
            const st = STATUS_COLOR[wo.status] || STATUS_COLOR.open
            const asset = detailAssets.find(a => a.id === wo.asset_id)
            return (
              <div key={wo.id} onClick={() => { closeDetail(); navigate(`/work-orders/${wo.id}`) }}
                style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:'12px 14px', cursor:'pointer' }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:8 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
                    <span style={{ width:8, height:8, borderRadius:'50%', background:PRIORITY_COLOR[wo.priority]||'#888', flexShrink:0 }}/>
                    <span style={{ fontWeight:600, fontSize:14, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{wo.title}</span>
                  </div>
                  <span style={{ background:st.bg, color:st.text, borderRadius:20, padding:'2px 10px', fontSize:11, fontWeight:700, flexShrink:0 }}>{st.label}</span>
                </div>
                <div style={{ display:'flex', flexWrap:'wrap', gap:10, marginTop:6, fontSize:12, color:'var(--text3)' }}>
                  <span style={{ color:PRIORITY_COLOR[wo.priority], fontWeight:700 }}>{wo.priority}</span>
                  {asset && <span>{asset.name}</span>}
                  {wo.created_at && <span>{new Date(wo.created_at).toLocaleDateString()}</span>}
                  {wo.closed_at && <span>{new Date(wo.closed_at).toLocaleDateString()}</span>}
                </div>
              </div>
            )
          })}
        </div>
      )
    )
  }

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'50vh', color:'var(--text3)' }}>
      Loading stores…
    </div>
  )

  return (
    <div style={{ color:'var(--text)' }}>

      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:24, flexWrap:'wrap', gap:12 }}>
        <div>
          <h2 style={{ margin:0, fontSize:34, fontWeight:600 }}>Stores</h2>
          <p style={{ margin:'4px 0 0', color:'var(--text3)', fontSize:13 }}>
            {stores.length} branches · {Object.keys(woCounts).length} with open work orders
          </p>
        </div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center' }}>
          <div style={{ display:'flex', border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
            {['grid','list'].map(v => (
              <button key={v} onClick={() => setView(v)} style={{
                padding:'7px 14px', border:'none', cursor:'pointer', fontSize:12, fontWeight:600,
                background: view===v ? 'var(--green)' : 'var(--surface)',
                color: view===v ? 'white' : 'var(--text3)',
              }}>{v==='grid'?'⊞ Grid':'≡ List'}</button>
            ))}
          </div>
          {isAdmin && (
            <button onClick={openNew} style={{ background:'var(--green)', color:'white', border:'none', borderRadius:10, padding:'10px 20px', fontSize:14, cursor:'pointer', fontWeight:600 }}>+ Add Store</button>
          )}
        </div>
      </div>

      <div style={{ marginBottom:20 }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name, city, manager…"
          style={{ width:'100%', maxWidth:360, padding:'10px 14px', borderRadius:10, border:'1px solid var(--border)', background:'var(--surface)', color:'var(--text)', fontSize:14, boxSizing:'border-box' }}/>
      </div>

      {msg.text && (
        <div style={{ padding:'12px 16px', borderRadius:10, marginBottom:16, fontSize:13,
          background: msg.type==='error' ? '#FBEAE8' : '#E8F0EB',
          color: msg.type==='error' ? '#B42E2D' : '#0F5A43',
          border: `1px solid ${msg.type==='error'?'#C2302F':'#16805F'}` }}>{msg.text}</div>
      )}

      {view === 'grid' && (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))', gap:16 }}>
          {filtered.map(s => {
            const openWOs = woCounts[s.id] || 0
            return (
              <div key={s.id} style={{ background:'var(--surface)', borderRadius:14, border: `1px solid ${openWOs > 0 ? '#C98A1B66' : 'var(--border)'}`, padding:20, display:'flex', flexDirection:'column', gap:10, transition:'box-shadow 0.15s', cursor:'pointer' }}
                onClick={() => openDetail(s)}
                onMouseEnter={e => e.currentTarget.style.boxShadow='0 4px 16px rgba(0,0,0,.1)'}
                onMouseLeave={e => e.currentTarget.style.boxShadow='none'}>
                <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:8 }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontWeight:700, fontSize:15, marginBottom:2 }}>{s.name}</div>
                    {s.city && <div style={{ fontSize:12, color:'var(--text3)' }}>{s.city}</div>}
                  </div>
                  {openWOs > 0 && (
                    <span style={{ background:'#C98A1B22', color:'#C98A1B', border:'1px solid #C98A1B', borderRadius:20, padding:'2px 10px', fontSize:11, fontWeight:700, flexShrink:0 }}>{openWOs} WO{openWOs>1?'s':''}</span>
                  )}
                </div>
                <div style={{ display:'flex', flexDirection:'column', gap:5 }}>
                  {s.address && <div style={{ fontSize:12, color:'var(--text2)' }}>{s.address}</div>}
                  {s.manager_name && <div style={{ fontSize:12, color:'var(--text2)' }}>{s.manager_name}</div>}
                  {s.phone && <div style={{ fontSize:12, color:'var(--text2)' }}>{s.phone}</div>}
                  {s.opening_hours && <div style={{ fontSize:12, color:'var(--text2)' }}>{s.opening_hours}</div>}
                  {s.latitude && <div style={{ fontSize:11, color:'var(--text3)' }}>{parseFloat(s.latitude).toFixed(4)}, {parseFloat(s.longitude).toFixed(4)}</div>}
                </div>
                <div style={{ display:'flex', gap:8, marginTop:'auto', paddingTop:8, borderTop:'1px solid var(--border)' }} onClick={e => e.stopPropagation()}>
                  <button onClick={() => openDetail(s)} style={{ flex:1, padding:'7px', background:'var(--green)11', color:'var(--green)', border:'1px solid var(--green)44', borderRadius:8, fontSize:12, cursor:'pointer', fontWeight:600 }}>View Details</button>
                  {isAdmin && <>
                    <button onClick={() => openEdit(s)} style={{ padding:'7px 14px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:12, cursor:'pointer', color:'var(--text)' }}><Pencil size={16} strokeWidth={1.75}/></button>
                    <button onClick={() => setConfirmDel(s)} style={{ padding:'7px 14px', background:'#FBEAE8', border:'1px solid #C2302F', borderRadius:8, fontSize:12, cursor:'pointer', color:'#C2302F' }}><Trash2 size={16} strokeWidth={1.75}/></button>
                  </>}
                  {s.latitude && (
                    <a href={`https://maps.google.com/?q=${s.latitude},${s.longitude}`} target="_blank" rel="noreferrer" style={{ padding:'7px 10px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:12, textDecoration:'none', color:'var(--text)' }}><Map size={16} strokeWidth={1.75}/></a>
                  )}
                </div>
              </div>
            )
          })}
          {filtered.length === 0 && (
            <div style={{ gridColumn:'1/-1', textAlign:'center', padding:40, color:'var(--text3)' }}>No stores found matching "{search}"</div>
          )}
        </div>
      )}

      {view === 'list' && (
        <div style={{ display:'grid', gap:8 }}>
          {filtered.map(s => {
            const openWOs = woCounts[s.id] || 0
            return (
              <div key={s.id} style={{ display:'flex', alignItems:'center', gap:14, padding:'14px 18px', background:'var(--surface)', borderRadius:12, border:`1px solid ${openWOs>0?'#C98A1B44':'var(--border)'}`, flexWrap:'wrap', cursor:'pointer' }}
                onClick={() => openDetail(s)}>
                <div style={{ flex:1, minWidth:200 }}>
                  <div style={{ fontWeight:600, fontSize:14 }}>{s.name}</div>
                  <div style={{ fontSize:12, color:'var(--text3)', marginTop:2 }}>
                    {[s.city, s.manager_name&&`${s.manager_name}`, s.phone&&`${s.phone}`].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {openWOs > 0 && (
                  <span style={{ background:'#C98A1B22', color:'#C98A1B', border:'1px solid #C98A1B', borderRadius:20, padding:'3px 12px', fontSize:12, fontWeight:700 }}>{openWOs} open</span>
                )}
                {s.latitude && (
                  <span style={{ fontSize:11, color:'var(--text3)' }}>{parseFloat(s.latitude).toFixed(4)}, {parseFloat(s.longitude).toFixed(4)}</span>
                )}
                <div style={{ display:'flex', gap:6, flexShrink:0 }} onClick={e => e.stopPropagation()}>
                  <button onClick={() => openDetail(s)} style={{ padding:'6px 12px', background:'var(--green)11', color:'var(--green)', border:'1px solid var(--green)44', borderRadius:8, fontSize:12, cursor:'pointer', fontWeight:600 }}>Details</button>
                  {isAdmin && <>
                    <button onClick={() => openEdit(s)} style={{ padding:'6px 12px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:12, cursor:'pointer', color:'var(--text)' }}>Edit</button>
                    <button onClick={() => setConfirmDel(s)} style={{ padding:'6px 12px', background:'#FBEAE8', border:'1px solid #C2302F', borderRadius:8, fontSize:12, cursor:'pointer', color:'#C2302F' }}><Trash2 size={16} strokeWidth={1.75}/></button>
                  </>}
                  {s.latitude && (
                    <a href={`https://maps.google.com/?q=${s.latitude},${s.longitude}`} target="_blank" rel="noreferrer" style={{ padding:'6px 10px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, fontSize:12, textDecoration:'none', color:'var(--text)' }}><Map size={16} strokeWidth={1.75}/></a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {detailStore && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:1100, display:'flex', justifyContent:'flex-end' }}
          onClick={e => { if (e.target === e.currentTarget) closeDetail() }}>
          <div style={{ width:'100%', maxWidth:680, height:'100vh', background:'var(--bg)', boxShadow:'-8px 0 40px rgba(0,0,0,.3)', overflowY:'auto', display:'flex', flexDirection:'column' }}>

            <div style={{ padding:'24px 28px', borderBottom:'1px solid var(--border)', background:'var(--surface)', position:'sticky', top:0, zIndex:2 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12 }}>
                <div>
                  <h2 style={{ margin:0, fontSize:20, fontWeight:700 }}>{detailStore.name}</h2>
                  {detailStore.city && <div style={{ fontSize:13, color:'var(--text3)', marginTop:4 }}>{detailStore.city}</div>}
                </div>
                <button onClick={closeDetail} style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, width:34, height:34, fontSize:18, cursor:'pointer', color:'var(--text)', lineHeight:1 }}>✕</button>
              </div>
              <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginTop:14 }}>
                {detailStore.address && <Chip>{detailStore.address}</Chip>}
                {detailStore.manager_name && <Chip>{detailStore.manager_name}</Chip>}
                {detailStore.phone && <Chip>{detailStore.phone}</Chip>}
                {detailStore.email && <Chip>{detailStore.email}</Chip>}
                {detailStore.opening_hours && <Chip>{detailStore.opening_hours}</Chip>}
                {detailStore.latitude && (
                  <a href={`https://maps.google.com/?q=${detailStore.latitude},${detailStore.longitude}`} target="_blank" rel="noreferrer" style={{ textDecoration:'none' }}><Chip>Open in Maps</Chip></a>
                )}
              </div>

              {!selectedAsset && (
                <div style={{ display:'flex', gap:8, marginTop:18 }}>
                  {[
                    { key:'assets',     label:`Assets (${detailAssets.length})` },
                    { key:'workorders', label:`Work Orders (${detailWOs.length})` },
                    { key:'documents',  label:`Documents (${docCount})` },
                  ].map(t => (
                    <button key={t.key} onClick={() => setDetailTab(t.key)} style={{
                      padding:'8px 16px', borderRadius:8, fontSize:13, fontWeight:600, cursor:'pointer',
                      border: `1px solid ${detailTab===t.key ? 'var(--green)' : 'var(--border)'}`,
                      background: detailTab===t.key ? 'var(--green)' : 'var(--surface)',
                      color: detailTab===t.key ? 'white' : 'var(--text2)',
                    }}>{t.label}</button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ padding:'20px 28px', flex:1 }}>
              {renderDrawerBody()}
            </div>

            {!selectedAsset && (
              <div style={{ padding:'16px 28px', borderTop:'1px solid var(--border)', background:'var(--surface)', display:'flex', gap:10, position:'sticky', bottom:0 }}>
                <button onClick={() => { closeDetail(); navigate(`/work-orders?store=${detailStore.id}`) }}
                  style={{ flex:1, padding:'10px', background:'var(--green)', color:'white', border:'none', borderRadius:9, fontSize:14, fontWeight:600, cursor:'pointer' }}>
                  View All Work Orders
                </button>
                {detailAssets.length > 0 && (
                  <button onClick={() => setQrAssets(detailAssets)}
                    style={{ padding:'10px 14px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:9, fontSize:14, cursor:'pointer', color:'var(--text)' }}>QR labels</button>
                )}
                {isAdmin && (
                  <button onClick={() => { const st = detailStore; closeDetail(); openEdit(st) }}
                    style={{ padding:'10px 18px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:9, fontSize:14, cursor:'pointer', color:'var(--text)' }}>Edit Store</button>
                )}
              </div>
            )}

            {addAsset && (
        <AssetForm initial={addAsset} stores={stores} canPrice={isStaffUser}
          onClose={() => setAddAsset(null)}
          onSaved={() => { setAddAsset(null); if (detailStore) openDetail(detailStore) }}/>
      )}
      {qrAssets && <QRLabels assets={qrAssets} storeName={detailStore.name} onClose={() => setQrAssets(null)}/>}

            {/* ── INLINE TICKET FORM ── */}
            {ticketAsset && (
              <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:1300, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
                onClick={e => { if (e.target === e.currentTarget && !ticketSaving) closeTicketForm() }}>
                <div style={{ background:'var(--bg)', borderRadius:16, padding:24, width:'100%', maxWidth:460, boxShadow:'0 8px 40px rgba(0,0,0,.4)', maxHeight:'90vh', overflowY:'auto' }}>

                  {ticketDone ? (
                    <div style={{ textAlign:'center', padding:'10px 0' }}>
                      <div style={{ fontSize:48, marginBottom:10 }}><CircleCheck size={16} strokeWidth={1.75}/></div>
                      <h3 style={{ margin:'0 0 6px', fontSize:18 }}>Ticket Created</h3>
                      <p style={{ color:'var(--text3)', fontSize:13, margin:'0 0 6px', lineHeight:1.6 }}>
                        Assigned to <b>{technicians[0]?.full_name || 'technician'}</b> and scheduled on the Dispatch Board.
                      </p>
                      <p style={{ color:'var(--text3)', fontSize:12, margin:'0 0 20px' }}>
                        {ticketForm.priority} · {autoSchedule(ticketForm.priority).scheduled_date} at {autoSchedule(ticketForm.priority).scheduled_time}
                      </p>
                      <div style={{ display:'flex', gap:10 }}>
                        <button onClick={closeTicketForm}
                          style={{ flex:1, padding:'10px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:9, fontSize:14, cursor:'pointer', color:'var(--text)' }}>
                          Done
                        </button>
                        <button onClick={() => { closeTicketForm(); closeDetail(); navigate('/schedule') }}
                          style={{ flex:1, padding:'10px', background:'var(--green)', color:'white', border:'none', borderRadius:9, fontSize:14, fontWeight:600, cursor:'pointer' }}>
                          Go to Dispatch Board
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:4 }}>
                        <h3 style={{ margin:0, fontSize:17, fontWeight:700 }}>New Ticket</h3>
                        <button onClick={closeTicketForm} disabled={ticketSaving}
                          style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color:'var(--text3)', lineHeight:1 }}>✕</button>
                      </div>
                      <div style={{ fontSize:12, color:'var(--text3)', marginBottom:16 }}>
                        {ticketAsset.name}{ticketAsset.location ? ` · ${ticketAsset.location}` : ''}
                      </div>

                      <Field label="Category">
                        <select value={ticketForm.category} onChange={e => selectCategory(e.target.value)} style={inputStyle}>
                          <option value="">Select category…</option>
                          {Object.keys(CATEGORIES).map(c => (
                            <option key={c} value={c}>{CATEGORIES[c].icon} {c}</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Subcategory">
                        <select value={ticketForm.subcategory} onChange={e => selectSubcategory(e.target.value)}
                          disabled={!ticketForm.category} style={{ ...inputStyle, opacity: ticketForm.category ? 1 : 0.5 }}>
                          <option value="">Select subcategory…</option>
                          {ticketForm.category && Object.keys(CATEGORIES[ticketForm.category].subcategories).map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Fault">
                        <select value={ticketForm.fault} onChange={e => selectFault(e.target.value)}
                          disabled={!ticketForm.subcategory} style={{ ...inputStyle, opacity: ticketForm.subcategory ? 1 : 0.5 }}>
                          <option value="">Select fault…</option>
                          {ticketForm.subcategory && CATEGORIES[ticketForm.category].subcategories[ticketForm.subcategory].faults.map(fl => (
                            <option key={fl.name} value={fl.name}>{fl.name} ({fl.priority})</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Title">
                        <input value={ticketForm.title} onChange={e => setTicketForm(f => ({ ...f, title:e.target.value }))}
                          style={inputStyle}/>
                      </Field>

                      <Field label="Priority">
                        <div style={{ display:'flex', gap:8 }}>
                          {['P1','P2','P3','P4'].map(p => (
                            <button key={p} onClick={() => { if (isAdmin || p === faultPri) setTicketForm(f => ({ ...f, priority:p })) }}
                              disabled={!isAdmin && p !== faultPri} title={!isAdmin && p !== faultPri ? 'Only an admin can change the priority' : ''}
                              style={{ flex:1, padding:'8px 0', borderRadius:8, fontSize:13, fontWeight:700, cursor:'pointer',
                                border: `1px solid ${ticketForm.priority===p ? PRIORITY_COLOR[p] : 'var(--border)'}`,
                                background: ticketForm.priority===p ? PRIORITY_COLOR[p] : 'var(--surface)',
                                color: ticketForm.priority===p ? 'white' : 'var(--text2)' }}>
                              {p}
                            </button>
                          ))}
                        </div>
                        <div style={{ fontSize:11, color:'var(--text3)', marginTop:6 }}>
                          {ticketForm.fault ? `Suggested from fault — adjustable. ` : ''}
                          Auto-schedules to {autoSchedule(ticketForm.priority).scheduled_date} at {autoSchedule(ticketForm.priority).scheduled_time}
                        </div>
                      </Field>

                      <Field label="Description (optional)">
                        <textarea value={ticketForm.description} onChange={e => setTicketForm(f => ({ ...f, description:e.target.value }))}
                          rows={3} style={{ ...inputStyle, resize:'vertical' }}/>
                      </Field>

                      <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:9, padding:'10px 12px', fontSize:12, color:'var(--text2)', marginBottom:18 }}>
                        Auto-assigned to <b>{technicians[0]?.full_name || 'first available technician'}</b>
                        {technicians.length === 0 && <span style={{ color:'#C2302F' }}> — no technician found, will be unassigned</span>}
                      </div>

                      <div style={{ display:'flex', gap:10 }}>
                        <button onClick={closeTicketForm} disabled={ticketSaving}
                          style={{ flex:1, padding:'10px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:9, fontSize:14, cursor:'pointer', color:'var(--text)' }}>
                          Cancel
                        </button>
                        <button onClick={createTicket} disabled={ticketSaving || !ticketForm.title.trim()}
                          style={{ flex:2, padding:'10px', background:'var(--green)', color:'white', border:'none', borderRadius:9, fontSize:14, fontWeight:600, cursor:'pointer', opacity: ticketSaving || !ticketForm.title.trim() ? 0.6 : 1 }}>
                          {ticketSaving ? 'Creating…' : 'Create & Schedule'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={e => { if(e.target===e.currentTarget) setShowForm(false) }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:28, width:'100%', maxWidth:600, boxShadow:'0 8px 40px rgba(0,0,0,.3)', maxHeight:'90vh', overflowY:'auto' }}>
            <h3 style={{ margin:'0 0 20px', fontSize:18, fontWeight:700 }}>{editing ? `Edit: ${editing.name}` : '+ Add New Store'}</h3>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              {FIELDS.map(f => (
                <div key={f.key} style={{ gridColumn: f.col===2 ? '1/-1' : 'auto' }}>
                  <div style={{ fontSize:11, color:'var(--text3)', marginBottom:5, fontWeight:700, letterSpacing:'0.05em' }}>{f.label.toUpperCase()}</div>
                  <input type={f.type} value={form[f.key]||''} onChange={e=>setForm({...form,[f.key]:e.target.value})}
                    style={{ width:'100%', padding:'10px 12px', borderRadius:9, border:'1px solid var(--border)', background:'var(--bg)', color:'var(--text)', fontSize:14, boxSizing:'border-box' }}/>
                </div>
              ))}
            </div>
            <div style={{ display:'flex', gap:10, marginTop:22, justifyContent:'flex-end' }}>
              <button onClick={()=>setShowForm(false)} style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:9, padding:'10px 20px', fontSize:14, cursor:'pointer', color:'var(--text)' }}>Cancel</button>
              <button onClick={save} disabled={saving||!form.name} style={{ background:'var(--green)', color:'white', border:'none', borderRadius:9, padding:'10px 24px', fontSize:14, cursor:'pointer', fontWeight:600, opacity:saving||!form.name?0.6:1 }}>
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Store'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDel && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:28, width:'100%', maxWidth:380, textAlign:'center', boxShadow:'0 8px 40px rgba(0,0,0,.3)' }}>
            <div style={{ fontSize:48, marginBottom:12 }}><TriangleAlert size={16} strokeWidth={1.75}/></div>
            <h3 style={{ margin:'0 0 8px', fontSize:18 }}>Delete Store?</h3>
            <p style={{ color:'var(--text3)', fontSize:14, margin:'0 0 8px' }}><b>{confirmDel.name}</b></p>
            <p style={{ color:'#C2302F', fontSize:12, margin:'0 0 20px' }}>This will also delete all work orders for this store!</p>
            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              <button onClick={()=>setConfirmDel(null)} style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:9, padding:'10px 24px', fontSize:14, cursor:'pointer', color:'var(--text)' }}>Cancel</button>
              <button onClick={()=>deleteStore(confirmDel)} disabled={saving} style={{ background:'#C2302F', color:'white', border:'none', borderRadius:9, padding:'10px 24px', fontSize:14, cursor:'pointer', fontWeight:600, opacity:saving?0.6:1 }}>
                {saving?'Deleting…':'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Chip({ children }) {
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:4, background:'var(--bg)', border:'1px solid var(--border)', borderRadius:20, padding:'4px 12px', fontSize:12, color:'var(--text2)' }}>{children}</span>
  )
}

const inputStyle = {
  width:'100%', padding:'10px 12px', borderRadius:9, border:'1px solid var(--border)',
  background:'var(--surface)', color:'var(--text)', fontSize:14, boxSizing:'border-box',
  fontFamily:'inherit',
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom:14 }}>
      <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', letterSpacing:'0.05em', textTransform:'uppercase', marginBottom:6 }}>{label}</div>
      {children}
    </div>
  )
}
function Empty({ children }) {
  return <div style={{ textAlign:'center', padding:'40px 20px', color:'var(--text3)', fontSize:14 }}>{children}</div>
}
function Spec({ label, value }) {
  return (
    <div>
      <div style={{ fontSize:10.5, fontWeight:700, color:'var(--text3)', letterSpacing:'0.05em', textTransform:'uppercase', marginBottom:3 }}>{label}</div>
      <div style={{ fontSize:13.5, color: value ? 'var(--text)' : 'var(--text3)' }}>{value || '—'}</div>
    </div>
  )
}
function StatCard({ label, value, accent }) {
  return (
    <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:'14px 16px' }}>
      <div style={{ fontSize:11, fontWeight:700, color:'var(--text3)', letterSpacing:'0.04em', textTransform:'uppercase' }}>{label}</div>
      <div style={{ fontSize:22, fontWeight:700, color:accent, marginTop:4 }}>{value}</div>
    </div>
  )
}
