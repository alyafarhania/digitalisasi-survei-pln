// Gambar peta latar untuk tiap lembar gambar skematik (A, B, C…). Satu gambar per lembar, tepat menutupi area gambar lembar itu
// dengan skala yang sama dengan garis dan simbol, sehingga tidak perlu dipotong lagi saat ditampilkan, dicetak, atau diekspor.
//  - peta offline unggahan: dipotong dari gambar unggahan sesuai jendela lembar
//  - peta online: dirakit dari tile peta jalan (tile yang sudah tersimpan di perangkat dipakai ulang, jadi jalan juga saat offline)
import { useEffect, useState } from 'react'
import { petaAktif, petaGet } from './petaOffline'
import { rakitGambar, rencanaJendela } from './petaOtomatis'

const M_LAT = 110574, M_LNG = 111320, MAKS_PX = 1500
const ingat = new Map() // kunci -> Promise<{ blob, w, h } | null>

async function potongOffline(po, j) {
  const src = await petaGet(po.id); if (!src) return null
  const bmp = await createImageBitmap(src)
  const hm = j.widthM / j.aspek, dLat = hm / 2 / M_LAT, dLng = j.widthM / 2 / (M_LNG * Math.cos((j.center.lat * Math.PI) / 180))
  const pdLat = ((po.widthM * po.h) / po.w) / 2 / M_LAT, pdLng = po.widthM / 2 / (M_LNG * Math.cos((po.center.lat * Math.PI) / 180))
  // pecahan posisi (0..1) sudut jendela pada gambar sumber
  const fx0 = (j.center.lng - dLng - (po.center.lng - pdLng)) / (2 * pdLng), fx1 = (j.center.lng + dLng - (po.center.lng - pdLng)) / (2 * pdLng)
  const fy0 = (po.center.lat + pdLat - (j.center.lat + dLat)) / (2 * pdLat), fy1 = (po.center.lat + pdLat - (j.center.lat - dLat)) / (2 * pdLat)
  const W = MAKS_PX, H = Math.round(MAKS_PX / j.aspek)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d'); g.fillStyle = '#F3F3F1'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'
  // bagian jendela yang berada di dalam gambar sumber
  const a0 = Math.max(0, fx0), a1 = Math.min(1, fx1), b0 = Math.max(0, fy0), b1 = Math.min(1, fy1)
  if (a1 > a0 && b1 > b0) g.drawImage(bmp, a0 * bmp.width, b0 * bmp.height, (a1 - a0) * bmp.width, (b1 - b0) * bmp.height, ((a0 - fx0) / (fx1 - fx0)) * W, ((b0 - fy0) / (fy1 - fy0)) * H, ((a1 - a0) / (fx1 - fx0)) * W, ((b1 - b0) / (fy1 - fy0)) * H)
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))
  return blob ? { blob, w: W, h: H } : null
}

// Gambar latar satu lembar: { blob, w, h } atau null (tidak ada peta offline dan tile peta online tidak tersedia).
export function petaLembar(p, j) {
  const po = petaAktif(p), r = (v, n) => Math.round(v / n) * n
  const kunci = [po ? po.id + ':' + po.widthM + ':' + po.center.lat + ':' + po.center.lng : 'online', r(j.center.lat, 1e-6), r(j.center.lng, 1e-6), Math.round(j.widthM), j.aspek.toFixed(3)].join('|')
  if (!ingat.has(kunci)) {
    const kerja = po ? potongOffline(po, j) : rakitGambar(rencanaJendela(j))
    ingat.set(kunci, kerja.catch(() => null).then((h) => { if (!h) ingat.delete(kunci); return h }))
  }
  return ingat.get(kunci)
}

export const blobKeDataUrl = (b) => new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => res(null); f.readAsDataURL(b) })

// Hook halaman Gambar: alamat gambar latar tiap lembar (null selama belum siap / tidak ada)
export function useLatarLembar(p, lembar) {
  const [urls, setUrls] = useState([])
  const sig = lembar.map((l) => `${l.jendela.center.lat.toFixed(5)},${l.jendela.center.lng.toFixed(5)},${Math.round(l.jendela.widthM)}`).join(';') + '|' + (p.petaOffline?.aktif ? p.petaOffline.id + p.petaOffline.widthM : 'online')
  useEffect(() => {
    let hidup = true; const dibuat = []
    setUrls([])
    lembar.forEach((l, i) => petaLembar(p, l.jendela).then((h) => {
      if (!hidup || !h) return
      const u = URL.createObjectURL(h.blob); dibuat.push(u)
      setUrls((x) => { const y = [...x]; y[i] = u; return y })
    }))
    return () => { hidup = false; dibuat.forEach((u) => URL.revokeObjectURL(u)) }
  }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps
  return urls
}
