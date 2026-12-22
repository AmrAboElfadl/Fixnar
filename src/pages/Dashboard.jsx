import { useEffect, useState } from 'react'
import { hasModule } from '../lib/brand'
import { supabase, fetchAllRows } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useNavigate } from 'react-router-dom'
import { getSLADeadline } from '../lib/sla'
import { useLive } from '../lib/useLive'
import { ClipboardList, CalendarCheck, Truck, ChevronRight, CircleCheck, CircleAlert, Building2, X } from 'lucide-react'
import { StatTiles, Pill } from '../components/lux'

const P_COLORS = { P1:'#C2302F', P2:'#C98A1B', P3:'#6B8573', P4:'#16805F' }
const SLA_HOURS = { P1:4, P2:8, P3:12, P4:63 }  // working hours
const SLA_TEXT = { P1:'4 working hours', P2:'8 working hours', P3:'12 working hours', P4:'7 working days' }
const P_NAME = { P1:'Critical', P2:'High', P3:'Medium', P4:'Low' }

// "12m ago", "5h ago", "3d ago", "7mo ago" — never thousands of hours
function timeAgo(d) {
  const m = Math.max(0, (Date.now() - new Date(d)) / 60000)
  if (m < 60) return `${Math.round(m)}m ago`
  if (m < 60 * 24) return `${Math.round(m / 60)}h ago`
  if (m < 60 * 24 * 60) return `${Math.round(m / 1440)}d ago`
  return `${Math.round(m / 43200)}mo ago`
}
// SLA counts working hours only (09:00–18:00, Mon–Sat, Sunday off) — same rule as the server
function slaBreached(wo) {
  if (!wo.created_at) return false
  if (['closed','completed'].includes(wo.status)) return false
  const due = wo.sla_due_at ? new Date(wo.sla_due_at) : getSLADeadline(wo.priority, wo.created_at)
  return !!due && due < new Date()
}

const STATUS_LABEL = { open:'Open', travelling:'En route', arrived:'Arrived', in_progress:'In progress', on_hold:'On hold', completed:'Completed', closed:'Closed' }
const STATUS_DOT = { open:'#C98A1B', travelling:'#7A8B6F', arrived:'#7A8B6F', in_progress:'#16805F', on_hold:'#C2302F', completed:'#16805F', closed:'#9A9488' }
const GOLD = '#C5A572'

// Was this job answered within its SLA? (open jobs: not past due yet)
function slaOnTime(wo, now = new Date()) {
  if (!wo.created_at || !wo.priority) return null
  const due = wo.sla_due_at ? new Date(wo.sla_due_at) : getSLADeadline(wo.priority, wo.created_at)
  if (!due) return null
  const done = ['closed','completed'].includes(wo.status)
  const end = done ? new Date(wo.completed_at || wo.closed_at || wo.updated_at || now) : now
  return end <= due
}

// ── Luxury dashboard building blocks (module level so inputs keep focus) ─────
function Card({ children, style, onClick, className }) {
  return (
    <div className={className} onClick={onClick} style={{ background:'var(--card-bg)', border:'1px solid var(--border)', borderRadius:14, padding:22, cursor: onClick ? 'pointer' : 'default', transition:'box-shadow 0.15s, transform 0.15s', ...style }}
      onMouseEnter={onClick ? e => { e.currentTarget.style.boxShadow='0 8px 24px rgba(26,26,23,0.06)'; e.currentTarget.style.transform='translateY(-1px)' } : undefined}
      onMouseLeave={onClick ? e => { e.currentTarget.style.boxShadow='none'; e.currentTarget.style.transform='none' } : undefined}>
      {children}
    </div>
  )
}

function Ring({ pct }) {
  const r = 52, c = 2 * Math.PI * r
  return (
    <svg width="148" height="148" viewBox="0 0 140 140" role="img" aria-label={`${pct}% on time`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="var(--bg3)" strokeWidth="12"/>
      <circle cx="70" cy="70" r={r} fill="none" stroke={GOLD} strokeWidth="12" strokeLinecap="round"
        strokeDasharray={`${c * pct / 100} ${c}`} transform="rotate(-90 70 70)"/>
      <text x="70" y="79" textAnchor="middle" fontSize="28" fontWeight="500" fill="var(--text)" style={{ fontFamily:'var(--font)' }}>{pct}%</text>
    </svg>
  )
}

function MonthBars({ months }) {
  const max = Math.max(1, ...months.map(m => m.count))
  return (
    <div style={{ display:'flex', alignItems:'flex-end', gap:10, height:150, marginTop:14 }}>
      {months.map((m, i) => {
        const last = i === months.length - 1
        return (
          <div key={m.key} title={`${m.label}: ${m.count}`} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:6, height:'100%', justifyContent:'flex-end' }}>
            <div style={{ fontSize:11, color: last ? 'var(--gold-text)' : 'var(--text3)', fontWeight:600 }}>{m.count || ''}</div>
            <div style={{ width:'100%', maxWidth:28, height: Math.max(4, m.count / max * 105), background: last ? GOLD : 'var(--bg3)', borderRadius:5 }}/>
            <div style={{ fontSize:10.5, color:'var(--text3)' }}>{m.label}</div>
          </div>
        )
      })}
    </div>
  )
}

