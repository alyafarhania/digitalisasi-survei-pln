import { describe, it, expect } from 'vitest'
import { JARINGAN, KONSTRUKSI, ULP, jalurOf, jaringanOf, konstruksiOf, dashJaringan, samakanTiang, DASH_1_FASA } from '../../src/lib/jaringan'
import { lineSymOf, tiangSym } from '../../src/lib/symbols'
import { symMarkup, C_BONGKAR } from '../../src/lib/shared/symbols'

const titik = { jenisTiang: 'Tiang Beton 12M-350 daN+E', konduktor: 'AAAC 70 mm²' }

describe('Data Pelanggan menentukan garis dan simbol', () => {
  it.each([
    ['JTM 3 Fasa', 'Beton', 'jtm3', 'tiangBeton'], ['JTM 3 Fasa', 'Besi', 'jtm3', 'tiangBesi'],
    ['JTM 1 Fasa', 'Beton', 'jtm1', 'tiangBeton'], ['JTM 1 Fasa', 'Besi', 'jtm1', 'tiangBesi'],
  ])('%s + %s', (jar, kons, garis, simbol) => {
    const jalur = jalurOf(jar, kons)
    const p = samakanTiang({ jalur, points: [titik], pointsBongkar: [titik] })
    expect([jaringanOf(jalur), konstruksiOf(jalur)]).toEqual([jar, kons])
    expect(lineSymOf(titik.konduktor, jalur)).toBe(garis)
    expect(dashJaringan(jalur)).toBe(garis === 'jtm1' ? DASH_1_FASA : undefined)
    for (const x of [...p.points, ...p.pointsBongkar]) expect(tiangSym(x)).toBe(simbol)
  })
  it('simbol bongkar: besi tetap lingkaran penuh, beton lingkaran silang', () => {
    expect(symMarkup('tiangBesi', 'bongkar')).toBe(`<circle r="6" fill="${C_BONGKAR}"/>`)
    expect(symMarkup('tiangBeton', 'bongkar')).toContain('<path')
  })
  it('project Final tidak diubah', () => {
    const p = { status: 'Selesai', jalur: jalurOf('JTM 3 Fasa', 'Besi'), points: [titik] }
    expect(samakanTiang(p)).toBe(p)
  })
  it('pilihan dibatasi sesuai ketentuan', () => {
    expect(JARINGAN).toHaveLength(2); expect(KONSTRUKSI).toHaveLength(2)
    expect(ULP).toEqual(['UP3 Klaten', 'ULP Klaten Kota', 'ULP Delanggu', 'ULP Pedan', 'ULP Tulung', 'ULP Boyolali'])
  })
})
