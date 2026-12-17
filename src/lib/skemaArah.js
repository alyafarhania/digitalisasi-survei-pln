import { petaLatar } from './petaOffline'
import { bercabang } from './shared/topologi'
import { buatSkema, buatSkemaLurus, buatSkemaSiku, LU } from './skema'

// Tata letak "lurus berarah": jalur digambar tanpa peta, setiap segmen diluruskan ke arah mata angin terdekat
// (U, TL, T, TG, S, BD, B, BL; utara di atas) dengan panjang asli dipertahankan, sehingga arah hadap tetap sesuai lapangan.
const STEP = 45 // 8 arah: U, TL, T, TG, S, BD, B, BL (ubah ke 90 untuk hanya 4 arah)

const meter = (q, o) => ({ x: (q.lng - o.lng) * o.kx, y: (q.lat - o.lat) * o.ky }) // x = timur, y = utara
const kePeta = (m, o) => ({ lat: o.lat + m.y / o.ky, lng: o.lng + m.x / o.kx })

export function luruskanRantai(ref) {
  const o = { lat: ref[0].lat, lng: ref[0].lng }
  o.kx = 111320 * Math.cos((o.lat * Math.PI) / 180); o.ky = 110574
  const M = ref.map((q) => meter(q, o)), S = [{ ...M[0] }], seg = []
  for (let i = 1; i < M.length; i++) {
    if (ref[i].awal) { S.push({ ...M[i] }); seg.push(null); continue } // jalur merah terpisah: mulai dari posisi aslinya
    const dx = M[i].x - M[i - 1].x, dy = M[i].y - M[i - 1].y, L = Math.hypot(dx, dy)
    // pilih arah mata angin yang membuat titik hasil paling dekat ke titik aslinya (selisih tidak menumpuk), sehingga bentuk jalur tetap mengikuti peta
    let u = null, best = Infinity
    for (let k = 0; k < 360 / STEP; k++) {
      const th = (k * STEP * Math.PI) / 180, c = { x: Math.sin(th), y: Math.cos(th) }
      const e = Math.hypot(S[i - 1].x + c.x * L - M[i].x, S[i - 1].y + c.y * L - M[i].y)
      if (e < best - 1e-9) { best = e; u = c }
    }
    seg.push({ L, u })
    S.push({ x: S[i - 1].x + u.x * L, y: S[i - 1].y + u.y * L })
  }
  // proyeksikan titik/penyeberangan lain ke rantai asli, lalu letakkan pada rantai yang sudah lurus
  const petakan = (q) => {
    const m = meter(q, o)
    let best = null
    for (let i = 0; i < seg.length; i++) {
      if (!seg[i]) continue
      const a = M[i], b = M[i + 1], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1
      const tr = ((m.x - a.x) * dx + (m.y - a.y) * dy) / L2
      const t = Math.max(0, Math.min(1, tr))
      const px = a.x + t * dx, py = a.y + t * dy, d = Math.hypot(m.x - px, m.y - py)
      if (!best || d < best.d) best = { d, i, tr, t, sgn: (dx * (m.y - a.y) - dy * (m.x - a.x)) >= 0 ? 1 : -1 }
    }
    if (!best) return q
    const { i, tr, t } = best, { L, u } = seg[i]
    const lewat = i === 0 && tr < 0 ? tr : i === seg.length - 1 && tr > 1 ? tr - 1 : 0 // di luar ujung: lanjutkan sepanjang segmen
    const s = (t + lewat) * L
    const nl = { x: -u.y, y: u.x } // sisi kiri arah jalan
    const sd = best.sgn * (lewat ? 0 : best.d)
    return { x: S[i].x + u.x * s + nl.x * sd, y: S[i].y + u.y * s + nl.y * sd }
  }
  return { S: S.map((m) => kePeta(m, o)), petakan: (q) => kePeta(petakan(q), o) }
}

