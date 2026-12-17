import { useState } from 'react'
import { Combo, Icon } from './ui'
import { MASTER, kodeList, grupJtr, grupList, grupLabel, kodeOptions } from '../lib/konstruksi'
import { sudutDalam, isTajamPoint, BATAS_SUDUT_DALAM } from '../lib/tajam'
import { sisi, sisiMasuk, sisiTitik, ubahSisi, hubungkan, putuskan } from '../lib/shared/topologi'
import { JENIS_RUAS, JENIS_JTR, jaringanRuas, jaringanKons } from '../lib/ruas'
import { jaringanOf } from '../lib/jaringan'
import { tiangSesuai, konstruksiOf } from '../lib/jaringan'

const KONDISI = ['Baru', 'Eksisting', 'Bongkar']
const F = ({ label, hint, full, children }) => <div className={`fld ${full ? 'full' : ''}`}><label>{label}</label>{children}{hint && <span className="hint">{hint}</span>}</div>


// Satu titik boleh punya beberapa konstruksi baru. Konstruksi yang ditambahkan di sini MASUK ke kategori Konstruksi Baru
// dan tidak menimpa konstruksi utama, konstruksi lama, maupun konstruksi bongkar yang sudah ada di titik itu.
function KonsBaruEditor({ p, onChange }) {
  const daftar = p.konsBaru || []
  const [buka, setBuka] = useState(false), [grup, setGrup] = useState(grupJtr(p.jenisTiang)), [kode, setKode] = useState('')
  const [fasa, setFasa] = useState('JTR 1 Fasa'), jtr = /\bJTR\b/.test(grup)
  const eks = p.kondisi === 'Eksisting'
  const tambah = () => {
    if (!kode) return
    onChange(p.id, { konsBaru: [...daftar, { id: crypto.randomUUID(), grup, kode, ...(jtr ? { jaringan: fasa } : {}) }] })
    setKode(''); setBuka(false)
  }
  const hapus = (id) => onChange(p.id, { konsBaru: daftar.filter((x) => x.id !== id) })
  const mulai = (g) => { setGrup(g); setKode(''); setBuka(true) }
  return (
    <div className="fld full kb">
      <label>Konstruksi baru tambahan <span className="kb-n">{daftar.length ? `${daftar.length} ditambahkan` : ''}</span></label>
      {daftar.length > 0 && (
        <ul className="kb-list">
          {daftar.map((x) => (
            <li key={x.id}><b>{x.kode}</b><span>{/\bJTR\b/.test(x.grup) ? `${jaringanKons(x)} · ` : ''}{grupLabel(x.grup)}</span>
              <button type="button" className="kb-x" aria-label={`Hapus konstruksi ${x.kode}`} title="Hapus" onClick={() => hapus(x.id)}><Icon n="x" size={13} /></button></li>
          ))}
        </ul>
      )}
      {!buka ? (
        <div className="kb-actions">
          <button type="button" className="btn sm" onClick={() => mulai(grupJtr(p.jenisTiang))}><Icon n="plus" size={14} /> Tambah konstruksi JTR</button>
          <button type="button" className="btn sm ghost" onClick={() => mulai(grup)}>Konstruksi lain…</button>
        </div>
      ) : (
        <div className="kb-form">
          <select className="rin" aria-label="Kelompok konstruksi" value={grup} onChange={(e) => { setGrup(e.target.value); setKode('') }}>
            {grupList().map((g) => <option key={g} value={g}>{grupLabel(g)}</option>)}
          </select>
          {jtr && <select className="rin" aria-label="Jaringan JTR" value={fasa} onChange={(e) => setFasa(e.target.value)}>{JENIS_JTR.map((j) => <option key={j}>{j}</option>)}</select>}
          <Combo value={kode} onChange={setKode} options={kodeOptions(grup)} placeholder="Pilih kode konstruksi" />
          <div className="kb-actions"><button type="button" className="btn sm" disabled={!kode} onClick={tambah}>Tambahkan</button><button type="button" className="btn sm ghost" onClick={() => setBuka(false)}>Batal</button></div>
        </div>
      )}
      <span className="hint">{eks ? 'Tiang eksisting: konstruksi lama tetap, yang ditambahkan di sini masuk Konstruksi Baru (merah). ' : ''}Satu titik dapat menyimpan banyak konstruksi sekaligus.</span>
    </div>
  )
}

// penghantar pengganti saat jenis jaringan diubah: JTR memakai kabel udara pilin (NFA2X-T) bila ada di data master
const penghantarBawaan = (kel, fasa) => {
  const c = MASTER.konduktor.filter((x) => x.kelompok_garis === kel && (kel === 'JTM' || x.fasa === fasa))
  return c.find((x) => /^NFA2X-T.*70/.test(x.nama)) || c[0]
}

