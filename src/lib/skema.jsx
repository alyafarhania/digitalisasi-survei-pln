import { spans } from './rab'
import { sisi, sisiMasuk } from './shared/topologi'
import { garisJaringan, jaringanRuas, tambahanRuas, simbolTitik } from './ruas'
import { isTajam } from '../store'
import { keGambar, petaLatar } from './petaOffline'
import { Sym, C_BARU, C_EKS, C_BONGKAR, colorOf, statusOf, equipSym, tiangSym, lineSymOf } from './symbols'

// Lembar 1280 satuan: area gambar di kiri (0..RIGHT), panel legenda sempit di kanan (lebar PW, ±24%) seperti gambar contoh.
// Tabel Pasang/Bongkar selalu TABEL_BARIS baris (mengikuti sheet GAMBAR pada Excel acuan: 35 baris).
export const RIGHT = 1100, PW = 310, TABEL_BARIS = 35, RH = 13, HMIN = 960
export const WARN = '#FF8A00', BOX_W = 54, MX = 120, MY = 120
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
    // konstruksi utama + tambahan: kode yang sama digabung jadi satu baris
    ...hitung([...pts.map((x) => [x.kodeManual || x.kode, 'Unit']), ...pts.flatMap((x) => (x.konsBaru || []).map((k) => [k.kode, 'Unit']))]),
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
    const kecil = !!ex?.peta // di atas peta latar: titik rapat, label jarak pendek -> hindari area label lebih sempit supaya kotak tetap dekat titiknya
    if (kecil) { // di atas peta: tulisan hanya di satu sisi garis (atas bila jalur miring, bawah bila hampir datar)
      let an = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI; if (an > 90) an -= 180; if (an < -90) an += 180
      const rr = (an * Math.PI) / 180, bw = { x: -Math.sin(rr), y: Math.cos(rr) }, sg2 = 1
      obst.push({ x: mx + bw.x * sg2 * 22, y: my + bw.y * sg2 * 22, r: 18, soft: false }); continue
    }
    obst.push({ x: mx, y: my, r: kecil ? 12 : 30, soft: !!ex?.gap }, { x: mx + nn.x * 26, y: my + nn.y * 26, r: kecil ? 12 : 26, soft: !!ex?.gap }, { x: mx - nn.x * 26, y: my - nn.y * 26, r: kecil ? 12 : 26, soft: !!ex?.gap })
  }
  // di atas peta: semua kotak diutamakan di satu sisi jalur (sisi bawah/kiri-bawah) agar berderet rapi, tidak selang-seling
  const e0 = P[0], e1 = P[P.length - 1]; let sg = unit(-(e1.y - e0.y), e1.x - e0.x); if (sg.y < 0 || (Math.abs(sg.y) < 1e-6 && sg.x > 0)) sg = { x: -sg.x, y: -sg.y }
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
    const bawah = ex?.peta ? [{ x: 0, y: ex?.up ? -1 : 1 }] : ex?.gap ? [{ x: 0, y: ex?.up ? -1 : 1 }] : [] // gambar lurus berarah: coba dulu tepat di bawah titik (jalur ungu: di atas)
    const sx = Math.abs(dir.x) > 0.3 ? Math.sign(dir.x) : 0 // arah jalur ke kanan/kiri: kotak digeser ke sisi berlawanan agar garis tidak menembus kotak
    for (const d0 of [10, 16, 24, 34, 58, 86, 120, 160]) for (const u of ex?.peta ? bawah : [...bawah, n0, { x: -n0.x, y: -n0.y }, rot(n0, 45), rot(n0, -45), rot({ x: -n0.x, y: -n0.y }, 45), rot({ x: -n0.x, y: -n0.y }, -45), rot(n0, 90), rot(n0, -90)]) for (const ox of ex?.peta && sx ? [0, -sx * (BOX_W / 2 - 3)] : [0]) cand.push({ u, ox, d: d0 + Math.abs(u.x) * BOX_W / 2 + Math.abs(u.y) * boxH(i) / 2 })
    let best = null
    for (const c of cand) {
      const cx = P[i].x + (c.ox || 0) + c.u.x * c.d, cy = P[i].y + c.u.y * c.d
      const r = { x: cx - BOX_W / 2, y: cy - boxH(i) / 2, w: BOX_W, h: boxH(i) }
      let cost = 0
      if (r.x < 8 || r.x + r.w > RIGHT - 18 || r.y < 80) cost += 50
      for (const o of placed) if (r.x < o.x + o.w + G && r.x + r.w + G > o.x && r.y < o.y + o.h + G && r.y + r.h + G > o.y) cost += 100
      for (let j = 0; j < obst.length; j++) if (!(j === i) && hit(r, obst[j], obst[j].r)) cost += obst[j].soft ? 22 : 45
      for (const [a2, b2] of [...segs, ...lain]) { const len = Math.hypot(b2.x - a2.x, b2.y - a2.y), nS = Math.max(2, Math.ceil(len / 6)); for (let k = 0; k <= nS; k++) { const t = k / nS; if (hit(r, { x: a2.x + (b2.x - a2.x) * t, y: a2.y + (b2.y - a2.y) * t }, 3)) { cost += 40; break } } }
      for (const [a2, b2] of jln) { const len = Math.hypot(b2.x - a2.x, b2.y - a2.y), nS = Math.max(2, Math.ceil(len / 6)); for (let k = 0; k <= nS; k++) { const t = k / nS; if (hit(r, { x: a2.x + (b2.x - a2.x) * t, y: a2.y + (b2.y - a2.y) * t }, 10)) { cost += 60; break } } } // jangan menutupi gambar jalan
      cost += c.d * (ex?.gap ? 0.3 : 0.05) + Math.abs(c.u.x) * 12 // gambar lurus berarah: kotak harus dekat titiknya (tanpa garis penghubung) // tanpa garis penghubung: kotak harus tepat di bawah/atas titiknya agar jelas milik siapa
      if (ex?.peta) cost += Math.abs(c.u.x) * 40 + (c.u.y * (ex?.up ? -1 : 1) < 0.5 ? 20 : 0) // di atas peta: kotak tepat di bawah titik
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
  const rapi = !!(p.maxSc || po) // gambar lurus berarah, atau di atas peta latar: tata letak rapi (ungu di posisi sebenarnya tapi tidak menempel merah, kotak dekat titik)
  const PB = lay.P.slice(pts.length).map((q) => ({ x: q.x, y: q.y - (rapi ? 0 : OFF_B) }))
  if (rapi) {
    // gambar lurus berarah: ungu digeser tegak lurus jalur merah (sisi atas/kiri, seberang jalan) minimal JARAK_B, bukan sekadar ke atas,
    // supaya pada segmen tegak label merah dan ungu tidak bertumpuk
    const JARAK_B = p.maxSc ? 56 : 36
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
  const boxH = (i) => 18 + Math.max(1, boxLines(pts[i], false, true).length) * 8.8
  const boxHB = (i) => 18 + Math.max(1, boxLines(ptsB[i], true, true).length) * 8.8
  const segsDari = (A) => A.slice(1).map((q, i) => (q.awal ? null : [A[i], q])).filter(Boolean)
  const place = (c) => {
    let best = null
    for (const { a, b, ai, bi } of sisi(pts)) {
      const den = (b.lng - a.lng) ** 2 + (b.lat - a.lat) ** 2 || 1
      const t = Math.max(0, Math.min(1, ((c.lng - a.lng) * (b.lng - a.lng) + (c.lat - a.lat) * (b.lat - a.lat)) / den))
      const d = Math.hypot(a.lng + t * (b.lng - a.lng) - c.lng, a.lat + t * (b.lat - a.lat) - c.lat)
      if (!best || d < best.d) best = { d, ai, bi, t }
    }
    if (!best) return null
    const A = P[best.ai], B = P[best.bi]
    return { x: A.x + best.t * (B.x - A.x), y: A.y + best.t * (B.y - A.y), ang: (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI }
  }
  const arah = rapi // gambar lurus berarah: kotak menghindari gambar jalan dan simbol penyeberangan
  const jalan = arah ? segsDari(P).map(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; let nx = dy / l, ny = -dx / l; if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny } return [{ x: a.x + nx * 14, y: a.y + ny * 14 }, { x: b.x + nx * 14, y: b.y + ny * 14 }] }) : []
  const cross = arah ? (p.crossings || []).map((c) => { const q = place(c); return q ? { x: q.x, y: q.y, r: c.type === 'SUTT' ? 46 : 32 } : null }).filter(Boolean) : []
  const segsCabang = sisi(pts).filter((s) => !s.rantai).map((s) => [P[s.ai], P[s.bi]])
  const box = letakKotak(P, boxH, { gap: po ? 8 : rapi ? 24 : 6, peta: !!po, jalan, cross, ...(ptsB.length ? { P: PB } : {}), segs: [...(ptsB.length ? segsDari(PB) : []), ...segsCabang] })
  const boxB = ptsB.length ? letakKotak(PB, boxHB, { gap: po ? 8 : rapi ? 24 : 6, peta: !!po, jalan, cross, P, segs: [...segsDari(P), ...segsCabang], up: true, placed: box.map((b, i) => ({ x: b.x, y: b.y, w: BOX_W, h: boxH(i) })) }) : []
  const dekat = [
    ...pts.map((_, i) => (i > 0 && !pts[i].awal && Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y) < 46 ? pts[i].nomor || `T${i + 1}` : null)),
    ...ptsB.map((_, i) => (i > 0 && Math.hypot(PB[i].x - PB[i - 1].x, PB[i].y - PB[i - 1].y) < 46 ? ptsB[i].nomor || `B${i + 1}` : null)),
  ].filter(Boolean)
  return { pts, P, H: lay.H, bg: lay.bg || null, box, boxH, dekat, sp: spans(pts), place, ptsB, PB, boxB, boxHB, spB: spans(ptsB), nRow, petaMode: !!po }
}

