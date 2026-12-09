import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GambarSvg, W } from './gambarSvg'
import { buatSkema, buatSkemaLurus } from './skema'
import { pilihSkema } from './skemaArah'
import { petaLatar, petaDataUrl } from './petaOffline'
import { pastikanPetaOtomatis } from './petaOtomatis'
import { fotoGet } from './fotoStore'
import { MOCK } from './api'

const keData = async (u) => { const r = await fetch(u); const b = await r.blob(); return new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b) }) }

// Markup SVG lembar penuh dengan logo, kompas, dan peta offline (latar) sebagai data URL — siap dijadikan PNG atau bentuk Excel.
// opsi.lurus = tata letak rapi (jalur lurus, tanpa peta/garis penghubung) — dipakai export Excel
export async function svgUntukFile(p0, opsi = {}) {
  // latar: peta offline unggahan, atau peta otomatis dari peta online (jalan) sesuai sebaran titik; tanpa keduanya gambar jalan lurus berarah
  const { project: p } = opsi.lurus ? { project: p0 } : await pastikanPetaOtomatis(p0)
  const sk = opsi.lurus ? buatSkemaLurus(p) : pilihSkema(p), po = opsi.lurus ? null : petaLatar(p), bgUrl = po ? await petaDataUrl(po) : null
  let s = renderToStaticMarkup(createElement(GambarSvg, { p, sk, untukFile: true, bgUrl }))
  for (const u of ['/logo-pln.png', '/kompas.jpg']) s = s.split(u).join(await keData(u))
  return { markup: s, sk }
}

// Gambar skematik (lembar penuh) sebagai PNG data-URL. Dibuat dari data project, jadi tidak perlu halaman Gambar sedang dibuka.
export async function gambarPng(p, skala = 2) {
  const { markup: s, sk } = await svgUntukFile(p)
  const img = new Image()
  await new Promise((ok, gagal) => { img.onload = ok; img.onerror = () => gagal(new Error('Gagal membuat gambar')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) })
  const c = document.createElement('canvas'); c.width = W * skala; c.height = sk.H * skala
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}

// Foto lokasi project -> data URL JPEG (maks. 1400 px) beserta ukurannya; foto yang tidak bisa dibaca dilewati.
export async function fotoUntukFile(p) {
  const hasil = []
  for (const [i, f] of (p.foto || []).entries()) {
    try {
      let blob = await fotoGet(f.id)
      if (!blob && !MOCK) blob = await (await fetch(`/api/foto/${f.id}`)).blob()
      if (!blob) continue
      const bmp = await createImageBitmap(blob), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height))
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height)
      hasil.push({ href: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height, n: i + 1 })
    } catch { /* lewati foto yang gagal dibaca */ }
  }
  return hasil
}

// Lembar foto lokasi (template yang sama: panel legenda dan identitas), maks. 4 foto per lembar. Mengembalikan daftar markup SVG.
export async function svgFotoUntukFile(p, sk) {
  const fotos = await fotoUntukFile(p), lembar = []
  for (let i = 0; i < fotos.length; i += 4) {
    let s = renderToStaticMarkup(createElement(GambarSvg, { p, sk, untukFile: true, fotos: fotos.slice(i, i + 4) }))
    for (const u of ['/logo-pln.png', '/kompas.jpg']) s = s.split(u).join(await keData(u))
    lembar.push(s)
  }
  return lembar
}
