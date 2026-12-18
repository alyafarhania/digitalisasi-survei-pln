import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import { MASTER } from '../../src/lib/konstruksi'
import { buatLembar, huruf, tumpuk } from '../../src/lib/lembar'
import { RIGHT } from '../../src/lib/skema'

const J = 'KONSTRUKSI JTM 3 FASA PADA TIANG BETON'
const T = (i, dxm, dym, extra = {}) => ({ id: 'T' + i, nomor: 'T' + i, lat: -7.7 + dym / 110574, lng: 110.6 + dxm / 111320, konduktor: 'AAAC 70 mm²', jenisTiang: 'Tiang Beton 12M-350 daN+E', kondisi: 'Baru', konsBaru: [], konsLama: [], ...extra })
const proyek = (pts, extra = {}) => ({ id: 'p', nomor: 'P1', jalur: J, points: pts, pointsBongkar: [], crossings: [], labelPos: {}, meta: {}, ...extra })
const garis = (n, langkah = 40) => Array.from({ length: n }, (_, i) => T(i + 1, i * langkah, Math.sin(i / 2) * 10))
beforeAll(() => Object.assign(MASTER, JSON.parse(fs.readFileSync('public/mock/master.json', 'utf8'))))

const kotakDari = (b) => ({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h })

describe('lembar gambar skematik', () => {
  it('huruf lembar A..Z, AA', () => { expect([0, 1, 25, 26, 27].map(huruf)).toEqual(['A', 'B', 'Z', 'AA', 'AB']) })
  it('jalur pendek muat satu lembar tanpa penanda sambungan', () => {
    const r = buatLembar(proyek(garis(5)))
    expect(r.lembar).toHaveLength(1)
    expect(r.lembar[0].sambungan).toHaveLength(0)
    expect(r.lembar[0].nodes).toHaveLength(5)
  })
  it('jalur panjang dibagi lembar (A)(B)(C) dengan satu skala dan penanda sambungan berpasangan', () => {
    const p = proyek(garis(40, 60))
    const r = buatLembar(p)
    expect(r.lembar.length).toBeGreaterThan(1)
    expect(r.lembar.map((l) => l.id)).toEqual(r.lembar.map((_, i) => huruf(i)))
    // setiap titik muncul tepat sekali sebagai titik utuh
    const semua = r.lembar.flatMap((l) => l.nodes.map((n) => n.pt.id))
    expect(new Set(semua).size).toBe(40); expect(semua).toHaveLength(40)
    // urutan jalur: lembar berikutnya melanjutkan lembar sebelumnya
    const awal = r.lembar.map((l) => Math.min(...l.nodes.map((n) => n.i)))
    expect(awal).toEqual([...awal].sort((a, b) => a - b))
    // ruas yang menyeberang lembar punya penanda di kedua sisinya
    const keluar = r.lembar.flatMap((l) => l.sambungan.map((s) => `${l.id}>${s.ke}`))
    for (const k of keluar) { const [a, b] = k.split('>'); expect(keluar).toContain(`${b}>${a}`) }
    expect(keluar.length).toBeGreaterThan(0)
  })
  it('tidak ada kotak keterangan yang bertumpuk dan semuanya di dalam lembar', () => {
    const pts = garis(30, 45).map((q, i) => (i % 5 === 3 ? { ...q, awal: false, konsBaru: [{ kode: 'CJ6-X', jumlah: 1 }] } : q))
    const r = buatLembar(proyek(pts))
    for (const l of r.lembar) {
      const k = l.nodes.map((n) => kotakDari(n.box))
      for (let i = 0; i < k.length; i++) {
        expect(k[i].x0).toBeGreaterThanOrEqual(0); expect(k[i].x1).toBeLessThanOrEqual(RIGHT); expect(k[i].y0).toBeGreaterThanOrEqual(80); expect(k[i].y1).toBeLessThanOrEqual(r.H)
        for (let j = i + 1; j < k.length; j++) expect(tumpuk(k[i], k[j])).toBe(false)
      }
    }
  })
  it('cabang dipertahankan: ruas cabang tergambar dan titik tidak ganda', () => {
    const pts = garis(6, 50); pts[2] = { ...pts[2], cabang: [{ ke: 'T6' }] }
    const r = buatLembar(proyek(pts))
    const n = r.lembar.flatMap((l) => l.garis).filter((s) => !s.bongkar).length
    expect(n).toBe(6) // 5 ruas rantai + 1 cabang
    expect(r.lembar.flatMap((l) => l.nodes)).toHaveLength(6)
  })
  it('jalur bongkar ikut digambar', () => {
    const p = proyek(garis(4), { pointsBongkar: [T(1, 20, 30, { nomor: 'B1', id: 'B1' }), T(2, 80, 30, { nomor: 'B2', id: 'B2' })] })
    const r = buatLembar(p)
    expect(r.lembar[0].nodes.filter((n) => n.bongkar)).toHaveLength(2)
  })
  it('titik sangat berdekatan tetap tidak bertumpuk (direnggangkan) dan skala tetap terbaca', () => {
    const pts = [T(1, 0, 0), T(2, 3, 0), T(3, 6, 2), T(4, 9, 0)]
    const r = buatLembar(proyek(pts))
    const n = r.lembar[0].nodes
    for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) expect(Math.hypot(n[i].x - n[j].x, n[i].y - n[j].y)).toBeGreaterThan(30)
  })
})