// {konduktor} baru bila penghantar sekarang tidak cocok dengan jenis jaringan
const gantiPenghantar = (nama, v) => {
  const kel = /JTR/.test(v) ? 'JTR' : 'JTM', fasa = / 1 /.test(v) ? 1 : 3, k = MASTER.konduktor.find((x) => x.nama === nama)
  const baru = k && (k.kelompok_garis !== kel || (kel === 'JTR' && k.fasa !== fasa)) && penghantarBawaan(kel, fasa)
  return baru ? { konduktor: baru.nama } : {}
}

// Sambungan titik: ruas yang terhubung ke titik ini, tambah/putus cabang. Satu titik boleh punya banyak cabang.
function Sambungan({ points, p, ruas, jalur, onPoints, onCabangBaru }) {
  const nama = (x) => x.nomor || `T${points.indexOf(x) + 1}`
  const terhubung = sisiTitik(ruas, p.id), ids = new Set(terhubung.map((s) => (s.a.id === p.id ? s.b.id : s.a.id)))
  const lain = points.filter((x) => x.id !== p.id && !ids.has(x.id))
  return (
    <div className="fld full kb">
      <label>Sambungan titik (cabang) <span className="kb-n">{terhubung.length ? `${terhubung.length} jalur` : ''}</span></label>
      {terhubung.length > 0 && (
        <ul className="sb-list">
          {terhubung.map((s) => {
            const x = s.a.id === p.id ? s.b : s.a
            return (
              <li key={s.a.id + s.b.id}>
                <b>{nama(x)}</b>
                <input className="rin" inputMode="numeric" aria-label={`Panjang ke ${nama(x)} (m)`} title="Panjang konduktor (m)" value={s.manual ?? ''} placeholder={String(s.auto)} onChange={(e) => onPoints((pts) => ubahSisi(pts, s, { panjang: e.target.value }))} />
                <select className="rin" aria-label={`Jaringan ke ${nama(x)}`} value={jaringanRuas(s, jalur)} onChange={(e) => onPoints((pts) => ubahSisi(pts, s, { jaringan: e.target.value, ...gantiPenghantar(s.konduktor, e.target.value) }))}>{JENIS_RUAS.map((j) => <option key={j}>{j}</option>)}</select>
                <button type="button" className="kb-x" aria-label={`Putuskan sambungan ke ${nama(x)}`} title="Putuskan" onClick={() => onPoints((pts) => putuskan(pts, s))}><Icon n="x" size={13} /></button>
              </li>
            )
          })}
        </ul>
      )}
      <select className="rin" aria-label="Hubungkan ke titik lain" value="" disabled={!lain.length} onChange={(e) => onPoints((pts) => hubungkan(pts, p.id, e.target.value))}>
        <option value="">Hubungkan ke titik lain…</option>
        {lain.map((x) => <option key={x.id} value={x.id}>{nama(x)}</option>)}
      </select>
      <div className="kb-actions"><button type="button" className="btn sm ghost" onClick={() => onCabangBaru(p.id)}><Icon n="plus" size={14} /> Tandai cabang baru dari titik ini</button></div>
    </div>
  )
}

