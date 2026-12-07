import { spans } from './rab'
import { isTajam } from '../store'
import { keGambar, petaLatar } from './petaOffline'
import { Sym, C_BARU, C_EKS, C_BONGKAR, colorOf, statusOf, equipSym, tiangSym, lineSymOf } from './symbols'

// Lembar 1280 satuan: area gambar di kiri (0..RIGHT), panel legenda sempit di kanan (lebar PW, ±24%) seperti gambar contoh.
// Tabel Pasang/Bongkar selalu TABEL_BARIS baris (mengikuti sheet GAMBAR pada Excel acuan: 35 baris).
export const RIGHT = 1320, PW = 310, TABEL_BARIS = 35, RH = 13, HMIN = 960
export const WARN = '#FF8A00', BOX_W = 70, MX = 120, MY = 120
// Jalur pembongkaran (ungu) digambar sejajar jalur pemasangan (merah), digeser OFF_B satuan gambar ke atas agar keduanya terlihat
export const OFF_B = 22
export const tiangCode = (p) => {
  const m = /Tiang (Beton|Besi) (\d+)M-(\d+)/i.exec(p.jenisTiang || '')
  return m ? `1${/besi/i.test(m[1]) ? 'S' : 'C'}${m[2]}-${m[3]}` : ''
}
// Baris isi kotak keterangan. baru = true: konstruksi baru tambahan (digambar merah walau tiangnya eksisting).
// bungkus teks panjang per kata (maks n huruf per baris) agar tidak terpotong
const bungkus = (t, n = 11) => { const out = []; let cur = ''; for (const w of String(t).split(/\s+/)) { if (cur && (cur + ' ' + w).length > n) { out.push(cur); cur = w } else cur = cur ? cur + ' ' + w : w } if (cur) out.push(cur); return out }
export const boxRows = (p, bongkar, penuh) => {
  const l = []
  const alat = (b) => (penuh ? bungkus(p.peralatan).forEach((t) => l.push(b ? { t, bongkar: true } : { t })) : l.push({ t: p.peralatan.length > 15 ? p.peralatan.slice(0, 14) + '…' : p.peralatan, ...(b ? { bongkar: true } : {}) }))
  if (bongkar) { // titik jalur pembongkaran: tiang yang dibongkar + konstruksi lamanya
    if ((p.jenisTitik || 'Tiang') === 'Tiang' && tiangCode(p)) l.push({ t: tiangCode(p), bongkar: true })
    if (p.konsBongkar) l.push({ t: `1${p.konsBongkar}`, bongkar: true })
    if (p.peralatan) alat(true)
    return l
  }
  if ((p.jenisTitik || 'Tiang') === 'Tiang' && tiangCode(p)) l.push({ t: tiangCode(p) })
  const k = p.kodeManual || p.kode
  if (k) l.push({ t: `1${k}` })
  ;(p.konsBaru || []).forEach((x) => x.kode && l.push({ t: `1${x.kode}`, baru: true }))
  if (p.peralatan) alat(false)
  return l
}
export const boxLines = (p, bongkar, penuh) => boxRows(p, bongkar, penuh).map((r) => r.t)
// Ringkasan Pasang / Bongkar per kode (urut kemunculan), seperti tabel "Bongkar Pasang Konstruksi" pada contoh Excel
export const ringkasPasang = (p) => {
  const hitung = (daftar) => { const m = new Map(); daftar.forEach(([k, sat]) => { if (!k) return; const e = m.get(k) || { kode: k, sat, vol: 0 }; e.vol++; m.set(k, e) }); return [...m.values()] }
  const pts = p.points
  const pasang = [
    ...hitung(pts.filter((x) => (x.jenisTitik || 'Tiang') === 'Tiang').map((x) => [tiangCode(x).replace(/^1/, ''), 'Btg'])),
    ...hitung(pts.map((x) => [x.kodeManual || x.kode, 'Unit'])),
    ...hitung(pts.flatMap((x) => (x.konsBaru || []).map((k) => [k.kode, 'Unit']))),
  ]
  const ptsB = p.pointsBongkar || []
  const bongkar = [
    ...hitung(ptsB.filter((x) => (x.jenisTitik || 'Tiang') === 'Tiang').map((x) => [tiangCode(x).replace(/^1/, ''), 'Btg'])),
    ...hitung([...pts, ...ptsB].map((x) => [x.konsBongkar, 'Unit'])),
  ]
  return { pasang, bongkar }
}
export const shortKond = (s = '') => s.split(' ')[0]
const unit = (dx, dy) => { const l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l } }
const rot = (v, deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return { x: v.x * c - v.y * s, y: v.x * s + v.y * c } }
const readable = (deg) => { let a = ((deg % 360) + 360) % 360; if (a > 180) a -= 360; if (a > 90) a -= 180; if (a <= -90) a += 180; return a }