// ===== Tata letak "lurus rapi" (untuk export Excel): jalur horizontal, tikungan siku, kotak atribut sejajar tanpa garis penghubung =====
export const LU = { XL: 100, XR: RIGHT - 110, GMIN: 100, GMAX: 320, K: 1.4, ELB: 64, OFFL: 140, OFFL_MIN: 106, TOP: 100 }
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
      {pos.ang === 90
        ? <><rect x={pos.x - 30} y={pos.y - 12} width="60" height="24" fill={warna} /><text x={pos.x - 36} y={pos.y + 4} textAnchor="end" fontSize="12" fill="#444">{nama}</text></>
        : <><rect x={pos.x - 12} y={pos.y - (pos.pendek ? 30 : 38)} width="24" height={pos.pendek ? 60 : 76} fill={warna} /><text x={pos.x} y={pos.y - (pos.pendek ? 40 : 52)} textAnchor="middle" fontSize="12" fill="#444">{nama}</text></>}
    </g>
  )
}

// Susun satu rantai tiang menjadi baris-baris zig-zag: kanan, turun (tikungan siku di tepi), kiri, dst.
function rantaiLurus(n, sp, pts) {
  const X = [], baris = [], via = []
  // arah timur/barat tiap segmen dari data asli (sin bearing); null jika dominan utara/selatan
  const ew = (i) => {
    const a = pts?.[i - 1], b = pts?.[i]
    if (!a || !b || b.awal) return null
    const dx = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180), dy = b.lat - a.lat, m = Math.hypot(dx, dy)
    if (!m) return null
    return Math.abs(dx / m) > 0.35 ? Math.sign(dx) : null
  }
  let dir = n > 1 && ew(1) === -1 ? -1 : 1, cur = [0]; X[0] = dir > 0 ? LU.XL : LU.XR
  for (let i = 1; i < n; i++) {
    const w = ew(i), balik = w != null && w !== dir
    const gap = Math.min(LU.GMAX, Math.max(LU.GMIN, (Number(sp[i - 1]) || 0) * LU.K)), nx = X[i - 1] + dir * gap
    if (balik || (dir > 0 ? nx > LU.XR : nx < LU.XL)) { // belok balik arah / baris penuh: tikung ke baris berikutnya di x yang sama
      baris.push({ idx: cur, dir }); via[i - 1] = X[i - 1] + dir * LU.ELB; X[i] = X[i - 1]; dir = balik ? w : -dir; cur = [i]
    } else { X[i] = nx; cur.push(i) }
  }
  if (n) baris.push({ idx: cur, dir })
  if (baris.length === 1 && n > 1) { const x0 = X[0], k = Math.min(1.5, (LU.XR - LU.XL) / Math.abs(X[n - 1] - x0)); if (k > 1) for (let i = 0; i < n; i++) X[i] = x0 + (X[i] - x0) * k } // satu baris: sebar proporsional ke lebar gambar
  return { X, baris, via }
}

