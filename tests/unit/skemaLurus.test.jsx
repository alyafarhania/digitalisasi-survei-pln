import { beforeEach, describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { writeFileSync } from 'node:fs'
import { buatSkemaLurus, BOX_W, LU } from '../../src/lib/skema.jsx'
import { GambarSvg } from '../../src/lib/gambarSvg.jsx'
import { svgToDrawing } from '../../src/lib/svgToXlsx.js'
import { loadMaster } from '../../src/lib/konstruksi.js'
import { recompute } from '../../src/store.jsx'
import { demoProject } from '../../src/lib/seed.js'

beforeEach(async () => { await loadMaster() })

// proyek dengan n titik merah (+ m titik ungu), diagonal pada peta
const proyek = (n, m = 0) => {
  const d = demoProject(), base = d.points[0]
  const mk = (i, pre) => ({ ...d.points[i % d.points.length], id: `${pre}${i}`, nomor: `${pre === 'b' ? 'B' : 'T'}${i + 1}`, lat: base.lat - i * 0.00035, lng: base.lng + i * 0.0004 })
  const b = Array.from({ length: m }, (_, i) => ({ ...mk(i, 'b'), kondisi: 'Bongkar', konsBongkar: [] }))
  return recompute({ ...d, points: Array.from({ length: n }, (_, i) => mk(i, 't')), pointsBongkar: b })
}
const kotakSaling = (A, B) => A.x < B.x + BOX_W && B.x < A.x + BOX_W

describe('tata letak lurus rapi (export Excel)', () => {
  it('semua tiang pada satu baris horizontal bila muat; kotak tepat di bawah tiang tanpa saling tumpang', () => {
    const sk = buatSkemaLurus(proyek(5))
    expect(new Set(sk.P.map((q) => q.y)).size).toBe(1)
    sk.P.forEach((q, i) => { expect(sk.box[i].cx).toBe(q.x); expect(sk.box[i].y).toBeGreaterThan(q.y) })
    for (let i = 1; i < sk.P.length; i++) expect(kotakSaling(sk.box[i - 1], sk.box[i])).toBe(false)
  })
  it('jalur panjang: baris zig-zag dengan tikungan siku, urutan tetap, tidak ada tiang di luar batas', () => {
    const sk = buatSkemaLurus(proyek(14))
    expect(sk.P).toHaveLength(14)
    sk.P.forEach((q) => { expect(q.x).toBeGreaterThanOrEqual(LU.XL); expect(q.x).toBeLessThanOrEqual(LU.XR) })
    expect(sk.via.filter(Boolean).length).toBeGreaterThan(0)
    expect(new Set(sk.P.map((q) => q.y)).size).toBeGreaterThan(1)
    expect(sk.H).toBeGreaterThanOrEqual(960)
  })
  it('jalur ungu: di atas jalur merah, kotaknya di atas garis ungu', () => {
    const sk = buatSkemaLurus(proyek(4, 4))
    sk.PB.forEach((q, i) => { expect(q.y).toBeLessThan(sk.P[0].y); expect(sk.boxB[i].y + sk.boxHB(i)).toBeLessThan(q.y) })
  })
  it('SVG tanpa garis penghubung & tanpa peta, bentuk terpisah di Excel', () => {
    const p = proyek(Number(process.env.LN || 5), Number(process.env.LM || 3)), sk = buatSkemaLurus(p)
    const svg = renderToStaticMarkup(<GambarSvg p={p} sk={sk} untukFile bgUrl={null} />)
    expect(svg).not.toContain('Peta offline')
    sk.P.forEach((q) => expect(svg).not.toContain(`<line x1="${q.x}" y1="${q.y}" x2="${q.x}"`)) // tidak ada garis penghubung dari tiang ke kotak
    expect(svg).not.toMatch(/<line x1="[\d.]+" y1="[\d.]+" x2="[\d.]+" y2="[\d.]+" stroke="#[0-9A-Fa-f]{6}" stroke-width="0.8"[^>]*\/>\s*<g data-xl="Keterangan/)
    writeFileSync(process.env.LURUS_OUT || '/tmp/lurus-uji.svg', svg)
    const d = svgToDrawing(svg)
    expect(d.xml).toContain('Titik T1'); expect(d.xml).toContain('Keterangan T1'); expect(d.xml).toContain('Jalur T1 - T2')
  })
})

describe('jarak merah-ungu mengikuti peta', () => {
  it('ungu dekat merah di peta -> jarak gambar lebih kecil daripada ungu jauh', () => {
    const dekat = proyek(4, 4), jauh = proyek(4, 4)
    jauh.pointsBongkar = jauh.pointsBongkar.map((b) => ({ ...b, lat: b.lat + 0.004 }))
    const g = (p) => { const sk = buatSkemaLurus(p); return sk.P[0].y - sk.PB[0].y }
    expect(g(dekat)).toBeLessThan(g(jauh))
    expect(g(dekat)).toBeGreaterThanOrEqual(LU.OFFL_MIN)
  })
})
