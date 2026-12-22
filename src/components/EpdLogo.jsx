// EPD brand: deep-emerald tile with a thin champagne-gold edge, "EPD" in a classic serif
// with a fine gold rule, and the wordmark "EPD | FACILITIES". Used wherever the workspace
// has no logo of its own. Fonts are loaded once in src/index.js.

export const EPD_EMERALD = '#0B3B2E'
export const EPD_GOLD = '#C5A572'

export function EpdMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="EPD" style={{ display:'block', flexShrink:0 }}>
      <rect x="1" y="1" width="62" height="62" rx="12" fill={EPD_EMERALD} stroke={EPD_GOLD} strokeWidth="1.6"/>
      <text x="32" y="39" textAnchor="middle" fontFamily="'Cormorant Garamond', Georgia, serif" fontWeight="700" fontSize="23" letterSpacing="1.2" fill={EPD_GOLD}>EPD</text>
      <rect x="22" y="45" width="20" height="1.4" fill={EPD_GOLD}/>
    </svg>
  )
}

// compact: hide "FACILITIES" (narrow spaces)
export function EpdWordmark({ size = 16, color = 'var(--text)', className, compact = false }) {
  return (
    <span className={className} style={{ display:'inline-flex', alignItems:'center', gap:'0.55em', lineHeight:1, whiteSpace:'nowrap' }}>
      <span style={{ fontFamily:"'Cormorant Garamond', Georgia, serif", fontWeight:600, fontSize:size * 1.3, letterSpacing:'0.16em', color }}>EPD</span>
      {!compact && <>
        <span className="epd-sub" style={{ width:1, height:size * 0.9, background:color, opacity:0.3 }}/>
        <span className="epd-sub" style={{ fontFamily:"'Inter Variable', 'Inter', sans-serif", fontWeight:600, fontSize:Math.max(9, size * 0.5), letterSpacing:'0.3em', color:'var(--gold-text, #8C6A3F)' }}>FACILITIES</span>
      </>}
    </span>
  )
}
