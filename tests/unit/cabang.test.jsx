import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import { sisi, hubungkan, putuskan, hapusTitik, salinTitik, ubahSisi } from '../../src/lib/shared/topologi'
import { MASTER, kodeList } from '../../src/lib/konstruksi'
import { rekapKonstruksi, tambahanRuas, simbolTitik } from '../../src/lib/ruas'
import { recompute } from '../../src/store'
import { hitungRab } from '../../src/lib/shared/rab'
import { ringkasPasang } from '../../src/lib/skema'
import { pilihSkema } from '../../src/lib/skemaArah'
import { extraOf, docFromRows, titikRow } from '../../server/src/mapper'

const J = 'KONSTRUKSI JTM 3 FASA PADA TIANG BETON', JTR = 'KONSTRUKSI JTR PADA TIANG BETON'
const T = (id, dx, dy = 0, extra = {}) => ({ id, nomor: id, lat: -7.7 + dy * 1e-4, lng: 110.6 + dx * 1e-4, konduktor: 'AAAC 70 mm²', jenisTiang: 'Tiang Beton 12M-350 daN+E', kondisi: 'Baru', ...extra })
const rantai = () => [T('T1', 0), T('T2', 5), T('T3', 10), T('T4', 10, 5, { awal: true })]
const ctx = { getKons: () => null, tiang: {}, konduktor: {} }
beforeAll(() => Object.assign(MASTER, JSON.parse(fs.readFileSync('public/mock/master.json', 'utf8'))))

describe('cabang', () => {
  it('satu titik punya banyak sambungan tanpa titik duplikat', () => {
    const p = hubungkan(hubungkan(rantai(), 'T2', 'T4'), 'T1', 'T3')
    expect(p).toHaveLength(4)
    expect(sisi(p).map((s) => s.a.id + s.b.id)).toEqual(['T1T2', 'T2T3', 'T1T3', 'T2T4'])
    expect(hubungkan(p, 'T4', 'T2')).toBe(p)
    expect(sisi(putuskan(p, sisi(p)[3]))).toHaveLength(3)
  })
  it('hapus titik cabang tetap menyambung jaringan; salinan memakai id baru', () => {
    const p = hubungkan(rantai(), 'T2', 'T4')
    expect(sisi(hapusTitik(p, 'T2')).map((s) => s.a.id + s.b.id)).toEqual(['T1T3', 'T1T4'])
    let n = 0
    const c = salinTitik(p, () => `x${++n}`)
    expect(c[1].cabang).toEqual([{ ke: 'x4' }])
  })
  it('panjang manual ruas cabang tersimpan dan dipakai di RAB', () => {
    let p = hubungkan(rantai(), 'T2', 'T4')
    p = ubahSisi(p, sisi(p)[2], { panjang: '100' })
    expect(sisi(p)[2].panjang).toBe(100)
    const total = sisi(p).reduce((a, s) => a + s.panjang, 0)
    const c = hitungRab({ points: p, jalur: J }, ctx).rows.find((r) => r.kelompok === 'C')
    expect(c.items[0].vol).toBe(total)
    expect(sisi(ubahSisi(p, sisi(p)[2], { panjang: undefined }))[2].manual).toBeUndefined()
  })
  it('ruas JTR: kode otomatis dari kelompok JTR', () => {
    const r = recompute({ jalur: J, points: [T('T1', 0), T('T2', 5, 0, { jaringan: 'JTR 1 Fasa' })] })
    expect(r.points[1].grup).toBe(JTR)
    expect(kodeList(JTR)).toContain(r.points[1].kode)
    expect(r.points[0].grup).toBeUndefined()
  })
  it('konstruksi tambahan: rekap per kode, tabel gambar digabung, garis sejajar / simbol titik', () => {
    const k = (kode) => ({ id: Math.random(), grup: JTR, kode, jaringan: 'JTR 1 Fasa' })
    const p = [T('T1', 0, 0, { konsBaru: [k('CJ5')] }), T('T2', 5, 0, { konsBaru: [k('CJ5'), k('CJ5')] }), T('T3', 10)]
    const rekap = rekapKonstruksi(p, J)
    expect(rekap).toHaveLength(1)
    expect(rekap[0]).toMatchObject({ kode: 'CJ5', jumlah: 3, titik: ['T1', 'T2 (2×)'] })
    expect(rekap[0].nama).toMatch(/JTR 1 Fasa Beton/)
    expect(ringkasPasang({ points: p }).pasang.filter((x) => x.kode === 'CJ5')).toHaveLength(1)
    const ruas = sisi(p)
    expect(tambahanRuas(ruas[0], J)).toEqual(['JTR 1 Fasa'])
    expect(simbolTitik(p[1], ruas, J)).toEqual([])
    expect(simbolTitik(p[0], sisi([p[0]]), J)).toEqual(['jtr1'])
  })
  it('gambar bercabang memakai posisi sebenarnya', () => {
    const p = recompute({ jalur: J, points: hubungkan(rantai(), 'T2', 'T4'), pointsBongkar: [], crossings: [], labelPos: {}, meta: {} })
    const sk = pilihSkema(p)
    expect(sk.P).toHaveLength(4)
    expect(sk.P[3].y).toBeLessThan(sk.P[2].y)
  })
  it('cabang, awal, dan jaringan tidak hilang saat disimpan ke server', () => {
    const points = hubungkan(rantai(), 'T2', 'T4'); points[1].jaringan = 'JTM 1 Fasa'
    const extra = extraOf({ points })
    const rows = points.map(titikRow)
    const d = docFromRows({ extra }, rows)
    expect(d.points[1].cabang).toEqual([{ ke: 'T4' }])
    expect(d.points[1].jaringan).toBe('JTM 1 Fasa')
    expect(d.points[3].awal).toBe(true)
  })
})
