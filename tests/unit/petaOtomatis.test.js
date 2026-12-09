import { describe, it, expect } from 'vitest'
import { rencanaPeta, ASPEK, LEBAR_MIN_M } from '../../src/lib/petaOtomatis'
import { petaLatar } from '../../src/lib/petaOffline'

const pt = (lat, lng) => ({ id: `${lat}${lng}`, lat, lng })
describe('latar peta otomatis', () => {
  it('tanpa 2 titik: tidak ada rencana', () => { expect(rencanaPeta({ points: [pt(-7.7, 110.6)] })).toBeNull() })
  it('area minimum 200 m, pusat di tengah titik, zoom <= 19', () => {
    const rc = rencanaPeta({ points: [pt(-7.7000, 110.6000), pt(-7.7010, 110.6010)] })
    expect(rc.widthM).toBeGreaterThanOrEqual(LEBAR_MIN_M)
    expect(rc.center.lat).toBeCloseTo(-7.7005, 5); expect(rc.z).toBeLessThanOrEqual(19)
  })
  it('jalur panjang: area melebar dan semua titik termuat', () => {
    const rc = rencanaPeta({ points: [pt(-7.70, 110.60), pt(-7.72, 110.64)], pointsBongkar: [pt(-7.705, 110.61)] })
    const spanE = 0.04 * 111320 * Math.cos((7.71 * Math.PI) / 180)
    expect(rc.widthM).toBeGreaterThan(spanE)
    expect(rc.widthM / ASPEK).toBeGreaterThan(0.02 * 110574)
  })
  it('tanda tangan stabil untuk geseran titik kecil, berubah untuk perubahan besar', () => {
    const a = rencanaPeta({ points: [pt(-7.7000, 110.6000), pt(-7.7008, 110.6008)] })
    const b = rencanaPeta({ points: [pt(-7.70001, 110.60001), pt(-7.7008, 110.6008)] })
    const c = rencanaPeta({ points: [pt(-7.7000, 110.6000), pt(-7.7200, 110.6300)] })
    expect(b.sig).toBe(a.sig); expect(c.sig).not.toBe(a.sig)
  })
  it('petaLatar: offline unggahan didahulukan, lalu otomatis', () => {
    const off = { id: 'o', aktif: true }, auto = { id: 'a', aktif: true }
    expect(petaLatar({ petaOffline: off, petaOtomatis: auto })).toBe(off)
    expect(petaLatar({ petaOtomatis: auto })).toBe(auto)
    expect(petaLatar({})).toBeNull()
  })
})
