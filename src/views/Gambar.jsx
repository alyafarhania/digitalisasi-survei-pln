import { useMemo, useRef, useState } from 'react'
import { useApp, isTajam } from '../store'
import { Icon } from '../components/ui'
import Empty from './Empty'
import { dashJaringan } from '../lib/jaringan'
import { Sym, LEGEND, C_BARU, C_BONGKAR } from '../lib/symbols'
import { JALUR_LEGEND } from '../lib/gambarSvg'
import { RIGHT, TABEL_BARIS, ringkasPasang } from '../lib/skema'
import { GambarSvg } from '../lib/gambarSvg'
import { buatLembar } from '../lib/lembar'
import { useLatarLembar } from '../lib/petaLembar'
import { gambarPngSemua, cetakGambar } from '../lib/gambarPng'
import { exportExcel } from '../lib/exportExcel'

// F4 + F5 — gambar skematik mengikuti sheet GAMBAR di Excel (merah = baru, ungu tua = eksisting).
// Posisi titik mengikuti tagging di peta; bila tidak muat satu lembar, dibagi otomatis menjadi lembar (A), (B), (C)… dengan skala yang sama.
function Inner({ go }) {
  const { active: p, update, markGuide } = useApp()
  const pts = p.points
  const hasil = useMemo(() => buatLembar(p), [p]) // eslint-disable-line react-hooks/exhaustive-deps
  const { lembar: daftar, H } = hasil, jumlah = daftar.length
  const [pilih, setPilih] = useState(0), [sibuk, setSibuk] = useState('')
  const indeks = Math.min(pilih, jumlah - 1), L = daftar[indeks]
  const latar = useLatarLembar(p, daftar) // peta: unggahan (offline) atau dirakit dari peta online, satu gambar per lembar
  const href = latar[indeks]
  const peta = href ? { href, x: L.area.x0, y: L.area.y0, w: L.area.x1 - L.area.x0, h: L.area.y1 - L.area.y0 } : null
  const svgRef = useRef(null), drag = useRef(null)

  const onDown = (e, id) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const sc = svgRef.current.getScreenCTM()?.a || 1
    const cur = p.labelPos[id] || { dx: 0, dy: 0 }
    drag.current = { id, sc, sx: e.clientX, sy: e.clientY, dx: cur.dx, dy: cur.dy }
  }
  const onMove = (e) => {
    const d = drag.current; if (!d) return
    update(p.id, (x) => ({ ...x, labelPos: { ...x.labelPos, [d.id]: { dx: d.dx + (e.clientX - d.sx) / d.sc, dy: d.dy + (e.clientY - d.sy) / d.sc } } }))
  }
  const onUp = () => { drag.current = null }
  const setMeta = (k) => (e) => update(p.id, (x) => ({ ...x, meta: { ...x.meta, [k]: e.target.value } }))

  const { pasang, bongkar } = ringkasPasang(p)
  const kerja = (nama, fn) => async () => { setSibuk(nama); try { await fn() } catch { window.alert('Gagal membuat ' + nama + '. Coba lagi.') } finally { setSibuk('') } }
  const unduhPng = kerja('PNG', async () => {
    const png = await gambarPngSemua(p)
    for (const [i, u] of png.entries()) { const a = document.createElement('a'); a.download = `Gambar_${p.nomor}${png.length > 1 ? '_' + daftar[i].id : ''}.png`; a.href = u; a.click(); if (i < png.length - 1) await new Promise((r) => setTimeout(r, 250)) }
    markGuide(p.id, 'gambar:png')
  })
  const cetak = kerja('cetak', () => cetakGambar(p))
  const tajam = pts.filter((x) => isTajam(p, x))
  return (
    <>
      <div className="pg-h">
        <h1>Gambar Skematik</h1>
        <div className="actions">
          <button className="btn ghost" onClick={() => update(p.id, (x) => ({ ...x, labelPos: {} }))}>Atur ulang otomatis</button>
          <button className="btn ghost" onClick={cetak} disabled={!!sibuk || (pts.length < 2 && !(p.pointsBongkar || []).length)} title="Cetak semua lembar (A4 landscape, satu lembar per halaman)"><Icon n="download" size={16} /> Cetak</button>
          <button className="btn ghost" onClick={unduhPng} disabled={!!sibuk} title={jumlah > 1 ? 'Satu file PNG per lembar' : undefined}><Icon n="download" size={16} /> Unduh PNG</button>
          <button className="btn ghost" disabled={!!sibuk} onClick={async () => { try { await exportExcel(p, { rab: false }) } catch { /* gagal: abaikan */ } }} title="Gambar sebagai bentuk Excel yang bisa diedit (garis, titik, simbol, teks, legenda)"><Icon n="download" size={16} /> Unduh Excel</button>
        </div>
      </div>
      {tajam.length > 0 && <div className="warn"><Icon n="x" size={16} /><span>Ada belokan terlalu tajam, sudut dalam &lt; 90° ({tajam.map((x) => x.nomor).join(', ')}). Garis jalur diberi warna oranye; periksa kode konstruksi atau posisi titik.</span></div>}
      {jumlah > 1 && (
        <div className="gtabs" role="tablist" aria-label="Lembar gambar">
          <span className="gtabs-i">Gambar dibagi {jumlah} lembar (skala sama). Penanda kuning = sambungan ke lembar lain.</span>
          {daftar.map((l, i) => <button key={l.id} role="tab" aria-selected={i === indeks} className={i === indeks ? 'on' : ''} onClick={() => setPilih(i)}>({l.id})</button>)}
        </div>
      )}
      <div className="gsheet2">
        <div className="gdraw">
          {Math.max(pts.length, (p.pointsBongkar || []).length) < 2 && <p className="empty" style={{ padding: 12 }}>Tandai minimal 2 titik di halaman Peta &amp; Tagging untuk membuat gambar.</p>}
          <div className="gsvg" style={{ aspectRatio: `${RIGHT} / ${H}`, '--gh': `${RIGHT / H}` }}>
            <GambarSvg p={p} svgRef={svgRef} onDown={onDown} onMove={onMove} onUp={onUp} lembar={{ L, ikhtisar: hasil.ikhtisar, jumlah, indeks, H, peta }} />
          </div>
        </div>
        <aside className="gpanel">
          <div className="gp-t">PT. PLN ( PERSERO ) {p.meta.ulp ? p.meta.ulp.toUpperCase() : 'UP3 KLATEN'}</div>
          <div className="gp-h">Keterangan Gambar :</div>
          <table className="lg leg"><thead><tr><th style={{ width: 26 }}>No</th><th>Nama Material</th><th style={{ width: 46 }}>Baru</th><th style={{ width: 46 }}>Eksisting</th></tr></thead>
            <tbody>{LEGEND.map(([nama, t], i) => (
              <tr key={t}><td>{i + 1}</td><td>{nama}</td>
                <td><svg width="38" height="14" viewBox="-19 -7 38 14"><Sym t={t} s="baru" x={0} y={0} k={0.62} /></svg></td>
                <td><svg width="38" height="14" viewBox="-19 -7 38 14"><Sym t={t} s="eksisting" x={0} y={0} k={0.62} /></svg></td></tr>
            ))}
              {JALUR_LEGEND.map(([nama, warna], j) => (
                <tr key={nama}><td>{LEGEND.length + j + 1}</td><td>{nama}</td>
                  <td colSpan={2}><svg width="76" height="14" viewBox="0 0 76 14"><line x1="6" y1="7" x2="70" y2="7" stroke={warna} strokeWidth="2.6" strokeDasharray={dashJaringan(p.jalur)} /></svg></td></tr>
              ))}</tbody></table>
          <div className="gp-h">Bongkar Pasang Konstruksi :</div>
          <table className="lg bp"><thead><tr><th colSpan={3} style={{ color: C_BARU }}>Pasang</th><th colSpan={3} style={{ color: C_BONGKAR }}>Bongkar</th></tr></thead>
            <tbody>{Array.from({ length: Math.max(TABEL_BARIS, pasang.length, bongkar.length) }).map((_, i) => {
              const a = pasang[i], b = bongkar[i]
              return <tr key={i}><td style={{ color: C_BARU }}>{a?.kode}</td><td style={{ color: C_BARU }}>{a?.sat}</td><td style={{ color: C_BARU }}>{a?.vol}</td><td style={{ color: C_BONGKAR }}>{b?.kode}</td><td style={{ color: C_BONGKAR }}>{b?.sat}</td><td style={{ color: C_BONGKAR }}>{b?.vol}</td></tr>
            })}</tbody></table>
          <p className="req-note"><i className="star">*</i> wajib diisi sebelum langkah ini lengkap</p>
          <div className="gp-h">Keterangan Tambahan:</div>
          <textarea id="gKet" rows={3} value={p.meta.keterangan || ''} onChange={setMeta('keterangan')} />
          <div className="gtb">
            <div className={!p.meta.noGambar?.trim() ? 'req' : ''}><small>No. Gambar <i className="star">*</i></small><input type="text" value={p.meta.noGambar} placeholder="Wajib diisi" onChange={setMeta('noGambar')} /></div>
            <div><small>Skala</small><input type="text" value={p.meta.skala} onChange={setMeta('skala')} /></div>
            <div className="w"><small>Perihal</small><input type="text" value={p.meta.perihal} onChange={setMeta('perihal')} /></div>
            {[['Digambar', 'digambar', true], ['Diperiksa', 'diperiksa'], ['Diketahui', 'diketahui'], ['Disetujui', 'disetujui']].map(([l, k, wajib]) => (
              <div key={k} className={wajib && !p.meta[k]?.trim() ? 'req' : ''}><small>{l}{wajib && <i className="star"> *</i>}</small><input type="text" value={p.meta[k]} placeholder={wajib ? 'Nama (wajib diisi)' : 'Nama (opsional)'} onChange={setMeta(k)} /></div>
            ))}
          </div>
        </aside>
      </div>
    </>
  )
}

export default function Gambar({ go }) {
  const { active } = useApp()
  return active ? <Inner go={go} /> : <Empty go={go} judul="Gambar Skematik" />
}