// skala px per meter: ruas terpendek diusahakan cukup panjang agar kotak atribut muat
function skalaRingkas(pts) {
  // skala px per meter: segmen terpendek diusahakan >= ±120 px agar kotak atribut muat tepat di bawah tiap titik (jalur pendek tidak jadi kecil),
  // tetapi dibatasi 2.5..8 px/m agar jalur panjang tetap ringkas dan tidak diregangkan; layoutJalur tetap membatasi sesuai lebar kanvas
  let minSeg = Infinity
  for (let i = 1; i < pts.length; i++) if (!pts[i].awal) { const d = Math.hypot((pts[i].lng - pts[i - 1].lng) * 111320 * Math.cos((pts[i].lat * Math.PI) / 180), (pts[i].lat - pts[i - 1].lat) * 110574); if (d > 1) minSeg = Math.min(minSeg, d) }
  const sc = Math.max(2, Math.min(6, Number.isFinite(minSeg) ? 90 / minSeg : 2))
  return sc
}

export function skemaArah(p) {
  const pts = p.points, ptsB = p.pointsBongkar || []
  const ref = pts.length >= 2 ? pts : ptsB.length >= 2 ? ptsB : null
  const sc = skalaRingkas(pts)
  let pp = { ...p, petaOffline: undefined, petaOtomatis: undefined, maxSc: sc }
  let cross = p.crossings || []
  if (ref) {
    const { S, petakan } = luruskanRantai(ref)
    if (ref === pts) {
      pp = { ...pp, points: pts.map((q, i) => ({ ...q, ...S[i] })), pointsBongkar: ptsB.map((q) => ({ ...q, ...petakan(q) })) }
      cross = cross.map((c) => ({ ...c, ...petakan(c) }))
    } else pp = { ...pp, pointsBongkar: ptsB.map((q, i) => ({ ...q, ...S[i] })) }
  }
  pp.crossings = cross
  const sk = buatSkema(pp), byId = new Map(cross.map((c) => [c.id, c])), base = sk.place
  return { ...sk, pts, place: (c) => base(byId.get(c.id) || c), jalan: true }
}

// Pemilih tata letak gambar: tanpa peta offline unggahan -> jalur lurus per baris (seperti gambar teknik PLN: baris lurus, kotak atribut
// sejajar di bawah titik, tulisan jenis penghantar di atas garis dan jarak di bawah). Jalur merah terpisah (awal) memakai tata letak berarah.
export function pilihSkema(p) {
  if (petaLatar(p)) return buatSkema(p) // ada peta latar (unggahan atau otomatis dari peta online): titik di posisi sebenarnya di atas peta
  // jalur bercabang: titik di posisi relatif sebenarnya supaya semua percabangan terbaca seperti di peta
  if (bercabang(p.points)) return { ...buatSkema({ ...p, petaOffline: undefined, petaOtomatis: undefined, maxSc: skalaRingkas(p.points) }), jalan: true }
  if (p.points.some((q) => q.awal)) return skemaArah(p)
  const pp = { ...p, petaOffline: undefined, petaOtomatis: undefined }
  const siku = buatSkemaSiku(pp)
  if (siku) return siku // jalur berbelok: garis siku mengikuti arah mata angin
  const sk = buatSkemaLurus(pp)
  // taruh isi gambar di tengah lembar (vertikal): hitung tinggi isi, lalu susun ulang dengan awal yang digeser
  const ys = [...sk.P.map((q) => q.y), ...(sk.PB || []).map((q) => q.y), ...sk.box.map((b, i) => b.y + sk.boxH(i)), ...(sk.boxB || []).map((b, i) => b.y + sk.boxHB(i)), ...sk.box.map((b) => b.y), ...(sk.boxB || []).map((b) => b.y)]
  const y0 = Math.min(...ys), y1 = Math.max(...ys), dy = Math.round((sk.H - (y1 - y0)) / 2 - y0)
  return dy > 8 ? buatSkemaLurus(pp, LU.TOP + dy) : sk
}