// ── CSS Bar chart (no dependency) ────────────────────────────────────────────
function CSSBarChart({ data, dataKey, labelKey, color='#6B8573', maxH=160 }) {
  if (!data?.length) return <div style={{color:'var(--text3)',fontSize:13,textAlign:'center',padding:20}}>No data</div>
  const max = Math.max(...data.map(d=>d[dataKey]), 1)
  return (
    <div style={{display:'flex',alignItems:'flex-end',gap:8,height:maxH,padding:'0 4px'}}>
      {data.map((d,i) => {
        const h = Math.max(4, (d[dataKey]/max)*maxH*0.85)
        const c = Array.isArray(color) ? color[i] : color
        return (
          <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:4,height:'100%',justifyContent:'flex-end'}}>
            <div style={{fontSize:11,fontWeight:600,color:c}}>{d[dataKey]||''}</div>
            <div title={`${d[labelKey]}: ${d[dataKey]}`} style={{
              width:'100%',maxWidth:46,height:h,background:c,borderRadius:5,
              minWidth:20,transition:'height 0.3s',cursor:'default',
            }}/>
            <div style={{fontSize:10,color:'var(--text3)',textAlign:'center',lineHeight:1.2,maxWidth:60,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}} title={d[labelKey]}>
              {d[labelKey]}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Horizontal bar ────────────────────────────────────────────────────────────
function HBar({ label, value, max, color='#0F5A43', total }) {
  const pct = max > 0 ? (value/max)*100 : 0
  const pctOfTotal = total > 0 ? ((value/total)*100).toFixed(0) : 0
  return (
    <div style={{marginBottom:12}}>
      <div style={{display:'flex',justifyContent:'space-between',marginBottom:5,fontSize:13}}>
        <span style={{color:'var(--text)',fontWeight:500,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:'70%',textTransform:'capitalize'}} title={label}>{label}</span>
        <span style={{color:'var(--text3)',flexShrink:0,marginLeft:8}}><b style={{color:'var(--text)',fontWeight:600}}>{value}</b> <span style={{fontSize:11}}>· {pctOfTotal}%</span></span>
      </div>
      <div style={{height:6,background:'var(--bg3)',borderRadius:3,overflow:'hidden'}}>
        <div style={{height:'100%',width:`${pct}%`,background:color,borderRadius:3,transition:'width 0.4s'}}/>
      </div>
    </div>
  )
}

// ── Modal ─────────────────────────────────────────────────────────────────────
function Modal({ title, subtitle, onClose, children }) {
  useEffect(() => {
    const esc = e => { if (e.key==='Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])

  return (
    <div onClick={e=>{if(e.target===e.currentTarget)onClose()}} style={{
      position:'fixed',inset:0,background:'rgba(8,19,15,0.55)',
      zIndex:2000,display:'flex',alignItems:'center',justifyContent:'center',padding:20,
      backdropFilter:'blur(3px)',WebkitBackdropFilter:'blur(3px)',
    }}>
      <div role="dialog" aria-modal="true" aria-label={title} style={{
        background:'var(--bg)',borderRadius:18,width:'100%',maxWidth:820,
        maxHeight:'90vh',overflow:'hidden',display:'flex',flexDirection:'column',
        boxShadow:'0 24px 70px rgba(8,19,15,0.35)', border:'1px solid var(--border)',
      }}>
        <div style={{padding:'22px 26px 18px',background:'var(--card-bg)',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:16,flexShrink:0,position:'relative'}}>
          <div>
            <h2 style={{margin:0,fontSize:24,fontWeight:700,color:'var(--text)',letterSpacing:'-0.01em'}}>{title}</h2>
            {subtitle && <p style={{margin:'5px 0 0',fontSize:13.5,color:'var(--text3)'}}>{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" style={{background:'var(--bg)',border:'1px solid var(--border)',borderRadius:9,width:34,height:34,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',color:'var(--text2)',flexShrink:0}}><X size={17}/></button>
          <div style={{position:'absolute',left:26,bottom:-1,width:48,height:2,background:GOLD}}/>
        </div>
        <div style={{overflowY:'auto',padding:'22px 26px 26px',flex:1}}>{children}</div>
      </div>
    </div>
  )
}

// ── WO list item ──────────────────────────────────────────────────────────────
function WOItem({ wo, onClick, showBreached=true }) {
  const breach = showBreached && slaBreached(wo)
  return (
    <div onClick={onClick} style={{
      display:'flex',alignItems:'center',gap:14,padding:'12px 16px',
      background:'var(--card-bg)',borderRadius:12,border:'1px solid var(--border)',
      borderLeft:`3px solid ${breach ? '#C2302F' : 'var(--border)'}`,
      marginBottom:8,cursor:'pointer',transition:'box-shadow 0.15s',
    }}
      onMouseEnter={e=>e.currentTarget.style.boxShadow='0 6px 18px rgba(26,26,23,0.06)'}
      onMouseLeave={e=>e.currentTarget.style.boxShadow='none'}
    >
      <Pill dot={P_COLORS[wo.priority] || '#9A9488'} style={{flexShrink:0,minWidth:44}}>{wo.priority || '—'}</Pill>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontWeight:600,fontSize:13.5,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{wo.title}</div>
        <div style={{fontSize:12,color:'var(--text3)',marginTop:2}}>
          {wo.stores?.name?.split('-').pop().trim()||'—'} · {timeAgo(wo.created_at)}
        </div>
      </div>
      <span style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:12.5,color:'var(--text2)',flexShrink:0}}>
        <span style={{width:7,height:7,borderRadius:'50%',background:STATUS_DOT[wo.status]||'#9A9488'}}/>{STATUS_LABEL[wo.status]||wo.status}
      </span>
      {breach && <span style={{fontSize:12,fontWeight:600,color:'#C2302F',flexShrink:0}}>Past SLA</span>}
      <ChevronRight size={16} style={{color:'var(--text3)',flexShrink:0}}/>
    </div>
  )
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { profile } = useAuth()
  const navigate    = useNavigate()

  const [wos,     setWos]     = useState([])
  const [assets,  setAssets]  = useState([])
  const [ppmTasks,setPpmTasks]= useState([])
  const [loading, setLoading] = useState(true)
  const [modal,   setModal]   = useState(null)
  const [woFilter,setWoFilter]= useState('all')
  const [storeCount,setStoreCount]= useState(null)

  useEffect(() => { load() }, [])

  useLive('work_orders', () => load(true))

  async function load(silent = false) {
    if (!silent) setLoading(true)
    try {
      // Fetch each query individually so one failure doesn't block others
      const woRes = await fetchAllRows(() => supabase.from('work_orders').select('*,stores(name)').order('created_at',{ascending:false}))
      setWos(woRes.data || [])

      const assetRes = await fetchAllRows(() => supabase.from('assets').select('id,name,category,status,store_id,stores(name)').order('id'))
      setAssets(assetRes.data || [])

      const ppmRes = await supabase.from('ppm_tasks').select('id,title,due_date,status,store_id,stores(name)').order('due_date')
      setPpmTasks(ppmRes.data || [])

      const stRes = await supabase.from('stores').select('id', { count:'exact', head:true })
      if (typeof stRes.count === 'number') setStoreCount(stRes.count)

    } catch(e) {
      // partial data already set above
    } finally {
      setLoading(false)
    }
  }

  // Derived
  const open        = wos.filter(w=>['open','travelling','arrived'].includes(w.status))
  const inProgress  = wos.filter(w=>w.status==='in_progress')
  const allClosed   = wos.filter(w=>w.status==='closed')
  const closedToday = allClosed.filter(w=>new Date(w.closed_at||w.updated_at).toDateString()===new Date().toDateString())
  const breached    = wos.filter(slaBreached)
  const ppmDue      = ppmTasks.filter(t=>t.status!=='done'&&new Date(t.due_date)<=new Date(Date.now()+7*86400000))
  const ppmOverdue  = ppmTasks.filter(t=>t.status!=='done'&&new Date(t.due_date)<new Date())

  // Chart helpers
  function groupBy(list, keyFn, label='label') {
    const map = {}
    list.forEach(x=>{ const k=keyFn(x)||'Other'; map[k]=(map[k]||0)+1 })
    return Object.entries(map).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({[label]:k,count:v}))
  }

  const priorityData = ['P1','P2','P3','P4'].map(p=>({
    label:p, count: wos.filter(w=>w.priority===p).length, color:P_COLORS[p]
  }))

  const filteredWos = woFilter==='all' ? wos : wos.filter(w=>w.status===woFilter)
  const storeData   = groupBy(filteredWos, w=>w.stores?.name?.split('-').pop().trim(), 'label').slice(0,8)

  const statusData = ['open','in_progress','on_hold','completed','closed'].map(s=>({
    label:s.replace('_',' '), count:wos.filter(w=>w.status===s).length
  }))

  const catData  = groupBy(assets, a=>a.category||'Other', 'label')
  const assetMax = Math.max(...catData.map(d=>d.count),1)

  const avgRes = () => {
    const cl = allClosed.filter(w=>w.created_at&&(w.closed_at||w.updated_at))
    if (!cl.length) return 'N/A'
    const avgH = cl.reduce((s,w)=>(s+(new Date(w.closed_at||w.updated_at)-new Date(w.created_at))/3600000),0)/cl.length
    return avgH < 24 ? avgH.toFixed(1)+'h' : (avgH/24).toFixed(1)+'d'
  }

  // SLA compliance: jobs created this month (falls back to all jobs when the month is empty)
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const thisMonth  = wos.filter(w => w.created_at && new Date(w.created_at) >= monthStart)
  const slaScope   = thisMonth.length ? 'this month' : 'all time'
  const slaJobs    = (thisMonth.length ? thisMonth : wos).filter(w => slaOnTime(w) !== null)
  const slaOk      = slaJobs.filter(w => slaOnTime(w)).length
  const slaPct     = slaJobs.length ? Math.round(slaOk / slaJobs.length * 100) : 100

  // Work orders created per month, last 12 months
  const months = Array.from({ length:12 }, (_, i) => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - 11 + i, 1)
    const e = new Date(d.getFullYear(), d.getMonth() + 1, 1)
    return { key: d.toISOString().slice(0,7), label: d.toLocaleDateString('en-GB',{month:'short'}),
      count: wos.filter(w => w.created_at && new Date(w.created_at) >= d && new Date(w.created_at) < e).length }
  })

  // Branches with open jobs past their SLA
  const attention = Object.values(breached.reduce((acc, w) => {
    const k = w.store_id || 'none'
    const a = acc[k] || (acc[k] = { id: w.store_id, name: w.stores?.name?.split('-').pop().trim() || 'Unknown store', count: 0, top: 'P4' })
    a.count++
    if ((w.priority || 'P4') < a.top) a.top = w.priority
    return acc
  }, {})).sort((a, b) => b.count - a.count || a.top.localeCompare(b.top))

  const hour = new Date().getHours()
  const greeting = hour<12?'Good morning':hour<17?'Good afternoon':'Good evening'

  if (loading) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'60vh',color:'var(--text3)',fontSize:14}}>
      Loading dashboard…
    </div>
  )

  return (
    <div style={{color:'var(--text)'}}>

      {/* Header */}
      <div style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',gap:16,flexWrap:'wrap',marginBottom:24}}>
        <div>
          <h1 style={{margin:0,fontSize:40,lineHeight:1.05}}>Dashboard</h1>
          <p style={{margin:'8px 0 0',color:'var(--text3)',fontSize:14}}>
            {greeting}, {profile?.full_name?.split(' ')[0] || 'there'} · {new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}{storeCount ? ` · ${storeCount} sites` : ''}
          </p>
        </div>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          {[['/work-orders','Work orders',ClipboardList],['/ppm','PPM schedule',CalendarCheck],['/schedule','Dispatch board',Truck]].filter(([to]) => hasModule(to==='/work-orders'?'work-orders':to.slice(1))).map(([to,label,I]) => (
            <button key={to} onClick={()=>navigate(to)} style={{height:38,display:'flex',alignItems:'center',gap:7,padding:'0 14px',background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:9,cursor:'pointer',color:'var(--text)',fontSize:13.5,fontWeight:500}}>
              <I size={16} strokeWidth={1.75} color="var(--gold-text)"/>{label}
            </button>
          ))}
        </div>
      </div>

      {/* Smart cards */}
      <div className="fx-bento" style={{marginBottom:16}}>
        <Card className="fx-span-r2" onClick={()=>setModal('total')} style={{display:'flex',flexDirection:'column',alignItems:'center',textAlign:'center'}}>
          <div className="fx-cap" style={{alignSelf:'flex-start'}}>SLA compliance · {slaScope}</div>
          <div style={{margin:'20px 0 8px'}}><Ring pct={slaPct}/></div>
          <div style={{fontSize:13,color:'var(--text3)'}}>{slaOk} of {slaJobs.length} jobs answered on time</div>
          <div style={{display:'flex',gap:22,marginTop:20,fontSize:12.5}}>
            <span><b style={{display:'block',fontSize:20,fontWeight:500,color:'var(--text)'}}>{slaOk}</b><span style={{color:'var(--green)'}}>On time</span></span>
            <span><b style={{display:'block',fontSize:20,fontWeight:500,color:'var(--text)'}}>{slaJobs.length - slaOk}</b><span style={{color:'var(--red)'}}>Breached</span></span>
            <span><b style={{display:'block',fontSize:20,fontWeight:500,color:'var(--text)'}}>{avgRes()}</b><span style={{color:'var(--text3)'}}>Avg close</span></span>
          </div>
        </Card>

        <Card onClick={()=>setModal('open')}>
          <div className="fx-cap">Open work orders</div>
          <div style={{fontSize:40,fontWeight:500,margin:'8px 0 4px',letterSpacing:'-0.01em'}}>{open.length + inProgress.length}</div>
          {['P1','P2','P3','P4'].map(p => {
            const n = [...open, ...inProgress].filter(w=>w.priority===p).length
            const tot = Math.max(1, open.length + inProgress.length)
            return (
              <div key={p} style={{display:'flex',alignItems:'center',gap:10,marginTop:8}}>
                <span style={{width:22,fontSize:12,fontWeight:600,color:'var(--text2)'}}>{p}</span>
                <div style={{flex:1,height:7,background:'var(--bg3)',borderRadius:4}}><div style={{width:`${n/tot*100}%`,height:'100%',background:P_COLORS[p],borderRadius:4}}/></div>
                <span style={{width:16,fontSize:12,color:'var(--text3)',textAlign:'right'}}>{n}</span>
              </div>
            )
          })}
          <div style={{fontSize:12,color:'var(--text3)',marginTop:12}}>{inProgress.length} in progress · {closedToday.length} closed today</div>
        </Card>

        <Card onClick={()=>setModal(hasModule('assets') ? 'assets' : 'ppm')}>
          {hasModule('assets') && <>
            <div className="fx-cap">Assets</div>
            <div style={{fontSize:40,fontWeight:500,margin:'8px 0 2px',letterSpacing:'-0.01em'}}>{assets.length.toLocaleString('en-US')}</div>
            <div style={{fontSize:12.5,color:'var(--text3)'}}>{catData.length} categories{storeCount ? ` · ${storeCount} stores` : ''}</div>
          </>}
          <div className="fx-cap" style={{marginTop: hasModule('assets') ? 22 : 0}}>PPM due · 7 days</div>
          <div style={{display:'flex',alignItems:'baseline',gap:8,marginTop:6}}>
            <span style={{fontSize:28,fontWeight:500}}>{ppmDue.length}</span>
            <span style={{fontSize:12.5,fontWeight:500,color: ppmOverdue.length ? 'var(--red)' : 'var(--green)'}}>{ppmOverdue.length ? `${ppmOverdue.length} overdue` : 'All on schedule'}</span>
          </div>
        </Card>

        <Card className="fx-span-r2">
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}>
            <div className="fx-cap">Branches needing attention</div>
            {hasModule('schedule') && <button onClick={()=>navigate('/schedule')} style={{background:'none',border:'none',color:'var(--gold-text)',fontSize:12.5,fontWeight:600,cursor:'pointer'}}>View map</button>}
          </div>
          <div style={{marginTop:10}}>
            {attention.length === 0 && (
              <div style={{display:'flex',alignItems:'center',gap:8,padding:'18px 0',color:'var(--green)',fontSize:13.5,fontWeight:500}}><CircleCheck size={17} strokeWidth={1.75}/>Every branch is on track</div>
            )}
            {attention.slice(0,6).map(b => (
              <div key={b.id} onClick={()=>navigate(b.id ? `/work-orders?store=${b.id}` : '/work-orders')} style={{display:'flex',alignItems:'center',gap:12,padding:'11px 0',borderTop:'1px solid var(--border)',cursor:'pointer'}}>
                <div style={{width:32,height:32,borderRadius:8,background:'var(--bg3)',color:'var(--gold-text)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><Building2 size={16} strokeWidth={1.75}/></div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:600,fontSize:13.5,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{b.name}</div>
                  <div style={{fontSize:12,color:'var(--red)'}}>{b.count} breached · {b.top}</div>
                </div>
                <ChevronRight size={16} color="var(--text3)"/>
              </div>
            ))}
          </div>
        </Card>

        <Card className="fx-span-c2">
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}>
            <div className="fx-cap">Work orders per month</div>
            <span style={{fontSize:12,color:'var(--text3)'}}>Last 12 months</span>
          </div>
          <MonthBars months={months}/>
        </Card>
      </div>

      {/* Recent WOs table */}
      <div style={{background:'var(--card-bg)',borderRadius:14,border:'1px solid var(--border)',overflow:'hidden'}}>
        <div style={{padding:'16px 20px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <h2 style={{margin:0,fontSize:22}}>Recent work orders</h2>
          <button onClick={()=>navigate('/work-orders')} style={{background:'none',border:'none',color:'var(--gold-text)',fontSize:13,cursor:'pointer',fontWeight:600,display:'flex',alignItems:'center',gap:4}}>View all <ChevronRight size={15}/></button>
        </div>
        <div style={{overflowX:'auto'}}>
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:13.5}}>
            <thead>
              <tr style={{background:'var(--bg)'}}>
                {['Report no.','Priority','Title','Store','Status','SLA'].map(h=>(
                  <th key={h} className="fx-cap" style={{padding:'11px 18px',textAlign:'left',borderTop:'1px solid var(--border)',borderBottom:'1px solid var(--border)',whiteSpace:'nowrap'}}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {wos.slice(0,8).map(wo => {
                const breach = slaBreached(wo)
                return (
                  <tr key={wo.id} onClick={()=>navigate(`/work-orders/${wo.id}`)} style={{borderBottom:'1px solid var(--border)',cursor:'pointer'}}
                    onMouseEnter={e=>e.currentTarget.style.background='var(--hover-bg)'}
                    onMouseLeave={e=>e.currentTarget.style.background='transparent'}
                  >
                    <td style={{padding:'12px 18px',color:'var(--text3)',whiteSpace:'nowrap',fontVariantNumeric:'tabular-nums'}}>{wo.report_no || `#${String(wo.id).slice(0,6).toUpperCase()}`}</td>
                    <td style={{padding:'12px 18px'}}><span style={{display:'inline-flex',alignItems:'center',gap:6,border:'1px solid var(--border)',borderRadius:6,padding:'2px 8px',fontSize:12,fontWeight:600,color:'var(--text2)'}}><i style={{width:6,height:6,borderRadius:'50%',background:P_COLORS[wo.priority]||'#999'}}/>{wo.priority}</span></td>
                    <td style={{padding:'12px 18px',color:'var(--text)',fontWeight:500,maxWidth:340,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{wo.title}</td>
                    <td style={{padding:'12px 18px',color:'var(--text2)',whiteSpace:'nowrap'}}>{wo.stores?.name?.split('-').pop().trim()||'—'}</td>
                    <td style={{padding:'12px 18px'}}><span style={{display:'inline-flex',alignItems:'center',gap:6,border:'1px solid var(--border)',borderRadius:6,padding:'2px 8px',fontSize:12,fontWeight:600,color:'var(--text2)',whiteSpace:'nowrap'}}><i style={{width:6,height:6,borderRadius:'50%',background:STATUS_DOT[wo.status]||'#999'}}/>{STATUS_LABEL[wo.status] || wo.status}</span></td>
                    <td style={{padding:'12px 18px',whiteSpace:'nowrap'}}>
                      {['closed','completed'].includes(wo.status)
                        ? <span style={{display:'inline-flex',alignItems:'center',gap:5,color:'var(--text3)',fontSize:12.5,fontWeight:600}}><CircleCheck size={14} strokeWidth={1.75}/>Done</span>
                        : breach
                        ? <span style={{display:'inline-flex',alignItems:'center',gap:5,color:'var(--red)',fontSize:12.5,fontWeight:600}}><CircleAlert size={14} strokeWidth={1.75}/>Breached</span>
                        : <span style={{display:'inline-flex',alignItems:'center',gap:5,color:'var(--green)',fontSize:12.5,fontWeight:600}}><CircleCheck size={14} strokeWidth={1.75}/>On track</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ═══ MODALS ═══ */}

      {/* TOTAL */}
      {modal==='total' && (
        <Modal title="All Work Orders" subtitle={`${wos.length} total · Avg resolution: ${avgRes()}`} onClose={()=>setModal(null)}>
          {/* Filter tabs */}
          <div role="tablist" style={{display:'flex',gap:2,marginBottom:20,flexWrap:'wrap',background:'var(--bg3)',border:'1px solid var(--border)',borderRadius:10,padding:3,width:'fit-content',maxWidth:'100%'}}>
            {['all','open','in_progress','on_hold','completed','closed'].map(f=>(
              <button key={f} role="tab" aria-selected={woFilter===f} onClick={()=>setWoFilter(f)} style={{
                padding:'6px 12px',borderRadius:8,border:'none',cursor:'pointer',fontSize:12.5,
                background:woFilter===f?'var(--card-bg)':'transparent',boxShadow:woFilter===f?'var(--shadow)':'none',
                color:woFilter===f?'var(--text)':'var(--text3)',fontWeight:woFilter===f?600:500,
              }}>
                {f==='all'?'All':STATUS_LABEL[f]} <span style={{color:'var(--text3)',fontWeight:500}}>{f==='all'?wos.length:wos.filter(w=>w.status===f).length}</span>
              </button>
            ))}
          </div>
          {/* By priority */}
          <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:14,padding:'18px 20px',marginBottom:16}}>
            <div className="fx-cap" style={{marginBottom:12}}>By priority</div>
            <CSSBarChart data={byPriorityFiltered(filteredWos)} dataKey="count" labelKey="label" color={['#C2302F','#C98A1B','#7A8B6F','#16805F']}/>
          </div>
          {/* By status */}
          <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:14,padding:'18px 20px',marginBottom:16}}>
            <div className="fx-cap" style={{marginBottom:12}}>By status</div>
            {statusData.map(s=>(
              <HBar key={s.label} label={s.label} value={s.count} max={Math.max(...statusData.map(x=>x.count),1)} total={wos.length} color="#C5A572"/>
            ))}
          </div>
          {/* By store */}
          <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:14,padding:'18px 20px',marginBottom:16}}>
            <div className="fx-cap" style={{marginBottom:12}}>By branch (top 8)</div>
            {storeData.map((s,i)=>(
              <HBar key={i} label={s.label} value={s.count} max={Math.max(...storeData.map(x=>x.count),1)} total={filteredWos.length} color="#0F5A43"/>
            ))}
          </div>
          {/* List */}
          <div className="fx-cap" style={{marginBottom:10}}>Work orders</div>
          {filteredWos.slice(0,15).map(wo=>(
            <WOItem key={wo.id} wo={wo} onClick={()=>{setModal(null);navigate(`/work-orders/${wo.id}`)}}/>
          ))}
          {filteredWos.length>15&&<div style={{textAlign:'center',color:'var(--text3)',fontSize:12,padding:10}}>+{filteredWos.length-15} more · <span style={{cursor:'pointer',color:'var(--gold-text)',fontWeight:600}} onClick={()=>navigate('/work-orders')}>View all work orders</span></div>}
        </Modal>
      )}

      {/* OPEN */}
      {modal==='open' && (
        <Modal title="Open Work Orders" subtitle={`${open.length} active · ${breached.filter(w=>open.includes(w)).length} SLA breached`} onClose={()=>setModal(null)}>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))',gap:12,marginBottom:16}}>
            {['P1','P2','P3','P4'].map(p=>{
              const pWos=open.filter(w=>w.priority===p)
              const pb=pWos.filter(slaBreached).length
              return (
                <div key={p} style={{padding:'16px 18px',background:'var(--card-bg)',border:'1px solid var(--border)',borderTop:`3px solid ${P_COLORS[p]}`,borderRadius:12}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}>
                    <span className="fx-cap" style={{color:'var(--text2)'}}>{p} · {P_NAME[p]}</span>
                  </div>
                  <div style={{fontSize:32,fontWeight:600,color:'var(--text)',margin:'6px 0 2px',lineHeight:1.1}}>{pWos.length}</div>
                  <div style={{fontSize:12,color:'var(--text3)'}}>Fix within {SLA_TEXT[p]}</div>
                  <div style={{display:'flex',alignItems:'center',gap:6,fontSize:12.5,marginTop:10,paddingTop:10,borderTop:'1px solid var(--border)',color:pb>0?'#C2302F':'var(--green)',fontWeight:600}}>
                    {pb>0?<CircleAlert size={14}/>:<CircleCheck size={14}/>}{pb>0?`${pb} past SLA`:'All on track'}
                  </div>
                </div>
              )
            })}
          </div>
          <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:14,padding:'18px 20px',marginBottom:16}}>
            <div className="fx-cap" style={{marginBottom:12}}>Open by branch</div>
            {groupBy(open,w=>w.stores?.name?.split('-').pop().trim(),'label').slice(0,8).map((s,i)=>(
              <HBar key={i} label={s.label} value={s.count} max={Math.max(...groupBy(open,w=>w.stores?.name?.split('-').pop().trim(),'label').map(x=>x.count),1)} total={open.length} color="#C5A572"/>
            ))}
          </div>
          <div className="fx-cap" style={{marginBottom:10}}>Open work orders</div>
          {open.map(wo=>(
            <WOItem key={wo.id} wo={wo} onClick={()=>{setModal(null);navigate(`/work-orders/${wo.id}`)}}/>
          ))}
          {open.length===0&&<div style={{textAlign:'center',color:'var(--text3)',padding:30}}>No open work orders</div>}
        </Modal>
      )}

      {/* IN PROGRESS */}
      {modal==='progress' && (
        <Modal title="In Progress" subtitle={`${inProgress.length} work orders currently being worked on`} onClose={()=>setModal(null)}>
          <div style={{marginBottom:20}}>
            <CSSBarChart data={byPriorityFiltered(inProgress)} dataKey="count" labelKey="label" color={['#C2302F','#C98A1B','#7A8B6F','#16805F']} maxH={140}/>
          </div>
          {inProgress.length===0
            ?<div style={{textAlign:'center',color:'var(--text3)',padding:40}}>No work orders in progress right now</div>
            :inProgress.map(wo=>(
              <WOItem key={wo.id} wo={wo} onClick={()=>{setModal(null);navigate(`/work-orders/${wo.id}`)}}/>
            ))
          }
        </Modal>
      )}

      {/* ASSETS */}
      {modal==='assets' && (
        <Modal title="Assets" subtitle={`${assets.length} registered assets across ${catData.length} categories`} onClose={()=>setModal(null)}>
          <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:14,padding:'18px 20px',marginBottom:16}}>
            <div className="fx-cap" style={{marginBottom:12}}>By category</div>
            <CSSBarChart data={catData} dataKey="count" labelKey="label" color="#0F5A43"/>
          </div>
          <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:14,padding:'18px 20px',marginBottom:16}}>
            <div className="fx-cap" style={{marginBottom:12}}>Breakdown</div>
            {catData.map((c,i)=>(
              <HBar key={i} label={c.label} value={c.count} max={Math.max(...catData.map(x=>x.count),1)} total={assets.length} color="#0F5A43"/>
            ))}
          </div>
          <div className="fx-cap" style={{marginBottom:10}}>Asset status</div>
          {['active','inactive','faulty','under_maintenance'].map(s=>{
            const cnt=assets.filter(a=>a.status===s).length
            return cnt>0?(
              <HBar key={s} label={s.replace('_',' ')} value={cnt} max={assets.length} total={assets.length} color={s==='active'?'#16805F':s==='faulty'?'#C2302F':'#C98A1B'}/>
            ):null
          })}
          <div className="fx-cap" style={{marginTop:20,marginBottom:10}}>Assets by branch · top 8</div>
          {groupBy(assets,a=>a.stores?.name?.split('-').pop().trim()||'Unknown','label').slice(0,8).map((s,i)=>(
            <HBar key={i} label={s.label} value={s.count} max={Math.max(...groupBy(assets,a=>a.stores?.name?.split('-').pop().trim()||'Unknown','label').map(x=>x.count),1)} total={assets.length} color="#A9844F"/>
          ))}
        </Modal>
      )}

      {/* PPM */}
      {modal==='ppm' && (
        <Modal title="PPM Schedule" subtitle={`${ppmTasks.length} total tasks · ${ppmDue.length} due this week`} onClose={()=>setModal(null)}>
          <StatTiles min={150} items={[
            { label:'Due this week', value: ppmDue.length, dot:'#C98A1B' },
            { label:'Overdue', value: ppmOverdue.length, dot:'#C2302F' },
            { label:'Completed', value: ppmTasks.filter(t=>t.status==='done').length, dot:'#16805F' },
          ]}/>
          {ppmDue.length===0
            ?<div style={{textAlign:'center',color:'var(--text3)',padding:30}}>No PPM tasks due this week</div>
            :<>
              <div className="fx-cap" style={{marginBottom:10}}>Due soon</div>
              {ppmDue.map(t=>{
                const over=new Date(t.due_date)<new Date()
                return (
                  <div key={t.id} style={{display:'flex',alignItems:'center',gap:12,padding:'12px 16px',background:'var(--card-bg)',border:'1px solid var(--border)',borderLeft:`3px solid ${over?'#C2302F':'var(--border)'}`,borderRadius:12,marginBottom:8}}>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:500,fontSize:13}}>{t.title}</div>
                      <div style={{fontSize:11,color:'var(--text3)'}}>{t.stores?.name?.split('-').pop().trim()||'—'} · Due {new Date(t.due_date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</div>
                    </div>
                    {over&&<span style={{fontSize:12,fontWeight:600,color:'#C2302F'}}>Overdue</span>}
                  </div>
                )
              })}
            </>
          }
        </Modal>
      )}

      {/* CLOSED */}
      {modal==='closed' && (
        <Modal title="Closed Work Orders" subtitle={`${allClosed.length} total · ${closedToday.length} today`} onClose={()=>setModal(null)}>
          <StatTiles min={150} items={[
            { label:'Today', value: closedToday.length, dot:'#16805F' },
            { label:'This week', value: allClosed.filter(w=>new Date(w.updated_at)>new Date(Date.now()-7*86400000)).length, dot:'#C5A572' },
            { label:'All time', value: allClosed.length, dot:'#9A9488' },
          ]}/>
          <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:14,padding:'18px 20px',marginBottom:16}}>
            <div className="fx-cap" style={{marginBottom:12}}>Closed by priority</div>
            <CSSBarChart data={byPriorityFiltered(allClosed)} dataKey="count" labelKey="label" color={['#C2302F','#C98A1B','#7A8B6F','#16805F']}/>
          </div>
          <div style={{background:'var(--card-bg)',border:'1px solid var(--border)',borderRadius:14,padding:'18px 20px',marginBottom:16}}>
            <div className="fx-cap" style={{marginBottom:12}}>Closed by branch</div>
            {groupBy(allClosed,w=>w.stores?.name?.split('-').pop().trim(),'label').slice(0,8).map((s,i)=>(
              <HBar key={i} label={s.label} value={s.count} max={Math.max(...groupBy(allClosed,w=>w.stores?.name?.split('-').pop().trim(),'label').map(x=>x.count),1)} total={allClosed.length} color="#0F5A43"/>
            ))}
          </div>
          <div className="fx-cap" style={{marginBottom:10}}>Recently closed</div>
          {allClosed.slice(0,10).map(wo=>(
            <WOItem key={wo.id} wo={wo} showBreached={false} onClick={()=>{setModal(null);navigate(`/work-orders/${wo.id}`)}}/>
          ))}
          {allClosed.length===0&&<div style={{textAlign:'center',color:'var(--text3)',padding:30}}>No closed work orders yet</div>}
        </Modal>
      )}
    </div>
  )
}

function byPriorityFiltered(list) {
  return ['P1','P2','P3','P4'].map(p=>({ label:p, count:list.filter(w=>w.priority===p).length }))
}
