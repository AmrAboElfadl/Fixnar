// PDF + Excel report of one inspection — the layout the owner approved on 2026-12-08
// (green header band, info grid, score box, summary by section, actions, checklist with photos, photo pages, sign-off).
// The builders are pure (data in → file out) so they can be tested in Node; the browser part loads photos and saves.
import { tally, sectionTally, fmtDate, fmtDateTime, durationText, itemRef } from './inspections'

const GREEN = [14, 124, 90], GREEN_BG = [232, 247, 242], RED = [194, 48, 47], RED_BG = [253, 234, 234]
const GREY = [107, 107, 107], GREY_BG = [243, 243, 243], BORDER = [224, 224, 224], TEXT = [24, 24, 24], BLUE = [31, 106, 184], AMBER = [154, 91, 0], AMBER_BG = [253, 243, 227]
const BADGE = { pass: { t: 'Pass', c: GREEN, bg: GREEN_BG }, fail: { t: 'Fail', c: RED, bg: RED_BG }, na: { t: 'N/A', c: GREY, bg: GREY_BG } }

// The built-in PDF fonts only know Latin-1 (+ a few) characters; swap the rest so nothing prints as garbage.
const SWAP = { '≥': '>=', '≤': '<=', '−': '-', '→': '->', '←': '<-', '✓': '', '✗': '', '✔': '', '✘': '', '•': '·', '…': '...', '‘': "'", '’': "'", '“': '"', '”': '"', '₂': '2', '₃': '3', '²': '2', '³': '3', '–': '-', '—': '-' }
export function pdfSafe(s) {
  return String(s ?? '').replace(/[^\x00-\xFF]/gu, ch => SWAP[ch] ?? (/\p{Extended_Pictographic}/u.test(ch) ? '' : '?')).replace(/\s+$/,'')
}

export function reportFileName(insp, store, ext) {
  const s = (store?.name || 'store').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  return `${insp.report_no || 'Inspection'}_${s}.${ext}`
}

// failed items with their work order (if one was created by hand)
function actionRows(insp, links) {
  const out = []
  ;(insp.sections || []).forEach((s, si) => (s.items || []).forEach((it, ii) => {
    if (it.result === 'fail') out.push({ section: s.title, item: it, wo: links?.[itemRef(insp.id, si, ii)] || null })
  }))
  return out
}

