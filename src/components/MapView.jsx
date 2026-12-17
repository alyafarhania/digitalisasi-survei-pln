import { useEffect, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MapContainer, Marker, Polyline, Pane, ImageOverlay, useMap, useMapEvents, CircleMarker, Circle } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Icon } from './ui'
import { isTajam } from '../store'
import { sisi } from '../lib/shared/topologi'
import { garisJaringan, jaringanRuas, tambahanRuas, simbolTitik, letakSimbol } from '../lib/ruas'
import { Sym, colorOf, symOfPoint, statusOf, lineSymOf, C_BONGKAR } from '../lib/symbols'
import { getTile, LAYERS, MAX_ZOOM, getLayerPref, setLayerPref } from '../lib/offlineTiles'

const WARN = '#FF8A00'

// Ukuran marker mengikuti zoom: penuh (seperti semula) pada zoom 17 ke atas, makin kecil saat zoom out
// (faktor 2^(0,45 per tingkat)) supaya titik tidak memenuhi peta. Batas bawah 0,28 agar tetap terlihat.
export const ZOOM_PENUH = 17
export const skalaMarker = (z) => Math.max(0.28, Math.min(1, 2 ** ((z - ZOOM_PENUH) * 0.45)))
// Jalur pembongkaran (ungu) digambar sejajar dan sedikit di atas (utara) jalur pemasangan (merah): selisih tetap dalam piksel layar,
// ikut mengecil bersama marker saat zoom out. Koordinat titik aslinya tidak berubah.
export const GESER_BONGKAR_PX = 16
export const geserBongkarLat = (z, lat) => (GESER_BONGKAR_PX * skalaMarker(z) * (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z) / 110574

// Lapisan tile: cek penyimpanan offline dulu, baru jaringan. Tidak dipasang saat peta offline unggahan dipakai.
// Sumber tile tidak butuh API key. Bila sumber utama menolak (mis. 401/403 "API key" atau diblokir), setelah beberapa tile
// berturut-turut gagal otomatis pindah ke sumber cadangan; bila semuanya gagal, onStatus('gagal') menampilkan pesan di peta.
function OfflineTiles({ layerKey, onStatus, coba }) {
  const map = useMap()
  const [si, setSi] = useState(0)
  useEffect(() => { setSi(0) }, [layerKey, coba])
  useEffect(() => {
    const def = LAYERS[layerKey], sumber = [def.url, ...(def.alt || [])], idx = Math.min(si, sumber.length - 1)
    let ok = 0, gagal = 0, pindah = false
    const Layer = L.TileLayer.extend({
      createTile(coords, done) {
        const img = document.createElement('img')
        img.alt = ''; img.setAttribute('role', 'presentation')
        const url = this.getTileUrl(coords)
        getTile(url).then((blob) => {
          if (blob) {
            const o = URL.createObjectURL(blob)
            img.onload = () => { URL.revokeObjectURL(o); done(null, img) }
            img.onerror = () => done(null, img)
            img.src = o
          } else {
            img.onload = () => { ok++; gagal = 0; onStatus?.('ok'); done(null, img) }
            img.onerror = () => {
              img.removeAttribute('src'); img.style.opacity = 0; done(null, img)
              if (ok === 0 && ++gagal >= 6 && !pindah) { pindah = true; idx < sumber.length - 1 ? setSi(idx + 1) : onStatus?.('gagal') }
            }
            img.src = url
          }
        })
        return img
      },
    })
    const layer = new Layer(sumber[idx]('{z}', '{x}', '{y}'), { maxZoom: MAX_ZOOM, maxNativeZoom: def.maxNative, attribution: def.attr })
    layer.addTo(map)
    return () => { map.removeLayer(layer) }
  }, [map, layerKey, si, coba]) // eslint-disable-line
  return null
}

// Pin merah hasil pencarian lokasi + nama tempat yang dicari. Satu-satunya nama yang tampil di peta.
const esc = (t) => String(t).replace(/[<>&"]/g, '')
const pinIcon = (nama) => L.divIcon({
  className: 'pin-wrap',
  html: `<div class="pin-cari"><svg width="32" height="42" viewBox="0 0 32 42"><path d="M16 0C7.2 0 0 7 0 15.6 0 27 16 42 16 42s16-15 16-26.4C32 7 24.8 0 16 0z" fill="#E11D2E" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15.5" r="5.5" fill="#fff"/></svg>${nama ? `<span>${esc(nama)}</span>` : ''}</div>`,
  iconSize: [32, 42], iconAnchor: [16, 42],
})

const poleIcon = (p, sel, s = 1, jaringan = [], ruas = []) => {
  const c = colorOf(p.kondisi), size = Math.max(8, Math.round(22 * s)), n = (p.konsBaru || []).length
  const sd = Math.round(p.sudut || 0), tampilSudut = sd >= 1 && s >= 0.7
  const svg = renderToStaticMarkup(<svg width={size} height={size} viewBox="-17 -17 34 34"><Sym t={symOfPoint(p)} s={statusOf(p.kondisi)} k={1.25} /></svg>)
  const label = s >= 0.45 && p.nomor
    ? `<span style="background:${c};font-size:${(9 * s).toFixed(1)}px;padding:${(0.5 * s).toFixed(1)}px ${(4 * s).toFixed(1)}px;top:${Math.round(-11 * s)}px;border-radius:${Math.round(4 * s)}px">${esc(p.nomor)}${tampilSudut ? ` · ${sd}°` : ''}</span>` : ''
  const badge = n && s >= 0.6 ? `<i class="pole-kb" style="font-size:${(8 * s).toFixed(1)}px;min-width:${Math.round(12 * s)}px;height:${Math.round(12 * s)}px;right:-5px;top:-5px">+${n}</i>` : ''
  // jaringan tambahan (mis. JTR di satu tiang): simbol kecil sejajar garis, sedikit di atasnya
  const layar = (q) => ({ x: q.lng * Math.cos((q.lat * Math.PI) / 180) * 1e7, y: -q.lat * 1e7 }) // skala besar: hanya arahnya yang dipakai
  const net = s >= 0.45 ? jaringan.map((l, k) => {
    const o = letakSimbol(p, ruas, layar, 30 * s, (12 + k * 12) * s)
    return `<em class="pole-net" style="transform:translate(-50%,-50%) translate(${o.dx.toFixed(1)}px,${o.dy.toFixed(1)}px) rotate(${o.sudut.toFixed(1)}deg)">${renderToStaticMarkup(<svg width={Math.round(40 * s)} height={Math.round(15 * s)} viewBox="-27 -10 54 20"><Sym t={l} s="baru" /></svg>)}</em>`
  }).join('') : ''
  return L.divIcon({ className: 'pole-wrap', html: `<div class="pole ${sel ? 'sel' : ''}" style="width:${size}px;height:${size}px">${svg}${label}${badge}${net}</div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
}
const crossIcon = (type, s = 1) => {
  const size = Math.max(8, Math.round(18 * s))
  return L.divIcon({ className: 'pole-wrap', html: `<div class="cross ${type}" style="width:${size}px;height:${size}px;font-size:${(10 * s).toFixed(1)}px;border-radius:${Math.round(5 * s)}px">${type === 'SUTT' ? '⚡' : type === 'Sungai' ? '≈' : '═'}</div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
}

function Clicker({ onMap }) { useMapEvents({ click: (e) => onMap(e.latlng) }); return null }
function Fly({ target }) {
  const map = useMap()
  useEffect(() => { if (target) map.flyTo([target.lat, target.lng], target.zoom || 17, { duration: 0.8 }) }, [target, map])
  return null
}
// Pas-kan tampilan ke gambar peta offline saat dipilih/diganti (bukan tiap kali skala diubah)
function FitOffline({ id, bounds }) {
  const map = useMap()
  useEffect(() => { if (id && bounds) map.fitBounds(bounds, { padding: [16, 16], animate: false }) }, [id]) // eslint-disable-line
  return null
}
// Peta menyesuaikan ukuran saat wadahnya melebar/menyempit (tombol Perlebar peta, putar layar, dll.)
function AutoSize() {
  const map = useMap()
  useEffect(() => {
    const el = map.getContainer(), ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(el)
    return () => ro.disconnect()
  }, [map])
  return null
}
function ZoomWatch({ onZoom }) {
  const map = useMap()
  useEffect(() => { onZoom(map.getZoom()) }, [map]) // eslint-disable-line
  useMapEvents({ zoomend: () => onZoom(map.getZoom()) })
  return null
}
function Bridge({ mapRef }) { mapRef.current = useMap(); return null }
function LayerSwitch({ value, onChange }) {
  return (
    <div className="map-layer" role="group" aria-label="Tampilan peta">
      {Object.entries(LAYERS).map(([k, l]) => (
        <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l.nama}</button>
      ))}
    </div>
  )
}
function Zoom() {
  const map = useMap()
  return (
    <div className="map-zoom">
      <button onClick={() => map.zoomIn()} aria-label="Perbesar"><Icon n="plus" /></button>
      <button onClick={() => map.zoomOut()} aria-label="Perkecil"><Icon n="minus" /></button>
    </div>
  )
}

// offline = { id, url, bounds } : gambar peta offline unggahan yang menggantikan peta online (url null = belum terbaca)
// jalur = jalur yang sedang dikerjakan ('baru' merah | 'bongkar' ungu)
export default function MapView({ project, selected, onSelect, mode, running, onAddPoint, onAddCross, onDelete, onMove, fly, gpsPos, areaCircle, mapRef, pin, offline, kalibrasi, onKalibrasi, calPts = [], jalur = 'baru' }) {
  const [layerKey, setLayerKey] = useState(getLayerPref)
  const pilihLayer = (k) => { setLayerKey(k); setLayerPref(k) }
  const [zoom, setZoom] = useState(ZOOM_PENUH)
  const [petaGagal, setPetaGagal] = useState(false), [coba, setCoba] = useState(0)
  const statusTile = (st) => setPetaGagal(st === 'gagal')
  const s = skalaMarker(zoom)
  const pts = project.points, ptsB = project.pointsBongkar || []
  const first = pts[0] || ptsB[0]
  const center = first ? [first.lat, first.lng] : [-7.7059, 110.6016]
  const dLat = geserBongkarLat(zoom, first ? first.lat : -7.7)
  const gb = (q) => [q.lat + dLat, q.lng]
  const ruas = sisi(pts)
  // geser garis sejajar sejauh px piksel layar, tegak lurus ruas
  const sejajar = (a, b, px) => {
    const k = Math.cos((a.lat * Math.PI) / 180), dx = (b.lng - a.lng) * k, dy = b.lat - a.lat, l = Math.hypot(dx, dy) || 1
    let nx = dy / l, ny = -dx / l; if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny }
    const m = (px * 156543.03392 * k) / 2 ** zoom, dLt = (ny * m) / 110574, dLg = (nx * m) / (111320 * k)
    return [[a.lat + dLt, a.lng + dLg], [b.lat + dLt, b.lng + dLg]]
  }
  const coretan = ([a, b], c, key) => {
    const k = Math.cos((a[0] * Math.PI) / 180), dx = (b[1] - a[1]) * k, dy = b[0] - a[0], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l
    const px = (156543.03392 * k) / 2 ** zoom, f = Math.max(0.6, s) // meter per piksel layar
    const titik = (maju, sisi) => [(a[0] + b[0]) / 2 + ((uy * maju + ux * sisi) * f * px) / 110574, (a[1] + b[1]) / 2 + ((ux * maju - uy * sisi) * f * px) / (111320 * k)]
    return [-7, 0, 7].map((o) => <Polyline key={key + 'c' + o} interactive={false} positions={[titik(o - 3, -5), titik(o + 3, 5)]} pathOptions={{ color: c, weight: 1.6 }} />)
  }
  // garis menurut legenda: 1 Fasa JTM putus-putus; JTR tipis/tebal bergaris silang
  const garis = (key, pos, l, c, w) => {
    const jtr = l.startsWith('jtr')
    return [
      <Polyline key={key} positions={pos} pathOptions={{ color: c, weight: Math.max(1.5, (jtr ? (l === 'jtr1' ? 2.5 : w + 1.5) : w) * s), dashArray: l === 'jtm1' ? '10 6' : undefined }} />,
      ...(jtr ? coretan(pos, c, key) : []),
    ]
  }
  // saat menambah titik, marker jalur lain tidak menangkap ketukan supaya titik baru bisa diletakkan tepat di atasnya
  const bisaKlik = (j) => jalur === j || !(running && mode === 'titik')
  const onMap = (ll) => {
    if (kalibrasi) return onKalibrasi?.(ll)
    if (!running) return
    if (mode === 'titik') onAddPoint(ll)
    if (mode === 'silang') onAddCross(ll)
  }
  return (
    <>
    <MapContainer center={center} zoom={17} maxZoom={MAX_ZOOM} zoomControl={false} className={`map ${offline ? 'map-offline' : ''}`}>
      {!offline && <OfflineTiles layerKey={layerKey} onStatus={statusTile} coba={coba} />}
      {offline && (
        <>
          <Pane name="petaoffline" style={{ zIndex: 250 }}>{offline.url && <ImageOverlay url={offline.url} bounds={offline.bounds} />}</Pane>
          <FitOffline id={offline.id} bounds={offline.bounds} />
        </>
      )}
      <AutoSize />
      <ZoomWatch onZoom={setZoom} />
      {!offline && <LayerSwitch value={layerKey} onChange={pilihLayer} />}
      <Bridge mapRef={mapRef} />
      <Clicker onMap={onMap} />
      <Fly target={fly} />
      <Zoom />
      {areaCircle && <Circle center={[areaCircle.lat, areaCircle.lng]} radius={areaCircle.r} pathOptions={{ color: '#0B6AA6', weight: 1.5, dashArray: '6 6', fillOpacity: 0.05 }} />}
      {ruas.map((r) => {
        const warn = isTajam(project, r.b) || isTajam(project, r.a)
        const c = warn ? WARN : colorOf(r.b.kondisi), pos = [[r.a.lat, r.a.lng], [r.b.lat, r.b.lng]], key = 'l' + r.a.id + r.b.id
        return [
          ...garis(key, pos, garisJaringan(jaringanRuas(r, project.jalur)), c, warn ? 6 : 4),
          ...tambahanRuas(r, project.jalur).flatMap((j, k) => garis(key + j, sejajar(r.a, r.b, 7 * (k + 1) * Math.max(0.6, s)), garisJaringan(j), c, 3)),
        ]
      })}
      {ptsB.slice(1).map((p, i) => <Polyline key={'bl' + p.id} positions={[gb(ptsB[i]), gb(p)]} pathOptions={{ color: C_BONGKAR, weight: Math.max(1.5, 4 * s), dashArray: lineSymOf(p.konduktor, project.jalur) === 'jtm1' ? '10 6' : undefined }} interactive={false} />)}
      {pts.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]} icon={poleIcon(p, selected === p.id, s, simbolTitik(p, ruas, project.jalur), ruas)} draggable={!!onMove} interactive={bisaKlik('baru')}
          eventHandlers={{ click: (e) => { e.originalEvent?.stopPropagation?.(); mode === 'hapus' && running ? onDelete(p.id) : onSelect(p.id) }, dragend: (e) => onMove && onMove(p.id, e.target.getLatLng()) }} />
      ))}
      {ptsB.map((p) => (
        <Marker key={p.id} position={gb(p)} icon={poleIcon({ ...p, kondisi: 'Bongkar' }, selected === p.id, s)} draggable={!!onMove} interactive={bisaKlik('bongkar')} zIndexOffset={200}
          eventHandlers={{ click: (e) => { e.originalEvent?.stopPropagation?.(); mode === 'hapus' && running ? onDelete(p.id) : onSelect(p.id) }, dragend: (e) => { const ll = e.target.getLatLng(); onMove && onMove(p.id, { lat: ll.lat - dLat, lng: ll.lng }) } }} />
      ))}
      {project.crossings.map((c) => (
        <Marker key={c.id} position={[c.lat, c.lng]} icon={crossIcon(c.type, s)} draggable={!!onMove} eventHandlers={{ click: () => mode === 'hapus' && onDelete(c.id, true), dragend: (e) => onMove && onMove(c.id, e.target.getLatLng(), true) }} />
      ))}
      {calPts.map((q, i) => <CircleMarker key={i} center={[q.lat, q.lng]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#E11D2E', fillOpacity: 1 }} />)}
      {calPts.length === 2 && <Polyline positions={calPts.map((q) => [q.lat, q.lng])} pathOptions={{ color: '#E11D2E', weight: 2, dashArray: '6 6' }} />}
      {pin && <Marker position={[pin.lat, pin.lng]} icon={pinIcon(pin.nama)} zIndexOffset={1000} />}
      {gpsPos && <CircleMarker center={[gpsPos.lat, gpsPos.lng]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: '#0B6AA6', fillOpacity: 1 }} />}
    </MapContainer>
    {petaGagal && !offline && (
      <div className="map-err" role="alert">
        <b>Peta tidak bisa dimuat.</b>
        <span>Penyedia peta menolak permintaan (mis. butuh API key) atau tidak ada internet. Coba lagi, ganti tampilan Peta/Satelit, atau pakai peta offline unggahan.</span>
        <button type="button" onClick={() => { setPetaGagal(false); setCoba((n) => n + 1) }}>Coba lagi</button>
      </div>
    )}
    </>
  )
}
