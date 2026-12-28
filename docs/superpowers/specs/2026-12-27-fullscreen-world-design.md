# Dunia 3D layar penuh: desain

Status: disetujui 27 Desember 2026. [Rencana pengerjaan](../plans/2026-12-27-fullscreen-world.md) juga disetujui dan sudah dikerjakan di branch `feat/playable-base-game`.

Tanda **(usul)** berarti keputusan perancang yang belum kamu tegaskan sendiri.

## Tujuan

Bermain terasa seperti berada di dalam dunia hutan, bukan melihatnya lewat bingkai. Dunia 3D adalah layarnya, dan semua UI melayang di atasnya. Setiap aksi pemain jadi momen yang ditonton bersama.

**Bukan tujuan:** ekspansi, chat, suara, melihat apa yang sedang dipertimbangkan pemain lain, dan pemutaran ulang seluruh game.

**Gagal kalau:** kamera terasa direbut saat orang sedang menjelajah, kartu sulit dibaca, game tidak bisa dimainkan tanpa 3D, atau isi tangan pemain bocor.

## Layar

Sketsa menunjukkan tata letak dan alur. Pohon, pulau, dan kartu memakai model dan gambar yang sudah ada. Ukuran kotak dan huruf mengikuti layar 8–11, juga untuk layar 1–7.

![Layar 1 sampai 6](2026-12-27-fullscreen-world/screens-1-6.png)
![Layar 7](2026-12-27-fullscreen-world/screen-7.png)
![Layar 8 sampai 11](2026-12-27-fullscreen-world/screens-8-11.png)

### Kabut (1)
- Menutup layar saat masuk dan keluar room, dan terbuka setelah gambar pertama dunia baru selesai.
- Tidak muncul saat host menekan Start: lobby dan game memakai dunia yang sama.
- **(usul)** Kalau 3D gagal dimuat, kabut terbuka ke tampilan kartu.

### Lobby (2, 7)
- Dunia memenuhi layar. Navbar tanpa latar. Panel room melayang dan bisa dilipat; di HP naik dari bawah.
- Pengaturan yang sudah ada tetap: kursi, siapa yang boleh masuk, waktu per giliran, ekspansi (terlihat, belum bisa dipilih).
- Baru: **Points during the game**, Shown atau Hidden. Hanya host yang mengubah, terkunci setelah mulai. **(usul)** Bawaan: Shown.

### Giliran dan kamera bebas (3)
- Kartu tangan selalu di bawah, di mana pun kamera berada.
- Kamera bisa digeser, diputar, dan diperbesar ke seluruh dunia. Nama pemain di bar atas membawa kamera ke pulaunya.

### Ambil kartu (4)
- Deck dan clearing ada di pulau baru di tengah lingkaran pemain.
- **Draw cards** membawa kamera ke tengah. Pemain memilih dua kartu dari deck atau clearing, bebas dicampur; kartunya terbang ke tangan dan kamera pulang.
- **Back** hanya tersedia sebelum kartu pertama diambil, karena isi deck sudah terlihat setelahnya.

### Tanam (5)
- Tarik kartu ke tanah, atau ketuk kartu lalu ketuk tempatnya. Kartu yang terbelah dua atau bisa jadi sapling menanyakan cara memainkannya lebih dulu.
- Setelah itu pilih kartu pembayaran di tangan. Aksi baru jadi saat pembayarannya lengkap; sebelum itu bisa dibatalkan.
- **(usul)** Pohon jatuh di titik rapi yang terdekat, bersebelahan dengan hutan yang ada, supaya rumput selalu menyambung tanpa bolong.
- Kartu masuk ke tanah, lalu objek 3D-nya tumbuh di titik itu. Kartu pembayaran terbang ke clearing.

### Tampilan kartu (6)
- Kamera naik ke atas pulau dan pohon berganti jadi kartu asli yang tajam dan bisa dibaca.
- Terbuka otomatis saat memainkan kartu yang menempel di pohon, dengan sisi kosong yang ditandai. Bisa dibuka dan ditutup kapan saja.
- Ini juga tampilan cadangan untuk perangkat tanpa 3D.