// ═════════════════════════════════════════════ PDF ═════════════════════════════════════════════
// images: { [storagePath]: { data: dataURL, w, h, thumb?: dataURL } }   links: { [itemRef]: { code, priority, due, assignee } }
export function buildInspectionPdf({ insp, store, images = {}, links = {}, generatedAt = new Date(), compress = true }, jsPDF, autoTable) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress })
  const W = 210, H = 297, M = 15, CW = W - 2 * M
  const t = tally(insp.sections), actions = actionRows(insp, links)
  const woCount = actions.filter(a => a.wo).length
  const good = t.score != null && t.score >= 80
  const base = { font: 'helvetica', fontSize: 9, textColor: TEXT, lineColor: BORDER, lineWidth: 0.2, cellPadding: 1.8, valign: 'middle' }
  const tableOpts = { margin: { left: M, right: M, top: 28, bottom: 16 }, theme: 'grid', styles: base }
  doc.setProperties({ title: `Inspection ${insp.report_no || ''}`, author: 'Fixnar' })
  const heading = (txt, y) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...TEXT); doc.text(pdfSafe(txt), M, y); return y + 3 }
  const endY = () => doc.lastAutoTable.finalY
  const room = (y, need) => { if (y + need > H - 18) { doc.addPage(); return 30 } return y }

  // info grid
  const when = fmtDateTime(insp.started_at) + (insp.completed_at ? ` (${durationText(insp.started_at, insp.completed_at)})` : '')
  autoTable(doc, { ...tableOpts, startY: 28,
    body: [['Store', store?.name || '', 'Date / time', when], ['Address', store?.address || '', 'Checklist', insp.template_name || ''],
      ['Inspector', insp.inspector_name || '', 'Store manager', insp.manager_name || '']].map(r => r.map(pdfSafe)),
    columnStyles: { 0: { cellWidth: 24, fontStyle: 'bold', fillColor: GREY_BG }, 1: { cellWidth: 66 }, 2: { cellWidth: 28, fontStyle: 'bold', fillColor: GREY_BG }, 3: { cellWidth: 62 } } })

  // score box
  const big = t.score == null ? '—' : `${t.score}%`
  autoTable(doc, { ...tableOpts, startY: endY() + 6, theme: 'plain',
    body: [[pdfSafe(big), t.pass, t.fail, t.na, woCount], [`Score · Grade ${t.grade || '-'}`, 'Passed', 'Failed', 'Not applicable', 'Work orders']],
    styles: { ...base, halign: 'center', lineWidth: 0 },
    columnStyles: { 0: { cellWidth: 44 }, 1: { cellWidth: 34 }, 2: { cellWidth: 34 }, 3: { cellWidth: 34 }, 4: { cellWidth: 34 } },
    didParseCell: (d) => {
      if (d.column.index === 0) d.cell.styles.fillColor = good ? GREEN_BG : AMBER_BG
      if (d.row.index === 0) {
        d.cell.styles.fontStyle = 'bold'; d.cell.styles.fontSize = d.column.index === 0 ? 26 : 17
        d.cell.styles.textColor = [good ? GREEN : AMBER, GREEN, RED, GREY, BLUE][d.column.index]; d.cell.styles.cellPadding = { top: 4, bottom: 1, left: 1, right: 1 }
      } else { d.cell.styles.fontSize = 8.5; d.cell.styles.textColor = GREY; d.cell.styles.cellPadding = { top: 1, bottom: 4, left: 1, right: 1 } }
    },
    didDrawPage: () => {},
  })
  const sb = doc.lastAutoTable; doc.setDrawColor(...BORDER); doc.setLineWidth(0.3)
  const boxTop = sb.settings.startY ?? (endY() - 22); doc.rect(M, boxTop, CW, endY() - boxTop); doc.line(M + 44, boxTop, M + 44, endY())
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GREY)
  doc.text('Score = passed / (passed + failed). Not-applicable items do not count. Grade: A >= 90 % · B >= 80 % · C >= 70 % · D below 70 %.', M, endY() + 4)

  // summary by section
  let y = heading('Summary by section', endY() + 12)
  autoTable(doc, { ...tableOpts, startY: y,
    head: [['Section', 'Pass', 'Fail', 'N/A', 'Score']],
    body: (insp.sections || []).map(s => { const st = sectionTally(s); return [pdfSafe(s.title), st.pass, st.fail, st.na, st.score == null ? '-' : st.score + '%'] }),
    headStyles: { fillColor: GREY_BG, textColor: TEXT, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 90 }, 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' } } })

  // actions
  if (actions.length) {
    y = heading('Actions — failed items', room(endY() + 10, 30))
    autoTable(doc, { ...tableOpts, startY: y,
      head: [['Failed item', 'Work order', 'Priority', 'Due', 'Assigned to']],
      body: actions.map(a => [pdfSafe(a.item.text) + '\n' + pdfSafe(`${a.section}${a.item.comment ? ' - ' + a.item.comment : ''}`),
        a.wo ? pdfSafe(a.wo.code) : 'Not created', a.wo?.priority || '', a.wo?.due ? fmtDate(a.wo.due) : '', pdfSafe(a.wo?.assignee || '')]),
      headStyles: { fillColor: GREY_BG, textColor: TEXT, fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 78 }, 1: { cellWidth: 24, fontStyle: 'bold' }, 2: { cellWidth: 18, fontStyle: 'bold' }, 3: { cellWidth: 26 }, 4: { cellWidth: 34 } },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 2) d.cell.styles.textColor = /P[12]/.test(d.cell.raw) ? RED : AMBER
        if (d.section === 'body' && d.column.index === 1 && d.cell.raw === 'Not created') { d.cell.styles.textColor = GREY; d.cell.styles.fontStyle = 'normal' }
      } })
  }

  // checklist results (new page)
  doc.addPage(); y = heading('Checklist results', 30)
  ;(insp.sections || []).forEach((s) => {
    y = room(y, 30)
    autoTable(doc, { ...tableOpts, startY: y + 1,
      head: [[{ content: pdfSafe(s.title), colSpan: 4, styles: { fillColor: GREEN, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 10 } }]],
      body: (s.items || []).map((it, ii) => {
        const extra = [it.comment && pdfSafe(it.comment), it.reading && 'Reading: ' + pdfSafe(it.reading)]
        const si = insp.sections.indexOf(s), wo = links[itemRef(insp.id, si, ii)]
        if (wo) extra.push(`-> ${pdfSafe(wo.code)} (${wo.priority || ''})`)
        return [`${ii + 1}. ${pdfSafe(it.text)}`, it.result ? BADGE[it.result].t : 'Not answered', extra.filter(Boolean).join('\n') || '-', '']
      }),
      columnStyles: { 0: { cellWidth: 62 }, 1: { cellWidth: 20, halign: 'center', fontStyle: 'bold' }, 2: { cellWidth: 50 }, 3: { cellWidth: 48 } },
      didParseCell: (d) => {
        if (d.section !== 'body') return
        const it = s.items[d.row.index]
        if (d.column.index === 1) { const b = BADGE[it.result]; d.cell.styles.fillColor = b ? b.bg : [255, 255, 255]; d.cell.styles.textColor = b ? b.c : GREY }
        if (d.column.index === 2) {
          if (!it.comment && !it.reading) d.cell.styles.textColor = GREY
        }
        if (d.column.index === 3 && (it.photos || []).length) d.cell.styles.minCellHeight = 20
      },
      didDrawCell: (d) => {
        if (d.section !== 'body' || d.column.index !== 3) return
        const ph = (s.items[d.row.index].photos || []).filter(p => images[p])
        ph.slice(0, 2).forEach((p, k) => {
          const im = images[p]; try { doc.addImage(im.thumb || im.data, 'JPEG', d.cell.x + 1 + k * 23, d.cell.y + 1.5, 22, 16.5, undefined, 'FAST') } catch { /* unreadable photo */ }
        })
        if (ph.length > 2) { doc.setFontSize(7); doc.setTextColor(...GREY); doc.text(`+${ph.length - 2}`, d.cell.x + d.cell.width - 1.5, d.cell.y + d.cell.height - 1.5, { align: 'right' }) }
      } })
    y = endY() + 4
  })

  // photos (2 per row) with captions
  const all = []
  ;(insp.sections || []).forEach(s => (s.items || []).forEach(it => (it.photos || []).forEach(p => { if (images[p]) all.push({ p, s, it }) })))
  if (all.length) {
    doc.addPage(); y = heading(`Photos (${all.length})`, 30) + 2
    const bw = 86, bh = 64.5
    for (let i = 0; i < all.length; i += 2) {
      y = room(y, bh + 14)
      all.slice(i, i + 2).forEach((ph, k) => {
        const im = images[ph.p], x = M + k * 92
        const r = Math.min(bw / (im.w || 4), bh / (im.h || 3)), w = (im.w || 4) * r, h = (im.h || 3) * r
        doc.setFillColor(...GREY_BG); doc.rect(x, y, bw, bh, 'F')
        try { doc.addImage(im.data, 'JPEG', x + (bw - w) / 2, y + (bh - h) / 2, w, h, undefined, 'FAST') } catch { /* skip */ }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...TEXT)
        doc.text(doc.splitTextToSize(pdfSafe(`Photo ${i + k + 1} - ${ph.it.text}`), bw)[0], x, y + bh + 4)
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GREY)
        doc.text(doc.splitTextToSize(pdfSafe(`${ph.s.title}${ph.it.comment ? ' · ' + ph.it.comment : ''}`), bw)[0], x, y + bh + 8)
      })
      y += bh + 13
    }
  }

  // sign-off
  y = room((all.length ? y : endY()) + 6, 48)
  y = heading('Sign-off', y + 4) + 2
  ;[[insp.inspector_signature, 'Inspector', insp.inspector_name], [insp.manager_signature, 'Store manager', insp.manager_name]].forEach(([sig, role, name], k) => {
    const x = M + k * 92
    if (sig) { try { doc.addImage(sig, 'PNG', x, y, 60, 18) } catch { /* bad image */ } }
    doc.setDrawColor(...BORDER); doc.line(x, y + 19, x + 70, y + 19)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...TEXT); doc.text(role, x, y + 24)
    doc.setFont('helvetica', 'normal'); doc.text(pdfSafe(name || '-'), x, y + 28.5)
  })
  if (insp.status !== 'completed') { doc.setFontSize(8); doc.setTextColor(...AMBER); doc.text('DRAFT - this inspection is not finished yet.', M, y + 36) }

  // header band + footer on every page
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFillColor(...GREEN); doc.rect(0, 0, W, 22, 'F')
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('FIXNAR', M, 11)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Maintenance Management', M, 16.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Store Inspection & Audit Report', W - M, 11, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(pdfSafe(`${insp.report_no || ''}  ·  ${fmtDate(insp.started_at)}`), W - M, 16.5, { align: 'right' })
    doc.setTextColor(...GREY); doc.setFontSize(7.5)
    doc.text(pdfSafe(`Generated by Fixnar on ${fmtDateTime(generatedAt)} · ${store?.name || ''}`), M, H - 9)
    doc.text(`Page ${i} of ${pages}`, W - M, H - 9, { align: 'right' })
  }
  return doc
}