// Posisi titik pada gambar mengikuti koordinat asli (utara di atas), diskalakan agar muat di lembar.
// Dengan peta offline unggahan (po), seluruh gambar peta diletakkan sebagai latar di area gambar dan titik diposisikan
// tepat di atasnya (bg = kotak gambar latar pada lembar).
export function layoutJalur(pts, po, hmin = HMIN, maxSc = Infinity) {
  if (po) {
    const x0 = 10, y0 = 80, AW = RIGHT - 10 - 2 * x0, HMAX_IMG = 1900 - y0 - 20
    const k = Math.min(AW / po.w, HMAX_IMG / po.h), iw = po.w * k, ih = po.h * k
    const bx = x0 + (AW - iw) / 2, H = Math.max(hmin, y0 + ih + 20)
    return { P: pts.map((q) => { const { fx, fy } = keGambar(po, q); return { x: bx + fx * iw, y: y0 + fy * ih } }), H, s: iw / po.widthM, bg: { x: bx, y: y0, w: iw, h: ih } }
  }
  if (!pts.length) return { P: [], H: hmin, s: 1 }
  const lat0 = pts[0].lat, lng0 = pts[0].lng, kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110574
  const m = pts.map((q) => ({ x: (q.lng - lng0) * kx, y: -(q.lat - lat0) * ky }))
  const xs = m.map((q) => q.x), ys = m.map((q) => q.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const spanX = Math.max(maxX - minX, 1), spanY = Math.max(maxY - minY, 1)
  const MXL = maxSc < Infinity ? 70 : MX // gambar tanpa peta: tepi kiri/kanan lebih sempit agar jarak antar titik lebih lega
  const availW = RIGHT - 10 - 2 * MXL, HMAX = 1900
  const sc = Math.min(availW / spanX, (HMAX - 2 * MY) / spanY, maxSc) // maxSc: gambar tanpa peta dibuat ringkas, tidak diregangkan memenuhi lembar
  const H = Math.max(hmin, spanY * sc + 2 * MY)
  const ox = MXL + (availW - spanX * sc) / 2 - minX * sc
  const oy = MY + (H - 2 * MY - spanY * sc) / 2 - minY * sc
  return { P: m.map((q) => ({ x: ox + q.x * sc, y: oy + q.y * sc })), H, s: sc }
}

// Letakkan kotak keterangan di sisi yang tidak menabrak garis, titik, atau kotak lain.
// ex = { P, placed, segs, up }: rintangan dari jalur lain (titik, kotak, garis) dan up = utamakan sisi atas (jalur ungu)
export function letakKotak(P, boxH, ex) {
  const placed = [...(ex?.placed || [])], out = [], G = ex?.gap ?? 6 // jarak minimum antar kotak
  const segs = []
  for (let i = 0; i < P.length - 1; i++) if (!P[i + 1].awal) segs.push([P[i], P[i + 1]])
  const lain = ex?.segs || [], jln = ex?.jalan || []
  const obst = [...P.map((q) => ({ ...q, r: 20 })), ...(ex?.P || []).map((q) => ({ ...q, r: 20 })), ...(ex?.cross || [])]
  for (const [a, b] of [...segs, ...lain]) {
    // label jarak/jenis kabel tertulis di samping garis (bukan di atasnya): hindari kotak pada kedua sisi titik tengah segmen
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, nn = unit(-(b.y - a.y), b.x - a.x)
    obst.push({ x: mx, y: my, r: 30, soft: !!ex?.gap }, { x: mx + nn.x * 26, y: my + nn.y * 26, r: 26, soft: !!ex?.gap }, { x: mx - nn.x * 26, y: my - nn.y * 26, r: 26, soft: !!ex?.gap })
  }
  const hit = (r, q, rad) => q.x > r.x - rad && q.x < r.x + r.w + rad && q.y > r.y - rad && q.y < r.y + r.h + rad
  for (let i = 0; i < P.length; i++) {
    const ada1 = i > 0 && !P[i].awal, ada2 = i < P.length - 1 && !P[i + 1].awal // jalur merah terpisah: tidak melihat tetangga di jalur lain
    const a = ada1 ? P[i - 1] : P[i], b = ada2 ? P[i + 1] : P[i]
    let d1 = unit(P[i].x - a.x, P[i].y - a.y), d2 = unit(b.x - P[i].x, b.y - P[i].y)
    if (!ada1 && !ada2) d1 = d2 = { x: 1, y: 0 }
    else if (!ada1) d1 = d2
    else if (!ada2) d2 = d1
    let dir = unit(d1.x + d2.x, d1.y + d2.y); if (Math.hypot(d1.x + d2.x, d1.y + d2.y) < 0.2) dir = d1
    const n = { x: -dir.y, y: dir.x }
    const n0 = (n.y >= 0) !== !!ex?.up ? n : { x: -n.x, y: -n.y }  // utamakan sisi bawah (jalur ungu: sisi atas)
    const cand = []
    const bawah = ex?.gap ? [{ x: 0, y: ex?.up ? -1 : 1 }] : [] // gambar lurus berarah: coba dulu tepat di bawah titik (jalur ungu: di atas)
    for (const d0 of [10, 16, 34, 58, 86, 120, 160]) for (const u of [...bawah, n0, { x: -n0.x, y: -n0.y }, rot(n0, 45), rot(n0, -45), rot({ x: -n0.x, y: -n0.y }, 45), rot({ x: -n0.x, y: -n0.y }, -45), rot(n0, 90), rot(n0, -90)]) cand.push({ u, d: d0 + Math.abs(u.x) * BOX_W / 2 + Math.abs(u.y) * boxH(i) / 2 })
    let best = null
    for (const c of cand) {
      const cx = P[i].x + c.u.x * c.d, cy = P[i].y + c.u.y * c.d
      const r = { x: cx - BOX_W / 2, y: cy - boxH(i) / 2, w: BOX_W, h: boxH(i) }
      let cost = 0
      if (r.x < 8 || r.x + r.w > RIGHT - 18 || r.y < 80) cost += 50
      for (const o of placed) if (r.x < o.x + o.w + G && r.x + r.w + G > o.x && r.y < o.y + o.h + G && r.y + r.h + G > o.y) cost += 100
      for (let j = 0; j < obst.length; j++) if (!(j === i) && hit(r, obst[j], obst[j].r)) cost += obst[j].soft ? 22 : 45
      for (const [a2, b2] of [...segs, ...lain]) { const len = Math.hypot(b2.x - a2.x, b2.y - a2.y), nS = Math.max(2, Math.ceil(len / 6)); for (let k = 0; k <= nS; k++) { const t = k / nS; if (hit(r, { x: a2.x + (b2.x - a2.x) * t, y: a2.y + (b2.y - a2.y) * t }, 3)) { cost += 40; break } } }
      for (const [a2, b2] of jln) { const len = Math.hypot(b2.x - a2.x, b2.y - a2.y), nS = Math.max(2, Math.ceil(len / 6)); for (let k = 0; k <= nS; k++) { const t = k / nS; if (hit(r, { x: a2.x + (b2.x - a2.x) * t, y: a2.y + (b2.y - a2.y) * t }, 10)) { cost += 60; break } } } // jangan menutupi gambar jalan
      cost += c.d * (ex?.gap ? 0.3 : 0.05) + Math.abs(c.u.x) * 12 // gambar lurus berarah: kotak harus dekat titiknya (tanpa garis penghubung) // tanpa garis penghubung: kotak harus tepat di bawah/atas titiknya agar jelas milik siapa
      if (!best || cost < best.cost) best = { cost, cx, cy, r, u: c.u }
      if (cost < 3) break
    }
    placed.push(best.r); out.push({ x: best.r.x, y: best.r.y, cx: best.cx, cy: best.cy, u: best.u })
  }
  return out
}


// Hitung seluruh tata letak gambar dari titik tagging (dipakai halaman Gambar dan pratinjau di halaman Peta)
export function buatSkema(p) {
  const pts = p.points, ptsB = p.pointsBongkar || [], po = petaLatar(p)
  // kedua jalur memakai satu skala/tata letak; jalur pembongkaran (ungu) digeser OFF_B ke atas jalur pemasangan (merah)
  const rk = ringkasPasang(p), nRow = Math.max(TABEL_BARIS, rk.pasang.length, rk.bongkar.length) // tinggi lembar mengikuti jumlah baris tabel
  const lay = layoutJalur([...pts, ...ptsB], po, HMIN + (nRow - TABEL_BARIS) * RH, p.maxSc), P = lay.P.slice(0, pts.length).map((q, i) => ({ ...q, awal: !!pts[i].awal }))
  const PB = lay.P.slice(pts.length).map((q) => ({ x: q.x, y: q.y - (p.maxSc ? 0 : OFF_B) }))
  if (p.maxSc) {
    // gambar lurus berarah: ungu digeser tegak lurus jalur merah (sisi atas/kiri, seberang jalan) minimal JARAK_B, bukan sekadar ke atas,
    // supaya pada segmen tegak label merah dan ungu tidak bertumpuk
    const JARAK_B = 56
    PB.forEach((q) => {
      let best = null
      for (let i = 1; i < P.length; i++) {
        if (pts[i].awal) continue
        const a = P[i - 1], b = P[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1
        const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)), cx = a.x + t * dx, cy = a.y + t * dy, d = Math.hypot(q.x - cx, q.y - cy)
        if (!best || d < best.d) { const l = Math.sqrt(l2); let nx = dy / l, ny = -dx / l; if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny } best = { d, cx, cy, nx, ny } }
      }
      if (!best) { q.y -= OFF_B; return }
      const sd = Math.max((q.x - best.cx) * best.nx + (q.y - best.cy) * best.ny, JARAK_B)
      q.x = best.cx + best.nx * sd; q.y = best.cy + best.ny * sd
    })
  }
  const boxH = (i) => 20 + Math.max(1, boxLines(pts[i], false, true).length) * 10.5
  const boxHB = (i) => 20 + Math.max(1, boxLines(ptsB[i], true, true).length) * 10.5
  const segsDari = (A) => A.slice(1).map((q, i) => (q.awal ? null : [A[i], q])).filter(Boolean)
  const place = (c) => {
    let best = null
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].awal) continue
      const a = pts[i - 1], b = pts[i]
      const den = (b.lng - a.lng) ** 2 + (b.lat - a.lat) ** 2 || 1
      const t = Math.max(0, Math.min(1, ((c.lng - a.lng) * (b.lng - a.lng) + (c.lat - a.lat) * (b.lat - a.lat)) / den))
      const d = Math.hypot(a.lng + t * (b.lng - a.lng) - c.lng, a.lat + t * (b.lat - a.lat) - c.lat)
      if (!best || d < best.d) best = { d, i: i - 1, t }
    }
    if (!best) return null
    const A = P[best.i], B = P[best.i + 1]
    return { x: A.x + best.t * (B.x - A.x), y: A.y + best.t * (B.y - A.y), ang: (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI }
  }
  const arah = !!p.maxSc // gambar lurus berarah: kotak menghindari gambar jalan dan simbol penyeberangan
  const jalan = arah ? segsDari(P).map(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; let nx = dy / l, ny = -dx / l; if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny } return [{ x: a.x + nx * 14, y: a.y + ny * 14 }, { x: b.x + nx * 14, y: b.y + ny * 14 }] }) : []
  const cross = arah ? (p.crossings || []).map((c) => { const q = place(c); return q ? { x: q.x, y: q.y, r: c.type === 'SUTT' ? 46 : 32 } : null }).filter(Boolean) : []
  const box = letakKotak(P, boxH, { gap: p.maxSc ? 24 : 6, jalan, cross, ...(ptsB.length ? { P: PB, segs: segsDari(PB) } : {}) })
  const boxB = ptsB.length ? letakKotak(PB, boxHB, { gap: p.maxSc ? 24 : 6, jalan, cross, P, segs: segsDari(P), up: true, placed: box.map((b, i) => ({ x: b.x, y: b.y, w: BOX_W, h: boxH(i) })) }) : []
  const dekat = [
    ...pts.map((_, i) => (i > 0 && !pts[i].awal && Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y) < 46 ? pts[i].nomor || `T${i + 1}` : null)),
    ...ptsB.map((_, i) => (i > 0 && Math.hypot(PB[i].x - PB[i - 1].x, PB[i].y - PB[i - 1].y) < 46 ? ptsB[i].nomor || `B${i + 1}` : null)),
  ].filter(Boolean)
  return { pts, P, H: lay.H, bg: lay.bg || null, box, boxH, dekat, sp: spans(pts), place, ptsB, PB, boxB, boxHB, spB: spans(ptsB), nRow }
}

