// EPD brand: the logo mark (navy tile with "EPD" and a green underline, green edge)
// and the wordmark "EPD | FACILITIES" set in Sora. Used wherever the workspace has no logo of its own.
import '@fontsource/sora/600.css'
import '@fontsource/sora/800.css'

export function EpdMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="EPD" style={{ display:'block', flexShrink:0 }}>
      <rect x="1.5" y="1.5" width="61" height="61" rx="14" fill="#0F2233" stroke="#1D9E75" strokeWidth="3"/>
      <text x="32" y="38.5" textAnchor="middle" fontFamily="Sora, 'DM Sans', sans-serif" fontWeight="800" fontSize="20" fill="#fff" letterSpacing="0.5">EPD</text>
      <rect x="16" y="44" width="32" height="4" rx="2" fill="#25B98A"/>
    </svg>
  )
}

// compact: hide "FACILITIES" (narrow spaces such as the sidebar)
export function EpdWordmark({ size = 16, color = 'var(--text)', className, compact = false }) {
  return (
    <span className={className} style={{ display:'inline-flex', alignItems:'center', gap:'0.45em', lineHeight:1, whiteSpace:'nowrap' }}>
      <span style={{ fontFamily:"'Sora', 'DM Sans', sans-serif", fontWeight:800, fontSize:size, letterSpacing:'0.04em', color }}>EPD</span>
      {!compact && <>
        <span className="epd-sub" style={{ width:1, height:size * 0.9, background:color, opacity:0.35 }}/>
        <span className="epd-sub" style={{ fontFamily:"'Sora', 'DM Sans', sans-serif", fontWeight:600, fontSize:size * 0.55, letterSpacing:'0.14em', color:'#1D9E75' }}>FACILITIES</span>
      </>}
    </span>
  )
}