// ════════════════════════════════════════════ Excel ════════════════════════════════════════════
export async function buildInspectionXlsx({ insp, store, images = {}, links = {} }, ExcelJS) {
  const wb = new ExcelJS.Workbook(); wb.creator = 'Fixnar'; wb.created = new Date()
  const t = tally(insp.sections), actions = actionRows(insp, links)
  const HDR = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E7C5A' } }, HF = { bold: true, color: { argb: 'FFFFFFFF' } }
  const thin = { style: 'thin', color: { argb: 'FFE0E0E0' } }, BOX = { top: thin, left: thin, bottom: thin, right: thin }
  const fill = (hex) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + hex } })
  const RES = { pass: ['Pass', '0E7C5A', 'E8F7F2'], fail: ['Fail', 'C2302F', 'FDEAEA'], na: ['N/A', '6B6B6B', 'F3F3F3'] }
  const header = (ws, row, heads) => heads.forEach((h, j) => { const c = ws.getCell(row, j + 1); c.value = h; c.fill = HDR; c.font = HF; c.border = BOX; c.alignment = { vertical: 'middle', wrapText: true } })

  // Summary
  const ws = wb.addWorksheet('Summary', { properties: { tabColor: { argb: 'FF0E7C5A' } } })
  ws.getCell('A1').value = 'Fixnar — Store Inspection & Audit Report'; ws.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FF0E7C5A' } }
  if (insp.status !== 'completed') { ws.getCell('A2').value = 'DRAFT — not finished yet'; ws.getCell('A2').font = { italic: true, color: { argb: 'FF9A5B00' } } }
  ;[['Report no.', insp.report_no], ['Store', store?.name], ['Address', store?.address], ['Date / time', fmtDateTime(insp.started_at) + (insp.completed_at ? ` (${durationText(insp.started_at, insp.completed_at)})` : '')],
    ['Checklist', insp.template_name], ['Inspector', insp.inspector_name], ['Store manager', insp.manager_name]].forEach(([k, v], i) => {
    ws.getCell(4 + i, 1).value = k; ws.getCell(4 + i, 1).font = { bold: true }; ws.getCell(4 + i, 2).value = v || ''
  })
  ;[['Score', t.score == null ? '-' : `${t.score}%  (Grade ${t.grade})`, '0E7C5A'], ['Passed', t.pass, '0E7C5A'], ['Failed', t.fail, 'C2302F'],
    ['Not applicable', t.na, '6B6B6B'], ['Work orders', actions.filter(a => a.wo).length, '1F6AB8']].forEach(([k, v, c], j) => {
    ws.getCell(12 + j, 1).value = k; ws.getCell(12 + j, 1).font = { bold: true }
    const cell = ws.getCell(12 + j, 2); cell.value = v; cell.font = { bold: true, size: 12, color: { argb: 'FF' + c } }; cell.alignment = { horizontal: 'left' }
  })
  header(ws, 18, ['Section', 'Pass', 'Fail', 'N/A', 'Score'])
  ;(insp.sections || []).forEach((s, i) => {
    const st = sectionTally(s)
    ;[s.title, st.pass, st.fail, st.na, st.score == null ? null : st.score / 100].forEach((v, j) => {
      const c = ws.getCell(19 + i, j + 1); c.value = v; c.border = BOX; if (j === 4) c.numFmt = '0%'
    })
  })
  ws.getColumn(1).width = 34; ws.getColumn(2).width = 46; [3, 4, 5].forEach(c => { ws.getColumn(c).width = 10 })

  // Checklist
  const w2 = wb.addWorksheet('Checklist', { views: [{ state: 'frozen', ySplit: 1 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  const heads = ['Section', '#', 'Item', 'Result', 'Comment', 'Reading', 'Photos', 'Photo', 'Work order', 'Priority']
  header(w2, 1, heads)
  ;[22, 5, 42, 10, 44, 12, 8, 18, 14, 9].forEach((wd, i) => { w2.getColumn(i + 1).width = wd })
  let r = 1
  ;(insp.sections || []).forEach((s, si) => (s.items || []).forEach((it, ii) => {
    r++
    const wo = links[itemRef(insp.id, si, ii)], res = RES[it.result]
    ;[s.title, ii + 1, it.text, res ? res[0] : 'Not answered', it.comment || '', it.reading || '', (it.photos || []).length, '', wo?.code || '', wo?.priority || ''].forEach((v, j) => {
      const c = w2.getCell(r, j + 1); c.value = v; c.border = BOX; c.alignment = { vertical: 'middle', wrapText: true }
    })
    if (res) { const c = w2.getCell(r, 4); c.fill = fill(res[2]); c.font = { bold: true, color: { argb: 'FF' + res[1] } } }
    const first = (it.photos || []).find(p => images[p])
    if (first) {
      const im = images[first], b64 = String(im.thumb || im.data).split(',')[1]
      const id = wb.addImage({ base64: b64, extension: 'jpeg' })
      w2.addImage(id, { tl: { col: 7.1, row: r - 1 + 0.08 }, ext: { width: 120, height: 88 } })
      w2.getRow(r).height = 72
    } else w2.getRow(r).height = 30
  }))
  w2.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, r), column: heads.length } }

  // Actions
  const w3 = wb.addWorksheet('Actions')
  header(w3, 1, ['Section', 'Failed item', 'Comment', 'Work order', 'Priority', 'Due', 'Assigned to'])
  ;[22, 42, 44, 14, 9, 14, 24].forEach((wd, i) => { w3.getColumn(i + 1).width = wd })
  actions.forEach((a, i) => {
    ;[a.section, a.item.text, a.item.comment || '', a.wo?.code || 'Not created', a.wo?.priority || '', a.wo?.due ? fmtDate(a.wo.due) : '', a.wo?.assignee || ''].forEach((v, j) => {
      const c = w3.getCell(2 + i, j + 1); c.value = v; c.border = BOX; c.alignment = { vertical: 'middle', wrapText: true }
    })
  })
  return wb.xlsx.writeBuffer()
}

