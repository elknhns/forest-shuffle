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
- Pohon yang sudah ada tidak berpindah saat pohon baru ditanam. Sapling tampil sebagai tunas dan spesiesnya tetap rahasia.
- Data berasal dari `GameView`, jadi engine dan server tidak berubah.

## Keputusan pembangun
- Model dibuat lewat kode dengan three.js, dimuat hanya saat tampilan 3D dibuka.
- Semua 57 spesies punya model, disusun dari beberapa keluarga bentuk (hewan berkaki empat, burung, kelelawar, jamur, dan lainnya).
- Model detail dibuat dari ciri spesies aslinya, bukan dari ilustrasi kartu. Tersedia untuk semua spesies base set (hare punya 3 pose); bentuk sederhana hanya dipakai untuk sapling dan sebagai cadangan.
- Model detail disimpan sebagai file dalam dua versi. Hutan memakai versi ringan, dan versi penuh dimuat saat kamera mendekat. Jika file gagal dimuat, bentuk sederhana yang tampil.
- Jika WebGL tidak tersedia, papan kartu tetap menampilkan hutan yang sama.

## Di luar cakupan
Bermain langsung di 3D, animasi hewan yang rumit, dan ekspansi.
