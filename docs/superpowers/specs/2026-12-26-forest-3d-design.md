# Hutan 3D

## Tujuan
Pemain melihat kartu yang dimainkannya tumbuh menjadi hutan. Birch memunculkan birch 3D, dan setiap hare tambahan memunculkan satu hare lagi di pohonnya.

## Pendekatan
- **Pajangan terpisah (dipilih pemilik proyek):** permainan tetap di papan kartu; 3D hanya menampilkan hutan.
- Tempat bermain 3D: lebih hidup, tetapi memilih slot dan membayar jadi lebih rumit, terutama di HP.

## Rancangan
- Tampilan "3D forest" terpisah dari papan, dibuka lewat tombol, dan bisa menampilkan hutan setiap pemain.
- Diorama low-poly yang bisa diputar dan di-zoom. Klik pohon atau hewan untuk melihat kartunya.
- Atas: di dahan. Bawah: di tanah depan pohon. Kiri/kanan: di samping batang. Kelelawar dan serangga terbang melayang.
- Satu kartu menghasilkan satu model, tanpa angka jumlah.
- Pohon yang sudah ada tidak berpindah saat pohon baru ditanam. Sapling tampil sebagai pohon muda yang sama untuk semua spesies, jadi spesiesnya tetap rahasia.
- Data berasal dari `GameView`, jadi aturan permainan dan server tidak berubah.

- Tanah awalnya gersang dan retak. Setiap pohon yang ditanam menambah rumput di sekitarnya dan menyambungkannya ke pohon terdekat, jadi hutannya punya satu padang rumput yang makin luas (`meadow.ts`). Pohon berdiri di pola sarang lebah yang agak acak, ring demi ring, supaya tidak pernah ada tanah gersang yang terkurung di tengah hutan.
- Setiap pemain punya pulau sendiri, dan semua pulau berada di satu jurang berkabut. Pulau yang dikunjungi ada di depan, pulau lain terlihat di belakangnya. Klik pulau, label nama, atau tombol nama pemain untuk terbang ke sana. Pohon baru di pulau lain terlihat tumbuh dari kejauhan.
- Pembeda antarpulau (`biomes.ts`): warna tanah, rumput, dan kerikil, panji bernama di depan hutan, label nama di atas pulau lain, dan garis warna di tombol pemain. Bioma ditentukan oleh urutan duduk, jadi semua pemain melihat warna yang sama. Warna pohon dan hewan tidak diubah, supaya spesiesnya tetap dikenali.
- Gua pemain berdiri di belakang pohon pertama. Satu kartu di gua tampil sebagai sepasang mata (paling banyak 10 pasang); isi kartunya tetap rahasia.
- Ukuran hewan mengikuti urutan ukuran aslinya, dengan rentang yang dipersempit supaya semut tetap terlihat. Hewan yang sangat kecil bisa diklik dari dekatnya.
- Semua yang baru muncul dengan animasi: tumbuhan tumbuh dari tanah, hewan darat berjalan atau melompat masuk, yang bersayap terbang masuk.
- Setelah itu hutan terus hidup: tumbuhan bergoyang kena angin; hewan darat diam, berjalan sebentar, lalu kembali; burung dan kupu-kupu hinggap, terbang, dan sebagian turun ke tanah; kelelawar dan serangga terbang melayang. Di sisi pohon yang penuh, hewan tetap di tempatnya.

## Keputusan pembangun
- Gerak dihitung oleh fungsi murni di `motion.ts` (waktu masuk, pose keluar), jadi bisa dites tanpa WebGL. Model tidak punya rangka: kaki, sayap, dan ranting ditekuk di vertex shader (`moving-material.ts`).
- Burung punya model kedua dengan sayap terbentang, dimuat saat pertama kali terbang.
- Hutan hanya digambar terus selama terlihat di layar. HP digambar sekitar 30 kali per detik. Dengan setelan "kurangi gerakan", semuanya langsung tampil dan diam.
- Pulau duduk melingkar menghadap ke luar (`archipelago.ts`), seperti pemain di meja. Lingkarannya melebar saat hutan membesar, dan kamera ikut bergeser bersama pulaunya.
- Pulau dipisahkan jurang berkabut, bukan laut. Tepi tiap pulau tidak beraturan dan berbeda per kursi (`outline.ts`): pengali jarak per arah yang selalu minimal 1, jadi hutan selalu muat dan bentuknya tetap dikenali saat membesar. Tebing dan puncak batu rendah ada di `cliffs.ts`; kabut di `mist.ts` hanya satu bidang datar, dan tebing memudar ke warna kabut yang sama.
- `island.ts` mengurus satu pulau dengan koordinatnya sendiri; `world.ts` mengurus kamera, cahaya, jurang, dan klik. Pulau yang jauh memakai model ringan, bergerak 10 kali per detik, dan tidak menggambar helai rumput. Bayangan hanya ada di pulau yang dikunjungi.
- Model dibuat lewat kode dengan three.js, dimuat hanya saat tampilan 3D dibuka.
- Semua 57 spesies punya model, disusun dari beberapa keluarga bentuk (hewan berkaki empat, burung, kelelawar, jamur, dan lainnya).
- Model detail dibuat dari ciri spesies aslinya, bukan dari ilustrasi kartu. Tersedia untuk semua spesies base set (hare punya 3 pose); bentuk sederhana hanya dipakai sebagai cadangan. Sapling dan gua juga punya model detail.
- Model detail disimpan sebagai file dalam dua versi. Hutan memakai versi ringan, dan versi penuh dimuat saat kamera mendekat. Jika file gagal dimuat, bentuk sederhana yang tampil.
- Jika WebGL tidak tersedia, papan kartu tetap menampilkan hutan yang sama.

## Di luar cakupan
Bermain langsung di 3D, animasi dengan rangka tulang, dan ekspansi.
