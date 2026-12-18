import { LEGEND, Sym, C_BARU, C_EKS, C_BONGKAR } from './symbols'
import { dashJaringan } from './jaringan'
import { sisi } from './shared/topologi'
import { IsiLembar } from './lembarSvg'
import { RIGHT, PW, TABEL_BARIS, RH, BOX_W, buatSkema, SkemaIsi, ringkasPasang } from './skema'

export const W = RIGHT + PW, VW = RIGHT - 10
// Dua jalur pada legenda: pemasangan konstruksi baru (merah) dan pembongkaran konstruksi lama (ungu)
export const JALUR_LEGEND = [['Jalur Pasang (Merah)', C_BARU], ['Jalur Bongkar (Ungu)', C_BONGKAR]]
const LH = 13 // tinggi baris legenda
// Poligon jalan per jalur merah: garis tengah digeser ke sisi atas/kiri jalur, lebar LB, ujung rata (TIP = 0; isi > 0 untuk meruncing)
const LB = 16, GESER = 14, TIP = 0 // TIP = 0: ujung jalan persegi panjang (rata), bukan bulat
const miter = (n1, n2, h) => { const sx = n1.x + n2.x, sy = n1.y + n2.y, l = Math.hypot(sx, sy) || 1, ux = sx / l, uy = sy / l, d = Math.max(0.5, ux * n1.x + uy * n1.y); return { x: (ux * h) / d, y: (uy * h) / d } }
export function jalanPoly(P, pts) {
  const out = []
  let st = 0
  for (let i = 1; i <= P.length; i++) {
    if (i < P.length && !pts[i]?.awal) continue
    const B = P.slice(st, i); st = i
    if (B.length < 2) continue
    const dir = B.slice(1).map((b, k) => { const dx = b.x - B[k].x, dy = b.y - B[k].y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l } })
    const nl = dir.map((d) => ({ x: d.y, y: -d.x })) // kiri arah jalan (layar y ke bawah)
    const up = dir.map((d, k) => { let n = nl[k]; if (n.y > 0.01 || (Math.abs(n.y) <= 0.01 && n.x > 0)) n = { x: -n.x, y: -n.y }; return n })
    const at = (arr, k, h) => (k === 0 ? { x: arr[0].x * h, y: arr[0].y * h } : k === arr.length ? { x: arr[k - 1].x * h, y: arr[k - 1].y * h } : miter(arr[k - 1], arr[k], h))
    const c = B.map((q, k) => { const o = at(up, k, GESER); return { x: q.x + o.x, y: q.y + o.y } })
    const L = c.map((q, k) => { const o = at(nl, k, LB / 2); return { x: q.x + o.x, y: q.y + o.y } }), R = c.map((q, k) => { const o = at(nl, k, -LB / 2); return { x: q.x + o.x, y: q.y + o.y } })
    const d0 = dir[0], d1 = dir[dir.length - 1], e = c[c.length - 1]
    out.push([...L, { x: e.x + d1.x * TIP, y: e.y + d1.y * TIP }, ...R.reverse(), { x: c[0].x - d0.x * TIP, y: c[0].y - d0.y * TIP }])
  }
  return out
}
const potong = (t = '', n) => (t.length > n ? t.slice(0, n - 1) + '…' : t)

