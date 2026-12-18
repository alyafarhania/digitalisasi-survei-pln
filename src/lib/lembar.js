// Tata letak lembar gambar skematik: posisi titik mengikuti tagging di peta (utara di atas), satu skala untuk semua lembar,
// dibagi otomatis menjadi lembar (A), (B), (C)… bila tidak muat, dan setiap keterangan dicarikan tempat yang tidak bertumpuk.
import { sisi } from './shared/topologi'
import { garisJaringan, jaringanRuas, tambahanRuas, simbolTitik, letakSimbol } from './ruas'
import { RIGHT, HMIN, TABEL_BARIS, RH, BOX_W, boxRows, ringkasPasang, shortKond } from './skema'
import { equipSym } from './symbols'
import { isTajamPoint } from './tajam'

export const ATAS = 80, TEPI = 8 // batas area gambar pada lembar
const TEPI_X = 100, TEPI_Y = 100 // ruang keterangan di sekeliling titik terluar
export const KB = 1.3 // pembesaran kotak keterangan titik pada lembar (supaya terbaca)
const JARAK_MIN = 34 // jarak minimum antar tiang pada gambar
const M_LAT = 110574, M_LNG = 111320

export const huruf = (i) => (i < 26 ? String.fromCharCode(65 + i) : huruf(Math.floor(i / 26) - 1) + huruf(i % 26))

// ---- geometri tabrakan
const kotak = (x, y, w, h) => ({ x0: x, y0: y, x1: x + w, y1: y + h })
const sekitar = (x, y, rx, ry = rx) => ({ x0: x - rx, y0: y - ry, x1: x + rx, y1: y + ry })
export const tumpuk = (a, b, g = 0) => a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g
function kenaGaris(r, [x1, y1, x2, y2], g = 2) {
  let t0 = 0, t1 = 1
  const dx = x2 - x1, dy = y2 - y1
  for (const [p, q] of [[-dx, x1 - (r.x0 - g)], [dx, r.x1 + g - x1], [-dy, y1 - (r.y0 - g)], [dy, r.y1 + g - y1]]) {
    if (p === 0) { if (q < 0) return false; continue }
    const t = q / p
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t } else { if (t < t0) return false; if (t < t1) t1 = t }
  }
  return true
}

function papan(H, lebar = RIGHT) {
  const isi = [], garis = []
  const nilai = (r) => {
    let n = 0
    if (r.x0 < TEPI + 2 || r.x1 > lebar - TEPI - 2 || r.y0 < ATAS || r.y1 > H - TEPI - 2) n += 1000
    for (const o of isi) if (tumpuk(r, o, 2)) n += 100
    for (const g of garis) if (kenaGaris(r, g)) n += 40
    return n
  }
  return {
    isi, garis, nilai,
    // kandidat pertama yang benar-benar kosong; bila tidak ada, yang paling sedikit tumpang tindih
    pilih(kandidat) {
      let best = null
      for (const k of kandidat) { const n = nilai(k.r); if (!best || n < best.n) best = { ...k, n }; if (!n) break }
      isi.push(best.r)
      return best
    },
  }
}

// ---- proyeksi meter (x timur, y utara)
const proyeksi = (titik) => {
  const o = titik[0] || { lat: -7.7, lng: 110.6 }, kx = M_LNG * Math.cos((o.lat * Math.PI) / 180)
  return { ke: (q) => ({ x: (q.lng - o.lng) * kx, y: (q.lat - o.lat) * M_LAT }), balik: (x, y) => ({ lat: o.lat + y / M_LAT, lng: o.lng + x / kx }) }
}
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0)

// satu skala (satuan gambar per meter) untuk semua lembar
export function skalaGambar(M, ruas, AW, AH) {
  if (M.length < 2) return 1
  const xs = M.map((q) => q.x), ys = M.map((q) => q.y)
  const fit = Math.min(AW / Math.max(1, Math.max(...xs) - Math.min(...xs)), AH / Math.max(1, Math.max(...ys) - Math.min(...ys)))
  const pj = ruas.map((r) => Math.hypot(M[r.bi].x - M[r.ai].x, M[r.bi].y - M[r.ai].y)).filter((d) => d > 1)
  const med = median(pj) || 50
  let dmin = Infinity
  for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const d = Math.hypot(M[i].x - M[j].x, M[i].y - M[j].y); if (d > 1 && d < dmin) dmin = d }
  const perlu = Math.min(Number.isFinite(dmin) ? 90 / dmin : 8, 130 / med, 8) // di bawah ini gambar sulit dibaca -> dibagi lembar
  return fit >= perlu ? Math.min(fit, 220 / med, 8) : perlu
}

