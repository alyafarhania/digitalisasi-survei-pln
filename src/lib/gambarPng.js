import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GambarSvg, W } from './gambarSvg'
import { buatSkemaLurus } from './skema'
import { buatLembar } from './lembar'
import { petaLembar, blobKeDataUrl } from './petaLembar'
import { fotoGet } from './fotoStore'
import { MOCK } from './api'

const keData = async (u) => { const r = await fetch(u); const b = await r.blob(); return new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b) }) }

const isiAset = async (s) => { for (const u of ['/logo-pln.png', '/kompas.jpg']) s = s.split(u).join(await keData(u)); return s }

// Semua lembar gambar skematik (A, B, C…) sebagai markup SVG lembar penuh (area gambar + panel keterangan) dengan peta latar,
// logo, dan kompas tertanam sebagai data URL — peta online maupun offline ikut tercetak/terekspor. Tinggi semua lembar sama.
export async function lembarUntukFile(p) {
  const hasil = buatLembar(p), jumlah = hasil.lembar.length, markups = []
  for (const [indeks, L] of hasil.lembar.entries()) {
    const h = await petaLembar(p, L.jendela).catch(() => null), href = h ? await blobKeDataUrl(h.blob) : null
    const peta = href ? { href, x: L.area.x0, y: L.area.y0, w: L.area.x1 - L.area.x0, h: L.area.y1 - L.area.y0 } : null
    markups.push(await isiAset(renderToStaticMarkup(createElement(GambarSvg, { p, untukFile: true, lembar: { L, ikhtisar: hasil.ikhtisar, jumlah, indeks, H: hasil.H, peta } }))))
  }
  return { markups, H: hasil.H, jumlah }
}

// Markup SVG gambar untuk file. Bawaan: semua lembar mengikuti tagging di peta. opsi.lurus = tata letak rapi lama (jalur lurus, tanpa peta) satu lembar.
export async function svgUntukFile(p0, opsi = {}) {
  if (!opsi.lurus) { const r = await lembarUntukFile(p0); return { ...r, markup: r.markups[0], sk: { H: r.H } } }
  const sk = buatSkemaLurus(p0)
  const markup = await isiAset(renderToStaticMarkup(createElement(GambarSvg, { p: p0, sk, untukFile: true })))
  return { markups: [markup], markup, sk, H: sk.H, jumlah: 1 }
}

// Gambar skematik sebagai daftar PNG data-URL, satu per lembar. Dibuat dari data project, jadi tidak perlu halaman Gambar sedang dibuka.
export async function gambarPngSemua(p, skala = 2) {
  const { markups, H } = await svgUntukFile(p), hasil = []
  for (const s of markups) {
    const img = new Image()
    await new Promise((ok, gagal) => { img.onload = ok; img.onerror = () => gagal(new Error('Gagal membuat gambar')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) })
    const c = document.createElement('canvas'); c.width = W * skala; c.height = H * skala
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
    hasil.push(c.toDataURL('image/png'))
  }
  return hasil
}
export const gambarPng = async (p, skala = 2) => (await gambarPngSemua(p, skala))[0]

// Cetak semua lembar: setiap lembar satu halaman A4 landscape. Dibuka di jendela baru supaya hanya gambar yang tercetak.
export async function cetakGambar(p) {
  const w = window.open('', '_blank'); if (!w) throw new Error('Jendela cetak diblokir browser')
  w.document.write('<!doctype html><title>Mencetak…</title><p style="font:14px sans-serif">Menyiapkan gambar…</p>')
  try {
    const { markups } = await svgUntukFile(p)
    const css = '@page{size:A4 landscape;margin:6mm}html,body{margin:0;background:#fff}.h{page-break-after:always;break-after:page;height:198mm;display:flex;align-items:center;justify-content:center}.h:last-child{page-break-after:auto;break-after:auto}.h svg{width:100%;height:100%}'
    w.document.open(); w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Gambar ${p.nomor || ''}</title><style>${css}</style></head><body>${markups.map((m) => `<div class="h">${m.replace(/ width="[\d.]+" height="[\d.]+"/, '')}</div>`).join('')}</body></html>`); w.document.close()
    w.focus(); setTimeout(() => w.print(), 400)
  } catch (e) { w.close(); throw e }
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
