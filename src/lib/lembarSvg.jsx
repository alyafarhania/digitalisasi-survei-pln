// Isi satu lembar gambar (garis, simbol, keterangan, penanda sambungan, peta kunci) dari tata letak buatLembar().
import { Sym, C_BARU, C_BONGKAR, colorOf, statusOf, tiangSym } from './symbols'
import { CrossLurus, WARN } from './skema'

function Ruas({ s }) {
  const c = s.bongkar ? C_BONGKAR : s.warn ? WARN : colorOf(s.r.b.kondisi), ls = s.garis
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l = Math.hypot(dx, dy) || 1
  let tx = -dy / l, ty = dx / l
  if (ty < -0.01 || (Math.abs(ty) <= 0.01 && tx < 0)) { tx = -tx; ty = -ty }
  const tebal = (g) => (g === 'jtr3' ? 3.4 : g === 'jtr1' ? 1.8 : 2.4)
  const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2, sudut = (Math.atan2(dy, dx) * 180) / Math.PI
  return (
    <g data-xl={`Jalur ${s.r.a.nomor || ''} - ${s.r.b.nomor || ''}`}>
      <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={s.warn ? 4 : tebal(ls)} strokeDasharray={ls === 'jtm1' ? '8 5' : ''} />
      {s.ekstra.map((g, k) => { const o = 7 * (k + 1); return <line key={g} x1={s.x1 + tx * o} y1={s.y1 + ty * o} x2={s.x2 + tx * o} y2={s.y2 + ty * o} stroke={c} strokeWidth={tebal(g)} strokeDasharray={g === 'jtm1' ? '8 5' : ''} /> })}
      {/jtr/.test(ls) && l > 40 && <g transform={`translate(${mx},${my}) rotate(${sudut})`}>{[-7, 0, 7].map((o) => <line key={o} x1={o - 3} y1={5} x2={o + 3} y2={-5} stroke={c} strokeWidth="1.5" />)}</g>}
      {s.label && s.label.teks.map((t, k) => <text key={k} x={s.label.x} y={s.label.y + 11 + k * 15} textAnchor="middle" fontSize={k ? 13 : 12} fill={c}>{t}</text>)}
    </g>
  )
}

function Titik({ n, onDown, onSelect }) {
  const bk = n.bongkar, c = bk ? C_BONGKAR : colorOf(n.pt.kondisi), st = bk ? 'bongkar' : statusOf(n.pt.kondisi)
  const nama = n.pt.nomor || `${bk ? 'B' : 'T'}${n.i + 1}`, b = n.box
  return (
    <g data-xl={`Titik ${bk ? 'bongkar ' : ''}${nama}`}>
      {n.penunjuk && <line x1={n.penunjuk[0]} y1={n.penunjuk[1]} x2={n.penunjuk[2]} y2={n.penunjuk[3]} stroke="#6B7785" strokeWidth="0.8" />}
      <Sym t={tiangSym(n.pt)} s={st} x={n.x} y={n.y} k={1.1} n={`Simbol tiang ${bk ? 'bongkar ' : ''}${nama}`} />
      {n.eq && <Sym t={n.eq.sym} s={st} x={n.eq.x} y={n.eq.y} k={1.05} n={`Simbol peralatan ${nama}`} />}
      {n.tambahan.map((t) => <g key={t.l} transform={`translate(${t.x},${t.y}) rotate(${t.sudut})`}><rect x="-20" y="-6" width="40" height="12" rx="2" fill="#fff" /><Sym t={t.l} s="baru" k={0.85} n={`Simbol jaringan tambahan ${nama}`} /></g>)}
      <g data-xl={`Keterangan ${bk ? 'bongkar ' : ''}${nama}`} transform={`translate(${b.x},${b.y}) scale(${b.k})`} className={onDown ? 'drag' : ''} onPointerDown={onDown ? (e) => onDown(e, n.pt.id) : undefined} onClick={onSelect ? () => onSelect(n.pt.id) : undefined}>
        <rect width={b.w / b.k} height={b.h / b.k} fill="#fff" stroke={c} strokeWidth="1.2" />
        <text x={b.w / b.k / 2} y="10.5" textAnchor="middle" fontSize="8" fontWeight="700" fill={c}>{nama}</text>
        <line x1="0" y1="13.5" x2={b.w / b.k} y2="13.5" stroke={c} strokeWidth="0.8" />
        {n.baris.map((r, k) => <text key={k} x={b.w / b.k / 2} y={22.5 + k * 8.8} textAnchor="middle" fontSize="7" fill={r.baru ? C_BARU : c}>{r.t}</text>)}
      </g>
    </g>
  )
}

