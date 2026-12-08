// Store inspections & audits (fx20). Pure helpers shared by the screens and the PDF / Excel export.

export const RESULT = {
  pass: { label: 'Pass', icon: '✓', color: 'var(--green)', bg: 'var(--green-bg, rgba(14,124,90,0.12))', hex: '0E7C5A', hexBg: 'E8F7F2' },
  fail: { label: 'Fail', icon: '✗', color: 'var(--red)',   bg: 'var(--red-bg, rgba(194,48,47,0.12))',   hex: 'C2302F', hexBg: 'FDEAEA' },
  na:   { label: 'N/A',  icon: '—', color: 'var(--text3)', bg: 'var(--bg)',                                hex: '6B6B6B', hexBg: 'F3F3F3' },
}

export function gradeOf(score) {
  if (score == null) return null
  return score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : 'D'
}

// Same rule as the database trigger: score = pass ÷ (pass + fail); N/A does not count.
export function tally(sections) {
  let pass = 0, fail = 0, na = 0, photos = 0, open = 0
  for (const s of sections || []) for (const it of s.items || []) {
    if (it.result === 'pass') pass++
    else if (it.result === 'fail') fail++
    else if (it.result === 'na') na++
    else open++
    photos += Array.isArray(it.photos) ? it.photos.length : 0
  }
  const score = pass + fail ? Math.round(pass * 100 / (pass + fail)) : null
  return { pass, fail, na, open, photos, score, grade: gradeOf(score), total: pass + fail + na + open }
}

export function sectionTally(section) { return tally([section]) }

// Checklist template → blank answers for a new inspection
export function freshSections(templateSections) {
  return (templateSections || []).map(s => ({
    title: s.title || 'Section',
    items: (s.items || []).filter(i => (i.text || '').trim()).map(i => ({ text: i.text.trim(), result: null, comment: '', reading: '', photos: [] })),
  })).filter(s => s.items.length)
}

// What still blocks "Finish inspection"
export function finishProblems(sections) {
  const out = []
  ;(sections || []).forEach((s, si) => (s.items || []).forEach((it, ii) => {
    if (!it.result) out.push({ si, ii, why: 'not answered' })
    else if (it.result === 'fail' && !(it.comment || '').trim()) out.push({ si, ii, why: 'failed item needs a comment' })
  }))
  return out
}

// Work order link kept on work_orders.source_ref (fx20): inspection:<id>:<section>.<item>
export const itemRef = (inspectionId, si, ii) => `inspection:${inspectionId}:${si}.${ii}`

export function photoPath(storeId, inspectionId) {
  return `store/${storeId}/inspections/${inspectionId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
}

// Draw a dark band with the caption at the bottom of a photo (store · time · report no), returns a JPEG data URL.
export function stampPhoto(dataUrl, lines) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0)
      const fs = Math.max(14, Math.round(img.width / 40)), pad = Math.round(fs * 0.6)
      const band = (fs + pad) * lines.length + pad
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, img.height - band, img.width, band)
      ctx.fillStyle = '#ffffff'; ctx.font = `600 ${fs}px sans-serif`; ctx.textBaseline = 'top'
      lines.forEach((t, i) => ctx.fillText(String(t).slice(0, 90), pad, img.height - band + pad + i * (fs + pad)))
      resolve(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}

export const fmtDate = (d, opts) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai', ...opts }) : ''
export const fmtDateTime = (d) => d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Dubai' }) : ''
export function durationText(a, b) {
  if (!a || !b) return ''
  const m = Math.round((new Date(b) - new Date(a)) / 60000)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