// ═════════════════════════════════════ browser: load photos, save ════════════════════════════════
function blobToDataUrl(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob) })
}
function shrink(dataUrl, max) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas')
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s)
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height)
      resolve({ data: c.toDataURL('image/jpeg', 0.8), w: c.width, h: c.height })
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}
export async function loadInspectionImages(supabase, insp) {
  const paths = [...new Set((insp.sections || []).flatMap(s => (s.items || []).flatMap(it => it.photos || [])))]
  const out = {}
  await Promise.all(paths.map(async (p) => {
    const { data, error } = await supabase.storage.from('attachments').download(p)
    if ((error && Object.keys(error).length) || !data) return
    const full = await shrink(await blobToDataUrl(data), 1100)
    if (!full) return
    const th = await shrink(full.data, 260)
    out[p] = { ...full, thumb: th?.data }
  }))
  return out
}
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
export async function downloadInspectionPdf(args) {
  const [{ jsPDF }, at] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = buildInspectionPdf(args, jsPDF, at.default || at.autoTable)
  saveBlob(doc.output('blob'), reportFileName(args.insp, args.store, 'pdf'))
}
export async function downloadInspectionXlsx(args) {
  const mod = await import('exceljs'), ExcelJS = mod.default || mod
  const buf = await buildInspectionXlsx(args, ExcelJS)
  saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), reportFileName(args.insp, args.store, 'xlsx'))
}