export function buatSkemaLurus(p, topAwal) {
  const pts = p.points, ptsB = p.pointsBongkar || []
  const rk = ringkasPasang(p), nRow = Math.max(TABEL_BARIS, rk.pasang.length, rk.bongkar.length), hmin = HMIN + (nRow - TABEL_BARIS) * RH
  const boxH = (i) => 18 + Math.max(1, boxLines(pts[i], false, true).length) * 8.8
  const boxHB = (i) => 18 + Math.max(1, boxLines(ptsB[i], true, true).length) * 8.8
  const sp = spans(pts), spB = spans(ptsB)
  const R = rantaiLurus(pts.length, sp, pts), B = rantaiLurus(ptsB.length, spB, ptsB)
  const P = [], PB = [], box = [], boxB = [], via = [], viaB = []
  // jarak vertikal merah-ungu mengikuti kedekatan di peta: berdekatan di peta -> berdekatan di gambar (min. cukup untuk label jarak)
  const jarakM = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180))
  const dekatRata = ptsB.length && pts.length ? ptsB.reduce((t, b) => t + Math.min(...pts.map((r) => jarakM(r, b))), 0) / ptsB.length : 0
  const offl = Math.round(Math.max(LU.OFFL_MIN, Math.min(LU.OFFL, LU.OFFL_MIN + dekatRata * 1.2)))
  let top = topAwal ?? LU.TOP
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
  const ruas = sisi(pts)
  const labelB = lurus || sk.jalan // label jalur ungu di sisi yang menjauhi jalur merah
  const adaB = ptsB.length > 0 && !lurus // bila ada jalur ungu, label penghantar merah dipindah ke bawah garis
  return (
    <>
              {/* penyeberangan */}
              {p.crossings.map((c) => {
                const pos = (lurus || sk.siku ? placeL : place)(c); if (!pos) return null
                if (lurus || sk.siku) return <CrossLurus key={c.id} c={c} pos={pos} />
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

              {/* jalur: mengikuti posisi asli titik di peta; termasuk semua cabang */}
              {ruas.map((r) => {
                  const { ai, bi } = r, pt = r.a, next = r.b
                  const A = P[ai], B = P[bi], vi = r.rantai ? via[ai] : undefined, mx = vi ? vi[0].x + (vi[0].x > A.x ? -46 : 46) : (A.x + B.x) / 2, my = vi ? Math.min(B.y - 44, Math.max((A.y + B.y) / 2, A.y + 36 + boxH(ai) + 30)) : (A.y + B.y) / 2
                  const ang = (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI, ra = vi ? 0 : readable(ang)
                  const len = Math.hypot(B.x - A.x, B.y - A.y)
                  let yT = 18, yD = 34, yS = 16
                  if (sk.jalan && !vi) { // label di sisi jalur yang berlawanan dengan gambar jalan, bukan di atas jalan
                    const dl = Math.hypot(B.x - A.x, B.y - A.y) || 1; let nx = (B.y - A.y) / dl, ny = -(B.x - A.x) / dl
                    if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny }
                    const rr = (ra * Math.PI) / 180, jauh = -Math.sin(rr) * nx + Math.cos(rr) * ny <= 0 ? 1 : -1
                    yT = jauh > 0 ? 18 : -26; yD = jauh > 0 ? 34 : -10; yS = jauh > 0 ? 16 : -8
                  }
                  let anc = 'middle', mx2 = mx, my2 = my, ra2 = ra
                  if (sk.siku && Math.abs(B.x - A.x) < 1) { anc = 'start'; mx2 = A.x + 12; my2 = (A.y + B.y) / 2; ra2 = 0; yT = -2; yD = 16 } // segmen tegak: label di kanan garis (jalan di kiri)
                  const warn = isTajam(p, next) || isTajam(p, pt)
                  const c = warn ? WARN : colorOf(next.kondisi), ls = garisJaringan(jaringanRuas(r, p.jalur))
                  // jaringan tambahan (mis. JTR di bawah JTM): garis sejajar, di sisi bawah/kanan garis utama
                  const tl = Math.hypot(B.x - A.x, B.y - A.y) || 1; let tx = -(B.y - A.y) / tl, ty = (B.x - A.x) / tl
                  if (ty < -0.01 || (Math.abs(ty) <= 0.01 && tx < 0)) { tx = -tx; ty = -ty }
                  const ekstra = vi ? [] : tambahanRuas(r, p.jalur).map(garisJaringan)
                  return (
                    <g key={'s' + ai + '-' + bi} data-xl={`Jalur ${pt.nomor || `T${ai + 1}`} - ${next.nomor || `T${bi + 1}`}`}>
                      <LineVia via={vi} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={c} strokeWidth={warn ? 4 : ls === 'jtr3' ? 3.4 : ls === 'jtr1' ? 1.8 : 2.4} strokeDasharray={ls === 'jtm1' ? '8 5' : ''} />
                      {ekstra.map((l, k) => {
                        const o = 7 * (k + 1), x1 = A.x + tx * o, y1 = A.y + ty * o, x2 = B.x + tx * o, y2 = B.y + ty * o
                        return (
                          <g key={l}>
                            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={l === 'jtr3' ? 3.4 : l === 'jtr1' ? 1.6 : 2} strokeDasharray={l === 'jtm1' ? '8 5' : ''} />
                            {/jtr/.test(l) && [0.22, 0.3, 0.78].map((f) => { const x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f; return <line key={f} x1={x - 3} y1={y + 4} x2={x + 3} y2={y - 4} stroke={c} strokeWidth="1.4" /> })}
                          </g>
                        )
                      })}
                      <g transform={`translate(${mx2},${my2}) rotate(${ra2})`}>
                        {(ls === 'jtr1' || ls === 'jtr3') && len > 60 && [-14, 0, 14].map((o) => <line key={o} x1={o - 3} y1={5} x2={o + 3} y2={-5} stroke={c} strokeWidth="1.5" />)}
                        {len > 48 && <><text x="0" y={yT} textAnchor={anc} fontSize="12" fill={c}>{shortKond(r.konduktor)}</text>
                        <text x="0" y={yD} textAnchor={anc} fontSize="13" fill={c}>{r.panjang} m</text></>}
                        {len <= 48 && <text x="0" y={yS} textAnchor="middle" fontSize="11" fill={c}>{r.panjang} m</text>}
                      </g>
                    </g>
                  )
              })}
              {/* ujung jalur: panah searah ruas terakhir */}
              {pts.map((pt, i) => {
                if (ruas.some((r) => r.ai === i)) return null
                const masuk = ruas.filter((r) => r.bi === i)
                if (masuk.length > 1) return null
                const prev = masuk.length ? P[masuk[0].ai] : { x: P[i].x - 1, y: P[i].y }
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
                    <Sym t={tiangSym(pt)} s={st} x={x} y={y} k={1.1} n={`Simbol tiang ${pt.nomor || `T${i + 1}`}`} />
                    {onSelect && <circle cx={x} cy={y} r="22" fill="transparent" style={{ cursor: 'pointer' }} onClick={() => onSelect(pt.id)} />}
                    {eq && <Sym t={eq} s={st} x={ex} y={ey} k={1.05} n={`Simbol peralatan ${pt.nomor || `T${i + 1}`}`} />}
                    {simbolTitik(pt, ruas, p.jalur).map((l, k) => <Sym key={l} t={l} s="baru" x={x - box[i].u.x * ((eq ? 46 : 22) + k * 11)} y={y - box[i].u.y * ((eq ? 46 : 22) + k * 11)} k={0.8} n={`Simbol jaringan tambahan ${pt.nomor || `T${i + 1}`}`} />)}
                    <g data-xl={`Keterangan ${pt.nomor || `T${i + 1}`}`} transform={`translate(${bx},${by})`} className={onDown ? 'drag' : ''} onPointerDown={onDown ? (e) => onDown(e, pt.id) : undefined} onClick={onSelect ? () => onSelect(pt.id) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined}>
                      <rect width={BOX_W} height={bh} fill="#fff" stroke={c} strokeWidth="1.2" />
                      <text x={BOX_W / 2} y="10.5" textAnchor="middle" fontSize="8" fontWeight="700" fill={c}>{pt.nomor || `T${i + 1}`}</text>
                      <line x1="0" y1="13.5" x2={BOX_W} y2="13.5" stroke={c} strokeWidth="0.8" />
                      {lines.map((r, k) => <text key={k} x={BOX_W / 2} y={22.5 + k * 8.8} textAnchor="middle" fontSize="7" fill={r.baru ? C_BARU : c}>{r.t}</text>)}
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
                      const len = Math.hypot(B.x - A.x, B.y - A.y), ls = lineSymOf(next.konduktor, p.jalur)
                      return (
                        <g key={'bs' + i} data-xl={`Jalur bongkar ${nama} - ${next.nomor || `B${i + 2}`}`}>
                          {sk.runsB?.[i]
                            ? <path d={'M' + sk.runsB[i].map((q) => `${q.x} ${q.y}`).join(' L')} fill="none" stroke={C_BONGKAR} strokeWidth={ls === 'jtr3' ? 3.4 : ls === 'jtr1' ? 1.8 : 2.4} strokeDasharray={ls === 'jtm1' ? '8 5' : ''} />
                            : <LineVia via={viaB[i]} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={C_BONGKAR} strokeWidth={ls === 'jtr3' ? 3.4 : ls === 'jtr1' ? 1.8 : 2.4} strokeDasharray={ls === 'jtm1' ? '8 5' : ''} />}
                          <g transform={`translate(${sk.labB?.[i] ? (sk.labB[i].vert ? sk.labB[i].x + 12 : sk.labB[i].x) : mx},${sk.labB?.[i] ? sk.labB[i].y : my}) rotate(${sk.labB?.[i] ? 0 : ra})`}>
                            {(len > 70 || sk.labB?.[i]) && <><text x="0" y={labelB ? 18 : -30} textAnchor={sk.labB?.[i]?.vert ? 'start' : 'middle'} fontSize="12" fill={C_BONGKAR}>{shortKond(next.konduktor)}</text><text x="0" y={labelB ? 34 : -14} textAnchor={sk.labB?.[i]?.vert ? 'start' : 'middle'} fontSize="13" fill={C_BONGKAR}>{next.panjang || spB[i]} m</text></>}
                            {len <= 70 && !sk.labB?.[i] && <text x="0" y={labelB ? 18 : -10} textAnchor="middle" fontSize="11" fill={C_BONGKAR}>{next.panjang || spB[i]} m</text>}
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
                        <Sym t={tiangSym(pt)} s="bongkar" x={x} y={y} k={1.1} n={`Simbol tiang bongkar ${nama}`} />
                        {onSelect && <circle cx={x} cy={y} r="22" fill="transparent" style={{ cursor: 'pointer' }} onClick={() => onSelect(pt.id)} />}
                        {eq && <Sym t={eq} s="bongkar" x={ex} y={ey} k={1.05} n={`Simbol peralatan bongkar ${nama}`} />}
                        <g data-xl={`Keterangan bongkar ${nama}`} transform={`translate(${bx},${by})`} className={onDown ? 'drag' : ''} onPointerDown={onDown ? (e) => onDown(e, pt.id) : undefined} onClick={onSelect ? () => onSelect(pt.id) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined}>
                          <rect width={BOX_W} height={bh} fill="#fff" stroke={c} strokeWidth="1.2" />
                          <text x={BOX_W / 2} y="10.5" textAnchor="middle" fontSize="8" fontWeight="700" fill={c}>{nama}</text>
                          <line x1="0" y1="13.5" x2={BOX_W} y2="13.5" stroke={c} strokeWidth="0.8" />
                          {lines.map((r, k) => <text key={k} x={BOX_W / 2} y={22.5 + k * 8.8} textAnchor="middle" fontSize="7" fill={c}>{r.t}</text>)}
                        </g>
                      </g>
                    )
                  })}
                </g>
              )}

    </>
  )
}
// ===== Layout siku: garis lurus mengikuti arah mata angin (utara/selatan/timur/barat), belokan dipertahankan =====
const DIRS = [{ x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }, { x: 0, y: 1 }] // timur, utara, barat, selatan (layar: y ke bawah)
const SK = { GMIN: 150, GMAX: 210, K: 1.6, M: 12 }
const irisan = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
const rectOf = (x0, y0, x1, y1, m = 0) => ({ x0: Math.min(x0, x1) - m, y0: Math.min(y0, y1) - m, x1: Math.max(x0, x1) + m, y1: Math.max(y0, y1) + m })