// F3 Atribut per titik: tab titik di atas, isian dua kolom (mengikuti referensi)
// bongkar = titik pada jalur pembongkaran (ungu): hanya data tiang/penghantar dan konstruksi yang dibongkar
// Titik pertama/terakhir tidak punya belokan (hanya satu segmen), sehingga sudutnya 0°.
const sudutText = (p, arr, i) => (arr.length < 3 || i === 0 || i === arr.length - 1 ? '0° (ujung jalur)' : `${Math.round(p.sudut || 0)}°`)
export default function AtributPanel({ project, index, onIndex, onChange, onDelete, onSaved, bongkar, onPoints, onCabangBaru }) {
  const p = project.points[index]
  const head = (
    <div className="card-h"><h2>{bongkar ? 'Atribut titik bongkar' : 'Atribut titik'}</h2><span className="sub">{p ? p.nomor : ''}</span></div>
  )
  if (!p) return <div className="card">{head}<div className="card-b"><p className="muted" style={{ margin: 0 }}>Belum ada titik. Tekan <b>Mulai</b>, lalu ketuk peta untuk menandai tiang.</p></div></div>
  const set = (k) => (v) => onChange(p.id, { [k]: v })
  const ruas = sisi(project.points), masuk = sisiMasuk(ruas, p.id) // ruas yang menuju titik ini
  const autoLen = masuk ? masuk.auto : 0, manual = masuk ? masuk.manual : p.panjang
  const setPanjang = (v) => (masuk && !bongkar ? onPoints((pts) => ubahSisi(pts, masuk, { panjang: v })) : onChange(p.id, { panjang: v }))
  const jar = masuk ? jaringanRuas(masuk, project.jalur) : jaringanRuas(p, project.jalur)
  // ganti jenis jaringan: penghantar disesuaikan bila beda kelompok, kode manual di luar kelompok baru kembali otomatis
  const setJaringan = (v) => {
    const ganti = gantiPenghantar(masuk ? masuk.konduktor : p.konduktor, v)
    onPoints((pts) => {
      const n = masuk ? ubahSisi(pts, masuk, { jaringan: v, ...ganti }) : pts.map((x) => (x.id === p.id ? { ...x, jaringan: v || undefined, ...ganti } : x))
      return n.map((x) => (x.id === p.id ? { ...x, kodeManual: undefined } : x))
    })
  }
  const kons = kodeList(p.grup || project.jalur)
  const semuaKode = kodeList(project.jalur)
  const kode = p.kodeManual || p.kode
  const tajam = isTajamPoint(project, p)
  return (
    <div className="card">
      {head}
      <div className="card-b">
        <div className="pt-list">
          {project.points.map((x, i) => <button key={x.id} className={i === index ? 'on' : ''} onClick={() => onIndex(i)}>{bongkar ? 'Bongkar' : 'Titik'} {i + 1}</button>)}
        </div>
        <div className="grid g2">
          <F label="Nomor tiang" hint="Diketik surveyor"><input className="rin" value={p.nomor || ''} onChange={(e) => set('nomor')(e.target.value)} /></F>
          <F label="Jenis tiang" hint={konstruksiOf(project.jalur) ? `Konstruksi ${konstruksiOf(project.jalur)} (dari Data Pelanggan)` : undefined}><Combo value={p.jenisTiang} onChange={set('jenisTiang')} options={[...new Set(MASTER.tiang.map((t) => tiangSesuai(t.nama, project.jalur)))]} /></F>
          <F label="Jenis peralatan"><Combo value={p.peralatan} onChange={set('peralatan')} options={MASTER.peralatan.map((t) => t.nama)} placeholder="Ketik untuk mencari…" /></F>
          <F label="Jenis konduktor"><Combo value={p.konduktor} onChange={set('konduktor')} options={MASTER.konduktor.map((t) => ({ v: t.nama, l: `${t.nama} · ${t.kelompok_garis} ${t.fasa} fasa` }))} /></F>
          <F label="Sudut belokan (°)" hint={`Otomatis dari titik sebelum & sesudah · sudut dalam ${sudutDalam(p)}°${tajam ? ' (terlalu tajam)' : ''}`}><input className="rin auto" readOnly value={sudutText(p, project.points, index)} aria-label="Sudut belokan otomatis" /></F>
          <F label="Panjang konduktor (m)" hint={manual !== undefined && manual !== '' ? `Diedit manual. Hitungan otomatis ${autoLen} m.` : 'Dihitung dari jarak dua titik, bisa diedit.'}>
            <input className="rin" inputMode="numeric" value={manual ?? ''} onChange={(e) => setPanjang(e.target.value)} placeholder={String(autoLen)} />
            {manual !== undefined && manual !== '' && <button type="button" className="btn sm ghost" onClick={() => setPanjang(undefined)}>Pakai hitungan otomatis</button>}
          </F>
          {!bongkar && (<F label="Jenis jaringan jalur ke titik ini" hint={`Bawaan dari Data Pelanggan: ${jaringanOf(project.jalur)}`} full><select className="rin" value={jar} onChange={(e) => setJaringan(e.target.value)}>{JENIS_RUAS.map((j) => <option key={j}>{j}</option>)}</select></F>)}
          {!bongkar && (<Sambungan points={project.points} p={p} ruas={ruas} jalur={project.jalur} onPoints={onPoints} onCabangBaru={onCabangBaru} />)}
          {!bongkar && (<F label="Konstruksi baru (utama)" hint={tajam ? `Sudut dalam ${sudutDalam(p)}° (< ${BATAS_SUDUT_DALAM}°): terlalu tajam` : p.kodeManual ? 'Diubah manual' : `Otomatis dari belokan ${p.sudut ?? 0}°`}><Combo value={kode} onChange={(v) => onChange(p.id, { kodeManual: v || undefined })} options={kons} placeholder="Pilih kode" /></F>)}
          {!bongkar && (<KonsBaruEditor key={p.id} p={p} onChange={onChange} />)}
          {!bongkar && (<F label="Konstruksi lama" hint="Tidak ada biaya"><Combo value={p.konsLama} onChange={set('konsLama')} options={semuaKode} placeholder="Ketik untuk mencari…" /></F>)}
          <F label="Konstruksi bongkar" hint={bongkar ? "Konstruksi lama yang dibongkar di titik ini (upah bongkar)" : "Biaya hanya upah bongkar"}><Combo value={p.konsBongkar} onChange={set('konsBongkar')} options={semuaKode} placeholder="Ketik untuk mencari…" /></F>
          {!bongkar && (<F label="Status tiang" full><div className="seg">{KONDISI.map((k) => <button key={k} className={p.kondisi === k ? 'on' : ''} onClick={() => set('kondisi')(k)}>{k}</button>)}</div></F>)}
        </div>
        <div className="atr-actions">
          <button className="btn" onClick={onSaved}>Simpan titik</button>
          <button className="btn danger" onClick={() => onDelete(p.id)}>Hapus</button>
        </div>
      </div>
    </div>
  )
}
