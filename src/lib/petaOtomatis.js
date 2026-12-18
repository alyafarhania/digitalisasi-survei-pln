// Latar gambar otomatis dari peta ONLINE (tampilan "Peta", bukan satelit) bila project tidak memakai peta offline unggahan.
// Gambar dirakit dari tile peta menutupi area semua titik (+ ruang di sekelilingnya), disimpan di IndexedDB
// (sama seperti peta offline) dan metadatanya di project.petaOtomatis = { id, w, h, widthM, center, sig, aktif: true }.
// Dengan begitu tata letak gambar, PNG, dan Excel memakai jalur latar yang sama dengan peta offline unggahan.
import { LAYERS, getTile, putTile } from './offlineTiles'
import { petaPut, petaGet } from './petaOffline'

const M_LAT = 110574, M_LNG = 111320, KELILING = 40075016.686
export const ASPEK = 1.15      // lebar : tinggi gambar latar (mendekati area gambar pada lembar)
export const LEBAR_MIN_M = 200 // lebar area minimum
export const PX_TARGET = 1500  // lebar mosaik yang dituju (piksel)
const Z_MAKS = 19              // zoom tertinggi peta jalan berwarna (sama dengan tampilan "Peta" di web)

const rad = (d) => (d * Math.PI) / 180
// Piksel global web-mercator pada zoom z
const gx = (lng, z) => ((lng + 180) / 360) * 256 * 2 ** z
const gy = (lat, z) => { const s = Math.sin(rad(lat)); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z }

// Semua titik yang harus muat di latar (jalur merah, jalur ungu, penyeberangan)
const semuaTitik = (p) => [...(p.points || []), ...(p.pointsBongkar || []), ...(p.crossings || [])].filter((q) => Number.isFinite(q?.lat) && Number.isFinite(q?.lng))

// Rencana area: pusat, lebar (m), zoom, dan tanda tangan (berubah bila sebaran titik berubah banyak).
export function rencanaPeta(p) {
  const T = semuaTitik(p); if (T.length < 2) return null
  const lats = T.map((q) => q.lat), lngs = T.map((q) => q.lng)
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs)
  const center = { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 }
  const cos = Math.cos(rad(center.lat))
  const spanE = (maxLng - minLng) * M_LNG * cos, spanN = (maxLat - minLat) * M_LAT
  const widthM = Math.max(LEBAR_MIN_M, spanE * 1.3, spanN * 1.3 * ASPEK)
  const pxPerM = (z) => (256 * 2 ** z) / (KELILING * cos)
  let z = Z_MAKS; while (z > 3 && widthM * pxPerM(z - 1) >= PX_TARGET) z--
  const bulat = (v, n) => Math.round(v / n) * n
  // tanda tangan kasar: titik yang bergeser sedikit tidak memicu pembuatan ulang gambar
  const sig = ['v4', bulat(center.lat, 0.0002).toFixed(4), bulat(center.lng, 0.0002).toFixed(4), Math.round(widthM / 50) * 50].join('|')
  return { center, widthM, z, sig }
}

// Batas lat/lng gambar latar (utara di atas) dari pusat + lebar, selaras dengan keGambar() di petaOffline.js
const batas = (center, widthM, w, h) => {
  const hm = (widthM * h) / w
  return { dLat: hm / 2 / M_LAT, dLng: widthM / 2 / (M_LNG * Math.cos(rad(center.lat))) }
}

async function ambilTile(url) {
  const ada = await getTile(url)
  if (ada) return ada
  const r = await fetch(url, { mode: 'cors' })
  if (!r.ok) throw new Error('tile ' + r.status)
  const b = await r.blob(); if (!b.type.startsWith('image/')) throw new Error('bukan gambar')
  putTile(url, b)
  return b
}

// Garis jalan (TANPA nama) dari OpenStreetMap lewat Overpass, digambar sendiri di atas peta dasar agar jalan terlihat jelas.
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
// kelas jalan -> [lebar relatif, warna isi]; jalur setapak/trek tidak digambar
const KELAS = { motorway: [9, '#F6C36B'], trunk: [9, '#F6C36B'], primary: [8, '#F9D98B'], secondary: [7, '#FFFFFF'], tertiary: [6, '#FFFFFF'], unclassified: [5, '#FFFFFF'], residential: [5, '#FFFFFF'], living_street: [4, '#FFFFFF'], service: [3, '#FFFFFF'] }
async function ambilJalan(s, w, n, e) {
  const kunci = `jalan:v1:${s.toFixed(4)},${w.toFixed(4)},${n.toFixed(4)},${e.toFixed(4)}`
  const ada = await getTile(kunci)
  if (ada) { try { return JSON.parse(await ada.text()) } catch { /* ambil ulang */ } }
  const q = `[out:json][timeout:20];way["highway"~"^(${Object.keys(KELAS).join('|')})(_link)?$"](${s},${w},${n},${e});out geom;`
  for (const u of OVERPASS) {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000)
      const r = await fetch(`${u}?data=${encodeURIComponent(q)}`, { signal: ctl.signal }); clearTimeout(t)
      if (!r.ok) continue
      const j = await r.json(); const hasil = (j.elements || []).filter((x) => x.geometry && x.tags?.highway)
      putTile(kunci, new Blob([JSON.stringify(hasil)], { type: 'application/json' }))
      return hasil
    } catch { /* coba server berikutnya */ }
  }
  return null // jalan tidak bisa diambil: latar tetap peta dasar saja
}
function gambarJalan(g, jalan, z, x0, y0, k, W) {
  // Hanya jalan: satu warna abu-abu, lebar mengikuti kelas jalan, tanpa tepi/nama/gedung -> persimpangan menyatu rapi
  const sk = W / 1500
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#BEC5CE'
  const urut = [...jalan].sort((a, b) => (KELAS[String(a.tags.highway).replace('_link', '')]?.[0] || 0) - (KELAS[String(b.tags.highway).replace('_link', '')]?.[0] || 0))
  for (const way of urut) {
    const kl = KELAS[String(way.tags.highway).replace('_link', '')]; if (!kl) continue
    g.lineWidth = (kl[0] + 2) * sk * 1.1; g.beginPath()
    way.geometry.forEach((q, i) => { const px = (gx(q.lon, z) - x0) * k, py = (gy(q.lat, z) - y0) * k; i ? g.lineTo(px, py) : g.moveTo(px, py) })
    g.stroke()
  }
}

