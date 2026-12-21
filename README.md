# Langit

Prototype cuaca Indonesia yang menampilkan prakiraan kelurahan, peringatan dini, dan gempa dari data resmi BMKG.

Angka cuaca tidak dihitung sendiri. Aplikasi mengambil:

- prakiraan 3 hari tiap 3 jam dari `bmkg.go.id/publik/cuaca`
- peringatan dini nowcast dari `bmkg.go.id/alerts/nowcast`
- gempa terbaru dan gempa dirasakan dari `bmkg.go.id/publik/gempa`

Pencarian lokasi memakai kode wilayah kelurahan/desa agar cocok dengan kode `adm4` BMKG. Slot prakiraan yang paling dekat dengan waktu sekarang ditampilkan sebagai kondisi saat ini. Itu prakiraan BMKG, bukan pengamatan stasiun.

Dari prakiraan yang sama, aplikasi menyusun saran pakaian, payung atau jas hujan, makanan, jemuran, dan aktivitas. Saran itu mengikuti slot yang sedang dipilih dan bukan imbauan resmi BMKG.

## Menjalankan

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Untuk pengembangan lokal, server juga bisa dijalankan di host dan port lain, misalnya:

```bash
npx next dev -H 127.0.0.1 -p 43147
```

## Deploy ke GitHub Pages

Aplikasi diekspor sebagai situs statis ke folder `out/` saat menjalankan `npm run build` dan mengambil data BMKG langsung dari peramban. Workflow deployment otomatis tersedia di `.github/workflows/deploy.yml` dan berjalan setiap ada push ke branch `main` (atau manual lewat `workflow_dispatch`).

Untuk hosting di subpath (misalnya `/langit`), atur `NEXT_PUBLIC_BASE_PATH` saat build:

```bash
NEXT_PUBLIC_BASE_PATH=/langit npm run build
```

Di GitHub Actions, nilai `NEXT_PUBLIC_BASE_PATH` diambil otomatis dari output `actions/configure-pages` sehingga kompatibel baik untuk subpath proyek maupun domain kustom.

## Sumber data

Cantumkan BMKG sebagai sumber data. Ketentuan penggunaan ada di [bmkg.go.id/data/prakiraan-cuaca](https://www.bmkg.go.id/data/prakiraan-cuaca).

Indeks nama dan koordinat kelurahan (`public/data/wilayah.json`) dipakai hanya untuk mencari kode wilayah. Koordinat itu bukan data cuaca BMKG.