// ===== Tata letak "lurus rapi" (untuk export Excel): jalur horizontal, tikungan siku, kotak atribut sejajar tanpa garis penghubung =====
export const LU = { XL: 100, XR: 880, GMIN: 160, GMAX: 320, K: 1.4, ELB: 64, OFFL: 130, OFFL_MIN: 84, TOP: 100 }
// Garis segmen; bila via ada (tikungan U antar-baris) digambar sebagai jalur siku
function LineVia({ via, x1, y1, x2, y2, ...r }) {
  if (!via) return <line x1={x1} y1={y1} x2={x2} y2={y2} {...r} />
  return <path d={`M${x1} ${y1} L${via[0].x} ${via[0].y} L${via[1].x} ${via[1].y} L${x2} ${y2}`} fill="none" {...r} />
}
// Penyeberangan pada layout lurus: batang pendek tegak lurus jalur (tidak menabrak kotak atribut)
function CrossLurus({ c, pos }) {
  const nama = (c.label || c.type || '').toString(), warna = c.type === 'Sungai' ? '#9fd4ee' : '#a6a6a6'
  if (c.type === 'SUTT') {
    return (
      <g data-xl={`SUTT ${c.label || ''}`.trim()}>
        <g transform={`translate(${pos.x},${pos.y}) scale(0.5)`}>{[-18, 0, 18].map((o) => <line key={o} x1={-55 + o} y1={-70} x2={55 + o} y2={70} stroke="#1D6FD6" strokeWidth="4" />)}</g>
        <text x={pos.x} y={pos.y - 52} fontSize="13" fill="#1D6FD6" textAnchor="middle">{c.label || 'SUTT'}</text>
        {c.tinggi && <text x={pos.x} y={pos.y - 66} fontSize="12" fill="#1D6FD6" textAnchor="middle">{c.tinggi} m</text>}
      </g>
    )
  }
  return (
    <g data-xl={`${c.type} ${c.label || ''}`.trim()}>
      <rect x={pos.x - 12} y={pos.y - 38} width="24" height="76" fill={warna} />
      <text x={pos.x} y={pos.y - 52} textAnchor="middle" fontSize="12" fill="#444">{nama}</text>
    </g>
  )
}

