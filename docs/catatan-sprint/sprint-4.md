# DOKUMENTASI SPRINT 3

*Sistem E-Commerce UMKM Toko Abah – Seremoni Scrum Kartu PPL-33*

| **Parameter**      | **Keterangan**                                                                                                                                                               |
|--------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Nama Proyek**    | Sistem E-Commerce UMKM Toko Abah                                                                                                                                             |
| **Periode Sprint** | 26 – 30 November 2026 (5 Hari)                                                                                                                                               |
| **Product Owner**  | Cintya                                                                                                                                                                       |
| **Scrum Master**   | Muamanah                                                                                                                                                                     |
| **Tim Pengembang** | \- Rizki (Frontend, UI/UX)<br>- Budi (Backend, Database)                                                                                                                     |
| **Status Sprint**  | Selesai (Done) – Seluruh 2 User Story Berhasil (PPL-12 dan PPL-13); Kartu Pendukung Finalisasi Laporan (PPL-31) dan Video (PPL-32) Diselesaikan pada Hari Buffer 30 November |

## RINGKASAN SPRINT 4

Sprint 4 menyelesaikan sisi pengelolaan pesanan dan finalisasi sistem: daftar pesanan, filter, dan perubahan status pesanan untuk admin dan pegawai (PPL-12), serta laporan jumlah terjual dan produk terlaris (PPL-13). Selain itu tim menguji alur lengkap katalog, checkout, ongkir, pembayaran, dan status pesanan (PPL-30), termasuk alur COD (bayar di tempat) via kurir dan pembayaran Midtrans yang diuji dan diperbaiki pada 29 November. Tim juga menyiapkan pembagian pencarian foto produk (27 November) sebagai bahan katalog, menyiapkan video branding (PPL-32), serta memfinalisasi Laporan Requirement IEEE, rekap catatan sprint 3–4, dan lampiran (PPL-31). Foto produk dan metode COD belum tercatat di Product Backlog, sehingga menunggu persetujuan Product Owner dan pembaruan backlog.

## 1. Sprint Planning (26 November 2026, Kartu PPL-33.1)

### 1.1 Tujuan dan Target Sprint

Manajemen pesanan, testing, dan finalisasi: daftar/status pesanan, laporan produk terlaris, integrasi seluruh fitur, perbaikan bug, dokumentasi, video, dan persiapan demo.

**Target Utama:** Sistem terintegrasi dan siap didemonstrasikan.

### 1.2 User Story yang Dipilih dari Backlog

| **Kode** | **User Story**                                                                       | **Prioritas** | **Dep.**   | **AC** | **PIC Utama**                                       | **Jadwal**  |
|----------|--------------------------------------------------------------------------------------|---------------|------------|--------|-----------------------------------------------------|-------------|
| PPL-12   | Admin atau pegawai melihat daftar pesanan dan memperbarui statusnya                  | High          | PPL-08, 11 | 3      | \- Budi (Backend)<br>- Rizki (UI)<br>- Cintya (Uji) | 26 – 28 Nov |
| PPL-13   | Admin melihat jumlah produk terjual dan daftar produk terlaris pada periode tertentu | Low           | PPL-05     | 3      | \- Budi (API)<br>- Rizki (UI)<br>- Cintya (QA)      | 27 – 29 Nov |

Total user story yang direncanakan : 2 User Story (1 High Priority dan 1 Low Priority)

### 1.3 Kartu Pendukung Sprint

| **Kode** | **Kartu Pekerjaan**                                                                                                                 | **PIC**             | **Jadwal Pelaksanaan** |
|----------|-------------------------------------------------------------------------------------------------------------------------------------|---------------------|------------------------|
| PPL-30   | Integrasi dan pengujian menyeluruh (alur katalog, checkout, ongkir, bayar, status pesanan) serta perbaikan bug backend dan frontend | Cintya, Budi, Rizki | 28 – 29 Nov            |
| PPL-31   | Finalisasi dokumentasi: Laporan Requirement IEEE (lanjutan PPL-27), rekap catatan sprint 3–4, Appendix D dan E                      | Cintya, Muamanah    | 26 – 30 Nov            |
| PPL-32   | Skenario demo aplikasi dan video iklan/branding (1–2 menit)                                                                         | Muamanah            | 26 – 29 Nov            |
| PPL-33   | Seremoni Scrum Sprint 4                                                                                                             | Muamanah            | 26 – 30 Nov            |
| PPL-35   | Buffer Sprint 4 (cadangan waktu perbaikan dan pengumpulan akhir)                                                                    | Cintya              | 30 Nov                 |

