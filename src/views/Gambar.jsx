import { useEffect, useRef } from 'react'
import { useApp, isTajam } from '../store'
import { Icon } from '../components/ui'
import Empty from './Empty'
import { Sym, LEGEND, C_BARU, C_BONGKAR } from '../lib/symbols'
import { JALUR_LEGEND } from '../lib/gambarSvg'
import { RIGHT, TABEL_BARIS, buatSkema, ringkasPasang } from '../lib/skema'
import { skemaArah } from '../lib/skemaArah'
import { GambarSvg } from '../lib/gambarSvg'
import { gambarPng } from '../lib/gambarPng'
import { exportExcel } from '../lib/exportExcel'
import { petaLatar, useGambarPeta } from '../lib/petaOffline'
import { pastikanPetaOtomatis, rencanaPeta } from '../lib/petaOtomatis'

// F4 + F5 — gambar skematik mengikuti sheet GAMBAR di Excel (merah = baru, ungu tua = eksisting)
function Inner({ go }) {
  const { active: p, update, markGuide } = useApp()
  const pts = p.points
  const pakaiPeta = !!p.petaOffline?.aktif // peta offline unggahan: tetap dipakai sebagai latar; selain itu gambar jalan lurus berarah
  const sk = pakaiPeta ? buatSkema(p) : skemaArah(p), { url: bgUrl } = useGambarPeta(pakaiPeta ? petaLatar(p) : null)
  // tanpa peta offline unggahan: latar dibuat otomatis dari peta online (tampilan Peta, bukan satelit) sesuai sebaran titik
  const sigPeta = p.petaOffline?.aktif ? 'offline' : rencanaPeta(p)?.sig || '-'
  useEffect(() => {
    let hidup = true
    if (!pakaiPeta) return undefined
    pastikanPetaOtomatis(p).then(({ project, berubah }) => { if (hidup && berubah) update(p.id, (x) => ({ ...x, petaOtomatis: project.petaOtomatis })) }).catch(() => {})
    return () => { hidup = false }
  }, [p.id, sigPeta]) // eslint-disable-line react-hooks/exhaustive-deps
  const VW = RIGHT - 10, dekat = sk.dekat
  const svgRef = useRef(null), drag = useRef(null)

  const onDown = (e, id) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const sc = svgRef.current.getBoundingClientRect().width / VW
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
  const unduhPng = async () => {
    const a = document.createElement('a'); a.download = `Gambar_${p.nomor}.png`; a.href = await gambarPng(p); a.click(); markGuide(p.id, 'gambar:png')
  }
  return (
    <>
      <div className="pg-h">
        <h1>Gambar Skematik</h1>
        <div className="actions">
          <button className="btn ghost" onClick={() => update(p.id, (x) => ({ ...x, labelPos: {} }))}>Atur ulang otomatis</button>
          <button className="btn ghost" onClick={unduhPng}><Icon n="download" size={16} /> Unduh PNG</button>
          <button className="btn ghost" onClick={async () => { try { await exportExcel(p, { rab: false }) } catch { /* gagal: abaikan */ } }} title="Gambar sebagai bentuk Excel yang bisa diedit (garis, titik, simbol, teks, legenda)"><Icon n="download" size={16} /> Unduh Excel</button>
        </div>
      </div>
      {pts.some((x) => isTajam(p, x)) && <div className="warn"><Icon n="x" size={16} /><span>Ada belokan terlalu tajam, sudut dalam &lt; 90° ({pts.filter((x) => isTajam(p, x)).map((x) => x.nomor).join(', ')}). Garis jalur diberi warna oranye; periksa kode konstruksi atau posisi titik.</span></div>}
      {dekat.length > 0 && <div className="warn"><Icon n="x" size={16} /><span>Titik {dekat.join(', ')} sangat berdekatan dengan titik sebelumnya di gambar. Kotak keterangannya bisa digeser manual.</span></div>}
      <div className="gsheet2">
        <div className="gdraw">
          {Math.max(pts.length, (p.pointsBongkar || []).length) < 2 && <p className="empty" style={{ padding: 12 }}>Tandai minimal 2 titik di halaman Peta &amp; Tagging untuk membuat gambar.</p>}
          <div className="scroll-x">
            <GambarSvg p={p} sk={sk} svgRef={svgRef} onDown={onDown} onMove={onMove} onUp={onUp} bgUrl={bgUrl} />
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
                  <td colSpan={2}><svg width="76" height="14" viewBox="0 0 76 14"><line x1="6" y1="7" x2="70" y2="7" stroke={warna} strokeWidth="2.6" /></svg></td></tr>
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