// Susun satu rantai tiang menjadi baris-baris zig-zag: kanan, turun (tikungan siku di tepi), kiri, dst.
function rantaiLurus(n, sp) {
  const X = [], baris = [], via = []
  let dir = 1, cur = [0]; X[0] = LU.XL
  for (let i = 1; i < n; i++) {
    const gap = Math.min(LU.GMAX, Math.max(LU.GMIN, (Number(sp[i - 1]) || 0) * LU.K)), nx = X[i - 1] + dir * gap
    if (dir > 0 ? nx > LU.XR : nx < LU.XL) { // baris penuh: tikung ke baris berikutnya di x yang sama
      baris.push({ idx: cur, dir }); via[i - 1] = X[i - 1] + dir * LU.ELB; X[i] = X[i - 1]; dir = -dir; cur = [i]
    } else { X[i] = nx; cur.push(i) }
  }
  if (n) baris.push({ idx: cur, dir })
  if (baris.length === 1 && n > 1) { const k = Math.min(1.5, (LU.XR - LU.XL) / (X[n - 1] - LU.XL)); if (k > 1) for (let i = 0; i < n; i++) X[i] = LU.XL + (X[i] - LU.XL) * k } // satu baris: sebar proporsional ke lebar gambar
  return { X, baris, via }
}

