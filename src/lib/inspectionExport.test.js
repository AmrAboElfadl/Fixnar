import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import ExcelJS from 'exceljs'
import { buildInspectionPdf, buildInspectionXlsx, pdfSafe, reportFileName } from './inspectionExport'
import { tally, freshSections, finishProblems, itemRef, gradeOf } from './inspections'

const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAMABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwBaKKK4jtP/2Q=='
const SIG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAASCAIAAACIOCpjAAAAMklEQVR4nO3OwQ0AMAjEsNL9dz524BGEFE/gSvKu+duBCdMU0xTTFNMU0xTTFNMU05QG9eADIXTsIvUAAAAASUVORK5CYII='

function sample() {
  const sections = freshSections([
    { title: 'Kitchen equipment', items: [{ text: 'Fryers clean' }, { text: 'Exhaust hood baffle filters clean' }, { text: 'Dishwasher rinse ≥ 82 °C' }] },
    { title: 'Refrigeration & cold storage', items: [{ text: 'Freezer ≤ −18 °C' }, { text: '' }] },
  ])
  sections[0].items[0].result = 'pass'
  sections[0].items[1] = { ...sections[0].items[1], result: 'fail', comment: 'Heavy grease — fire risk', photos: ['p1', 'p2', 'p3'] }
  sections[0].items[2] = { ...sections[0].items[2], result: 'na' }
  sections[1].items[0] = { ...sections[1].items[0], result: 'fail', comment: 'Reading −14 °C', reading: '−14 °C', photos: ['p4'] }
  return {
    insp: { id: 'i1', report_no: 'INS-2026-0001', status: 'completed', template_name: 'Store HSE & Maintenance Audit', sections,
      started_at: '2026-12-08T06:30:00Z', completed_at: '2026-12-08T07:22:00Z', inspector_name: 'Amr', manager_name: 'Sara',
      inspector_signature: SIG, manager_signature: SIG },
    store: { name: 'JJ Chicken — Mirdif', address: 'Mirdif City Centre, Dubai' },
    images: Object.fromEntries(['p1', 'p2', 'p3', 'p4'].map(p => [p, { data: JPG, w: 16, h: 12 }])),
    links: { [itemRef('i1', 1, 0)]: { code: 'WO-1043', priority: 'P1', due: '2026-12-08', assignee: 'Shadab' } },
    generatedAt: new Date('2026-12-08T08:00:00Z'),
  }
}

test('score follows the database rule (N/A does not count)', () => {
  const t = tally(sample().insp.sections)
  expect(t).toMatchObject({ pass: 1, fail: 2, na: 1, open: 0, photos: 4, score: 33, grade: 'D' })
  expect(gradeOf(90)).toBe('A'); expect(gradeOf(89)).toBe('B'); expect(gradeOf(70)).toBe('C'); expect(gradeOf(null)).toBe(null)
  expect(freshSections([{ title: 'x', items: [{ text: ' ' }] }])).toEqual([])
})

test('finishing needs every item answered and a comment on each fail', () => {
  const s = freshSections([{ title: 'A', items: [{ text: 'a' }, { text: 'b' }] }])
  expect(finishProblems(s)).toHaveLength(2)
  s[0].items[0].result = 'pass'; s[0].items[1].result = 'fail'
  expect(finishProblems(s)).toEqual([{ si: 0, ii: 1, why: 'failed item needs a comment' }])
  s[0].items[1].comment = 'broken'
  expect(finishProblems(s)).toEqual([])
})

test('PDF text is safe for the built-in fonts', () => {
  expect(pdfSafe('≥ 82 °C, ≤ −18 °C — CO₂ 🔥')).toBe('>= 82 °C, <= -18 °C - CO2')
  expect(reportFileName({ report_no: 'INS-2026-0001' }, { name: 'JJ Chicken — Mirdif' }, 'pdf')).toBe('INS-2026-0001_JJ-Chicken-Mirdif.pdf')
})

test('PDF builds with the approved sections', () => {
  const doc = buildInspectionPdf({ ...sample(), compress: false }, jsPDF, autoTable)
  expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(3)
  const raw = doc.output()
  for (const t of ['Store Inspection & Audit Report', 'Summary by section', 'Actions', 'Checklist results', 'Photos \\(4\\)', 'Sign-off', 'WO-1043', 'Not created'])
    expect(raw.includes(t)).toBe(true)
  if (process.env.INSP_OUT) require('fs').writeFileSync(process.env.INSP_OUT + '/test.pdf', Buffer.from(doc.output('arraybuffer')))
})

test('Excel builds with Summary, Checklist and Actions sheets', async () => {
  const buf = await buildInspectionXlsx(sample(), ExcelJS)
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf)
  expect(wb.worksheets.map(w => w.name)).toEqual(['Summary', 'Checklist', 'Actions'])
  const ck = wb.getWorksheet('Checklist')
  expect(ck.getCell('D3').value).toBe('Fail'); expect(ck.getCell('I5').value).toBe('WO-1043')
  expect(ck.getImages().length).toBe(2)
  expect(wb.getWorksheet('Actions').getCell('D2').value).toBe('Not created')
  if (process.env.INSP_OUT) require('fs').writeFileSync(process.env.INSP_OUT + '/test.xlsx', Buffer.from(buf))
})
