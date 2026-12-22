// EPD brand: the logo mark (a rounded tile with a bold "E" and a live green dot)
// and the wordmark set in Sora. Used wherever the workspace has no logo of its own.
import '@fontsource/sora/600.css'
import '@fontsource/sora/700.css'

let gid = 0

export function EpdMark({ size = 28 }) {
  const id = `epd-g-${++gid}`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="EPD" style={{ display:'block', flexShrink:0 }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#25B98A"/>
          <stop offset="1" stopColor="#0B6E50"/>
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${id})`}/>
      <g fill="#fff">
        <rect x="17" y="15" width="8" height="34" rx="3"/>
        <rect x="17" y="15" width="30" height="8" rx="3"/>
        <rect x="17" y="28" width="20" height="8" rx="3"/>
        <rect x="17" y="41" width="30" height="8" rx="3"/>
      </g>
      <circle cx="45" cy="32" r="4.5" fill="#B6F2D8"/>
    </svg>
  )
}

export function EpdWordmark({ size = 16, color = 'var(--text)', className }) {
  return (
    <span className={className} style={{
      fontFamily: "'Sora', 'DM Sans', sans-serif", fontWeight: 700, fontSize: size,
      letterSpacing: '0.08em', color, lineHeight: 1,
    }}>
      EPD
    </span>
  )
}