### 1.4 Pembagian Peran dan Manajemen Beban

| **Anggota** | **Peran Scrum**                | **Fokus Sprint 4**                                                                                                                                                     |
|-------------|--------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Cintya      | Product Owner / System Analyst | Pengujian PPL-12 dan PPL-13, pengujian alur lengkap (PPL-30.1), finalisasi Laporan Requirement IEEE (PPL-31.1), buffer (PPL-35), keputusan PO atas foto produk dan COD |
| Muamanah    | Scrum Master                   | Seremoni sprint, stand-up tertulis, rekap catatan sprint 3–4 dan rekap rencana vs realisasi, Appendix D dan E, skenario demo, video branding                           |
| Rizki       | Frontend, UI/UX                | API dan halaman daftar/status pesanan, API dan halaman laporan produk terlaris, perbaikan tampilan frontend, pembagian pencarian foto produk                           |
| Budi        | Backend, Database              | Review PR, perbaikan bug backend (PPL-30.2), dukungan integrasi pembayaran dan status pesanan                                                                          |

### 1.5 Definisi of Done (DoD)

- Kode program di-merge ke main melalui Pull Request (PR) yang telah direview dan disetujui anggota tim.

- Fitur telah diverifikasi dan diuji (QA) terhadap seluruh Kriteria Penerimaan (Acceptance Criteria).

- Tidak ada error Fatal atau exception saat aplikasi dijalankan.

- Setiap commit massage, branch fitur, dan pull request memuat Issue Key Jira yang sesuai.

### 1.6 Keputusan dan Mitigasi Risiko Saat Planning

| **No** | **Keputusan atau Risiko**                                                                                                                                                                                                   | **Rujukan**                  |
|--------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------------------------|
| 1      | Sprint 4 hanya 5 hari; 30 November dicadangkan sebagai buffer dan tidak diisi pekerjaan baru.                                                                                                                               | PPL-35                       |
| 2      | PPL-13 berprioritas Low dan dipotong lebih dulu bila waktu tidak cukup (keputusan PO).                                                                                                                                      | K-13, WBS Sprint 4           |
| 3      | PPL-12 bergantung pada PPL-11 dan prioritasnya High karena pesanan online tidak dapat diproses tanpa daftar dan status pesanan. Pegawai dapat mengubah status ke Diproses dan Siap Diambil/Dikirim; Dibatalkan hanya admin. | K-09, K-13, K-14             |
| 4      | Pesanan baru diproses setelah berstatus Dibayar.                                                                                                                                                                            | K-05, AC-12.3                |
| 5      | PPL-12.1 (API daftar dan status pesanan) sudah dikerjakan lebih awal oleh Rizki pada Sprint 3 untuk meringankan beban Budi; PR sudah di-review dan di-merge.                                                                | Riwayat PR GitHub, \#diskusi |
| 6      | Beban frontend Rizki melebihi batas dua tugas paralel (PPL-12.2, PPL-13.1, PPL-13.2, PPL-30.3) sehingga berisiko spillover.                                                                                                 | WBS Sprint 4                 |
| 7      | Dokumentasi, video, dan laporan dikerjakan paralel dengan pengembangan; pengujian akhir dijadwalkan 28 – 29 November.                                                                                                       | WBS Sprint 4                 |

### 1.7 Integrasi Tools dan Layanan Eksternal pada Sprint 4

