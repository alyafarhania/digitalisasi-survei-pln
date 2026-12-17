// Jenis jaringan per ruas dan per konstruksi tambahan: menentukan garis/simbol di peta & gambar,
// kelompok konstruksi tiap titik, dan rekapitulasi konstruksi.
import { MASTER, grupJtr, getKons } from './konstruksi'
import { sisi, sisiMasuk } from './shared/topologi'
import { jaringanOf, konstruksiOf, jalurOf } from './jaringan'

export const JENIS_RUAS = ['JTM 3 Fasa', 'JTM 1 Fasa', 'JTR 1 Fasa', 'JTR 3 Fasa']
export const JENIS_JTR = ['JTR 1 Fasa', 'JTR 3 Fasa']
export const garisJaringan = (j = '') => `${/JTR/.test(j) ? 'jtr' : 'jtm'}${/ 1 /.test(j) ? 1 : 3}`

const kondJtr = (nama) => { const k = MASTER.konduktor.find((x) => x.nama === nama); return k?.kelompok_garis === 'JTR' ? `JTR ${k.fasa === 1 ? 1 : 3} Fasa` : null }
// jenis jaringan sebuah ruas (atau titik): pilihan surveyor -> penghantar JTR -> Data Pelanggan
export const jaringanRuas = (s, jalur) => s.jaringan || kondJtr(s.konduktor) || jaringanOf(jalur)

// kelompok konstruksi utama sebuah titik, mengikuti jenis jaringan ruas yang menuju titik itu
export function grupTitik(p, masuk, jalur) {
  const j = masuk ? masuk.jaringan || kondJtr(masuk.konduktor) : p.jaringan || kondJtr(p.konduktor)
  if (!j) return jalur
  if (/JTR/.test(j)) return grupJtr(p.jenisTiang)
  return j === jaringanOf(jalur) && !/SKUTM/.test(jalur) ? jalur : jalurOf(j, konstruksiOf(jalur) || 'Beton')
}

// jenis jaringan yang dibawa satu konstruksi tambahan (null = bukan konstruksi jaringan, mis. trafo)
export function jaringanKons(x) {
  const g = x.grup || ''
  if (/\bJTR\b/.test(g)) return x.jaringan || 'JTR 1 Fasa'
  if (/JTM 1 FASA/.test(g)) return 'JTM 1 Fasa'
  if (/JTM 3 FASA/.test(g)) return 'JTM 3 Fasa'
  return null
}
const dibawa = (p) => new Set((p.konsBaru || []).map(jaringanKons).filter(Boolean))
// Konstruksi tambahan JTR tidak digambar sebagai garis sepanjang jalur, hanya simbol kecil di atas garis pada titiknya.
// Tambahan JTM (mis. JTM 1 Fasa) digambar sejajar bila ada di KEDUA ujung ruas.
export function tambahanRuas(s, jalur) {
  const a = dibawa(s.a), utama = garisJaringan(jaringanRuas(s, jalur))
  return [...dibawa(s.b)].filter((j) => !/JTR/.test(j) && a.has(j) && garisJaringan(j) !== utama)
}
// simbol jaringan tambahan di titik: JTR selalu; JTM hanya bila belum tampak sebagai garis
export function simbolTitik(p, ruas, jalur) {
  const tampak = new Set()
  ruas.filter((s) => s.a.id === p.id || s.b.id === p.id).forEach((s) => [jaringanRuas(s, jalur), ...tambahanRuas(s, jalur)].forEach((j) => tampak.add(garisJaringan(j))))
  return [...new Set([...dibawa(p)].map(garisJaringan))].filter((g) => g.startsWith('jtr') || !tampak.has(g))
}

// Posisi simbol kecil: sejajar garis titik itu, sedikit di atasnya, bergeser ke arah titik sebelah.
// xy(titik) memberi posisi di layar/gambar (y ke bawah). Hasil: geser dari titik (dx, dy) dan sudut putar.
export function letakSimbol(p, ruas, xy, maju, naik) {
  const s = ruas.find((r) => r.a.id === p.id) || ruas.find((r) => r.b.id === p.id)
  let ux = 1, uy = 0, m = 0
  if (s) {
    const a = xy(p), b = xy(s.a.id === p.id ? s.b : s.a), l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l) { ux = (b.x - a.x) / l; uy = (b.y - a.y) / l; m = Math.min(maju, l / 2) }
  }
  let sudut = (Math.atan2(uy, ux) * 180) / Math.PI
  if (sudut > 90) sudut -= 180; if (sudut <= -90) sudut += 180
  const r = (sudut * Math.PI) / 180
  return { dx: ux * m + Math.sin(r) * naik, dy: uy * m - Math.cos(r) * naik, sudut }
}

// Rekapitulasi: konstruksi baru (utama + tambahan) dikelompokkan per kode; rincian titik tetap ada
export function rekapKonstruksi(points = [], jalur) {
  const m = new Map()
  const tambah = (kode, grup, titik, jaringan) => {
    if (!kode) return
    const e = m.get(kode) || { kode, grup, jumlah: 0, titik: new Map(), jaringan: new Set() }
    e.jumlah++; e.titik.set(titik, (e.titik.get(titik) || 0) + 1); if (jaringan) e.jaringan.add(jaringan)
    m.set(kode, e)
  }
  const ruas = sisi(points)
  points.forEach((p, i) => {
    const nama = p.nomor || `T${i + 1}`, grup = p.grup || jalur
    tambah(p.kodeManual || p.kode, grup, nama, /\bJTR\b/.test(grup) ? jaringanRuas(sisiMasuk(ruas, p.id) || p, jalur) : null)
    ;(p.konsBaru || []).forEach((x) => tambah(x.kode, x.grup || jalur, nama, /\bJTR\b/.test(x.grup || '') ? jaringanKons(x) : null))
  })
  return [...m.values()].map((e) => ({
    kode: e.kode, nama: namaKonstruksi(e.kode, e.grup, [...e.jaringan]), jumlah: e.jumlah,
    titik: [...e.titik].map(([t, n]) => (n > 1 ? `${t} (${n}×)` : t)),
  }))
}
export function namaKonstruksi(kode, grup = '', jaringan = []) {
  const bahan = /BESI/.test(grup) ? 'Besi' : /BETON/.test(grup) ? 'Beton' : ''
  const jtr = jaringan.length ? `JTR ${jaringan.map((j) => j.split(' ')[1]).sort().join(' & ')} Fasa` : 'JTR'
  const jenis = /\bJTR\b/.test(grup) ? jtr : /JTM [13] FASA PADA/.test(grup) ? grup.match(/JTM [13] FASA/)[0].replace('FASA', 'Fasa') : null
  const dasar = jenis ? `Konstruksi ${jenis} ${bahan}`.trim() : grup.replace(/ \(.*\)$/, '').toLowerCase().replace(/^./, (c) => c.toUpperCase())
  const k = getKons(kode, grup)
  return k?.desc ? `${dasar} — ${k.desc}` : dasar
}