// urutan telusur: jalur utama dulu, lalu cabang (urutan tagging)
function urutanTelusur(n, ruas) {
  const out = [], lihat = new Set()
  const jalan = (i) => {
    const antre = [i]
    while (antre.length) {
      const k = antre.pop(); if (lihat.has(k)) continue
      lihat.add(k); out.push(k)
      const tetangga = ruas.filter((r) => r.ai === k || r.bi === k).sort((a, b) => Number(a.rantai) - Number(b.rantai))
      for (const r of tetangga) { const l = r.ai === k ? r.bi : r.ai; if (!lihat.has(l)) antre.push(l) }
    }
  }
  for (let i = 0; i < n; i++) jalan(i)
  return out
}

// kelompokkan titik ke lembar: titik ditambahkan selama kotak pembatasnya masih muat
function bagiLembar(Q, urut, AW, AH) {
  const lembar = []
  const muat = (l, q) => Math.max(l.x1, q.x) - Math.min(l.x0, q.x) <= AW && Math.max(l.y1, q.y) - Math.min(l.y0, q.y) <= AH
  const tambah = (l, q, k) => { l.x0 = Math.min(l.x0, q.x); l.x1 = Math.max(l.x1, q.x); l.y0 = Math.min(l.y0, q.y); l.y1 = Math.max(l.y1, q.y); l.anggota.push(k) }
  for (const k of urut) {
    const q = Q[k], l = [lembar[lembar.length - 1], ...lembar.slice(0, -1).reverse()].find((x) => x && muat(x, q))
    if (l) tambah(l, q, k)
    else lembar.push({ x0: q.x, x1: q.x, y0: q.y, y1: q.y, anggota: [k] })
  }
  return lembar
}

const lebarTeks = (t, f) => String(t).length * f * 0.54 + 4