// Peta kunci: letak lembar ini di antara seluruh lembar
function PetaKunci({ k, ikhtisar, id }) {
  const { titik, ruas, lembar } = ikhtisar
  const x0 = Math.min(...lembar.map((l) => l.x0)) - 40, x1 = Math.max(...lembar.map((l) => l.x1)) + 40
  const y0 = Math.min(...lembar.map((l) => l.y0)) - 40, y1 = Math.max(...lembar.map((l) => l.y1)) + 40
  const sc = Math.min((k.w - 16) / (x1 - x0), (k.h - 44) / (y1 - y0))
  const ox = k.x + (k.w - (x1 - x0) * sc) / 2, oy = k.y + 30 + (k.h - 44 - (y1 - y0) * sc) / 2
  const X = (v) => ox + (v - x0) * sc, Y = (v) => oy + (v - y0) * sc
  return (
    <g data-xl="Susunan lembar">
      <rect x={k.x} y={k.y} width={k.w} height={k.h} fill="#fff" stroke="#222" strokeWidth="1" />
      <text x={k.x + k.w / 2} y={k.y + 14} textAnchor="middle" fontSize="10.5" fontWeight="700">Susunan lembar</text>
      {lembar.map((l) => <rect key={l.id} x={X(l.x0) - 8} y={Y(l.y0) - 8} width={(l.x1 - l.x0) * sc + 16} height={(l.y1 - l.y0) * sc + 16} fill={l.id === id ? '#FFF1B8' : 'none'} stroke="#6B7785" strokeWidth="0.8" />)}
      {ruas.map(([a, b], i) => <line key={i} x1={X(titik[a].x)} y1={Y(titik[a].y)} x2={X(titik[b].x)} y2={Y(titik[b].y)} stroke={titik[a].bongkar ? C_BONGKAR : C_BARU} strokeWidth="1" />)}
      {lembar.map((l) => <text key={l.id} x={(X(l.x0) + X(l.x1)) / 2} y={Y(l.y0) - 11} textAnchor="middle" fontSize="11" fontWeight="700" fill="#111">({l.id})</text>)}
    </g>
  )
}

// latar = true bila gambar peta tersedia (jalan abu-abu buatan tidak digambar)
export function IsiLembar({ L, ikhtisar, latar, onDown, onSelect }) {
  return (
    <>
      {!latar && L.garis.filter((s) => !s.bongkar).map((s, i) => {
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l = Math.hypot(dx, dy) || 1
        let nx = dy / l, ny = -dx / l
        if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) { nx = -nx; ny = -ny }
        return <line key={'j' + i} data-xl="Jalan (latar)" x1={s.x1 + nx * 14} y1={s.y1 + ny * 14} x2={s.x2 + nx * 14} y2={s.y2 + ny * 14} stroke="#C4C4C4" strokeWidth="14" />
      })}
      {L.crosses.map((x) => <CrossLurus key={x.c.id} c={x.c} pos={x.pos} />)}
      {L.garis.map((s, i) => <Ruas key={i} s={s} />)}
      {L.panah.map((a, i) => <polygon key={i} points="12,-5 28,0 12,5" fill={a.bongkar ? C_BONGKAR : colorOf(a.kondisi)} transform={`translate(${a.x},${a.y}) rotate(${a.sudut})`} />)}
      {L.nodes.map((n) => <Titik key={n.pt.id} n={n} onDown={onDown} onSelect={onSelect} />)}
      {L.sambungan.map((q, i) => (
        <g key={i} data-xl={`Sambungan ${q.ke} ${q.titik}`}>
          <circle cx={q.x} cy={q.y} r="4" fill="#111" />
          <rect x={q.bx - q.w / 2} y={q.by - q.h / 2} width={q.w} height={q.h} rx="3" fill="#FFF1B8" stroke="#111" strokeWidth="1" />
          <text x={q.bx} y={q.by + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={q.bongkar ? C_BONGKAR : '#111'}>{q.teks}</text>
        </g>
      ))}
      {L.kunci && <PetaKunci k={L.kunci} ikhtisar={ikhtisar} id={L.id} />}
    </>
  )
}