// satu rantai (merah atau ungu): arah tiap segmen dari data asli, hysteresis supaya jalur diagonal tidak zig-zag; null bila berbalik arah / tak muat
function susunSiku(pts, sp, f, hFn, band, perluBelok = true) {
  const n = pts.length
  if (n < 2) return null
  const dirs = []
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1], b = pts[i], dx = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180), dy = b.lat - a.lat, m = Math.hypot(dx, dy) || 1
    const ux = dx / m, uy = -dy / m // layar: utara = y negatif
    const dot = DIRS.map((d) => d.x * ux + d.y * uy), prev = dirs[i - 2]
    const nilai = dot.map((v, j) => v + (j % 2 === 0 ? 0.12 : 0)) // lembar lebar: bila miring ~45°, pilih mendatar (timur/barat) dulu
    let k = nilai.indexOf(Math.max(...nilai))
    if (prev != null && dot[prev] >= 0.6) k = prev
    if (prev != null && k === (prev + 2) % 4) return null // berbalik arah: biarkan layout baris menangani
    dirs.push(k)
  }
  if (perluBelok && new Set(dirs).size < 2) return null // tidak ada belokan: layout baris lebih baik
  const P = [{ x: 0, y: 0 }]
  for (let i = 1; i < n; i++) {
    const g = Math.max(100, Math.min(SK.GMAX, Math.max(SK.GMIN, (Number(sp[i - 1]) || 0) * SK.K)) * f), d = DIRS[dirs[i - 1]]
    P.push({ x: P[i - 1].x + d.x * g, y: P[i - 1].y + d.y * g })
  }
  // jalur tidak boleh memotong dirinya sendiri
  const seg = (i) => rectOf(P[i].x, P[i].y, P[i + 1].x, P[i + 1].y, 3)
  for (let i = 0; i < n - 1; i++) for (let j = i + 2; j < n - 1; j++) if (irisan(seg(i), seg(j))) return null
  // rintangan: segmen, pita jalan (sisi atas/kiri), label jarak
  const obs = []
  for (let i = 0; i < n - 1; i++) {
    const A = P[i], B = P[i + 1], hor = dirs[i] % 2 === 0, mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2
    obs.push(rectOf(A.x, A.y, B.x, B.y, SK.M))
    if (band) obs.push(hor ? rectOf(A.x, A.y - 14, B.x, B.y - 14, 10) : rectOf(A.x - 14, A.y, B.x - 14, B.y, 10))
    obs.push(hor ? { x0: mx - 24, x1: mx + 24, y0: A.y + 3, y1: A.y + 42 } : { x0: A.x + 8, x1: A.x + 66, y0: my - 18, y1: my + 24 })
  }
  const poles = P.map((q) => rectOf(q.x, q.y, q.x, q.y, 14))
  const box = [], placed = []
  for (let i = 0; i < n; i++) {
    const { x, y } = P[i], h = hFn(i), W = BOX_W
    const cand = [
      { bx: x - W / 2, by: y + 30, u: { x: 0, y: 1 }, c: 0 }, { bx: x + 24, by: y - h / 2, u: { x: 1, y: 0 }, c: 4 },
      { bx: x - W / 2, by: y - 28 - h, u: { x: 0, y: -1 }, c: 6 }, { bx: x - 24 - W, by: y - h / 2, u: { x: -1, y: 0 }, c: 8 },
      { bx: x + 16, by: y + 30, u: { x: 0.7, y: 0.7 }, c: 12 }, { bx: x - 16 - W, by: y + 30, u: { x: -0.7, y: 0.7 }, c: 12 },
      { bx: x + 16, by: y - 30 - h, u: { x: 0.7, y: -0.7 }, c: 14 }, { bx: x - 16 - W, by: y - 30 - h, u: { x: -0.7, y: -0.7 }, c: 14 },
    ]
    let best = null
    for (const c of cand) {
      const r = { x0: c.bx - 3, y0: c.by - 3, x1: c.bx + W + 3, y1: c.by + h + 3 }
      let cost = c.c
      for (const o of obs) if (irisan(r, o)) cost += 1000
      poles.forEach((q, j) => { if (j !== i && irisan(r, q)) cost += 1000 })
      for (const o of placed) if (irisan(r, o)) cost += 1000
      if (!best || cost < best.cost) best = { ...c, cost, r }
    }
    if (best.cost >= 1000) return null
    placed.push(best.r)
    box[i] = { x: best.bx, y: best.by, cx: best.bx + W / 2, cy: best.by + h / 2, u: best.u }
  }
  const xs = [], ys = []
  P.forEach((q) => { xs.push(q.x); ys.push(q.y) }); box.forEach((b, i) => { xs.push(b.x, b.x + BOX_W); ys.push(b.y, b.y + hFn(i)) }); obs.forEach((o) => { xs.push(o.x0, o.x1); ys.push(o.y0, o.y1) })
  return { P, box, dirs, obs, placed, poles, bb: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } }
}


