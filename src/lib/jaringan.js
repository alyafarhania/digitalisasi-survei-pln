// Jenis jaringan & konstruksi yang dipilih di Data Pelanggan menjadi acuan seluruh proses (tagging -> gambar -> legenda -> ekspor).
// Keduanya disimpan dalam satu field project.jalur (nama kelompok konstruksi di data master), jadi database tidak berubah.
//   jaringan   -> tampilan garis : JTM 3 Fasa = utuh, JTM 1 Fasa = putus-putus
//   konstruksi -> simbol titik   : Beton = lingkaran silang, Besi = lingkaran penuh
export const JARINGAN = ['JTM 3 Fasa', 'JTM 1 Fasa']
export const KONSTRUKSI = ['Beton', 'Besi']
export const DASH_1_FASA = '8 5'

export const jaringanOf = (jalur = '') => (/JTM 1 FASA/i.test(jalur) ? 'JTM 1 Fasa' : 'JTM 3 Fasa')
export const konstruksiOf = (jalur = '') => (/BESI/i.test(jalur) ? 'Besi' : /BETON/i.test(jalur) ? 'Beton' : null)
export const jalurOf = (jaringan, konstruksi) => `KONSTRUKSI ${jaringan.toUpperCase()} PADA TIANG ${konstruksi.toUpperCase()}`
// isi dropdown "Jenis jaringan (standar konstruksi)" di Data Pelanggan
export const PILIHAN_JALUR = JARINGAN.flatMap((j) => KONSTRUKSI.map((k) => jalurOf(j, k)))
export const dashJaringan = (jalur) => (jaringanOf(jalur) === 'JTM 1 Fasa' ? DASH_1_FASA : undefined)

// Nama jenis tiang mengikuti konstruksi project (ukuran tiang tetap), mis. "Tiang Beton 12M-350" -> "Tiang Besi 12M-350"
export const tiangSesuai = (nama, jalur) => {
  const k = konstruksiOf(jalur)
  return k && nama ? nama.replace(/Tiang (Beton|Besi)/i, `Tiang ${k}`) : nama
}

// Samakan jenis tiang semua titik dengan konstruksi project. Project Final (terkunci) tidak disentuh.
export function samakanTiang(project) {
  if (!project || project.status === 'Selesai' || !konstruksiOf(project.jalur)) return project
  const sama = (x) => (tiangSesuai(x.jenisTiang, project.jalur) === x.jenisTiang ? x : { ...x, jenisTiang: tiangSesuai(x.jenisTiang, project.jalur) })
  return {
    ...project,
    ...(project.points ? { points: project.points.map(sama) } : {}),
    ...(project.pointsBongkar ? { pointsBongkar: project.pointsBongkar.map(sama) } : {}),
  }
}

export const ULP = ['UP3 Klaten', 'ULP Klaten Kota', 'ULP Delanggu', 'ULP Pedan', 'ULP Tulung', 'ULP Boyolali']
export const ULP_AWAL = 'ULP Klaten Kota'
// nama lama "ULP Klaten" = ULP Klaten Kota
export const namaUlp = (u) => (u === 'ULP Klaten' ? 'ULP Klaten Kota' : u)
