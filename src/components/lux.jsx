// Shared building blocks for the EPD luxury look (emerald + gold, Inter + Cormorant).
// Plain inline styles + theme CSS variables, so Light / Dark / Retro / Pro all keep working.
import { CircleCheck, CircleAlert, Clock } from 'lucide-react'

export const P_DOT = { P1:'#C2302F', P2:'#C98A1B', P3:'#7A8B6F', P4:'#16805F' }
export const STATUS_DOT = { open:'#C98A1B', travelling:'#7A8B6F', arrived:'#7A8B6F', in_progress:'#16805F', on_hold:'#C2302F', completed:'#16805F', closed:'#9A9488', pending:'#C98A1B', done:'#16805F', overdue:'#C2302F' }

// Page title (serif) + subtitle on the left, actions on the right
export function PageHeader({ title, subtitle, children }) {
  return (
    <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', gap:16, flexWrap:'wrap', marginBottom:22 }}>
      <div style={{ minWidth:0 }}>
        <h1 style={{ margin:0, fontSize:36, lineHeight:1.08, color:'var(--text)' }}>{title}</h1>
        {subtitle && <p style={{ margin:'7px 0 0', color:'var(--text3)', fontSize:13.5 }}>{subtitle}</p>}
      </div>
      {children && <div style={{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center' }}>{children}</div>}
    </div>
  )
}

// Buttons. kind: 'primary' (emerald) | 'ghost' (white, bordered) | 'danger'
export function Btn({ kind = 'ghost', icon: Icon, children, style, ...rest }) {
  const base = { height:38, display:'inline-flex', alignItems:'center', justifyContent:'center', gap:7, padding:'0 15px', borderRadius:9, fontSize:13.5, fontWeight:600, cursor: rest.disabled ? 'not-allowed' : 'pointer', whiteSpace:'nowrap', opacity: rest.disabled ? 0.55 : 1 }
  const kinds = {
    primary: { background:'var(--emerald, var(--green))', color:'#F7F2E7', border:'1px solid transparent' },
    ghost:   { background:'var(--card-bg)', color:'var(--text)', border:'1px solid var(--border)' },
    danger:  { background:'transparent', color:'var(--red)', border:'1px solid var(--red)' },
  }
  const iconColor = kind === 'primary' ? 'var(--gold, #C5A572)' : kind === 'danger' ? 'var(--red)' : 'var(--gold-text, var(--text2))'
  return (
    <button {...rest} style={{ ...base, ...kinds[kind], ...style }}>
      {Icon && <Icon size={16} strokeWidth={1.8} color={iconColor}/>}
      {children}
    </button>
  )
}

// Row of white stat tiles. items: [{ label, value, dot?, sub?, active?, onClick? }]
export function StatTiles({ items, min = 130 }) {
  return (
    <div style={{ display:'grid', gridTemplateColumns:`repeat(auto-fit, minmax(${min}px, 1fr))`, gap:10, marginBottom:18 }}>
      {items.map(t => (
        <div key={t.label} onClick={t.onClick}
          style={{ background:'var(--card-bg)', border:`1px solid ${t.active ? 'var(--gold, #C5A572)' : 'var(--border)'}`, boxShadow: t.active ? 'inset 0 2px 0 var(--gold, #C5A572)' : 'none',
            borderRadius:12, padding:'14px 16px', cursor: t.onClick ? 'pointer' : 'default', transition:'border-color 0.15s' }}>
          <div className="fx-cap" style={{ display:'flex', alignItems:'center', gap:6, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
            {t.dot && <i style={{ width:6, height:6, borderRadius:'50%', background:t.dot, display:'inline-block', flexShrink:0 }}/>}{t.label}
          </div>
          <div style={{ fontSize:26, fontWeight:500, letterSpacing:'-0.01em', marginTop:6, color:'var(--text)', fontVariantNumeric:'tabular-nums' }}>{t.value}</div>
          {t.sub && <div style={{ fontSize:12, color:'var(--text3)', marginTop:2 }}>{t.sub}</div>}
        </div>
      ))}
    </div>
  )
}

// Small outlined label with a coloured dot (priority, status, category…)
export function Pill({ dot, children, style }) {
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:6, border:'1px solid var(--border)', borderRadius:6, padding:'2px 8px', fontSize:12, fontWeight:600, color:'var(--text2)', whiteSpace:'nowrap', background:'var(--card-bg)', ...style }}>
      {dot && <i style={{ width:6, height:6, borderRadius:'50%', background:dot, display:'inline-block' }}/>}{children}
    </span>
  )
}

export function SlaText({ state, children }) {
  const cfg = { breached:['var(--red)', CircleAlert], ok:['var(--green)', CircleCheck], warning:['var(--amber)', Clock], done:['var(--text3)', CircleCheck] }[state] || ['var(--text3)', Clock]
  const [color, I] = cfg
  return <span style={{ display:'inline-flex', alignItems:'center', gap:5, color, fontSize:12.5, fontWeight:600, whiteSpace:'nowrap' }}><I size={14} strokeWidth={1.8}/>{children}</span>
}

// White card with optional serif title row
export function Panel({ title, action, children, style, bodyStyle }) {
  return (
    <div style={{ background:'var(--card-bg)', border:'1px solid var(--border)', borderRadius:14, overflow:'hidden', ...style }}>
      {(title || action) && (
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, padding:'15px 20px', borderBottom:'1px solid var(--border)' }}>
          {title && <h2 style={{ margin:0, fontSize:21, color:'var(--text)' }}>{title}</h2>}
          {action}
        </div>
      )}
      <div style={bodyStyle}>{children}</div>
    </div>
  )
}

export const TH = { padding:'11px 16px', textAlign:'left', whiteSpace:'nowrap', textTransform:'uppercase', letterSpacing:'0.12em', fontSize:10.5, fontWeight:600, color:'var(--text3)', background:'var(--bg)', borderBottom:'1px solid var(--border)' }