### Poin dan log (8, 9, 11)
- **Shown:** hanya total, untuk semua pemain, di bar atas dan papan nama pulau.
- **Hidden:** tidak ada total sampai game selesai. **(usul)** Termasuk total sendiri. Server tidak mengirim angkanya.
- Tombol **Log** membuka panel kecil, yang terbaru di atas. Di HP panelnya naik dari bawah.

### Pengaturan grafik

![Menu Graphics](2026-12-27-fullscreen-world/screen-13.png)

Tombol **Graphics** ada di bar atas, di lobby dan di game; di HP berupa ikon. Pengaturannya tersimpan di perangkat itu, bukan di room, jadi tidak memengaruhi pemain lain.

- **Quality:** Auto, Low, Medium, High. **(usul)** Bawaan: Auto. Auto menurunkan detail kalau gambar melambat, dan menunjukkan tingkat yang sedang dipakai.
- **Frame rate:** 30, 60, No limit. **(usul)** Bawaan: 60 di desktop, 30 di HP supaya baterai awet dan HP tidak panas.
- **Show frame rate (usul):** angka fps kecil di layar. Bawaan: mati.

| | Low | Medium | High |
|---|---|---|---|
| Ketajaman gambar (paling banyak) | 1x | 1,5x | 2x |
| Bayangan | Kasar, 4 kali per detik | Sedang, 11 kali per detik | Halus, 30 kali per detik |
| Model detail | Hanya yang sangat dekat | Dekat | Lebih jauh |
| Butiran salju, winter 1 / 2 | 250 / 600 | 500 / 1.200 | 900 / 2.200 |

- **Yang tidak pernah berkurang (usul):** pohon, hewan, warna, nama, kartu, dan lama adegan. Tingkat grafik tidak boleh mengubah informasi permainan.
- **Aturan Auto (usul):** turun satu tingkat kalau laju gambar di bawah 80% dari batasnya selama 3 detik. Naik lagi setelah 20 detik lancar. Kalau setelah naik melambat lagi, tetap di tingkat rendah sampai halaman dimuat ulang, supaya gambarnya tidak naik turun terus.
- Perubahan tingkat tidak terjadi di tengah adegan bersama atau hitung skor.
- **Masih berat di Low:** muncul saran sekali untuk memakai **Cards view**. Selama Cards view terbuka, dunia 3D di belakangnya berhenti digambar.

## Kamera bersama (12)

![Layar 12](2026-12-27-fullscreen-world/screen-12.png)

1. **Berpikir:** semua pemain bebas menjelajah. Tidak ada tanda apa pun tentang kartu yang sedang dipertimbangkan.
2. **Aksi jadi:** kamera semua pemain terbang ke tempat kejadian, dengan keterangan singkat seperti "Elm plants a Birch". Selama adegan, kamera tidak bisa digeser.
3. **Selesai:** **(usul)** kamera setiap orang kembali ke posisi sebelum adegan.

| Aksi | Jadi ketika | Yang ditonton | Lama kira-kira |
|---|---|---|---|
| Menanam atau memainkan kartu | Pembayaran lengkap dan dikirim | Kartu masuk tanah, objek tumbuh | 4 detik |
| Ambil kartu | Kartu kedua diambil, atau hanya satu yang bisa diambil | Dua kartu terbang ke pulau pemain itu | 3 detik |
| Efek kartu (main gratis, kartu ke gua) | Pilihannya dikirim | Tempat efek itu terjadi | 3 detik |
| Kartu winter terbuka | Server membukanya dari deck | Pulau tengah, lalu salju menyebar | 4 detik |
| Waktu habis | Server mengakhiri giliran | Kartu yang terambil otomatis | 3 detik |

