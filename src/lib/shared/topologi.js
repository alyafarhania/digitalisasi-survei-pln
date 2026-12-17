// Hubungan antar titik tagging. Dipakai web (peta, gambar, RAB) dan server.
//   - jalur utama : titik tersambung ke titik sebelumnya, kecuali p.awal (memulai jalur baru)
//   - cabang      : p.cabang = [{ ke: idTitik, panjang?, konduktor?, jaringan? }] -> sambungan tambahan dari titik p
// Satu titik bisa punya banyak sambungan tanpa titik duplikat. Project lama (tanpa cabang) tetap satu rantai.
import { dist } from './geo.js'

const isi = (v) => v !== undefined && v !== null && v !== ''

// Daftar ruas { a, b, ai, bi, rantai, konduktor, jaringan, manual, auto, panjang }.
// Ruas jalur utama menyimpan atributnya di titik tujuan; ruas cabang menyimpannya di entri cabang titik asal.
export function sisi(points = []) {
  const indeks = new Map(points.map((p, i) => [p.id, i])), ada = new Set(), out = []
  const kunci = (i, j) => (i < j ? `${i}-${j}` : `${j}-${i}`)
  const tambah = (ai, bi, rantai, attr) => {
    ada.add(kunci(ai, bi))
    const a = points[ai], b = points[bi], auto = Math.round(dist(a, b)), manual = isi(attr.panjang) ? attr.panjang : undefined
    out.push({ a, b, ai, bi, rantai, konduktor: attr.konduktor || b.konduktor, jaringan: attr.jaringan || b.jaringan, manual, auto, panjang: manual !== undefined ? Number(manual) || 0 : auto })
  }
  for (let i = 1; i < points.length; i++) if (!points[i].awal) tambah(i - 1, i, true, points[i])
  points.forEach((p, ai) => (p.cabang || []).forEach((c) => {
    const bi = indeks.get(c.ke)
    if (bi === undefined || bi === ai || ada.has(kunci(ai, bi))) return
    tambah(ai, bi, false, c)
  }))
  return out
}

// Ruas yang "masuk" ke sebuah titik: ruas jalur utama, atau cabang pertama yang menuju titik itu
export const sisiMasuk = (daftar, id) => daftar.find((s) => s.rantai && s.b.id === id) || daftar.find((s) => !s.rantai && s.b.id === id) || null
export const sisiTitik = (daftar, id) => daftar.filter((s) => s.a.id === id || s.b.id === id)
export const bercabang = (points = []) => points.some((p) => p.cabang?.length)

// Ubah atribut satu ruas (panjang, konduktor, jaringan); nilai kosong = kembali otomatis
export function ubahSisi(points, s, patch) {
  const terap = (o) => { const n = { ...o, ...patch }; for (const k of Object.keys(patch)) if (!isi(n[k])) delete n[k]; return n }
  if (s.rantai) return points.map((p) => (p.id === s.b.id ? terap(p) : p))
  return points.map((p) => (p.id === s.a.id ? { ...p, cabang: p.cabang.map((c) => (c.ke === s.b.id ? terap(c) : c)) } : p))
}

export function hubungkan(points, dariId, keId) {
  const i = points.findIndex((p) => p.id === dariId), j = points.findIndex((p) => p.id === keId)
  if (i < 0 || j < 0 || i === j || sisi(points).some((s) => (s.a.id === dariId && s.b.id === keId) || (s.a.id === keId && s.b.id === dariId))) return points
  if (Math.abs(i - j) === 1) { const n = Math.max(i, j); return points.map((p, k) => (k === n ? tanpa(p, 'awal', 'panjang') : p)) } // bertetangga: sambung kembali jalur utama
  return points.map((p, k) => (k === i ? { ...p, cabang: [...(p.cabang || []), { ke: keId }] } : p))
}

export function putuskan(points, s) {
  if (s.rantai) return points.map((p) => (p.id === s.b.id ? { ...tanpa(p, 'panjang'), awal: true } : p))
  return points.map((p) => (p.id === s.a.id ? { ...p, cabang: p.cabang.filter((c) => c.ke !== s.b.id) } : p))
}

// Hapus titik tanpa memutus jaringan: sambungan titik itu dialihkan ke titik sebelumnya (atau sesudahnya)
export function hapusTitik(points, id) {
  const i = points.findIndex((p) => p.id === id)
  if (i < 0) return points
  const x = points[i], next = points[i + 1], prev = x.awal ? null : points[i - 1]
  const induk = points.filter((p) => p.cabang?.some((c) => c.ke === id)).map((p) => p.id)
  const lanjut = next && !next.awal ? next.id : null
  let out = points.filter((p) => p.id !== id).map((p) => {
    let n = p.cabang ? { ...p, cabang: p.cabang.filter((c) => c.ke !== id) } : p
    if (n.id === lanjut) { n = tanpa(n, 'panjang'); if (!prev) n = { ...n, awal: true } } // ruas sebelumnya berubah -> panjang dihitung ulang
    return n
  })
  const jangkar = prev?.id || lanjut
  for (const par of induk) if (jangkar) out = hubungkan(out, par, jangkar)
  for (const c of x.cabang || []) if (jangkar) out = hubungkan(out, jangkar, c.ke)
  return out
}

// Salinan titik dengan id baru; sambungan cabang ikut dipetakan
export function salinTitik(points = [], buatId) {
  const peta = new Map(points.map((p) => [p.id, buatId()]))
  return points.map((p) => ({ ...p, id: peta.get(p.id), ...(p.cabang ? { cabang: p.cabang.filter((c) => peta.has(c.ke)).map((c) => ({ ...c, ke: peta.get(c.ke) })) } : {}) }))
}

function tanpa(o, ...k) { const n = { ...o }; k.forEach((x) => delete n[x]); return n }
