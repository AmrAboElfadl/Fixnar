import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ThemePicker from './ThemePicker'
import WorkspaceSwitcher from './WorkspaceSwitcher'
import ChangePassword from './ChangePassword'
import { useState as useStateCP } from 'react'
import { hasModule, moduleOfPath, BRAND } from '../lib/brand'
import { EpdMark, EpdWordmark } from './EpdLogo'
import {
  LayoutDashboard, ClipboardList, CalendarCheck, Truck, CalendarDays, ClipboardCheck,
  Building2, Package, Activity, Wrench, Handshake, Wallet, Receipt, BarChart3, Users, History,
  Pin, PinOff, KeyRound, LogOut, Zap,
} from 'lucide-react'

const DEV_EMAIL = import.meta.env.VITE_DEV_EMAIL || 'amrmorsy93@gmail.com'

// Grouped menu. Same pages, paths and role rules as before.
const NAV_GROUPS = [
  { title:'Operations', items:[
    { path:'/',            label:'Dashboard',       Icon:LayoutDashboard, roles:['admin','operations','technician'] },
    { path:'/work-orders', label:'Work Orders',     Icon:ClipboardList,   roles:['admin','operations','technician'] },
    { path:'/work-orders', label:'My Jobs',         Icon:ClipboardList,   roles:['vendor'] },
    { path:'/ppm',         label:'PPM Schedule',    Icon:CalendarCheck,   roles:['admin','operations'] },
    { path:'/schedule',    label:'Dispatch Board',  Icon:Truck,           roles:['admin','operations'] },
    { path:'/my-schedule', label:'My Schedule',     Icon:CalendarDays,    roles:['technician'] },
    { path:'/my-schedule', label:'30-Day Schedule', Icon:CalendarDays,    roles:['admin','operations'] },
    { path:'/inspections', label:'Inspections',     Icon:ClipboardCheck,  roles:['admin','operations','technician'] },
  ]},
  { title:'Assets', items:[
    { path:'/stores',      label:'Stores',          Icon:Building2,       roles:['admin','operations'] },
    { path:'/assets',      label:'Assets',          Icon:Package,         roles:['admin','operations','technician'] },
    { path:'/predictive',  label:'Predictive',      Icon:Activity,        roles:['admin','operations','technician'] },
    { path:'/inventory',   label:'Spare Parts',     Icon:Wrench,          roles:['admin','operations','technician'] },
    { path:'/vendors',     label:'Vendors',         Icon:Handshake,       roles:['admin','operations'] },
  ]},
  { title:'Business', items:[
    { path:'/budgets',     label:'Budgets',         Icon:Wallet,          roles:['admin','operations'] },
    { path:'/finance',     label:'Finance',         Icon:Receipt,         roles:['admin'] },
    { path:'/analytics',   label:'Analytics',       Icon:BarChart3,       roles:['admin'] },
  ]},
  { title:'Admin', items:[
    { path:'/users',       label:'Users & Access',  Icon:Users,           roles:['admin'] },
    { path:'/audit',       label:'Audit Trail',     Icon:History,         roles:['admin'] },
  ]},
]

const GOLD = '#CDAE6D'
const btn = { width:'100%', display:'flex', alignItems:'center', justifyContent:'center', gap:8, background:'transparent', border:'1px solid var(--border)', borderRadius:8, padding:'8px', color:'var(--text2)', fontSize:13, cursor:'pointer', marginBottom:8 }