export function buatLembar(p) {
  const pts = p.points || [], ptsB = p.pointsBongkar || []
  const rk = ringkasPasang(p), nRow = Math.max(TABEL_BARIS, rk.pasang.length, rk.bongkar.length), H = HMIN + (nRow - TABEL_BARIS) * RH
  const semua = [...pts.map((pt, i) => ({ pt, i, bongkar: false })), ...ptsB.map((pt, i) => ({ pt, i, bongkar: true }))]
  const ruas = sisi(pts), ruasB = sisi(ptsB).map((r) => ({ ...r, ai: r.ai + pts.length, bi: r.bi + pts.length }))
  const semuaRuas = [...ruas.map((r) => ({ ...r, bongkar: false })), ...ruasB.map((r) => ({ ...r, bongkar: true }))]
  const prj = proyeksi(semua.map((s) => s.pt)), M = semua.map((s) => prj.ke(s.pt))
  const AW = RIGHT - 2 * TEPI_X, AH = H - ATAS - 2 * TEPI_Y
  const S = skalaGambar(M, semuaRuas, AW, AH)
  const Q = M.map((q) => ({ x: q.x * S, y: -q.y * S })) // satuan gambar, y ke bawah
  // tiang yang terlalu rapat (termasuk jalur bongkar yang menempel jalur pasang) direnggangkan sedikit
  for (let ulang = 0; ulang < 60; ulang++) {
    let geser = false
    for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) {
      const min = semua[i].bongkar !== semua[j].bongkar ? 48 : JARAK_MIN
      const dx = Q[j].x - Q[i].x, dy = Q[j].y - Q[i].y, d = Math.hypot(dx, dy)
      if (d >= min - 0.5) continue
      geser = true
      const ux = d > 0.01 ? dx / d : 0, uy = d > 0.01 ? dy / d : -1, t = min - d
      if (semua[j].bongkar && !semua[i].bongkar) { Q[j].x += ux * t; Q[j].y += uy * t }
      else { Q[i].x -= (ux * t) / 2; Q[i].y -= (uy * t) / 2; Q[j].x += (ux * t) / 2; Q[j].y += (uy * t) / 2 }
    }
    if (!geser) break
  }
  const urut = urutanTelusur(semua.length, semuaRuas)
  const grup = semua.length ? bagiLembar(Q, urut, AW, AH) : [{ x0: 0, x1: 0, y0: 0, y1: 0, anggota: [] }]
  const lembarDari = new Map(); grup.forEach((g, k) => g.anggota.forEach((i) => lembarDari.set(i, k)))
  const nomor = (k) => semua[k].pt.nomor || `${semua[k].bongkar ? 'B' : 'T'}${semua[k].i + 1}`
  const cx = RIGHT / 2, cy = ATAS + (H - ATAS - TEPI) / 2
  // posisi penyeberangan pada ruas terdekat
  const silang = (p.crossings || []).map((c) => {
    const m = prj.ke(c); let best = null
    for (const r of semuaRuas.filter((x) => !x.bongkar)) {
      const a = M[r.ai], b = M[r.bi], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1
      const t = Math.max(0.12, Math.min(0.88, ((m.x - a.x) * dx + (m.y - a.y) * dy) / l2)), d = Math.hypot(a.x + t * dx - m.x, a.y + t * dy - m.y)
      if (!best || d < best.d) best = { d, t, r }
    }
    return best && { c, ...best }
  }).filter(Boolean)

  const lembar = grup.map((g, k) => {
    const mx = (g.x0 + g.x1) / 2, my = (g.y0 + g.y1) / 2
    const pos = (i) => ({ x: Q[i].x - mx + cx, y: Q[i].y - my + cy })
    const di = (i) => lembarDari.get(i) === k
    const pap = papan(H)
    const banyak = grup.length > 1
    const kunci = banyak ? { x: TEPI + 6, y: H - TEPI - 136, w: 180, h: 130 } : null
    if (kunci) pap.isi.push(kotak(kunci.x, kunci.y, kunci.w, kunci.h))
    pap.isi.push(kotak(TEPI, ATAS - 72, 80, 72)) // kompas
    const garis = [], sambungan = []
    // 1. garis ruas (yang keluar lembar dipotong dan diberi penanda sambungan)
    for (const r of semuaRuas) {
      const a = di(r.ai), b = di(r.bi)
      if (!a && !b) continue
      let A = pos(r.ai), B = pos(r.bi), penanda = null
      if (a !== b) {
        const sini = a ? A : B, sana = a ? B : A, dx = sana.x - sini.x, dy = sana.y - sini.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l
        const batas = Math.min(ux > 0 ? (RIGHT - 90 - sini.x) / ux : ux < 0 ? (90 - sini.x) / ux : Infinity, uy > 0 ? (H - 60 - sini.y) / uy : uy < 0 ? (ATAS + 40 - sini.y) / uy : Infinity)
        const pj = Math.max(70, Math.min(l * 0.7, batas, 190)), ujung = { x: sini.x + ux * pj, y: sini.y + uy * pj }
        const lain = a ? r.bi : r.ai
        penanda = { x: ujung.x, y: ujung.y, ux, uy, ke: huruf(lembarDari.get(lain)), titik: nomor(lain), teks: `${a ? 'Lanjut ke' : 'Dari'} (${huruf(lembarDari.get(lain))}) ${nomor(lain)}` }
        if (a) B = ujung; else A = ujung
      }
      const seg = { r, bongkar: r.bongkar, x1: A.x, y1: A.y, x2: B.x, y2: B.y, sebagian: a !== b, penanda, utama: a, warn: !r.bongkar && (isTajamPoint(p, r.b) || isTajamPoint(p, r.a)) }
      seg.garis = r.bongkar ? garisJaringan(jaringanRuas(r, p.jalur)) : garisJaringan(jaringanRuas(r, p.jalur))
      seg.ekstra = r.bongkar ? [] : tambahanRuas(r, p.jalur).map(garisJaringan)
      garis.push(seg); pap.garis.push([A.x, A.y, B.x, B.y])
      // jalan latar (dipakai bila tidak ada gambar peta) ikut dihindari
      if (!r.bongkar) {
        const l = Math.hypot(B.x - A.x, B.y - A.y) || 1; let nx = (B.y - A.y) / l, ny = -(B.x - A.x) / l
        if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny }
        for (const o of [8, 20]) pap.garis.push([A.x + nx * o, A.y + ny * o, B.x + nx * o, B.y + ny * o])
      }
    }
    const nodes = g.anggota.map((i) => ({ ...semua[i], k: i, ...pos(i) }))
    nodes.forEach((n) => pap.isi.push(sekitar(n.x, n.y, 10)))
    // 2. penanda sambungan antar lembar
    for (const s of garis) {
      if (!s.penanda) continue
      const q = s.penanda, w = lebarTeks(q.teks, 11) + 12, h = 18
      const kand = []
      for (const d of [0, 14, 30, 50, 76, 110]) for (const [sx, sy] of [[q.ux, q.uy], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const x = q.x + sx * (w / 2 + 4 + d), y = q.y + sy * (h / 2 + 4 + d)
        kand.push({ r: kotak(x - w / 2, y - h / 2, w, h), x, y })
      }
      const b = pap.pilih(kand); sambungan.push({ ...q, bx: b.x, by: b.y, w, h, bongkar: s.bongkar })
    }
    // 3. penyeberangan
    const crosses = silang.filter((s) => di(s.r.ai) || di(s.r.bi)).map((s) => {
      const A = pos(s.r.ai), B = pos(s.r.bi), x = A.x + s.t * (B.x - A.x), y = A.y + s.t * (B.y - A.y)
      const tegak = Math.abs(B.y - A.y) > Math.abs(B.x - A.x)
      if (x < 40 || x > RIGHT - 40 || y < ATAS + 40 || y > H - 40) return null
      pap.isi.push(tegak ? sekitar(x, y, 34, 14) : sekitar(x, y, 14, 40))
      pap.isi.push(tegak ? kotak(x - 40 - lebarTeks(s.c.label || s.c.type, 12), y - 8, lebarTeks(s.c.label || s.c.type, 12), 18) : sekitar(x, y - 56, lebarTeks(s.c.label || s.c.type, 12) / 2, 10))
      return { c: s.c, pos: { x, y, ang: tegak ? 90 : 0, pendek: true } }
    }).filter(Boolean)
    // 4. simbol peralatan dan JTR tambahan
    const xyHalaman = (q) => pos(semua.findIndex((s) => s.pt === q))
    for (const n of nodes) {
      const eq = equipSym(n.pt)
      if (eq) {
        const kand = []
        for (const d of [24, 34, 48]) for (const [ux, uy] of [[-0.7, -0.7], [0.7, -0.7], [-1, 0], [1, 0], [-0.7, 0.7], [0.7, 0.7], [0, -1], [0, 1]]) kand.push({ r: sekitar(n.x + ux * d, n.y + uy * d, 14, 10), x: n.x + ux * d, y: n.y + uy * d })
        const e = pap.pilih(kand); n.eq = { sym: eq, x: e.x, y: e.y }
      }
      n.tambahan = n.bongkar ? [] : simbolTitik(n.pt, ruas, p.jalur).map((l, j) => {
        const o = letakSimbol(n.pt, ruas, xyHalaman, 34, 13 + j * 13)
        const kand = [{ x: n.x + o.dx, y: n.y + o.dy, sudut: o.sudut }]
        for (const d of [30, 44, 60]) for (const [ux, uy] of [[0.8, -0.6], [-0.8, -0.6], [0.8, 0.6], [-0.8, 0.6], [1, 0], [-1, 0]]) kand.push({ x: n.x + ux * d, y: n.y + uy * d, sudut: 0 })
        const b = pap.pilih(kand.map((c) => ({ ...c, r: sekitar(c.x, c.y, Math.abs(c.sudut) > 45 ? 7 : 20, Math.abs(c.sudut) > 45 ? 20 : 7) })))
        return { l, x: b.x, y: b.y, sudut: b.sudut }
      })
    }
    // 5. jenis penghantar + jarak di samping garis
    for (const s of garis) {
      if (!s.utama) continue
      const teks = [shortKond(s.r.konduktor || ''), `${s.r.panjang} m`].filter(Boolean)
      const w = Math.max(...teks.map((t) => lebarTeks(t, 12.5))), h = teks.length * 15
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l = Math.hypot(dx, dy) || 1; let nx = -dy / l, ny = dx / l
      if (ny < -0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) { nx = -nx; ny = -ny } // utamakan bawah / kanan garis
      const kand = []
      for (const off of [5, 18, 34, 54]) for (const t of [0.5, 0.38, 0.62, 0.26, 0.74]) for (const sg of [1, -1]) {
        const half = Math.abs(nx) * (w / 2) + Math.abs(ny) * (h / 2)
        const x = s.x1 + dx * t + nx * sg * (off + half), y = s.y1 + dy * t + ny * sg * (off + half)
        kand.push({ r: kotak(x - w / 2, y - h / 2, w, h), x, y })
      }
      const b = pap.pilih(kand); s.label = { x: b.x, y: b.y - h / 2, w, h, teks }
    }
    // 6. kotak keterangan titik
    for (const n of nodes) {
      n.baris = boxRows(n.pt, n.bongkar, true)
      const w = Math.max(BOX_W, ...n.baris.map((r) => lebarTeks(r.t, 7) + 6)) * KB, h = (18 + Math.max(1, n.baris.length) * 8.8) * KB
      const kand = []
      const arah = n.bongkar ? [[0, -1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1]] : [[0, 1], [1, 0], [-1, 0], [1, 1], [-1, 1], [0, -1], [1, -1], [-1, -1]]
      for (const d of [14, 26, 40, 58, 80, 106, 136, 172, 214]) for (const [ux, uy] of arah) {
        const x = n.x + ux * (d + w / 2) * (uy ? 0.75 : 1) - w / 2, y = n.y + uy * (d + h / 2) * (ux ? 0.85 : 1) - h / 2
        kand.push({ r: kotak(x, y, w, h), x, y, d })
      }
      const b = pap.pilih(kand)
      const geser = p.labelPos?.[n.pt.id] || { dx: 0, dy: 0 } // hasil geser manual surveyor
      n.box = { x: b.x + geser.dx, y: b.y + geser.dy, w, h, k: KB }
      // kotak yang agak jauh diberi garis penunjuk supaya jelas milik titik mana
      if (b.d > 26 || geser.dx || geser.dy) {
        const tx = Math.max(n.box.x, Math.min(n.x, n.box.x + w)), ty = Math.max(n.box.y, Math.min(n.y, n.box.y + h))
        n.penunjuk = [n.x, n.y, tx, ty]; pap.garis.push(n.penunjuk)
      }
    }
    // panah ujung jalur
    const panah = []
    for (const n of nodes) {
      if (semuaRuas.some((r) => r.ai === n.k)) continue
      const masuk = semuaRuas.filter((r) => r.bi === n.k)
      if (masuk.length !== 1) continue
      const a = pos(masuk[0].ai)
      panah.push({ x: n.x, y: n.y, sudut: (Math.atan2(n.y - a.y, n.x - a.x) * 180) / Math.PI, bongkar: n.bongkar, kondisi: n.pt.kondisi })
    }
    // jendela lembar dalam koordinat bumi (untuk gambar peta latar)
    const area = kotak(TEPI, ATAS, RIGHT - 2 * TEPI, H - ATAS - TEPI)
    const keBumi = (x, y) => prj.balik((x - cx + mx) / S, -(y - cy + my) / S)
    const tengah = keBumi((area.x0 + area.x1) / 2, (area.y0 + area.y1) / 2)
    const jendela = { center: tengah, widthM: (area.x1 - area.x0) / S, aspek: (area.x1 - area.x0) / (area.y1 - area.y0) }
    const keLembar = (ll) => { const q = prj.ke(ll); return { x: q.x * S - mx + cx, y: -q.y * S - my + cy } }
    return { id: huruf(k), nodes, garis, sambungan, crosses, panah, area, jendela, keLembar, kunci }
  })

  // peta kunci: susunan seluruh lembar (posisi relatif sebenarnya)
  const ikhtisar = { titik: Q.map((q, i) => ({ x: q.x, y: q.y, k: lembarDari.get(i), bongkar: semua[i].bongkar })), ruas: semuaRuas.map((r) => [r.ai, r.bi]), lembar: grup.map((g, k) => ({ id: huruf(k), x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1 })) }
  return { lembar, H, S, ikhtisar }
}
