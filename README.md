<div align="center">
  <img src="./public/icons/icon-192.png" alt="Logo Langit" width="88" height="88" />
  <h1>Langit</h1>
  <p>
    Aplikasi web cuaca Indonesia (PWA) yang menampilkan prakiraan tingkat kelurahan/desa,
    peringatan dini cuaca ekstrem, serta informasi gempa bumi dan potensi tsunami dari Data Terbuka BMKG.
  </p>

  <p>
    <a href="https://github.com/fauzanalfi/langit/actions/workflows/deploy.yml">
      <img src="https://github.com/fauzanalfi/langit/actions/workflows/deploy.yml/badge.svg" alt="Deploy to GitHub Pages" />
    </a>
    <a href="https://nextjs.org/">
      <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16" />
    </a>
    <a href="https://www.typescriptlang.org/">
      <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5" />
    </a>
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/Lisensi-MIT-2563EB" alt="Lisensi MIT" />
    </a>
  </p>

  <p>
    <a href="https://fauzan.ai.id/langit/"><strong>Buka Demo Langsung</strong></a>
    ·
    <a href="#fitur-utama">Fitur Utama</a>
    ·
    <a href="#sumber-data-dan-arsitektur">Sumber Data</a>
    ·
    <a href="#memulai">Memulai</a>
    ·
    <a href="#deployment">Deployment</a>
    ·
    <a href="#lisensi-dan-atribusi">Lisensi</a>
    ·
    <a href="https://saweria.co/fauzanalfi" target="_blank" rel="noopener noreferrer">Dukung via Saweria</a>
  </p>
</div>

---

## Tentang Langit

**Langit** menyajikan informasi cuaca dan kegempaan resmi dari **Badan Meteorologi, Klimatologi, dan Geofisika (BMKG)** dalam antarmuka yang ringkas, responsif, dan dapat dipasang sebagai *Progressive Web App* (PWA).

Aplikasi ini dirancang dengan arsitektur **100% statis (*client-side*)**: seluruh data prakiraan cuaca, peringatan dini (*nowcast*), dan gempa bumi diambil langsung oleh peramban pengguna dari endpoint Data Terbuka BMKG tanpa server perantara dan tanpa menghitung angka cuaca sendiri.

