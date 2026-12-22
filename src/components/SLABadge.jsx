import { useState, useEffect } from 'react'
import { getSLAStatus, formatRemaining } from '../lib/sla'
import { SlaText } from './lux'

export default function SLABadge({ priority, createdAt, status, dueAt }) {
  const [sla, setSla] = useState(null)

  useEffect(() => {
    function update() { setSla(getSLAStatus(priority, createdAt, status, dueAt)) }
    update()
    const t = setInterval(update, 60000)
    return () => clearInterval(t)
  }, [priority, createdAt, status, dueAt])

  if (!sla) return null
  if (sla.status === 'completed') return <SlaText state="done">Done</SlaText>

  const bar = { ok:'var(--green)', warning:'var(--amber)', breached:'var(--red)' }[sla.status] || 'var(--green)'

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:5, minWidth:120 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8 }}>
        <SlaText state={sla.status}>{sla.status === 'breached' ? 'Breached' : formatRemaining(sla.remainingMin)}</SlaText>
        <span style={{ color:'var(--text3)', fontSize:11, fontVariantNumeric:'tabular-nums' }}>{sla.pct}%</span>
      </div>
      <div style={{ height:3, background:'var(--bg3)', borderRadius:2, overflow:'hidden' }}>
        <div style={{ height:'100%', width:`${sla.pct}%`, background: bar, borderRadius:2, transition:'width 0.5s' }}/>
      </div>
    </div>
  )
}