function placeSiku(P, pts, c) {
    let best = null
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], den = (b.lng - a.lng) ** 2 + (b.lat - a.lat) ** 2 || 1
      const t = Math.max(0, Math.min(1, ((c.lng - a.lng) * (b.lng - a.lng) + (c.lat - a.lat) * (b.lat - a.lat)) / den))
      const d = Math.hypot(a.lng + t * (b.lng - a.lng) - c.lng, a.lat + t * (b.lat - a.lat) - c.lat)
      if (!best || d < best.d) best = { d, i: i - 1, t }
    }
    if (!best) return null
    const A = P[best.i], B = P[best.i + 1], hor = Math.abs(B.y - A.y) < 1, dist = hor ? Math.abs(B.x - A.x) : Math.abs(B.y - A.y), sg = hor ? Math.sign(B.x - A.x) : Math.sign(B.y - A.y), mid = dist / 2
    const lo = 26, kiri = Math.min(best.t * dist, mid - 40), kanan = Math.max(best.t * dist, mid + 40)
    const off = Math.max(lo, Math.min(dist - lo, best.t * dist < mid ? kiri : kanan)) // jauh dari tiang dan dari label jarak di tengah segmen
    return hor ? { x: A.x + sg * off, y: A.y, ang: 0, pendek: true } : { x: A.x, y: A.y + sg * off, ang: 90, pendek: true }
  }