export default function Sidebar({ open, onClose, pinned, onPin }) {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const role     = profile?.role || 'viewer'
  const isDev    = profile?.email === DEV_EMAIL && hasModule('dev')
  const [pwOpen, setPwOpen] = useStateCP(false)

  const initials = (profile?.full_name || profile?.email || 'U')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => w[0]).join('').slice(0,2).toUpperCase()

  async function handleSignOut() {
    try {
      await signOut()
    } catch(e) {
      // signOut failed, navigate anyway
    } finally {
      navigate('/login')
    }
  }

  const allowed = item => hasModule(moduleOfPath(item.path)) && (!item.roles || item.roles.includes(role))
  const groups = NAV_GROUPS.map(g => ({ ...g, items: g.items.filter(allowed) })).filter(g => g.items.length)

  return (
    <aside className="fx-sidebar" style={{
      width: '100%',
      height: '100vh',
      background: 'var(--surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      overflowY: 'auto',
      position: 'relative',
    }}>

      {/* Logo + pin */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        minHeight: 64, padding: '0 14px 0 18px',
        borderBottom: '1px solid var(--border)', flexShrink: 0,
      }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, minWidth:0 }}>
          {BRAND.logo
            ? <img src={BRAND.logo} alt="" style={{ width:30, height:30, borderRadius:8, objectFit:'contain', background:'#fff' }}/>
            : <EpdMark size={32}/>}
          {BRAND.isClient
            ? <span style={{ fontWeight:700, fontSize:15, color:'var(--text)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{BRAND.name}</span>
            : <EpdWordmark size={16} compact/>}
        </div>
        <button onClick={onPin} title={pinned ? 'Unpin sidebar' : 'Pin sidebar'} aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar'}
          style={{ width:30, height:30, display:'flex', alignItems:'center', justifyContent:'center', background: pinned ? 'var(--green-bg)' : 'transparent',
            border:'1px solid var(--border)', borderRadius:8, cursor:'pointer', color: pinned ? 'var(--green)' : 'var(--text3)', flexShrink:0 }}>
          {pinned ? <PinOff size={15} strokeWidth={1.75}/> : <Pin size={15} strokeWidth={1.75}/>}
        </button>
      </div>

      {/* Grouped menu */}
      <nav className="fx-nav" style={{ flex:1, padding:'6px 10px 10px', display:'flex', flexDirection:'column' }}>
        {groups.map(g => (
          <div key={g.title}>
            <div className="fx-cap" style={{ padding:'16px 10px 6px', color:'var(--text3)' }}>{g.title}</div>
            {g.items.map(item => (
              <NavLink
                key={item.path + item.label}
                to={item.path}
                end={item.path === '/'}
                onClick={!pinned ? onClose : undefined}
                style={({ isActive }) => ({
                  display:'flex', alignItems:'center', gap:11, position:'relative',
                  padding:'8px 10px', borderRadius:8, marginBottom:1,
                  color: isActive ? '#FFFFFF' : 'var(--text2)',
                  background: isActive ? 'rgba(255,255,255,0.08)' : 'transparent',
                  boxShadow: isActive ? `inset 3px 0 0 ${GOLD}` : 'none',
                  textDecoration:'none', fontSize:13.5,
                  fontWeight: isActive ? 600 : 450,
                  transition:'background 0.15s, color 0.15s',
                })}
              >
                {({ isActive }) => (<>
                  <item.Icon size={17} strokeWidth={1.75} color={isActive ? GOLD : 'currentColor'} style={{ opacity: isActive ? 1 : 0.75, flexShrink:0 }}/>
                  {item.label}
                </>)}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Developer Panel — only for dev email */}
      {isDev && (
        <div style={{ padding:'8px 10px', borderTop:'1px solid var(--border)' }}>
          <NavLink
            to="/dev"
            onClick={!pinned ? onClose : undefined}
            style={({ isActive }) => ({
              display:'flex', alignItems:'center', gap:10,
              padding:'9px 12px', borderRadius:9,
              background: isActive ? 'rgba(205,174,109,0.16)' : 'rgba(205,174,109,0.07)',
              border:`1px solid ${isActive ? GOLD : 'rgba(205,174,109,0.35)'}`,
              textDecoration:'none', transition:'all 0.15s',
            })}
          >
            <Zap size={17} strokeWidth={1.75} color={GOLD}/>
            <div>
              <div style={{ fontSize:13, fontWeight:600, color:GOLD }}>Developer</div>
              <div style={{ fontSize:10.5, color:'var(--text3)', marginTop:1 }}>Full control panel</div>
            </div>
          </NavLink>
        </div>
      )}

      {/* User profile */}
      <div style={{ padding:'14px 14px 16px', borderTop:'1px solid var(--border)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12 }}>
          <div style={{
            width:36, height:36, borderRadius:'50%',
            border:`1px solid ${GOLD}`, color:GOLD,
            display:'flex', alignItems:'center', justifyContent:'center',
            fontSize:12.5, fontWeight:600, flexShrink:0,
          }}>
            {initials}
          </div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ color:'var(--text)', fontSize:13, fontWeight:600, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
              {profile?.full_name || 'User'}
            </div>
            <div style={{ color:'var(--text3)', fontSize:11.5, textTransform:'capitalize' }}>{role}</div>
          </div>
        </div>
        <WorkspaceSwitcher/>
        <div style={{ marginBottom:8 }}><ThemePicker full/></div>
        <button onClick={() => setPwOpen(true)} style={btn}><KeyRound size={14} strokeWidth={1.75}/>Change password</button>
        {pwOpen && <ChangePassword onClose={() => setPwOpen(false)}/>}
        <button onClick={handleSignOut} style={{ ...btn, marginBottom:0 }}><LogOut size={14} strokeWidth={1.75}/>Sign out</button>
      </div>
    </aside>
  )
}
