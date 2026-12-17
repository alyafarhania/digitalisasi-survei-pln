import { useState } from 'react'
import { useApp } from '../store'
import { MASTER, gantiJalur } from '../lib/konstruksi'
import { JARINGAN, KONSTRUKSI, ULP, ULP_AWAL, jaringanOf, konstruksiOf, jalurOf, namaUlp } from '../lib/jaringan'
import { Icon, Button } from '../components/ui'
import { ActionBar } from '../components/Stepper'

// F1 Data pelanggan. Tanpa project aktif (atau lewat "Project baru") = isian project baru; selain itu mengubah project aktif langsung.
export default function Data({ go, opt, onLeave }) {
  const { active, add, addDemo, update } = useApp()
  const baru = opt === 'baru' || !active
  const [f, setF] = useState({ nama: '', jenis: 'Pasang Baru', nomor: '', lokasi: '', tarif: MASTER.tarif[0] || 'R1', daya: '', ulp: ULP_AWAL, dayaLama: '', feeder: '', gi: '', subsistem: '', jalur: jalurOf('JTM 3 Fasa', 'Beton') })
  const p = baru ? null : active
  const val = (k) => (p ? (k in (p.meta || {}) ? p.meta[k] : p[k]) ?? '' : f[k])
  const META = ['ulp', 'dayaLama', 'feeder', 'gi', 'subsistem']
  const set = (k, v) => {
    // Pasang Baru tidak punya daya lama: isian lama ikut dikosongkan
    const kosongkan = k === 'jenis' && v === 'Pasang Baru'
    if (!p) return setF((x) => ({ ...x, [k]: v, ...(kosongkan ? { dayaLama: '' } : {}) }))
    update(p.id, (x) => (META.includes(k) ? { ...x, meta: { ...x.meta, [k]: v } } : { ...x, [k]: k === 'daya' ? Number(v) || 0 : v, ...(kosongkan ? { meta: { ...x.meta, dayaLama: '' } } : {}) }))
  }
  const pasangBaru = val('jenis') === 'Pasang Baru'
  const jalur = val('jalur'), jaringan = jaringanOf(jalur), konstruksi = konstruksiOf(jalur) || 'Beton'
  const pilihJalur = (jar, kons) => (p ? update(p.id, (x) => gantiJalur(x, jalurOf(jar, kons))) : set('jalur', jalurOf(jar, kons)))
  const ulp = namaUlp(val('ulp')) || ULP_AWAL
  const ok = f.nama.trim() && f.lokasi.trim()
  const simpan = () => {
    const { ulp, dayaLama, feeder, gi, subsistem, ...d } = f // d memuat jalur (jaringan + konstruksi)
    const kode = add({ ...d, nomor: d.nomor || undefined, daya: Number(d.daya) || 0,
      meta: { noGambar: '', skala: '1 : 4000', perihal: d.jenis, digambar: '', diperiksa: '', diketahui: '', disetujui: '', ulp, dayaLama, feeder, gi, subsistem } })
    go('peta', null, kode)
  }
  const first = p?.points?.[0]
  const T = (k, label, o = {}) => (
    <div className={`fld ${o.full ? 'full' : ''}`}><label>{label}{o.req && <> <i>*</i></>}</label>
      <input type={o.type || 'text'} className="rin" inputMode={o.num ? 'numeric' : undefined} value={val(k)} readOnly={o.ro} placeholder={o.ph} onChange={(e) => set(k, e.target.value)} />
      {o.hint && <span className="hint">{o.hint}</span>}</div>
  )
  return (
    <>
      <div className="pg-h">
        <h1>{baru ? 'Project Baru' : 'Data Pelanggan'}</h1>
      </div>
      <div className="card">
        <div className="card-h"><h2>Informasi pekerjaan</h2><span className="sub">Kolom bertanda <i style={{ color: '#D32F2F', fontStyle: 'normal' }}>*</i> wajib diisi</span></div>
        <div className="card-b grid g2 g3">
          <div className="fld full"><label>Nama calon pelanggan <i>*</i></label><input type="text" className="rin" value={val('nama')} placeholder="Nama pelanggan" onChange={(e) => set('nama', e.target.value)} /></div>
          <div className="fld full"><label>Jenis pekerjaan <i>*</i></label>
            <div className="seg">{['Pasang Baru', 'Tambah Daya'].map((j) => <button type="button" key={j} className={val('jenis') === j ? 'on' : ''} onClick={() => set('jenis', j)}>{j}</button>)}</div></div>
          {T('nomor', 'Nomor pekerjaan', { req: true, ph: 'Nomor pekerjaan', hint: 'Mengikuti penomoran kantor, diisi manual.' })}
          <div className="fld"><label>Lokasi / ULP <i>*</i></label>
            <select aria-label="Lokasi / ULP" value={ulp} onChange={(e) => set('ulp', e.target.value)}>
              {!ULP.includes(ulp) && <option value={ulp} disabled>{ulp} (tidak tersedia, pilih ulang)</option>}
              {ULP.map((u) => <option key={u}>{u}</option>)}
            </select></div>
          <div className="fld"><label>Koordinat lokasi</label>
            <input type="text" className="rin" readOnly value={first ? `${first.lat.toFixed(6)}, ${first.lng.toFixed(6)}` : ''} placeholder="Belum ada titik" /><span className="hint">Terisi otomatis dari peta.</span></div>
          <div className="fld full"><label>Alamat / lokasi pekerjaan <i>*</i></label><input type="text" className="rin" value={val('lokasi')} placeholder="Alamat lokasi" onChange={(e) => set('lokasi', e.target.value)} /></div>
          <div className="fld"><label>Golongan tarif <i>*</i></label>
            <select value={val('tarif')} onChange={(e) => set('tarif', e.target.value)}>{MASTER.tarif.map((t) => <option key={t}>{t}</option>)}</select></div>
          {T('daya', 'Daya baru (VA)', { req: true, num: true, ph: 'Daya baru' })}
          <div className="fld"><label htmlFor="dayaLama">Daya lama (VA)</label>
            <input id="dayaLama" type="text" className="rin" inputMode="numeric" disabled={pasangBaru} value={pasangBaru ? '' : val('dayaLama')} placeholder={pasangBaru ? 'Tidak diisi' : 'Daya lama'} onChange={(e) => set('dayaLama', e.target.value)} />
            <span className="hint">{pasangBaru ? 'Nonaktif untuk Pasang Baru.' : 'Khusus tambah daya.'}</span></div>
          <div className="sec-t">Jaringan dan konstruksi</div>
          <div className="fld"><label>Jenis jaringan <i>*</i></label>
            <div className="seg" role="group" aria-label="Jenis jaringan">{JARINGAN.map((j) => <button type="button" key={j} aria-pressed={jaringan === j} className={jaringan === j ? 'on' : ''} onClick={() => pilihJalur(j, konstruksi)}>{j}</button>)}</div>
            <span className="hint">Garis jalur: {jaringan === 'JTM 1 Fasa' ? 'putus-putus' : 'utuh'}.</span></div>
          <div className="fld"><label>Jenis konstruksi <i>*</i></label>
            <div className="seg" role="group" aria-label="Jenis konstruksi">{KONSTRUKSI.map((k) => <button type="button" key={k} aria-pressed={konstruksi === k} className={konstruksi === k ? 'on' : ''} onClick={() => pilihJalur(jaringan, k)}>Tiang {k}</button>)}</div>
            <span className="hint">Simbol titik: {konstruksi === 'Besi' ? 'lingkaran penuh' : 'lingkaran silang'}. Berlaku otomatis untuk tagging, gambar, dan RAB.</span></div>
          <div className="sec-t">Penyulang jaringan</div>
          {T('feeder', 'Feeder', { ph: 'Feeder' })}
          {T('gi', 'Gardu Induk', { ph: 'Gardu induk' })}
          {T('subsistem', 'Sub sistem', { ph: 'Sub sistem' })}
        </div>
      </div>
      {baru && (
        <ActionBar
          left={<Button variant="secondary" onClick={() => (onLeave ? onLeave() : go('project'))}>Batal</Button>}
          msg={!ok ? `Isi ${[!f.nama.trim() && 'nama pelanggan', !f.lokasi.trim() && 'alamat'].filter(Boolean).join(' dan ')} dulu` : ''}
          right={<Button disabled={!ok} iconRight="chevR" onClick={simpan}><span className="hide-sm">Simpan &amp; Lanjut ke Peta</span><span className="show-sm">Simpan &amp; Lanjut</span></Button>} />
      )}
    </>
  )
}