// Rakit gambar latar. Mengembalikan { blob, w, h } atau null bila tile tidak bisa dimuat (offline & belum tersimpan).
export async function rakitGambar(rc) {
  const LY = LAYERS.peta, z = rc.z, n = 2 ** z
  const { dLat, dLng } = batas(rc.center, rc.widthM, (rc.aspek || ASPEK) * 1000, 1000)
  const x0 = gx(rc.center.lng - dLng, z), x1 = gx(rc.center.lng + dLng, z), y0 = gy(rc.center.lat + dLat, z), y1 = gy(rc.center.lat - dLat, z)
  const sw = x1 - x0, sh = y1 - y0
  const k = Math.max(1, PX_TARGET / sw) // perbesar bila zoom sudah mentok (gambar jadi lebih halus, bukan lebih rinci)
  const W = Math.round(sw * k), H = Math.round(sh * k)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d'); g.fillStyle = '#F3F3F1'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'
  // gambar peta jalan berwarna (tile yang sama dengan tampilan "Peta" di web); sumber cadangan dicoba bila yang utama gagal
  const sumber = [LY.url, ...(LY.alt || [])]
  const tx0 = Math.floor(x0 / 256), tx1 = Math.floor((x1 - 1e-6) / 256), ty0 = Math.floor(y0 / 256), ty1 = Math.floor((y1 - 1e-6) / 256)
  const jobs = []
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (ty < 0 || ty >= n) continue
    const tw = ((tx % n) + n) % n
    const coba = async () => { for (const u of sumber) { try { return await createImageBitmap(await ambilTile(u(z, tw, ty))) } catch { /* sumber berikutnya */ } } throw new Error('tile') }
    jobs.push(coba().then((bmp) => g.drawImage(bmp, (tx * 256 - x0) * k, (ty * 256 - y0) * k, 256 * k, 256 * k)).then(() => 1, () => 0))
  }
  const ok = (await Promise.all(jobs)).reduce((a, b) => a + b, 0)
  if (!ok) return null
  g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(0, 0, W, H) // dipucatkan supaya garis merah, kotak, dan tulisan tetap jelas di atas peta
  g.font = '12px Arial'; g.fillStyle = 'rgba(0,0,0,.55)'; g.textAlign = 'right'; g.fillText(LY.attr, W - 6, H - 6)
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))
  return blob ? { blob, w: W, h: H } : null
}

// Pastikan project punya latar otomatis yang sesuai sebaran titiknya. Mengembalikan { project, berubah }.
// Dipanggil di halaman Gambar dan sebelum ekspor. Tidak melakukan apa-apa bila ada peta offline unggahan aktif.
export async function pastikanPetaOtomatis(p) {
  if (p?.petaOffline?.aktif) return { project: p, berubah: false }
  const rc = rencanaPeta(p), po = p?.petaOtomatis
  if (!rc) return { project: po ? { ...p, petaOtomatis: null } : p, berubah: !!po }
  if (po && po.sig === rc.sig && (await petaGet(po.id))) return { project: p, berubah: false }
  let hasil = null
  try { hasil = await rakitGambar(rc) } catch { hasil = null }
  if (!hasil) return { project: p, berubah: false } // tidak ada internet / tile belum tersimpan: gambar tanpa latar
  const id = 'auto-' + crypto.randomUUID()
  await petaPut(id, hasil.blob)
  return { project: { ...p, petaOtomatis: { id, name: 'Peta otomatis', w: hasil.w, h: hasil.h, widthM: rc.widthM, center: rc.center, sig: rc.sig, aktif: true } }, berubah: true }
}

// Rencana gambar latar untuk satu lembar (jendela = { center, widthM, aspek } dari buatLembar): zoom dipilih agar mosaik ±PX_TARGET piksel.
export function rencanaJendela(j) {
  const cos = Math.cos(rad(j.center.lat)), pxPerM = (z) => (256 * 2 ** z) / (KELILING * cos)
  let z = Z_MAKS; while (z > 3 && j.widthM * pxPerM(z - 1) >= PX_TARGET) z--
  return { center: j.center, widthM: j.widthM, aspek: j.aspek, z }
}
