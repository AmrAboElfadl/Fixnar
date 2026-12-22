import { useTheme } from '../context/ThemeContext'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import NotificationBell from './NotificationBell'
import ThemePicker from './ThemePicker'
import { BRAND, hasModule } from '../lib/brand'
import { EpdMark, EpdWordmark } from './EpdLogo'
import { Menu, Globe, ChevronDown, Plus, Check } from 'lucide-react'

const LANGS = [
  { code:'en', label:'EN', name:'English' },
  { code:'ar', label:'ع', name:'العربية' },
  { code:'ur', label:'UR', name:'اردو' },
]

const ghost = { height:38, display:'flex', alignItems:'center', justifyContent:'center', gap:6, background:'var(--surface)', border:'1px solid var(--border)', borderRadius:9, cursor:'pointer', color:'var(--text2)', fontSize:13, fontWeight:500 }

export default function TopBar({ onMenuToggle, pinned, sidebarW = 240 }) {
  const { lang, setLang } = useTheme()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [langOpen, setLangOpen] = useState(false)
  const current = LANGS.find(l => l.code === lang) || LANGS[0]
  const canCreate = ['admin','operations','technician'].includes(profile?.role) && hasModule('work-orders')

  return (
    <div className="fx-topbar" style={{
      position:'fixed', top:0, right:0, left: pinned ? sidebarW : 0,
      height:64, zIndex:300,
      background:'var(--sidebar-bg)',
      borderBottom:'1px solid var(--border)',
      display:'flex', alignItems:'center',
      justifyContent:'space-between',
      padding:'0 24px 0 16px',
      boxShadow:'var(--shadow)',
      transition:'left 0.25s ease',
    }}>

      {/* Left: menu button + logo (the sidebar shows the logo when it is pinned) */}
      <div style={{ display:'flex', alignItems:'center', gap:12, minWidth:0 }}>
        {!pinned && (
          <button onClick={onMenuToggle} title="Open menu" aria-label="Open menu" style={{ ...ghost, width:38 }}>
            <Menu size={18} strokeWidth={1.75}/>
          </button>
        )}
        {!pinned && (
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            {BRAND.logo
              ? <img src={BRAND.logo} alt="" style={{ width:30, height:30, borderRadius:8, objectFit:'contain', background:'#fff' }}/>
              : <EpdMark size={32}/>}
            {BRAND.isClient
              ? <span className="fx-brand" style={{ color:'var(--text)', fontSize:16, fontWeight:600, letterSpacing:'-0.3px' }}>{BRAND.name}</span>
              : <EpdWordmark className="fx-brand" size={16}/>}
          </div>
        )}
      </div>

      {/* Right: notifications, theme, language, new work order */}
      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
        <NotificationBell/>
        <div className="fx-hide-mobile"><ThemePicker/></div>

        <div style={{ position:'relative' }}>
          <button onClick={() => setLangOpen(o => !o)} aria-label="Language" style={{ ...ghost, padding:'0 11px' }}>
            <Globe size={16} strokeWidth={1.75}/> {current.label} <ChevronDown size={13} strokeWidth={1.75}/>
          </button>

          {langOpen && (
            <div style={{ position:'absolute', top:'calc(100% + 6px)', right:0, background:'var(--card-bg)', border:'1px solid var(--border)', borderRadius:10, padding:4, minWidth:160, boxShadow:'0 8px 24px rgba(0,0,0,0.10)', zIndex:400 }}>
              {LANGS.map(l => (
                <button key={l.code}
                  onClick={() => { setLang(l.code); setLangOpen(false) }}
                  style={{ display:'flex', alignItems:'center', gap:10, width:'100%', background: lang===l.code ? 'var(--green-bg)' : 'transparent', border:'none', borderRadius:7, padding:'9px 12px', cursor:'pointer', color: lang===l.code ? 'var(--green)' : 'var(--text)', fontSize:13, fontWeight: lang===l.code ? 600 : 400, textAlign:'left' }}>
                  <div>
                    <div style={{ fontSize:13 }}>{l.name}</div>
                    <div style={{ fontSize:11, color:'var(--text3)' }}>{l.label}</div>
                  </div>
                  {lang===l.code && <Check size={15} style={{ marginLeft:'auto' }}/>}
                </button>
              ))}
            </div>
          )}
        </div>

        {canCreate && (
          <button onClick={() => navigate('/work-orders?new=1')} className="fx-hide-mobile"
            style={{ height:38, display:'flex', alignItems:'center', gap:7, padding:'0 16px', background:'var(--emerald, var(--green))', color:'#F7F2E7', border:'none', borderRadius:9, cursor:'pointer', fontSize:13.5, fontWeight:600 }}>
            <Plus size={16} strokeWidth={2} color="var(--gold, #C5A572)"/> New work order
          </button>
        )}
      </div>

      {langOpen && <div onClick={() => setLangOpen(false)} style={{ position:'fixed', inset:0, zIndex:350 }}/>}
    </div>
  )
}
