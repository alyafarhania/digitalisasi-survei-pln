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
