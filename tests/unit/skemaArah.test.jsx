import { describe, test, expect } from 'vitest'
import { skemaArah } from '../../src/lib/skemaArah'
import { buatSkema } from '../../src/lib/skema'
import { spans } from '../../src/lib/rab'

const mk = (i, lat, lng, extra = {}) => ({ id: 'p' + i, nomor: 'T' + (i + 1), lat, lng, kondisi: 'Baru', konduktor: 'AAAC 70', konstruksi: [], ...extra })
const base = (pts, ptsB = [], cr = []) => ({ id: 'x', nomor: '1', kode: 'k', meta: {}, points: pts, pointsBongkar: ptsB, crossings: cr, labelPos: {}, items: [], rab: {}, rabOpt: {} })

describe('lurus berarah', () => {
  test('segmen diluruskan ke 8 arah, panjang asli tetap', () => {
    const p = base([mk(0, -7.7, 110.6), mk(1, -7.7, 110.6009), mk(2, -7.6992, 110.6012)])
    const sk = skemaArah(p)
    // segmen 1 mengarah timur (y sama), segmen 2 mengarah timur laut/utara (y naik = nilai y turun)
    expect(Math.abs(sk.P[1].y - sk.P[0].y)).toBeLessThan(0.01)
    expect(sk.P[1].x).toBeGreaterThan(sk.P[0].x)
    expect(sk.sp[0]).toBeGreaterThan(90)
  })
  test('dua jalur merah: tidak tersambung & panjang tidak dihitung', () => {
    const pts = [mk(0, -7.7, 110.6), mk(1, -7.7, 110.6009), mk(2, -7.699, 110.6, { awal: true }), mk(3, -7.699, 110.6009)]
    expect(spans(pts)[1]).toBe(0)
    const sk = skemaArah(base(pts))
    expect(sk.P).toHaveLength(4)
    expect(sk.place({ id: 'c', lat: -7.699, lng: 110.60045 }).y).toBeLessThan(sk.P[0].y) // penyeberangan menempel ke jalur kedua (lebih utara)
    expect(buatSkema(base(pts)).dekat).toEqual([])
  })
})

import { buatSkemaSiku } from '../../src/lib/skema'
describe('layout siku', () => {
  test('belokan timur-utara-timur dipertahankan, titik lurus per arah', () => {
    const d = 0.00029, la = -7.7, lo = 110.6
    const p = base([mk(0, la, lo), mk(1, la, lo + d), mk(2, la, lo + 2 * d), mk(3, la + d, lo + 2 * d), mk(4, la + 2 * d, lo + 2 * d), mk(5, la + 2 * d, lo + 3 * d)])
    const sk = buatSkemaSiku(p)
    expect(sk.siku).toBe(true)
    expect(sk.P[1].y).toBe(sk.P[0].y); expect(sk.P[3].x).toBe(sk.P[2].x); expect(sk.P[3].y).toBeLessThan(sk.P[2].y); expect(sk.P[5].y).toBe(sk.P[4].y)
  })
  test('tanpa belokan / berbalik arah: tidak dipakai', () => {
    const d = 0.00029, la = -7.7, lo = 110.6
    expect(buatSkemaSiku(base([mk(0, la, lo), mk(1, la, lo + d), mk(2, la, lo + 2 * d)]))).toBeNull()
    expect(buatSkemaSiku(base([mk(0, la, lo), mk(1, la, lo + d), mk(2, la, lo)]))).toBeNull()
  })
})