// Seluruh lembar gambar (area gambar + panel kanan). untukFile = true: lebar penuh (RIGHT + PW) agar panel kanan ikut (PNG / Excel).
// bgUrl = alamat/data URL gambar peta offline unggahan (latar gambar konstruksi), bila project memakainya.
// Isi lembar foto: foto lokasi ditata dalam kisi (maks. 4 per lembar) di area gambar; panel kanan (legenda dan identitas) tetap sama.
function FotoKisi({ fotos, H }) {
  const n = fotos.length, kol = n === 1 ? 1 : 2, bar = Math.ceil(n / kol)
  const X0 = 24, X1 = VW - 24, Y0 = 92, Y1 = H - 24, G = 20
  const cw = (X1 - X0 - G * (kol - 1)) / kol, ch = (Y1 - Y0 - G * (bar - 1)) / bar
  return (
    <g data-xl="Foto lokasi">
      {fotos.map((f, i) => {
        const cx = X0 + (i % kol) * (cw + G), cy = Y0 + Math.floor(i / kol) * (ch + G), k = Math.min((cw - 8) / f.w, (ch - 34) / f.h), w = f.w * k, h = f.h * k
        return (
          <g key={i} data-xl={`Foto ${f.n}`}>
            <rect x={cx} y={cy} width={cw} height={ch} fill="#fff" stroke="#222" strokeWidth="1" />
            <text x={cx + 8} y={cy + 17} fontSize="13" fontWeight="700">Foto {f.n}</text>
            <image href={f.href} x={cx + (cw - w) / 2} y={cy + 26 + (ch - 30 - h) / 2} width={w} height={h} preserveAspectRatio="none" />
          </g>
        )
      })}
    </g>
  )
}