Aturan tambahan **(usul)**:
- **Rahasia tetap rahasia:** kartu dari deck dan sapling terlihat tertutup bagi pemain lain. Kartu dari clearing terlihat terbuka.
- **Yang sedang memegang kartu:** pilihannya tidak hilang selama adegan. Kartu tangan tetap bisa dilihat.
- **Beberapa aksi beruntun:** diputar berurutan. Kalau tertinggal lebih dari tiga, hanya yang terakhir diputar dan sisanya langsung tampil; Log mencatat semuanya.
- **Baru membuka game:** hanya aksi terakhir yang diputar.
- **Batas waktu:** giliran yang dimulai setelah sebuah aksi mendapat tambahan lima detik, supaya adegan tidak memakan waktu berpikir.
- **Sedang di tampilan kartu:** adegannya diputar di tampilan kartu.
- **Kurangi animasi aktif:** kamera langsung berpindah tanpa terbang, dan objek langsung muncul.

**Batas kebersamaan:** browser sekarang bertanya ke server setiap 3 detik, jadi pemain bisa melihat aksi yang sama dengan selisih sampai 3 detik. Selama layar game terlihat, selangnya jadi 1 detik. Ini cukup untuk terasa bersama tanpa menambah koneksi langsung (WebSocket).

## Musim dingin (13)

![Tahap musim dingin](2026-12-27-fullscreen-world/winter.png)

Contoh gerak: [winter.gif](2026-12-27-fullscreen-world/winter.gif)

Setiap kartu winter yang terbuka mengubah seluruh dunia, untuk semua pemain. Saljunya bertahan sampai hitung skor selesai, dan hilang saat board akhir dibuka.

| Kartu | Teks | Dunia 3D |
|---|---|---|
| Winter 1 | Winter is getting closer | Salju tipis turun. Tanah, pucuk pohon, dan puncak tebing mulai memutih. Cahaya sedikit lebih dingin. |
| Winter 2 | Winter is almost here | Salju lebat tertiup angin. Tanah putih, pohon bertopi salju, langit lebih kelabu. |
| Winter 3 | Winter is here | Badai salju menutup seluruh layar. Game selesai dan hitung skor dimulai dari balik badai. |

- **Adegannya (usul):** ini ditonton bersama seperti aksi lain, dan diputar sebelum kartu pengganti terbang ke tangan. Kamera ke pulau tengah, kartu winter terbuka dari deck, lalu salju menyebar dari tengah ke semua pulau. Sekitar 4 detik.
- **Teks:** besar, tanpa kotak, memakai huruf judul game. Di winter 1 dan 2 muncul perlahan di bawah layar, lalu hilang bersama akhir adegannya.
- **Badai:** sekitar 6 detik. Semua UI ikut tertutup, termasuk kartu tangan. Layar putih hening sekitar satu detik, lalu "Winter is here" muncul perlahan di tengah, bertahan sebentar, dan hilang bersama badai. Tidak ada teks lain.
- **Tetap terbaca (usul):** warna daun, hewan, dan tanaman tidak berubah. Salju hanya menempel di atasnya dan tidak pernah menutupi kartu, angka, atau tombol selain saat badai. Kupu-kupu, kelelawar, dan hewan lain tetap ada, karena kartunya masih bernilai.
- **Tampilan kartu:** tanah di bawah kartu ikut memutih, kartunya tidak.
- **Penanda (usul):** "Winter 1 of 3" selalu terlihat di bar atas.
- **Pohon baru:** yang ditanam setelah winter langsung ikut bersalju, dan rumputnya tumbuh di bawah salju.
- **Membuka game di tengah jalan:** dunia langsung tampil sesuai jumlah winter, tanpa memutar ulang adegannya.
- **Dua winter dalam satu pengambilan:** digabung jadi satu adegan yang langsung ke tahap terakhir.
- **Butiran salju:** jumlahnya mengikuti pengaturan grafik.
- **Kurangi animasi:** tanah dan pohon langsung memutih tanpa salju yang bergerak. Badai menjadi layar putih yang memudar.

## Hitung skor akhir (10)

![Hitung skor akhir](2026-12-27-fullscreen-world/final-count.png)

Contoh gerak: [final-count.gif](2026-12-27-fullscreen-world/final-count.gif). Layar ini menggantikan layar 10 di sketsa sebelumnya.