export function buatSkemaLurus(p) {
  const pts = p.points, ptsB = p.pointsBongkar || []
  const rk = ringkasPasang(p), nRow = Math.max(TABEL_BARIS, rk.pasang.length, rk.bongkar.length), hmin = HMIN + (nRow - TABEL_BARIS) * RH
  const boxH = (i) => 22 + Math.max(1, boxLines(pts[i], false, true).length) * 11.5
  const boxHB = (i) => 22 + Math.max(1, boxLines(ptsB[i], true, true).length) * 11.5
  const sp = spans(pts), spB = spans(ptsB)
  const R = rantaiLurus(pts.length, sp), B = rantaiLurus(ptsB.length, spB)
  const P = [], PB = [], box = [], boxB = [], via = [], viaB = []
  // jarak vertikal merah-ungu mengikuti kedekatan di peta: berdekatan di peta -> berdekatan di gambar (min. cukup untuk label jarak)
  const jarakM = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180))
  const dekatRata = ptsB.length && pts.length ? ptsB.reduce((t, b) => t + Math.min(...pts.map((r) => jarakM(r, b))), 0) / ptsB.length : 0
  const offl = Math.round(Math.max(LU.OFFL_MIN, Math.min(LU.OFFL, LU.OFFL_MIN + dekatRata * 1.2)))
  let top = LU.TOP
  const nBand = Math.max(R.baris.length, B.baris.length, 1)
  for (let k = 0; k < nBand; k++) {
    const rr = R.baris[k], bb = B.baris[k]
    const hR = rr ? Math.max(...rr.idx.map(boxH)) : 0, hB = bb ? Math.max(...bb.idx.map(boxHB)) : 0
    let yB = null, yR = null, end
    if (bb) { yB = top + hB + 36 + 10; end = yB + 40 }
    if (rr) { yR = bb ? yB + offl : top + 62; end = yR + 36 + hR }
    if (bb) for (const j of bb.idx) { PB[j] = { x: B.X[j], y: yB }; const h = boxHB(j); boxB[j] = { x: B.X[j] - BOX_W / 2, y: yB - 36 - h, cx: B.X[j], cy: yB - 36 - h / 2, u: { x: 0, y: -1 } } }
    if (rr) for (const i of rr.idx) { P[i] = { x: R.X[i], y: yR }; const h = boxH(i); box[i] = { x: R.X[i] - BOX_W / 2, y: yR + 36, cx: R.X[i], cy: yR + 36 + h / 2, u: { x: 0, y: 1 } } }
    top = end + 44
  }
  // tikungan siku antar-baris (segmen i -> i+1 berada di baris berbeda)
  R.via.forEach((xc, i) => { if (xc != null) via[i] = [{ x: xc, y: P[i].y }, { x: xc, y: P[i + 1].y }] })
  B.via.forEach((xc, i) => { if (xc != null) viaB[i] = [{ x: xc, y: PB[i].y }, { x: xc, y: PB[i + 1].y }] })
  // penyeberangan: letakkan pada segmen jalur merah terdekat (data asli), di antara dua tiang & tidak menutupi label jarak
  const placeL = (c) => {
    let best = null
    for (let i = 1; i < pts.length; i++) {
      if (via[i - 1]) continue
      const a = pts[i - 1], b = pts[i], den = (b.lng - a.lng) ** 2 + (b.lat - a.lat) ** 2 || 1
      const t = Math.max(0, Math.min(1, ((c.lng - a.lng) * (b.lng - a.lng) + (c.lat - a.lat) * (b.lat - a.lat)) / den))
      const d = Math.hypot(a.lng + t * (b.lng - a.lng) - c.lng, a.lat + t * (b.lat - a.lat) - c.lat)
      if (!best || d < best.d) best = { d, i: i - 1, t }
    }
    if (!best) return null
    const A = P[best.i], Bp = P[best.i + 1], dist = Math.abs(Bp.x - A.x), dir = Bp.x >= A.x ? 1 : -1, mid = dist / 2
    let off = Math.max(34, Math.min(dist - 34, best.t * dist))
    if (Math.abs(off - mid) < 44) off = off < mid ? mid - 44 : mid + 44
    off = Math.max(34, Math.min(dist - 34, off))
    return { x: A.x + dir * off, y: A.y, ang: 0 }
  }
  return { pts, P, H: Math.max(hmin, top - 44 + 30), bg: null, box, boxH, dekat: [], sp, place: () => null, placeL, ptsB, PB, boxB, boxHB, spB, nRow, lurus: true, via, viaB }
}