// jalur ungu mengikuti jalur merah: tiap titik bongkar diproyeksikan ke jalur merah (data asli), lalu digambar sejajar di sisi atas/kiri
// dengan jarak mengikuti peta; garis ungu ikut belok di tikungan merah. null bila tidak ada tempat yang bebas tabrakan.
function ikutiMerah(pts, ptsB, spB, r, hFn, cross = []) {
  const crossObs = cross.map((c) => placeSiku(r.P, pts, c)).filter(Boolean).map((q) => (q.ang === 90 ? { x0: q.x - 96, x1: q.x + 32, y0: q.y - 16, y1: q.y + 16 } : { x0: q.x - 44, x1: q.x + 44, y0: q.y - 66, y1: q.y + 34 }))
  const { P } = r, n = P.length, M = 111320
  const xy = (q) => ({ x: q.lng * Math.cos((q.lat * Math.PI) / 180) * M, y: q.lat * M })
  const R = pts.map(xy)
  const proj = ptsB.map((b) => {
    const q = xy(b); let best = null
    for (let i = 0; i < n - 1; i++) {
      const dx = R[i + 1].x - R[i].x, dy = R[i + 1].y - R[i].y, l2 = dx * dx + dy * dy || 1
      let t = ((q.x - R[i].x) * dx + (q.y - R[i].y) * dy) / l2
      const tc = Math.max(0, Math.min(1, t)), d = Math.hypot(R[i].x + tc * dx - q.x, R[i].y + tc * dy - q.y)
      if (i === 0 && t < 0) t = Math.max(-0.8, t); else if (i === n - 2 && t > 1) t = Math.min(1.8, t); else t = tc
      if (!best || d < best.d) best = { i, t, d }
    }
    return best
  })
  const meanD = proj.reduce((a, q) => a + q.d, 0) / proj.length
  const dir = (k) => { const dx = P[k + 1].x - P[k].x, dy = P[k + 1].y - P[k].y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l } }
  const nu = P.slice(0, -1).map((_, k) => { const d = dir(k); let nv = { x: d.y, y: -d.x }; if (nv.y > 0.01 || (Math.abs(nv.y) <= 0.01 && nv.x > 0)) nv = { x: -nv.x, y: -nv.y }; return nv }) // atas/kiri
  const sama = (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5
  for (const extra of [0, 36, 72, 108]) {
    const off = Math.max(90, Math.min(150, 80 + 0.8 * meanD)) + extra
    const OP = P.map((q, k) => {
      if (k === 0) return { x: q.x + nu[0].x * off, y: q.y + nu[0].y * off }
      if (k === n - 1) return { x: q.x + nu[n - 2].x * off, y: q.y + nu[n - 2].y * off }
      const a = nu[k - 1], b = nu[k], sx = a.x + b.x, sy = a.y + b.y, l = Math.hypot(sx, sy) || 1, ux = sx / l, uy = sy / l, dd = Math.max(0.5, ux * a.x + uy * a.y)
      return { x: q.x + (ux * off) / dd, y: q.y + (uy * off) / dd }
    })
    const at = (pr) => { const a = OP[pr.i], b = OP[pr.i + 1]; return { x: a.x + pr.t * (b.x - a.x), y: a.y + pr.t * (b.y - a.y) } }
    const PB = proj.map(at)
    const runs = []
    for (let j = 0; j < PB.length - 1; j++) {
      const i1 = proj[j].i, i2 = proj[j + 1].i
      let V = [PB[j]]
      if (i1 < i2) for (let k = i1 + 1; k <= i2; k++) V.push(OP[k]); else if (i1 > i2) for (let k = i1; k >= i2 + 1; k--) V.push(OP[k])
      V.push(PB[j + 1])
      V = V.filter((q, k) => k === 0 || !sama(q, V[k - 1]))
      V = V.filter((q, k) => k === 0 || k === V.length - 1 || !(Math.abs((q.x - V[k - 1].x) * (V[k + 1].y - q.y) - (q.y - V[k - 1].y) * (V[k + 1].x - q.x)) < 1))
      if (V.length < 2) V = [PB[j], { x: PB[j].x + 1, y: PB[j].y }]
      runs.push(V)
    }
    // label di sub-garis terpanjang
    const lab = runs.map((V) => { let b = null; for (let k = 0; k < V.length - 1; k++) { const l = Math.hypot(V[k + 1].x - V[k].x, V[k + 1].y - V[k].y); if (!b || l > b.l) b = { l, k } } const A = V[b.k], B = V[b.k + 1]; return { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, vert: Math.abs(B.x - A.x) < 1 } })
    const obs = []
    runs.forEach((V) => { for (let k = 0; k < V.length - 1; k++) obs.push(rectOf(V[k].x, V[k].y, V[k + 1].x, V[k + 1].y, SK.M)) })
    lab.forEach((l) => obs.push(l.vert ? { x0: l.x + 8, x1: l.x + 66, y0: l.y - 18, y1: l.y + 24 } : { x0: l.x - 24, x1: l.x + 24, y0: l.y + 3, y1: l.y + 42 }))
    // garis ungu tidak boleh menabrak kotak/label merah
    const tabrak = [...r.placed, ...r.obs.filter((o) => true)]
    if (obs.slice(0, obs.length - lab.length).some((o) => tabrak.some((t) => irisan(o, t)))) continue
    const polesB = PB.map((q) => rectOf(q.x, q.y, q.x, q.y, 14)), placed = [], box = []
    let gagal = false
    for (let i = 0; i < PB.length && !gagal; i++) {
      const { x, y } = PB[i], h = hFn(i), W = BOX_W
      const cand = [
        { bx: x - W / 2, by: y - 28 - h, u: { x: 0, y: -1 }, c: 0 }, { bx: x - 24 - W, by: y - h / 2, u: { x: -1, y: 0 }, c: 2 },
        { bx: x - 16 - W, by: y - 30 - h, u: { x: -0.7, y: -0.7 }, c: 8 }, { bx: x + 16, by: y - 30 - h, u: { x: 0.7, y: -0.7 }, c: 10 },
        { bx: x - 16 - W, by: y + 30, u: { x: -0.7, y: 0.7 }, c: 12 }, { bx: x + 24, by: y - h / 2, u: { x: 1, y: 0 }, c: 14 },
        { bx: x + 16, by: y + 30, u: { x: 0.7, y: 0.7 }, c: 16 }, { bx: x - W / 2, by: y + 30, u: { x: 0, y: 1 }, c: 18 },
      ]
      let best = null
      for (const c of cand) {
        const rr = { x0: c.bx - 3, y0: c.by - 3, x1: c.bx + W + 3, y1: c.by + h + 3 }
        let cost = c.c
        for (const o of [...obs, ...r.obs, ...r.placed, ...placed, ...r.poles, ...crossObs]) if (irisan(rr, o)) cost += 1000
        polesB.forEach((q, j) => { if (j !== i && irisan(rr, q)) cost += 1000 })
        if (!best || cost < best.cost) best = { ...c, cost, rr }
      }
      if (best.cost >= 1000) gagal = true
      else { placed.push(best.rr); box[i] = { x: best.bx, y: best.by, cx: best.bx + W / 2, cy: best.by + h / 2, u: best.u } }
    }
    if (gagal) continue
    const xs = [], ys = []
    PB.forEach((q) => { xs.push(q.x); ys.push(q.y) }); box.forEach((b, i) => { xs.push(b.x, b.x + BOX_W); ys.push(b.y, b.y + hFn(i)) }); obs.forEach((o) => { xs.push(o.x0, o.x1); ys.push(o.y0, o.y1) })
    return { P: PB, box, runs, lab, bb: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } }
  }
  return null
}