1. Kartu winter ketiga terbuka dan badai salju menutup layar: "Winter is here".
2. Badai reda dan semua pulau terlihat, tertutup salju. Satu kelompok dihitung serentak untuk semua pemain: objeknya menyala dan melompat, angkanya naik, bar memanjang.
3. Urutan **(usul)**: gua, pohon, atas pohon, bawah pohon, samping pohon. Poin set kupu-kupu masuk ke atas pohon.
4. Jeda sebelum kelompok terakhir ("One left"), lalu kelompok itu dihitung lebih lambat.
5. Kamera terbang ke pulau pemenang. **(usul)** Saljunya mencair dan hutannya kembali hijau. Kalau seri, semua pulau pemenang ditampilkan dan kemenangan dibagi.
6. Tabel per kelompok dan total, dengan **New room**, **View final boards**, dan **Replay**.
7. **View final boards** menutup tabel dan menampilkan board akhir semua pemain tanpa salju, dengan rumput dan cahaya seperti sebelum winter.
   - Kamera bebas, nama pemain di bar atas membawa kamera ke pulaunya, dan **Cards view** tetap bisa dipakai.
   - Total setiap pemain terlihat, juga di room dengan poin Hidden.
   - **Back to results** kembali ke tabel. **(usul)** Kartu tangan tidak tampil, karena permainan sudah selesai.
   - Kalau kurangi animasi aktif, saljunya langsung hilang tanpa proses mencair.

- Sekitar 30 detik dari badai sampai tabel, tanpa menghitung waktu melihat board akhir. **Skip** hanya berlaku untuk layar sendiri.
- Yang tidak hadir menontonnya saat pertama kali membuka game.
- Kalau kurangi animasi aktif, langsung ke tabel.

## Pilihan cara membangun

- **A. Satu dunia per room (dipakai):** lobby dan game berbagi dunia 3D, jadi Start tidak memuat ulang. Beranda punya dunianya sendiri.
- **B. Satu dunia untuk seluruh situs:** beranda ke room juga tanpa memuat ulang, tapi halaman login dan belajar main ikut menanggung beban 3D.
- **C. Dunia baru tiap layar:** paling sederhana, tapi kabut juga muncul saat game mulai.

## Yang berubah di sistem

- **Database:** migrasi baru menambah pengaturan poin di `games`. Game lama dianggap Shown.
- **Aturan game:** setiap pohon menyimpan titik tanamnya. Pohon dari game lama tetap di tempatnya sekarang.
- **Pandangan pemain:** server mengirim kejadian terstruktur (siapa, aksi apa, di mana, kartu mana yang boleh terlihat) untuk adegan. Log sekarang hanya teks, jadi tidak cukup. Dua kartu dalam satu pengambilan digabung menjadi satu kejadian.
- **Skor:** rincian per kelompok dikirim hanya setelah game selesai.
- **Dunia 3D:** tahap salju dan badai, pulau tengah, kamera bebas, kartu di dunia, adegan bersama, dan sinyal "selesai digambar" untuk kabut. Jarak antarpulau bertambah supaya pulau tengah muat.
- **Dipakai ulang:** main sebagai tamu, batas waktu, beranda, daftar room, belajar main, login, model 3D, dan gambar kartu.

## Cara memeriksa

- Tes aturan: titik tanam selalu menyambung, game lama tetap terbuka, dan jumlah kelompok selalu sama dengan total.
- Tes kerahasiaan: tidak ada kartu deck, sapling, atau total tersembunyi di data untuk pemain lain.
- Tes musim dingin: tahap salju selalu mengikuti jumlah kartu winter, juga setelah halaman dimuat ulang.
- Tes kamera: bebas saat berpikir, terkunci saat adegan, kembali setelahnya, dan antrean aksi beruntun.
- Tes grafik: laju gambar mengikuti batasnya di layar 60, 90, dan 120 Hz, dan Auto turun serta naik sesuai aturannya.
- Dicoba di browser dengan dua pemain, desktop dan ukuran HP, termasuk tanpa 3D dan dengan kurangi animasi.