// lembar = { L, ikhtisar, jumlah, H, peta } : satu lembar (A/B/C) dari buatLembar(); peta = { href, x, y, w, h } gambar latar lembar itu
export function GambarSvg({ p, sk: skIn, svgRef, onDown, onMove, onUp, untukFile, bgUrl, fotos, lembar }) {
  const sk = skIn || (lembar ? { H: lembar.H } : buatSkema(p)), pts = p.points, H = sk.H
  // tampilan web (bukan file): bingkai dipotong mengikuti isi gambar supaya jalur pendek tidak tampak kecil di kanvas lebar
  let vb = `0 0 ${untukFile ? W : VW} ${H}`, vx = 0, vy = 0, vw = VW // vx/vy/vw: kotak pandang; kompas dan judul koordinat ikut menempel di sudutnya
  if (lembar) { vw = RIGHT; if (!untukFile) vb = `0 0 ${RIGHT} ${H}` } // tampilan web: hanya area gambar lembar (panel keterangan ada di samping)
  if (!untukFile && !lembar && (sk.jalan || sk.lurus)) {
    const xs = [], ys = []
    sk.P.forEach((q) => { xs.push(q.x); ys.push(q.y) }); (sk.PB || []).forEach((q) => { xs.push(q.x); ys.push(q.y) })
    sk.box.forEach((b, i) => { xs.push(b.x, b.x + BOX_W); ys.push(b.y, b.y + sk.boxH(i)) }); (sk.boxB || []).forEach((b, i) => { xs.push(b.x, b.x + BOX_W); ys.push(b.y, b.y + sk.boxHB(i)) })
    const M = 50; let x0 = Math.min(...xs) - M, x1 = Math.max(...xs) + M, y0 = Math.min(...ys) - 100, y1 = Math.max(...ys) + M // 100 di atas: ruang judul koordinat dan kompas
    const w = Math.max(x1 - x0, 900), h = Math.max(y1 - y0, 520), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    vx = Math.round(Math.max(0, cx - w / 2)); vy = Math.round(Math.max(0, cy - h / 2)); vw = Math.round(Math.min(w, VW))
    vb = `${vx} ${vy} ${vw} ${Math.round(Math.min(h, H))}`
  }
  const { pasang, bongkar } = ringkasPasang(p)
  const nRow = Math.max(TABEL_BARIS, pasang.length, bongkar.length)
  // posisi vertikal panel kanan (urut dari atas); blok bawah (keterangan, judul, tanda tangan) menempel ke dasar lembar
  const adaUngu = (p.pointsBongkar || []).length > 0 || bongkar.length > 0
  const jalurLeg = adaUngu ? JALUR_LEGEND : JALUR_LEGEND.slice(0, 1)
  const yLeg = 52, nLeg = LEGEND.length + jalurLeg.length
  const yBP = yLeg + 16 + nLeg * LH + 20, yRow = yBP + 28, yBawah = H - 176
  const half = PW / 2
  const first = lembar?.L.nodes?.[0]?.pt || pts[0] || (p.pointsBongkar || [])[0]
  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={vb} {...(untukFile ? { width: W, height: H } : { style: lembar ? { width: '100%', height: '100%', display: 'block' } : { width: '100%', minWidth: 640, display: 'block' } })} fontFamily="Calibri, Arial, sans-serif" onPointerMove={onMove} onPointerUp={onUp}>
              <rect width={W} height={H} fill="#fff" />
              {!fotos && lembar?.peta && <g data-xl="Peta (latar)"><image href={lembar.peta.href} x={lembar.peta.x} y={lembar.peta.y} width={lembar.peta.w} height={lembar.peta.h} preserveAspectRatio="none" /></g>}
              {!fotos && sk.bg && bgUrl && <g data-xl="Peta offline (latar)"><image href={bgUrl} x={sk.bg.x} y={sk.bg.y} width={sk.bg.w} height={sk.bg.h} preserveAspectRatio="none" /><rect x={sk.bg.x} y={sk.bg.y} width={sk.bg.w} height={sk.bg.h} fill="none" stroke="#9AA5B1" strokeWidth="0.8" /></g>}
              <rect x="3" y="3" width={RIGHT + PW - 3} height={H - 6} fill="none" stroke="#222" strokeWidth="1.5" />
              <line x1={RIGHT} y1="3" x2={RIGHT} y2={H - 3} stroke="#222" strokeWidth="1.5" />
              <image href="/kompas.jpg" x={vx + 10} y={vy + 10} width="62" height="64" />
              {fotos && <text x={vx + vw / 2} y={vy + 36} textAnchor="middle" fontSize="19">FOTO LOKASI</text>}
              {!fotos && first && <text x={vx + vw / 2} y={vy + 36} textAnchor="middle" fontSize="19">KOORDINAT {first.lat.toFixed(6)}, {first.lng.toFixed(6)}</text>}

              {!fotos && !lembar && (sk.jalan || sk.lurus) && sk.P.length > 1 && [...jalanPoly(sk.P, sk.lurus ? sk.pts.map((q, i) => ({ awal: !!q.awal || (i > 0 && !!sk.via?.[i - 1]) })) : sk.pts), ...sisi(sk.pts).filter((s) => !s.rantai).flatMap((s) => jalanPoly([sk.P[s.ai], sk.P[s.bi]], [{}, {}]))].map((pts, i) => (
                // jalan di sisi atas/kiri jalur (tiang di tepi depan jalan), ujung rata (persegi panjang), abu agak tua
                <polygon key={i} data-xl="Jalan (latar)" points={pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ')} fill="#A6A6A6" stroke="none" />
              ))}
              {!fotos && !lembar && <SkemaIsi p={p} sk={sk} onDown={onDown} />}
              {!fotos && lembar && <IsiLembar L={lembar.L} ikhtisar={lembar.ikhtisar} latar={!!lembar.peta} onDown={onDown} />}
              {!fotos && lembar && lembar.jumlah > 1 && <text data-xl="Penanda lembar" x={vw - 24} y={36} textAnchor="end" fontSize="22" fontWeight="700">LEMBAR ({lembar.L.id}) · {lembar.indeks + 1} dari {lembar.jumlah}</text>}
              {fotos && <FotoKisi fotos={fotos} H={H} />}

              {/* panel kanan: di luar viewBox layar, hanya ikut saat Unduh PNG / Excel */}
              <g fontSize="11" fill="#111">
                <rect x={RIGHT} y="12" width={PW} height="26" fill="#fff" stroke="#222" />
                <image href="/logo-pln.png" x={RIGHT + 5} y="14" width="18" height="22" />
                <text x={RIGHT + PW / 2 + 8} y="30" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0B6AA6">PT. PLN (PERSERO) {(p.meta?.ulp || 'UP3 KLATEN').toUpperCase()}</text>
                <text x={RIGHT + 4} y={yLeg - 4} fontWeight="700" fontSize="11">Keterangan Gambar :</text>
                <rect x={RIGHT} y={yLeg} width={PW} height="16" fill="#E8F3FA" stroke="#222" />
                {[['No', 14], ['Nama Material', 103], ['Baru', 211], ['Eksisting', 277]].map(([t, x]) => <text key={t} x={RIGHT + x} y={yLeg + 12} textAnchor="middle" fontSize="10.5">{t}</text>)}
                {LEGEND.map(([nama, t], i) => (
                  <g key={t} data-xl={`Legenda ${nama}`} transform={`translate(${RIGHT},${yLeg + 16 + i * LH})`}>
                    <rect width={PW} height={LH} fill="#fff" stroke="#222" strokeWidth="0.7" />
                    <line x1="28" x2="28" y2={LH} stroke="#222" strokeWidth="0.5" /><line x1="178" x2="178" y2={LH} stroke="#222" strokeWidth="0.5" /><line x1="244" x2="244" y2={LH} stroke="#222" strokeWidth="0.5" />
                    <text x="14" y="10" textAnchor="middle" fontSize="10">{i + 1}</text><text x="103" y="10.5" textAnchor="middle" fontSize="10">{nama}</text>
                    <Sym t={t} s="baru" x={211} y={LH / 2} k={0.62} n={`Simbol ${nama} (baru)`} /><Sym t={t} s="eksisting" x={277} y={LH / 2} k={0.62} n={`Simbol ${nama} (eksisting)`} />
                  </g>
                ))}
                {jalurLeg.map(([nama, warna], j) => {
                  const i = LEGEND.length + j
                  return (
                    <g key={nama} data-xl={`Legenda ${nama}`} transform={`translate(${RIGHT},${yLeg + 16 + i * LH})`}>
                      <rect width={PW} height={LH} fill="#fff" stroke="#222" strokeWidth="0.7" />
                      <line x1="28" x2="28" y2={LH} stroke="#222" strokeWidth="0.5" /><line x1="178" x2="178" y2={LH} stroke="#222" strokeWidth="0.5" />
                      <text x="14" y="10" textAnchor="middle" fontSize="10">{i + 1}</text><text x="103" y="10.5" textAnchor="middle" fontSize="10">{nama}</text>
                      <line data-xl={`Garis ${nama}`} x1="190" y1={LH / 2} x2="290" y2={LH / 2} stroke={warna} strokeWidth="2.4" strokeDasharray={dashJaringan(p.jalur)} />
                    </g>
                  )
                })}
                <text x={RIGHT + 4} y={yBP - 4} fontWeight="700" fontSize="11">Bongkar Pasang Konstruksi :</text>
                <rect x={RIGHT} y={yBP} width={PW} height="28" fill="#E8F3FA" stroke="#222" />
                <line x1={RIGHT + half} x2={RIGHT + half} y1={yBP} y2={yBP + 28} stroke="#222" />
                <line x1={RIGHT} x2={RIGHT + PW} y1={yBP + 14} y2={yBP + 14} stroke="#222" strokeWidth="0.6" />
                <text x={RIGHT + half / 2} y={yBP + 11} textAnchor="middle" fontWeight="700" fill={C_BARU}>Pasang</text>
                <text x={RIGHT + half * 1.5} y={yBP + 11} textAnchor="middle" fontWeight="700" fill={C_BONGKAR}>Bongkar</text>
                {[0, half].flatMap((o, k) => [['Kode', o + 5, 'start'], ['Sat', o + 100, 'middle'], ['Vol', o + half - 5, 'end']].map(([t, x, a]) => <text key={k + t} x={RIGHT + x} y={yBP + 25} textAnchor={a} fontSize="9.5" fontWeight="700" fill={k ? C_BONGKAR : C_BARU}>{t}</text>))}
                {Array.from({ length: nRow }).map((_, i) => {
                  const a = fotos ? null : pasang[i], b = fotos ? null : bongkar[i] // lembar foto: tabel pasang/bongkar dikosongkan
                  return (
                    <g key={i} transform={`translate(${RIGHT},${yRow + i * RH})`}>
                      <rect width={PW} height={RH} fill="#fff" stroke="#222" strokeWidth="0.6" />
                      <line x1={half} x2={half} y2={RH} stroke="#222" strokeWidth="0.8" /><line x1="76" x2="76" y2={RH} stroke="#CBD2D9" strokeWidth="0.4" /><line x1="118" x2="118" y2={RH} stroke="#CBD2D9" strokeWidth="0.4" /><line x1={half + 76} x2={half + 76} y2={RH} stroke="#CBD2D9" strokeWidth="0.4" /><line x1={half + 118} x2={half + 118} y2={RH} stroke="#CBD2D9" strokeWidth="0.4" />
                      {a && <><text x="5" y="9.8" fontSize="9.5" fill={C_BARU}>{a.kode}</text><text x="97" y="9.8" fontSize="9.5" fill={C_BARU} textAnchor="middle">{a.sat}</text><text x={half - 5} y="9.8" fontSize="9.5" fill={C_BARU} textAnchor="end">{a.vol}</text></>}
                      {b && <><text x={half + 5} y="9.8" fontSize="9.5" fill={C_BONGKAR}>{b.kode}</text><text x={half + 97} y="9.8" fontSize="9.5" fill={C_BONGKAR} textAnchor="middle">{b.sat}</text><text x={PW - 5} y="9.8" fontSize="9.5" fill={C_BONGKAR} textAnchor="end">{b.vol}</text></>}
                    </g>
                  )
                })}
                <text x={RIGHT + 4} y={yBawah} fontWeight="700" fontSize="11">Keterangan Tambahan:</text>
                <rect x={RIGHT} y={yBawah + 4} width={PW} height="26" fill="#fff" stroke="#222" />
                <text x={RIGHT + 5} y={yBawah + 21} fontSize="10">{potong(p.meta?.keterangan || '', 58)}</text>
                <g transform={`translate(${RIGHT},${yBawah + 34})`}>
                  <rect width={PW} height="16" fill="#fff" stroke="#222" />
                  <line x1={half} x2={half} y2="16" stroke="#222" /><text x="5" y="12" fontSize="10.5" fontWeight="700">No. Gambar</text><text x="64" y="12" fontSize="10.5">{potong(p.meta?.noGambar || '', 14)}</text><text x={half + 5} y="12" fontSize="10.5" fontWeight="700">Skala</text><text x={half + 40} y="12" fontSize="10.5">{p.meta?.skala}</text>
                  <rect y="16" width={PW} height="16" fill="#fff" stroke="#222" /><text x="5" y="28" fontSize="10.5" fontWeight="700">Perihal</text><text x="64" y="28" fontSize="10.5">{potong(p.meta?.perihal || '', 34)}</text>
                  <rect y="32" width={PW} height="30" fill="#fff" stroke="#222" />
                  <text x={half} y="51" textAnchor="middle" fontWeight="700" fontSize="11" fill="#0B6AA6">{potong((p.jenis === 'Tambah Daya' ? 'TD ' : 'PB ') + (p.daya ? Math.round(p.daya / 1000 * 10) / 10 + ' KVA ' : '') + (p.nama || '').toUpperCase(), 50)}</text>
                  {[['Digambar', 'digambar'], ['Diperiksa', 'diperiksa'], ['Diketahui', 'diketahui'], ['Disetujui', 'disetujui']].map(([l, k], i) => (
                    <g key={k} transform={`translate(0,${62 + i * 14})`}>
                      <rect width={PW} height="14" fill="#fff" stroke="#222" strokeWidth="0.6" />
                      <line x1="64" x2="64" y2="14" stroke="#222" strokeWidth="0.6" /><text x="5" y="10.5" fontSize="10">{l}</text><text x="70" y="10.5" fontSize="10">{p.meta?.[k]}</text>
                    </g>
                  ))}
                </g>
              </g>
            </svg>
  )
}