// Isi gambar (penyeberangan + jalur + titik). onDown: seret kotak (halaman Gambar); onSelect/selId: sinkron dengan peta.
export function SkemaIsi({ p, sk, onDown, onSelect, selId }) {
  const { pts, P, box, boxH, sp, place, ptsB = [], PB = [], boxB = [], boxHB, spB = [], placeL, lurus, via = [], viaB = [] } = sk
  const labelB = lurus || sk.jalan // label jalur ungu di sisi yang menjauhi jalur merah
  const adaB = ptsB.length > 0 && !lurus // bila ada jalur ungu, label penghantar merah dipindah ke bawah garis
  return (
    <>
              {/* penyeberangan */}
              {p.crossings.map((c) => {
                const pos = (lurus ? placeL : place)(c); if (!pos) return null
                if (lurus) return <CrossLurus key={c.id} c={c} pos={pos} />
                const R = (lx, ly) => { const r = (pos.ang * Math.PI) / 180; return { x: pos.x + lx * Math.cos(r) - ly * Math.sin(r), y: pos.y + lx * Math.sin(r) + ly * Math.cos(r) } }
                if (c.type === 'SUTT') {
                  const t = R(-50, -78), h = R(100, -4)
                  return (
                    <g key={c.id} data-xl={`SUTT ${c.label || ''}`.trim()}>
                      <g transform={`translate(${pos.x},${pos.y}) rotate(${pos.ang})`}>
                        {[-18, 0, 18].map((o) => <line key={o} x1={-55 + o} y1={-70} x2={55 + o} y2={70} stroke="#1D6FD6" strokeWidth="2.5" />)}
                        {c.tinggi && <path d="M78 -60 q8 0 8 8 v36 q0 6 8 6 q-8 0 -8 6 v36 q0 8 -8 8" fill="none" stroke="#1D6FD6" />}
                      </g>
                      <text x={t.x} y={t.y} fontSize="16" fill="#1D6FD6" textAnchor="middle">{c.label || 'SUTT'}</text>
                      {c.tinggi && <text x={h.x} y={h.y} fontSize="14" fill="#1D6FD6">{c.tinggi} m</text>}
                    </g>
                  )
                }
                const lab = R(0, -128)
                return (
                  <g key={c.id} data-xl={`${c.type} ${c.label || ''}`.trim()}>
                    {!(sk.bg && c.type === 'Jalan') && <rect x={-14} y={-115} width="28" height="230" fill={c.type === 'Sungai' ? '#9fd4ee' : '#a6a6a6'} transform={`translate(${pos.x},${pos.y}) rotate(${pos.ang})`} />}
                    <text x={lab.x} y={lab.y} textAnchor="middle" fontSize="12" fill="#444">{c.label || c.type}</text>
                  </g>
                )
              })}

              {/* jalur: mengikuti posisi asli titik di peta */}
              {pts.map((pt, i) => {
                const next = pts[i + 1]
                if (next && !next.awal) {
                  const A = P[i], B = P[i + 1], vi = via[i], mx = vi ? vi[0].x + (vi[0].x > A.x ? -46 : 46) : (A.x + B.x) / 2, my = vi ? Math.min(B.y - 44, Math.max((A.y + B.y) / 2, A.y + 36 + boxH(i) + 30)) : (A.y + B.y) / 2
                  const ang = (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI, ra = vi ? 0 : readable(ang)
                  const len = Math.hypot(B.x - A.x, B.y - A.y)
                  let yT = adaB ? 22 : -14, yD = adaB ? 38 : 24, yS = adaB ? 18 : -10
                  if (sk.jalan && !vi) { // label di sisi jalur yang berlawanan dengan gambar jalan, bukan di atas jalan
                    const dl = Math.hypot(B.x - A.x, B.y - A.y) || 1; let nx = (B.y - A.y) / dl, ny = -(B.x - A.x) / dl
                    if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny }
                    const rr = (ra * Math.PI) / 180, jauh = -Math.sin(rr) * nx + Math.cos(rr) * ny <= 0 ? 1 : -1
                    yT = jauh > 0 ? 18 : -10; yD = jauh > 0 ? 34 : -26; yS = jauh > 0 ? 16 : -8
                  }
                  const warn = isTajam(p, next) || isTajam(p, pt)
                  const c = warn ? WARN : colorOf(next.kondisi), ls = lineSymOf(next.konduktor)
                  return (
                    <g key={'s' + i} data-xl={`Jalur ${pt.nomor || `T${i + 1}`} - ${next.nomor || `T${i + 2}`}`}>
                      <LineVia via={via[i]} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={c} strokeWidth={warn ? 4 : ls === 'jtr3' ? 3.4 : ls === 'jtr1' ? 1.8 : 2.4} strokeDasharray={next.kondisi === 'Bongkar' ? '2 6' : ls === 'jtm1' ? '8 5' : ''} />
                      <g transform={`translate(${mx},${my}) rotate(${ra})`}>
                        {(ls === 'jtr1' || ls === 'jtr3') && len > 60 && [-14, 0, 14].map((o) => <line key={o} x1={o - 3} y1={5} x2={o + 3} y2={-5} stroke={c} strokeWidth="1.5" />)}
                        {len > 70 && <><text x="0" y={yT} textAnchor="middle" fontSize="14" fill={c}>{shortKond(next.konduktor)}</text>
                        <text x="0" y={yD} textAnchor="middle" fontSize="15" fill={c}>{sp[i]} m</text></>}
                        {len <= 70 && <text x="0" y={yS} textAnchor="middle" fontSize="12" fill={c}>{sp[i]} m</text>}
                      </g>
                    </g>
                  )
                }
                // ujung jalur: panah searah segmen terakhir
                const prev = (!pt.awal && P[i - 1]) || { x: P[i].x - 1, y: P[i].y }
                const ang = (Math.atan2(P[i].y - prev.y, P[i].x - prev.x) * 180) / Math.PI
                return <polygon key={'a' + i} points="14,-5 34,0 14,5" fill={colorOf(pt.kondisi)} transform={`translate(${P[i].x},${P[i].y}) rotate(${ang})`} />
              })}

              {/* titik + kotak keterangan */}
              {pts.map((pt, i) => {
                const x = P[i].x, y = P[i].y, c = colorOf(pt.kondisi), st = statusOf(pt.kondisi), eq = equipSym(pt)
                const lines = boxRows(pt, false, true), lb = (!lurus && p.labelPos[pt.id]) || { dx: 0, dy: 0 }
                const bh = boxH(i), bx = box[i].x + lb.dx, by = box[i].y + lb.dy
                const ex = x - box[i].u.x * 26, ey = y - box[i].u.y * 26
                return (
                  <g key={pt.id} data-xl={`Titik ${pt.nomor || `T${i + 1}`}`}>
                    {selId === pt.id && <circle cx={x} cy={y} r="20" fill="none" stroke="#FFC400" strokeWidth="4" />}
                    <Sym t={tiangSym(pt)} s={st} x={x} y={y} k={1.3} n={`Simbol tiang ${pt.nomor || `T${i + 1}`}`} />
                    {onSelect && <circle cx={x} cy={y} r="22" fill="transparent" style={{ cursor: 'pointer' }} onClick={() => onSelect(pt.id)} />}
                    {eq && <Sym t={eq} s={st} x={ex} y={ey} k={1.2} n={`Simbol peralatan ${pt.nomor || `T${i + 1}`}`} />}
                    <g data-xl={`Keterangan ${pt.nomor || `T${i + 1}`}`} transform={`translate(${bx},${by})`} className={onDown ? 'drag' : ''} onPointerDown={onDown ? (e) => onDown(e, pt.id) : undefined} onClick={onSelect ? () => onSelect(pt.id) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined}>
                      <rect width={BOX_W} height={bh} fill="#fff" stroke={c} strokeWidth="1.2" />
                      <text x={BOX_W / 2} y="12.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={c}>{pt.nomor || `T${i + 1}`}</text>
                      <line x1="0" y1="16.5" x2={BOX_W} y2="16.5" stroke={c} strokeWidth="0.8" />
                      {lines.map((r, k) => <text key={k} x={BOX_W / 2} y={27 + k * 10.5} textAnchor="middle" fontSize="8.5" fill={r.baru ? C_BARU : c}>{r.t}</text>)}
                    </g>
                  </g>
                )
              })}

              {/* jalur pembongkaran (ungu): titik sendiri, sejajar dan sedikit di atas jalur merah */}
              {ptsB.length > 0 && (
                <g data-xl="Jalur pembongkaran (ungu)">
                  {ptsB.map((pt, i) => {
                    const next = ptsB[i + 1], nama = pt.nomor || `B${i + 1}`
                    if (next) {
                      const A = PB[i], B = PB[i + 1], vi = viaB[i], mx = vi ? vi[0].x + (vi[0].x > A.x ? -46 : 46) : (A.x + B.x) / 2, my = (A.y + B.y) / 2
                      const ang = (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI, ra = vi ? 0 : readable(ang)
                      const len = Math.hypot(B.x - A.x, B.y - A.y), ls = lineSymOf(next.konduktor)
                      return (
                        <g key={'bs' + i} data-xl={`Jalur bongkar ${nama} - ${next.nomor || `B${i + 2}`}`}>
                          <LineVia via={viaB[i]} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={C_BONGKAR} strokeWidth={ls === 'jtr3' ? 3.4 : ls === 'jtr1' ? 1.8 : 2.4} strokeDasharray={ls === 'jtm1' ? '8 5' : ''} />
                          <g transform={`translate(${mx},${my}) rotate(${ra})`}>
                            {len > 70 && <><text x="0" y={labelB ? 18 : -30} textAnchor="middle" fontSize="14" fill={C_BONGKAR}>{shortKond(next.konduktor)}</text><text x="0" y={labelB ? 34 : -14} textAnchor="middle" fontSize="15" fill={C_BONGKAR}>{spB[i]} m</text></>}
                            {len <= 70 && <text x="0" y={labelB ? 18 : -10} textAnchor="middle" fontSize="12" fill={C_BONGKAR}>{spB[i]} m</text>}
                          </g>
                        </g>
                      )
                    }
                    const prev = PB[i - 1] || { x: PB[i].x - 1, y: PB[i].y }
                    const ang = (Math.atan2(PB[i].y - prev.y, PB[i].x - prev.x) * 180) / Math.PI
                    return <polygon key={'ba' + i} points="14,-5 34,0 14,5" fill={C_BONGKAR} transform={`translate(${PB[i].x},${PB[i].y}) rotate(${ang})`} />
                  })}
                  {ptsB.map((pt, i) => {
                    const x = PB[i].x, y = PB[i].y, c = C_BONGKAR, eq = equipSym(pt), nama = pt.nomor || `B${i + 1}`
                    const lines = boxRows(pt, true, true), lb = (!lurus && p.labelPos[pt.id]) || { dx: 0, dy: 0 }
                    const bh = boxHB(i), bx = boxB[i].x + lb.dx, by = boxB[i].y + lb.dy
                    const ex = x - boxB[i].u.x * 26, ey = y - boxB[i].u.y * 26
                    return (
                      <g key={pt.id} data-xl={`Titik bongkar ${nama}`}>
                        {selId === pt.id && <circle cx={x} cy={y} r="20" fill="none" stroke="#FFC400" strokeWidth="4" />}
                        <Sym t={tiangSym(pt)} s="bongkar" x={x} y={y} k={1.3} n={`Simbol tiang bongkar ${nama}`} />
                        {onSelect && <circle cx={x} cy={y} r="22" fill="transparent" style={{ cursor: 'pointer' }} onClick={() => onSelect(pt.id)} />}
                        {eq && <Sym t={eq} s="bongkar" x={ex} y={ey} k={1.2} n={`Simbol peralatan bongkar ${nama}`} />}
                        <g data-xl={`Keterangan bongkar ${nama}`} transform={`translate(${bx},${by})`} className={onDown ? 'drag' : ''} onPointerDown={onDown ? (e) => onDown(e, pt.id) : undefined} onClick={onSelect ? () => onSelect(pt.id) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined}>
                          <rect width={BOX_W} height={bh} fill="#fff" stroke={c} strokeWidth="1.2" />
                          <text x={BOX_W / 2} y="13.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={c}>{nama}</text>
                          <line x1="0" y1="18" x2={BOX_W} y2="18" stroke={c} strokeWidth="0.8" />
                          {lines.map((r, k) => <text key={k} x={BOX_W / 2} y={29.5 + k * 11.5} textAnchor="middle" fontSize="9.5" fill={c}>{r.t}</text>)}
                        </g>
                      </g>
                    )
                  })}
                </g>
              )}

    </>
  )
}