| I-1      | Github ke Discord (#github-notif)                                                  | Tetap terpasang dan aktif                              |
|----------|------------------------------------------------------------------------------------|--------------------------------------------------------|
| I-2      | Agile Board (Jira) dan GitHub                                                      | Tetap terpasang, commit terpaut otomatis ke tiket Jira |
| I-3      | Agile Board (Jira) ke Discord (#board-notif)                                       | Tetap terpasang via Jira Automation                    |
| PPL-10.1 | API pengiriman RajaOngkir (Komerce), mode sandbox Terpasang; key tersimpan di .env | Tetap terpasang; key tersimpan di .env                 |
| PPL-11.1 | Pembayaran Midtrans Snap, mode sandbox Terpasang; key tersimpan di .env            | Tetap terpasang; key tersimpan di .env                 |
| PPL-11.5 | Endpoint callback publik untuk notifikasi Midtrans (ngrok atau deploy sederhana)   | Tetap dipakai untuk memperbarui status Dibayar         |

## 2. Progres Sprint (Status Akhir Sprint, 30 November 2026)

Berdasarkan pemantauan sheet WBS, board Jira, dan kanal \#diskusi, pekerjaan sprint berstatus sebagai berikut :

| **Kode** | **Kartu Pekerjaan**                | **Status** | **Keterangan Hasil**                                                                                                                                                                               |
|----------|------------------------------------|------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| PPL-12   | Daftar dan status pesanan          | Selesai    | 12.1 (API daftar, filter, ubah status; dikerjakan lebih awal pada Sprint 3), 12.2 (halaman daftar dan status pesanan), dan 12.3 (pengujian alur status pesanan, termasuk COD dan Midtrans) selesai |
| PPL-13   | Laporan produk terlaris            | Selesai    | 13.1 (API ringkasan jumlah terjual dan produk terlaris), 13.2 (halaman laporan), dan 13.3 (pengujian) selesai                                                                                      |
| PPL-30   | Integrasi dan pengujian menyeluruh | Selesai    | 30.1 (pengujian alur lengkap oleh Cintya, 29 Nov), 30.2 (perbaikan bug backend), 30.3 (perbaikan bug dan tampilan frontend) selesai                                                                |
| PPL-31   | Finalisasi dokumentasi             | Selesai    | 31.1 (finalisasi Laporan Requirement IEEE), 31.2 (rekap catatan sprint 3–4), 31.3 (Appendix D dan E) selesai                                                                                       |
| PPL-32   | Demo dan video                     | Selesai    | 32.1 (skenario demo) dan 32.2 (video branding; draf animasi AI oleh Rizki dan versi Muamanah dibandingkan) selesai                                                                                 |
| PPL-33   | Seremoni Sprint 4                  | Selesai    | 33.1 (planning), 33.2 (stand-up Discord), 33.3 (review/retro) selesai                                                                                                                              |
| PPL-35   | Buffer Sprint 4                    | Selesai    | Dipakai untuk perbaikan akhir dan pengumpulan                                                                                                                                                      |

Ringkasan : 2 dari 2 user story selesai (PPL-12 dan PPL-13), kartu pendukung PPL-30, PPL-31, PPL-32, PPL-33, dan PPL-35 selesai. Kartu PPL-27 dari Sprint 3 difinalisasi melalui PPL-31.1. Seluruh alur utama sudah diuji dan berjalan pada mode sandbox.

Catatan akhir sprint :

- Cintya menguji alur lengkap (checkout, COD via kurir, dan pembayaran Midtrans) pada 29 November. Temuan pada pembayaran Midtrans sudah diperbaiki Rizki pada hari yang sama dan diuji ulang.

- Alur COD (Cash on Delivery) sudah berjalan: pesanan COD melewati tahap pembayaran online, stok langsung direservasi, admin memproses pesanan sampai Selesai, dan status pembayaran otomatis berubah menjadi Lunas saat admin menekan Selesai. COD belum tercatat di Product Backlog dan acceptance criteria, sehingga perlu persetujuan PO dan pembaruan backlog.

- Pembagian pencarian foto produk (27 November) sudah dibagikan ke empat anggota per kategori. Foto produk belum ada di backlog; fitur menampilkannya baru dikerjakan setelah Cintya (PO) menyetujui. Produk tanpa foto tetap memakai kotak pengganti.

- Nomor WhatsApp toko untuk ringkasan pesanan masih nomor contoh (belum nomor asli), kecuali sudah diganti sebelum demo.

- Tempat pengumpulan Laporan PPL belum diinformasikan dosen hingga malam 30 November; tim sepakat mengirim terlebih dahulu meskipun belum final karena isi tautan dapat mengikuti hasil penyuntingan.

## 3. Stand-up Tertulis (Kartu PPL-33.2, 26 November 2026)

Stand-up meeting dilaksanakan melalui kanal Discord \#diskusi :

**Stand-up 26 – 28 November 2026**

| **Anggota** | **Sudah Dijalankan**                                                                                                                                                                          | **Akan Dijalankan**                                                                          | **Kendala**                                                                                                            |
|-------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------|
| Cintya      | Persiapan pengujian Sprint 4 (PPL-12.3, PPL-13.3, PPL-30.1); melanjutkan Laporan Requirement IEEE (PPL-27.1)                                                                                  | Menguji alur lengkap checkout, pembayaran, dan status pesanan; finalisasi laporan (PPL-31.1) | Persetujuan PO atas foto produk belum diputuskan                                                                       |
| Muamanah    | Sprint Planning Sprint 4 (PPL-33.1); rekap catatan Sprint 3 (PPL-31.2); mulai video branding (PPL-32.2)                                                                                       | Menyiapkan skenario demo (PPL-32.1), Appendix D dan E (PPL-31.3)                             | Konsep video masih diproses (animasi dengan rekam layar aplikasi)                                                      |
| Rizki       | PPL-12.1 selesai dan di-merge (PR sudah di-review Budi); halaman daftar dan status pesanan (PPL-12.2); laporan produk terlaris (PPL-13.1, PPL-13.2); pembagian pencarian foto produk (27 Nov) | Perbaikan bug dan tampilan frontend (PPL-30.3); uji coba alur pembayaran                     | Foto produk belum ada di backlog sehingga menunggu persetujuan PO; beban frontend padat (lebih dari dua tugas paralel) |
| Budi        | Review PR PPL-12.1; membuka jalur komunikasi bug backend ke tim (27 Nov)                                                                                                                      | Memperbaiki bug backend yang dilaporkan (PPL-30.2)                                           | Tidak ada kendala                                                                                                      |

**Stand-up 29 – 30 November 2026**

| **Anggota** | **Sudah Dijalankan**                                                                                                                                                                 | **Akan Dijalankan**                                                               | **Kendala**                                                                                                                                |
|-------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------|
| Cintya      | Menguji alur COD via kurir dan pembayaran Midtrans (PPL-30.1, 29 Nov); menanyakan tempat pengumpulan Laporan PPL (30 Nov)                                                            | Finalisasi Laporan Requirement IEEE (PPL-31.1) dan pengumpulan                    | Temuan: pembayaran Midtrans bermasalah dan alur COD via kurir ditanyakan (29 Nov), sudah ditangani; tempat pengumpulan laporan belum jelas |
| Muamanah    | Video branding versi sendiri masih diedit (PPL-32.2, 30 Nov); rekap Sprint 4 (PPL-33.3)                                                                                              | Mengirim video untuk dibandingkan dengan versi Rizki; Appendix D dan E (PPL-31.3) | Belum ada informasi tempat pengumpulan laporan                                                                                             |
| Rizki       | Menjelaskan alur COD ke tim (29 Nov); memperbaiki masalah pembayaran Midtrans dan meminta uji ulang (29 Nov); draf video branding dengan bantuan AI dan diunggah ke YouTube (30 Nov) | Menyesuaikan video bila memakai versi Muamanah; pengumpulan akhir                 | Tambahan motion graphic pada draf video belum bagus                                                                                        |
| Budi        | Perbaikan bug backend (PPL-30.2)                                                                                                                                                     | Dukungan perbaikan sampai pengumpulan akhir                                       | Tidak ada kendala                                                                                                                          |

## 4. Sprint Review (30 November 2026, Kartu PPL-33.3)

Peserta : Cintya, Muamanah, Rizki, Budi

Demo Kepada : Product Owner (Cintya)

| **Kode** | **Hasil Implementasi**                                                                                  | **Status** | **Catatan Review**                                                                                  |
|----------|---------------------------------------------------------------------------------------------------------|------------|-----------------------------------------------------------------------------------------------------|
| PPL-12   | API daftar pesanan, filter status, dan ubah status; halaman daftar dan status pesanan; pengujian (12.3) | Done       | Fitur berjalan; alur COD dan alur Midtrans tampil di indikator status pelanggan dan dashboard admin |
| PPL-13   | API ringkasan jumlah terjual dan produk terlaris per periode; halaman laporan; pengujian (13.3)         | Done       | Laporan berjalan; dikerjakan lebih dulu karena prioritas Low sempat berisiko dipotong               |

### 4.1 Hasil Kartu Pendukung dan Pekerjaan di Luar Backlog

PPL-30 (integrasi dan pengujian menyeluruh) berjalan dan temuan 29 November sudah diperbaiki. PPL-31 (laporan, rekap catatan, dan lampiran) disusun untuk dikumpulkan. PPL-32: draf video branding tersedia (versi Rizki, animasi AI) dan versi Muamanah dalam proses, tim memilih versi yang lebih baik.

Dua hal di luar backlog muncul dan memerlukan keputusan PO:

| **Item**             | **Keterangan**                                                                                                                                                                                         | **Tindak Lanjut**                                                                          |
|----------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------|
| Metode COD via kurir | Sudah berjalan; step 2 diganti menjadi "COD (Tunai)" dan status pembayaran otomatis Lunas saat admin menekan Selesai. Alur ini berbeda dari ketentuan pesanan diproses setelah Dibayar (K-05, AC-12.3) | PO memutuskan dan backlog serta AC diperbarui                                              |
| Foto produk          | Pencarian foto dibagi per kategori (27 Nov), satu foto persegi seragam per produk                                                                                                                      | Fitur tampilan dikerjakan setelah PO menyetujui; produk tanpa foto memakai kotak pengganti |

### 4.2 Umpan balik Produck Owner / Mitra

Seluruh fitur sudah diuji dan berjalan. Keputusan atas COD dan foto produk dicatat pada tindakan perbaikan (bagian 5.3).

### 4.3 Item yang Pindah (Spillover)

Tidak ada user story yang spillover; PPL-12 dan PPL-13 selesai di Sprint 4. Sprint 4 adalah sprint terakhir sehingga tidak ada sprint lanjutan. Hal yang masih perlu ditindaklanjuti sebelum pengumpulan akhir:

| **Kode** | **Item**                 | **PIC**            | **Tindak Lanjut**                                |
|----------|--------------------------|--------------------|--------------------------------------------------|
| PPL-31.1 | Laporan Requirement IEEE | Cintya             | Dikumpulkan setelah tempat pengumpulan diketahui |
| PPL-32.2 | Video branding           | Muamanah dan Rizki | Dipilih satu versi final dan diunggah            |
| \-       | Foto produk dan COD      | Cintya (PO)        | Keputusan PO dan pembaruan backlog               |

## 5. Retrospektif Sprint 4 (30 November 2026)

Diisi bersama tim berdasarkan data sprint :

- Fitur utama Sprint 4 (PPL-12 dan PPL-13) selesai, dan PPL-12.1 sudah dikerjakan lebih awal sejak Sprint 3.

- Rizki memegang hampir seluruh pekerjaan PPL-12 dan PPL-13, sedangkan Budi berfokus pada review dan perbaikan bug backend.

- Pengujian alur lengkap oleh Cintya baru berlangsung pada 29 November dan menemukan masalah pembayaran Midtrans serta pertanyaan alur COD.

- Dua hal di luar backlog (COD dan foto produk) muncul di akhir sprint.

- Informasi tempat pengumpulan laporan baru ditanyakan pada 30 November.

### 5.1 Hal yang Berjalan Baik (What Went Well)

- Seluruh user story Sprint 4 (PPL-12 dan PPL-13) selesai dan seluruh alur utama (katalog, checkout, ongkir, pembayaran, status pesanan) berjalan.

- Temuan pengujian dilaporkan langsung di \#diskusi, diperbaiki Rizki, dan diuji ulang pada hari yang sama (masalah Midtrans, 29 Nov).

- Rizki menjelaskan alur COD langkah demi langkah sehingga tim memahami alurnya dan dapat dicek di dashboard admin.

- Pembagian pencarian foto produk disusun jelas (empat anggota per kategori, satu foto persegi seragam) dan batas cakupannya dicatat: belum ada di backlog, menunggu persetujuan PO.

- Pembagian kerja backend dan frontend dijaga; PR PPL-12.1 sudah di-review sebelum Sprint 4 dimulai sehingga tidak menumpuk.

- Draf video branding sudah tersedia dan dapat dibandingkan dengan versi lain.

### 5.2 Hal yang Perlu Diperbaiki (What Could Be Improved)

- COD dan foto produk dikerjakan atau disiapkan sebelum tercatat di backlog dan acceptance criteria.

- Pengujian alur lengkap menumpuk pada 29 November, sehingga waktu perbaikan menjadi sempit.

- Tempat pengumpulan Laporan PPL belum jelas sampai hari terakhir.

- Dua versi video dikerjakan paralel dan belum final.

- Beban frontend Rizki melebihi batas dua tugas paralel.

### 5.3 Tindakan Perbaikan (Action Items Penutup)

| **No** | **Tindakan Perbaikan**                                                                                                                       | **PIC**           | **Target**   | **Bukti Verifikasi**                                             |
|--------|----------------------------------------------------------------------------------------------------------------------------------------------|-------------------|--------------|------------------------------------------------------------------|
| 1      | COD dan foto produk dicatat di Product Backlog beserta AC setelah disetujui PO; alur status COD diselaraskan dengan K-05, K-09, dan AC-12.3. | Cintya & Rizki    | Sebelum demo | Baris backlog dan AC diperbarui, keputusan tercatat di \#diskusi |
| 2      | Tempat pengumpulan Laporan PPL dikonfirmasi dan dicatat di \#diskusi; laporan dikirim terlebih dahulu meskipun belum final.                  | Muamanah & Cintya | 30 November  | Pesan konfirmasi di \#diskusi dan bukti pengumpulan              |
| 3      | Satu versi video branding dipilih sebagai versi final dan tautannya dibagikan.                                                               | Muamanah & Rizki  | 30 November  | Tautan video final di \#diskusi                                  |

## 6. Rekap Rencana vs Realisasi Sprint 4

Salin ke tab Sprint Planning (bagian Rekap Rencana vs Realisasi) dan Appendix D laporan.

| **Sprint** | **Tujuan Sprint**                          | **US Direncanakan** | **US selesai** | **Tindakan dari Retrospektif**                                                                                                    |
|------------|--------------------------------------------|---------------------|----------------|-----------------------------------------------------------------------------------------------------------------------------------|
| Sprint 4   | Manajemen pesanan, testing, dan finalisasi | 2                   | 2 (100%)       | COD dan foto produk dicatat di backlog setelah persetujuan PO; tempat pengumpulan laporan dikonfirmasi; satu versi video dipilih. |

**Rekap Detail per Kartu Pekerjaan**

| **Kartu** | **Target Rencana** | **Realisasi Akhir**                            | **Status** |
|-----------|--------------------|------------------------------------------------|------------|
| PPL-12    | Sprint 4 (28 Nov)  | Selesai (12.1 lebih awal di Sprint 3)          | Selesai    |
| PPL-13    | Sprint 4 (29 Nov)  | Selesai                                        | Selesai    |
| PPL-30    | Sprint 4 (29 Nov)  | Selesai                                        | Selesai    |
| PPL-32    | Sprint 4 (29 Nov)  | Selesai                                        | Selesai    |
| PPL-31    | Sprint 4 (30 Nov)  | Selesai (31.1 lanjutan PPL-27 dari Sprint 3)   | Selesai    |
| PPL-33    | Sprint 4 (30 Nov)  | 33.1, 33.2, 33.3 selesai                       | Selesai    |
| PPL-35    | Sprint 4 (30 Nov)  | Buffer dipakai untuk perbaikan dan pengumpulan | Selesai    |

## 7. Tindak Lanjut dari Sprint Sebelumnya (Sprint 3)

Sprint 3 (19 – 25 November) mengerjakan metode penerimaan, ongkos kirim, pembayaran Midtrans, dan arsip produk. Tindak lanjut dari Sprint 3 dan tindakan retrospektifnya dicatat di bawah.

| **Hal dari Sprint 3**                                                                                  | **Tindak Lanjut di Sprint 4**                                                                                            | **Bukti**                       |
|--------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------|---------------------------------|
| Pemesanan online sampai pembayaran (PPL-09 sampai PPL-11) selesai                                      | Dilanjutkan ke daftar dan status pesanan (PPL-12) dan pengujian alur lengkap (PPL-30)                                    | WBS PPL-12, PPL-30              |
| Tindakan retrospektif 1: skenario pembayaran gagal dan kedaluwarsa diuji bersamaan dengan pengembangan | Alur pembayaran dan COD diuji Cintya pada 29 November dan temuan Midtrans diperbaiki dan diuji ulang pada hari yang sama | \#diskusi, kartu pengujian Jira |
| Tindakan retrospektif 2: kontrak API disepakati tertulis dan key memakai akun tim di .env              | Tidak ada catatan penggunaan key pribadi di \#diskusi selama Sprint 4; key tetap di .env                                 | \#diskusi, repositori GitHub    |
| PPL-12.1 dikerjakan lebih awal oleh Rizki                                                              | PR sudah di-review dan di-merge sehingga Sprint 4 dimulai dengan API pesanan siap                                        | Riwayat PR GitHub               |
| PPL-27 (draf Laporan Requirement) dilanjutkan                                                          | Difinalisasi melalui PPL-31.1                                                                                            | WBS PPL-31.1                    |
| Konsep video belum final (syuting atau animasi)                                                        | Draf video animasi dengan bantuan AI dibuat dan diunggah (30 November); versi lain masih disunting                       | Tautan YouTube di \#diskusi     |

## 8. Bukti Pelaksanaan Sprint (Evidences & Artifacts)

- Agile Board Jira : <https://rizkipratamasunarko.atlassian.net/jira/software/projects/PPL/boards/4/backlog>

- Repositori Github : <https://github.com/rizkisunarko/E-Commerce-UMKM-Toko-Abah.git>

- Riwayat commit dan PR Sprint 4 (Kanal Discord) : <https://discord.com/channels/1565614056445055058/1567819275992039455>

- Catatan Stand-up (26 - 28 dan 29 - 30 November) di \#diskusi : <https://discord.com/channels/1565614056445055058/1565614057036193796>

- Desain Prototipe UI/UX (Stitch), kasir, riwayat, katalog, dan checkout (PPL-22) : <https://stitch.withgoogle.com/projects/1713106232600797796>

- Screenshot board Jira per 30 November 2026 (Seluruh sprint berstatus Done):

![Gambar 8.1](images/media/image1.png)

Gambar 8.1 Berikut hasil yang sudah di selesaikan di sprint jira

- Screnshot \#github-notif dan \#board-notif

![Gambar 8.2](images/media/image2.png)

Gambar 8.2 Berikut Sreenshot \#github-notif

![Gambar 8.3](images/media/image3.png)

Gambar 8.3 Berikut Screenshot \#board-notif

- Berkas catatan ini : docs/catatan-sprint/sprint-4.md

## 9. Cara Menyimpan Catatan

1.  Simpan berkas di docs/catatan-sprint/sprint-4.md

2.  Buat branch dari tombol Create branch pada karu Jira (atau feature/PPL-33-catatan-sprint-4), commit \[PPL-33\] isi sprint review, retrospektif, dan rekap Sprint 4, lalu buka pull request dan minta review.

3.  Pastikan kunci Jira kartu seremoni (PPL-33, atau key subtask PPL-33.1, PPL-33.3) dipakai pada commit agar tertaut ke kartu.

4.  Pada 30 November, lengkapi bagian 3, 4, 5, 6, dan 7, lalu perbarui pull request dan pindahkan kartu PPL-29 ke Done.
