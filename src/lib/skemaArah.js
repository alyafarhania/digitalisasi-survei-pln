import { buatSkema } from './skema'

// Tata letak "lurus berarah": jalur digambar tanpa peta, setiap segmen diluruskan ke arah mata angin terdekat
// (U, TL, T, TG, S, BD, B, BL; utara di atas) dengan panjang asli dipertahankan, sehingga arah hadap tetap sesuai lapangan.
const STEP = 90 // 4 arah: U, T, S, B (ubah ke 45 untuk menambah arah diagonal)

const meter = (q, o) => ({ x: (q.lng - o.lng) * o.kx, y: (q.lat - o.lat) * o.ky }) // x = timur, y = utara
const kePeta = (m, o) => ({ lat: o.lat + m.y / o.ky, lng: o.lng + m.x / o.kx })

export function luruskanRantai(ref) {
  const o = { lat: ref[0].lat, lng: ref[0].lng }
  o.kx = 111320 * Math.cos((o.lat * Math.PI) / 180); o.ky = 110574
  const M = ref.map((q) => meter(q, o)), S = [{ ...M[0] }], seg = []
  for (let i = 1; i < M.length; i++) {
    if (ref[i].awal) { S.push({ ...M[i] }); seg.push(null); continue } // jalur merah terpisah: mulai dari posisi aslinya
    const dx = M[i].x - M[i - 1].x, dy = M[i].y - M[i - 1].y, L = Math.hypot(dx, dy)
    const th = (Math.round(((Math.atan2(dx, dy) * 180) / Math.PI) / STEP) * STEP * Math.PI) / 180
    const u = { x: Math.sin(th), y: Math.cos(th) }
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

export function skemaArah(p) {
  const pts = p.points, ptsB = p.pointsBongkar || []
  const ref = pts.length >= 2 ? pts : ptsB.length >= 2 ? ptsB : null
  // skala px per meter: segmen terpendek diusahakan >= ±100 px agar kotak atribut muat tepat di bawah tiap titik (jalur pendek tidak jadi kecil),
  // tetapi dibatasi 2.5..8 px/m agar jalur panjang tetap ringkas dan tidak diregangkan; layoutJalur tetap membatasi sesuai lebar kanvas
  let minSeg = Infinity
  for (let i = 1; i < pts.length; i++) if (!pts[i].awal) { const d = Math.hypot((pts[i].lng - pts[i - 1].lng) * 111320 * Math.cos((pts[i].lat * Math.PI) / 180), (pts[i].lat - pts[i - 1].lat) * 110574); if (d > 1) minSeg = Math.min(minSeg, d) }
  const sc = Math.max(2.5, Math.min(8, Number.isFinite(minSeg) ? 100 / minSeg : 2.5))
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