export function buatSkemaSiku(p) {
  const pts = p.points, ptsB = p.pointsBongkar || []
  if (pts.length < 2) return null
  const rk = ringkasPasang(p), nRow = Math.max(TABEL_BARIS, rk.pasang.length, rk.bongkar.length), hmin = HMIN + (nRow - TABEL_BARIS) * RH
  const boxH = (i) => 18 + Math.max(1, boxLines(pts[i], false, true).length) * 8.8
  const boxHB = (i) => 18 + Math.max(1, boxLines(ptsB[i], true, true).length) * 8.8
  const sp = spans(pts), spB = spans(ptsB), VW = RIGHT - 10
  let S = null
  for (const f of [1, 0.85, 0.7]) {
    const r = susunSiku(pts, sp, f, boxH, true)
    if (!r) return null
    const rb = ptsB.length ? ikutiMerah(pts, ptsB, spB, r, boxHB, p.crossings || []) : undefined
    if (rb === null) return null
    const w = Math.max(r.bb.x1, rb ? rb.bb.x1 : -1e9) - Math.min(r.bb.x0, rb ? rb.bb.x0 : 1e9)
    if (w <= VW - 140) { S = { r, rb }; break }
  }
  if (!S) return null
  const { r, rb } = S
  const TOP = 110
  // ungu mengikuti jalur merah (sejajar, jarak mengikuti peta); seluruh isi diletakkan di tengah lembar
  const bx0 = Math.min(r.bb.x0, rb ? rb.bb.x0 : Infinity), bx1 = Math.max(r.bb.x1, rb ? rb.bb.x1 : -Infinity)
  const y0 = Math.min(r.bb.y0, rb ? rb.bb.y0 : Infinity), y1 = Math.max(r.bb.y1, rb ? rb.bb.y1 : -Infinity)
  const H = Math.max(hmin, y1 - y0 + TOP + 90), ty = TOP + Math.max(0, (H - TOP - 90 - (y1 - y0)) / 2) - y0
  const tx = VW / 2 - (bx0 + bx1) / 2
  const geser = (q) => ({ ...q, x: q.x + tx, y: q.y + ty, ...(q.cx != null ? { cx: q.cx + tx, cy: q.cy + ty } : {}) })
  const P = r.P.map(geser), box = r.box.map(geser)
  const PB = rb ? rb.P.map(geser) : [], boxB = rb ? rb.box.map(geser) : []
  const runsB = rb ? rb.runs.map((v) => v.map(geser)) : [], labB = rb ? rb.lab.map((l) => ({ ...geser(l), vert: l.vert })) : []
  // penyeberangan: pada segmen merah terdekat (data asli), jauh dari tiang dan label jarak
  const placeL = (c) => placeSiku(P, pts, c)
  return { pts, P, H, bg: null, box, boxH, dekat: [], sp, place: () => null, placeL, ptsB, PB, boxB, boxHB, spB, nRow, jalan: true, siku: true, via: [], viaB: [], runsB, labB }
}