> [!IMPORTANT]
> Langit merupakan aplikasi pendamping berbasis Data Terbuka BMKG dan **bukan kanal peringatan resmi pemerintah**. Dalam kondisi darurat cuaca ekstrem, gempa bumi, atau potensi tsunami, selalu ikuti arahan resmi dari [BMKG](https://www.bmkg.go.id/), [InaTEWS](https://inatews.bmkg.go.id/), dan BPBD setempat.

## Fitur Utama

- **Prakiraan Cuaca Tingkat Kelurahan/Desa**: Prakiraan 3 hari ke depan per interval 3 jam (suhu, kondisi cuaca, kelembapan, kecepatan dan arah angin, tutupan awan, jarak pandang, serta rentang suhu harian) berbasis kode wilayah `adm4` untuk **83.760 kelurahan/desa** di seluruh Indonesia.
- **Pencarian Wilayah dan Deteksi Lokasi (GPS)**: Pencarian cepat lintas nama desa/kelurahan, kecamatan, kabupaten/kota, hingga provinsi, pintasan 7 kota utama (Jakarta, Bandung, Surabaya, Medan, Denpasar, Makassar, Jayapura), serta pencocokan koordinat GPS perangkat ke kelurahan terdekat.
- **Peringatan Darurat dan Notifikasi**: Pemantauan otomatis setiap 2 menit selama aplikasi terbuka untuk potensi tsunami (cakupan seluruh Indonesia), gempa bumi signifikan (ambang magnitudo `4.5+`–`6.0+` dan radius `150 km` / `300 km` / `500 km` / semua), serta peringatan dini cuaca ekstrem *nowcast* BMKG (pencocokan nama kecamatan/desa dan poligon koordinat CAP). Dilengkapi notifikasi sistem browser, nada Web Audio, getaran perangkat, peta guncangan (*shakemap*), infografik, serta mode **Simulasi Peringatan** (tsunami, gempa, badai) untuk pengujian aman.
- **Informasi Gempa Bumi BMKG**: Menampilkan gempa terbaru, daftar gempa M 5,0+, dan gempa dirasakan (skala MMI) beserta estimasi jarak dari lokasi terpilih dan status potensi tsunami.
- **Saran Harian Kontekstual**: Rekomendasi lokal untuk pakaian, payung/jas hujan, makanan, jemuran, dan aktivitas yang menggabungkan prakiraan BMKG dan pembanding global Open-Meteo (suhu terasa, peluang hujan %, hembusan angin, indeks UV) dengan lencana keyakinan. Tetap kembali ke mode BMKG murni jika pembanding tidak tersedia.
- **Pembanding Cuaca Global (Open-Meteo)**: Membandingkan prakiraan BMKG dengan model global terbuka (ECMWF IFS, DWD ICON, NOAA GFS) secara adil per jendela 3 jam, dengan dua mode tampilan yang tersimpan otomatis: **Lengkap (default)** — kartu pembanding inline dan indikator perbedaan di linimasa 3 jam — serta **Ringkas** — halaman utama lebih bersih dengan detail perbandingan di panel bawah.
- **Pengaturan Terpusat**: Ikon gear membuka satu panel Pengaturan untuk gaya ikon cuaca (garis atau berwarna), tampilan pembanding, filter peringatan darurat, notifikasi, suara, getar, dan uji simulasi.
- **Indikator Kesegaran Data**: Menampilkan waktu analisis terakhir BMKG (WIB/WITA/WIT) dan pembaruan pembanding Open-Meteo, jadwal pemutakhiran resmi setiap jenis data, serta tombol pemeriksaan ulang manual.
- **Visual Langit Dinamis**: Latar belakang berbasis HTML5 Canvas (sinar matahari, bintang dan meteor malam, awan berlapis, kabut, hujan miring mengikuti arah/kecepatan angin, hingga kilat badai) yang menyesuaikan kondisi cuaca dan waktu, serta menghormati preferensi aksesibilitas `prefers-reduced-motion`.
- **Multi-Lokasi Tersimpan**: Simpan hingga 6 kelurahan favorit dengan label preset (*Rumah*, *Kantor*, *Orang Tua*, *Kampus*, *Liburan*), lengkapi strip suhu ringkas di bawah header, serta pantau indikator peringatan dini lintas lokasi tersimpan.
- **Tautan Lokasi (`?adm4=...`) & Kartu Bagikan PNG**: Bagikan kartu cuaca maupun kartu gempa/peringatan beresolusi `1080×1350 px` (rasio 4:5) yang dibuat langsung di browser lewat HTML5 Canvas untuk WhatsApp, Instagram Story, dan Threads, beserta tautan *deep-link* per kelurahan.
- **Kualitas Udara (PM2.5) & Cuaca Maritim**: Menampilkan konsentrasi PM2.5 dari stasiun BMKG terdekat beserta data lokal CAMS Open-Meteo (`PM2.5`, `PM10`, `US AQI`, `O₃`, `NO₂`, tren 12 jam), serta prakiraan gelombang, angin, dan arus perairan resmi BMKG (`375` zona) dilengkapi SST & periode gelombang pesisir Open-Meteo Marine.
- **Cek Cuaca Rute Komuter**: Bandingkan cuaca titik berangkat dan tujuan untuk jadwal pergi–pulang (`Hari ini` / `Besok`) lengkap dengan rekomendasi perlengkapan dan notifikasi *nowcast* di salah satu titik rute.
- **Peta Interaktif Radar Hujan, Nowcast & Gempa**: Peta berbasis Leaflet dengan animasi radar hujan 2 jam terakhir (RainViewer), poligon peringatan dini CAP BMKG, dan titik episentrum gempa terkini yang dapat diperbesar.
- **Widget Embed (`/embed/`)**: Pembuat kode `<iframe>` dengan tema (`sky` / `dark` / `light`), tata letak (`standard` / `compact`), dan toggle opsional saran harian, PM2.5, serta gempa terbaru.
- **PWA dan Dukungan Luring**: Dapat dipasang ke layar utama iOS dan Android (dilengkapi panduan pemasangan interaktif serta deteksi *in-app browser*), dengan *Service Worker* kustom (`public/sw.js`) yang menyimpan aset aplikasi, indeks wilayah, data BMKG, dan cache Open-Meteo terakhir untuk akses saat luring.

## Teknologi

| Kategori | Teknologi |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org/) (App Router, Static Export, Turbopack) |
| Pustaka UI & Bahasa | [React 19](https://react.dev/), [TypeScript 5](https://www.typescriptlang.org/) |
| Styling & Komponen | [Tailwind CSS 4](https://tailwindcss.com/), [shadcn/ui](https://ui.shadcn.com/) (`base-nova` / `@base-ui/react`), [Lucide Icons](https://lucide.dev/), [Leaflet](https://leafletjs.com/) |
| PWA & Offline | Web App Manifest (`app/manifest.ts`), Service Worker (`public/sw.js`) |
| CI/CD & Hosting | GitHub Actions, GitHub Pages |

## Sumber Data dan Arsitektur

Seluruh data diambil langsung dari peramban pengguna ke endpoint publik Data Terbuka BMKG (batas akses publik: 60 permintaan/menit per IP), Open-Meteo (non-komersial, tanpa API key, CORS penuh), dan RainViewer:

| Jenis Data | Endpoint | Jadwal Pembaruan Sumber | Cache Aplikasi |
| --- | --- | --- | --- |
| Prakiraan Cuaca (3 hari, per 3 jam) | `https://www.bmkg.go.id/publik/cuaca/{adm4}` | 2× sehari (siklus 00:00 & 12:00 UTC) | 5 menit |
| Pembanding Cuaca Global (per jam) | `https://api.open-meteo.com/v1/forecast` | Per jam (model ECMWF IFS / ICON / GFS) | 10 menit |
| Kualitas Udara PM2.5 (Stasiun BMKG) | `https://www.bmkg.go.id/publik/pm25` | Per jam | 15 menit |
| Kualitas Udara Lokal (CAMS) | `https://air-quality-api.open-meteo.com/v1/air-quality` | Per jam | 15 menit |
| Cuaca Maritim & Gelombang (BMKG) | `https://www.bmkg.go.id/publik/maritim` (`/{code}`) | 2× sehari | 6 jam (indeks) / 30 menit (detail) |
| Suhu Laut & Periode Gelombang Pesisir | `https://marine-api.open-meteo.com/v1/marine` | Per 3–6 jam | 30 menit |
| Radar Hujan (2 jam terakhir) | `https://api.rainviewer.com/public/weather-maps.json` | Tiap 10 menit | 5 menit |
| Peringatan Dini Cuaca (*Nowcast* RSS & CAP) | `https://www.bmkg.go.id/alerts/nowcast/id/rss.xml` | *Event-driven* (setiap saat) | 2 menit |
| Gempa Bumi (Terbaru, M 5,0+, Dirasakan) | `https://www.bmkg.go.id/publik/gempa` (`/m5`, `/dirasakan`) | *Event-driven* (setiap saat) | 2 menit |

**Indeks Wilayah (`public/data/wilayah/`)**: Berisi 83.760 entri kelurahan/desa beserta kode `adm4` Kemendagri dan titik koordinat, dipecah per provinsi dan dibangun dari [`emsifa/api-wilayah-indonesia`](https://github.com/emsifa/api-wilayah-indonesia). GPS hanya memuat provinsi di sekitar titik lokasi; pencarian nama tetap memakai seluruh indeks setelah berkas provinsi dimuat. Indeks ini **hanya** digunakan untuk pencarian wilayah dan pencocokan koordinat GPS ke kode `adm4` — koordinat tersebut bukan data cuaca BMKG.

Dokumentasi resmi sumber data:
- [Prakiraan Cuaca BMKG](https://www.bmkg.go.id/data/prakiraan-cuaca)
- [Kualitas Udara (PM2.5) BMKG](https://www.bmkg.go.id/data/kualitas-udara)
- [Cuaca Maritim BMKG](https://www.bmkg.go.id/data/maritim)
- [Peringatan Dini Cuaca (CAP)](https://www.bmkg.go.id/data/cap)
- [Gempa Bumi BMKG](https://www.bmkg.go.id/data/gempabumi)
- [Open-Meteo Weather Forecast API](https://open-meteo.com/en/docs)
- [RainViewer Weather Maps API](https://www.rainviewer.com/api.html)

## Memulai

### Prasyarat

- **Node.js 22** atau lebih baru
- **npm** (bawaan Node.js)

### Instalasi dan Pengembangan Lokal

```bash
git clone https://github.com/fauzanalfi/langit.git
cd langit
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) di peramban. Untuk menjalankan server pengembangan di host dan port tertentu, gunakan:

```bash
npx next dev -H 127.0.0.1 -p 43147
```

### Skrip yang Tersedia

| Perintah | Deskripsi |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan lokal Next.js |
| `npm run build` | Membangun situs statis ke folder `out/` |
| `npm run lint` | Menjalankan pemeriksaan ESLint |
| `node scripts/build-wilayah.mjs` | Membangun ulang indeks kelurahan di `public/data/wilayah/` |
| `npm test` | Menjalankan tes unit untuk peringatan, pencocokan CAP, dan waktu BMKG |

> [!NOTE]
> Karena `next.config.ts` menggunakan `output: "export"`, hasil build produksi berupa berkas statis di folder `out/` yang dapat dipratinjau secara lokal menggunakan server statis apa pun (misalnya `npx serve out`).

## Variabel Lingkungan

| Variabel | Wajib | Default | Deskripsi |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_BASE_PATH` | Tidak | `""` | Subpath URL saat aplikasi di-hosting bukan di root domain (contoh: `/langit`). Diisi otomatis oleh `actions/configure-pages` saat deploy lewat GitHub Actions. |

## Deployment

### GitHub Pages (Otomatis)

Workflow deployment otomatis tersedia di [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) dan berjalan setiap ada push ke branch `main` atau secara manual melalui `workflow_dispatch`.

Alur workflow akan:
1. Memasang dependensi dengan `npm ci` pada Node.js 22.
2. Mengambil `base_path` secara otomatis dari `actions/configure-pages` (kompatibel baik untuk subpath proyek maupun domain kustom).
3. Menjalankan `npm run build` untuk menghasilkan situs statis di `./out` dan memublikasikannya ke GitHub Pages.

### Hosting Statis Lainnya

Untuk deploy ke subpath tertentu (misalnya `/langit`) di penyedia hosting statis lain:

```bash
NEXT_PUBLIC_BASE_PATH=/langit npm run build
```

Unggah seluruh isi direktori `out/` ke layanan hosting statis pilihan Anda (HTTPS diperlukan agar fitur PWA, geolokasi GPS, dan notifikasi peramban berfungsi penuh).

## Struktur Proyek

```text
langit/
├── app/                   # App Router Next.js (layout, halaman utama, manifest PWA, CSS)
├── components/            # Antarmuka cuaca, dialog info BMKG, peringatan darurat, PWA, backdrop canvas
│   └── ui/                # Primitif komponen UI (shadcn/ui & Base UI)
├── lib/                   # Klien Data Terbuka BMKG, evaluasi & notifikasi darurat, rekomendasi, wilayah, tema
├── public/
│   ├── data/wilayah/      # Indeks kelurahan per provinsi (kode adm4 & koordinat)
│   ├── icons/             # Ikon PWA (192px & 512px, standar & maskable)
│   └── sw.js              # Service Worker untuk caching aset & dukungan luring
├── scripts/
│   ├── build-wilayah.mjs  # Skrip pembangkit indeks public/data/wilayah/
│   └── split-wilayah.mjs  # Memecah indeks lama menjadi berkas per provinsi
└── .github/workflows/
    └── deploy.yml         # Workflow CI/CD build statis & deploy ke GitHub Pages
```

## Catatan dan Batasan

- **Prakiraan vs. Pengamatan Stasiun**: Kondisi "saat ini" menampilkan slot prakiraan 3 jam BMKG yang paling dekat dengan waktu sekarang, bukan pembacaan sensor stasiun meteorologi *real-time*.
- **Saran Harian Bukan Imbauan Resmi**: Rekomendasi pakaian, payung/jas hujan, makanan, jemuran, dan aktivitas disusun secara deterministik di sisi klien berdasarkan slot prakiraan aktif, bukan imbauan resmi BMKG.
- **Pemantauan Peringatan Latar Belakang**: Karena berjalan tanpa push server, pengecekan peringatan darurat otomatis (tiap 2 menit) hanya aktif selama tab atau aplikasi Langit terbuka.
- **Notifikasi di iOS**: Peramban di iOS hanya mendukung notifikasi sistem setelah Langit ditambahkan ke Layar Utama (memerlukan iOS 16.4 atau lebih baru).

## Kontribusi

Kontribusi dalam bentuk laporan bug, saran fitur, maupun *pull request* sangat diterima:

1. *Fork* repositori ini dan buat branch baru (`git checkout -b feat/nama-fitur`).
2. Lakukan perubahan dan pastikan pemeriksaan lolos:
   ```bash
   npm run lint
   npm run build
   ```
3. Buat *Pull Request* dengan deskripsi perubahan yang jelas.

## Lisensi dan Atribusi

- **Lisensi**: Dirilis di bawah [Lisensi MIT](./LICENSE) — Hak Cipta © 2026 [Fauzan Alfi](https://github.com/fauzanalfi) ([Threads @fauzanalfi](https://www.threads.com/@fauzanalfi) · [Dukung via Saweria](https://saweria.co/fauzanalfi)).
- **Sumber Data Cuaca, Peringatan Dini & Gempa**: [BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)](https://www.bmkg.go.id/). Setiap penggunaan ulang atau *fork* wajib tetap mencantumkan BMKG sebagai sumber data sesuai ketentuan [Data Terbuka BMKG](https://www.bmkg.go.id/data/prakiraan-cuaca).
- **Pembanding Cuaca Global**: [Open-Meteo](https://open-meteo.com/) (model terbuka ECMWF IFS, DWD ICON, NOAA GFS) di bawah lisensi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Indeks Kode Wilayah**: Kode wilayah Kemendagri melalui [`emsifa/api-wilayah-indonesia`](https://github.com/emsifa/api-wilayah-indonesia).
