import { useEffect, useRef, useState } from 'react'

// Finger / mouse signature. Calls onChange(dataUrl) when a stroke ends, onChange(null) on Clear.
export default function SignaturePad({ value, onChange, disabled, label, height = 140 }) {
  const ref = useRef(null)
  const drawing = useRef(false)
  const [empty, setEmpty] = useState(!value)

  useEffect(() => {
    const c = ref.current; if (!c) return
    const ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height)
    if (value) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, c.width, c.height); img.src = value }
    setEmpty(!value)
    // only when the saved signature is replaced from outside (first load)
  }, [])

  function pos(e) {
    const c = ref.current, r = c.getBoundingClientRect(), p = e.touches ? e.touches[0] : e
    return { x: (p.clientX - r.left) * (c.width / r.width), y: (p.clientY - r.top) * (c.height / r.height) }
  }
  function start(e) {
    if (disabled) return
    drawing.current = true
    const ctx = ref.current.getContext('2d'), { x, y } = pos(e)
    ctx.beginPath(); ctx.moveTo(x, y)
  }
  function move(e) {
    if (!drawing.current || disabled) return
    if (e.cancelable) e.preventDefault()
    const ctx = ref.current.getContext('2d'), { x, y } = pos(e)
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#111111'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.lineTo(x, y); ctx.stroke(); setEmpty(false)
  }
  function end() {
    if (!drawing.current) return
    drawing.current = false
    onChange && onChange(ref.current.toDataURL('image/png'))
  }
  function clear() {
    const c = ref.current, ctx = c.getContext('2d')
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); setEmpty(true)
    onChange && onChange(null)
  }

  return (
    <div>
      {label && <div style={{ color: 'var(--text2)', fontSize: 12, marginBottom: 5 }}>{label}</div>}
      <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: '#ffffff', position: 'relative' }}>
        <canvas ref={ref} width={600} height={180} aria-label={label || 'Signature'}
          style={{ display: 'block', width: '100%', height, cursor: disabled ? 'default' : 'crosshair', touchAction: 'none' }}
          onMouseDown={start} onMouseMove={move} onMouseUp={end} onMouseLeave={end}
          onTouchStart={start} onTouchMove={move} onTouchEnd={end}/>
        {empty && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9a9a9a', fontSize: 12, pointerEvents: 'none' }}>Sign here</div>}
      </div>
      {!disabled && <button type="button" onClick={clear} style={{ marginTop: 6, background: 'transparent', border: '1px solid var(--border)', color: 'var(--text2)', borderRadius: 6, padding: '4px 10px', fontSize: 12, cursor: 'pointer' }}>Clear</button>}
    </div>
  )
}
