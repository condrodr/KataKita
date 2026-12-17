# Database pembelajaran KataKita

Gunakan Supabase PostgreSQL 15+ dengan Auth. Untuk instalasi baru, jalankan `schema.sql` lalu `seed-levels.sql` atau seed materi pilihan. Pada database yang sudah menggunakan skema lama, lewati kedua langkah itu. Jalankan `migrations/20261217000100_learning.sql` sekali melalui SQL Editor sebagai pemilik database. Migrasi mengasumsikan nama constraint `levels_id_check` dari skema awal. Seluruh migrasi berjalan dalam satu transaksi.

## Materi dan soal

Urutkan anak setiap induk berdasarkan `position` mulai dari 1. Jalur belajar mengikuti levels → chapters → units → lessons → activities → questions. A0 adalah tahap persiapan internal. Katalog themes → vocabulary tetap digunakan. Buat satu aktivitas per kata atau topik untuk menggunakannya kembali di beberapa pelajaran. Masukkan dialog, teks cerita atau sumber audio ke `activities.content`, misalnya `{"lines":[{"speaker":"Kiki","en":"Hi!","id":"Hai!"}]}`.

Isi materi melalui SQL atau backend tepercaya. Chapter, unit, lesson dan topik grammar baru berstatus draf. Semua aktivitas dan soal mengikuti publikasi pelajaran dan induknya. Sebelum publikasi, cek bahwa kosakata dan grammar terkait sudah terbit dan setiap soal memiliki kunci. Topik grammar bisa terbit sendiri. Jangan taruh kunci atau penjelasan jawaban di kolom publik.

Gunakan ID soal dan pelajaran baru untuk revisi yang mengubah penilaian atau keterampilan yang diukur. Arsipkan versi lama dengan published=false. Riwayat nilai tetap ada, sedangkan skill_progress hanya menghitung soal yang masih terlihat. Kosakata yang telah dirujuk dilindungi foreign key, jadi gunakan published=false untuk mengarsipkannya.

## Progres peserta

Peserta mengikuti identitas auth.users tanpa perlu baris profiles. Pengunjung dapat membaca materi terbit. Akun terautentikasi bisa menyimpan penanda aktivitas melalui insert ke lesson_bookmarks dengan activity_id saja. Ambil saved_at terbaru untuk melanjutkan belajar. Hapus penanda jika tidak diperlukan lagi. Membuka aktivitas tidak membuat peserta lulus.

Setiap pelajaran yang dinilai perlu minimal satu soal. Kirim semua jawaban satu pelajaran sekaligus sebagai objek ID soal ke string. Pilihan ganda dapat memakai ID opsi, susun huruf dan kalimat memakai hasil rangkaian. Kunci katakita_private.answer_keys.accepted berupa array alternatif teks. Pemeriksaan mengabaikan kapital dan spasi tepi. Sertakan variasi tanda baca yang diterima secara eksplisit.

```js
// Simpan attemptId yang sama saat mengirim ulang karena gangguan koneksi.
const attemptId = crypto.randomUUID()
const { data, error } = await supabase.rpc('submit_lesson', {
  p_lesson: 'l',
  p_attempt: attemptId,
  p_answers: { q: 'is', v: 'friend' }
})
```

ID contoh mengikuti fixture di scripts/test-learning-db.mjs. Percobaan baru menggunakan UUID baru. Pengiriman ulang UUID yang sama mengembalikan hasil pertama. Nilai lulus mengikuti pass_percent pelajaran, default 80. Untuk melihat umpan balik, baca question_results dengan filter attempt_id. Riwayat ada di lesson_attempts, ringkasan di lesson_progress. skill_progress memisahkan kosakata dan grammar per jenis soal. Isi vocabulary_id atau grammar_id pada setiap soal yang ingin diukur. Jadwal review awal memakai 1 hari setelah kesalahan atau 3 hari setelah jawaban benar. Ini belum merupakan algoritma pengulangan adaptif penuh.

## Pengujian lokal

Dari direktori KataKita jalankan perintah berikut. Skrip membuat database PGlite sementara dengan simulasi peran dan identitas Auth, tanpa membaca .env atau menghubungi Supabase.

```sh
npm install --prefix node_modules/.db-test --ignore-scripts @electric-sql/pglite@0.6.3
node scripts/test-learning-db.mjs
```

Migrasi tidak mengimpor progres lokal browser. Nilai terbaik per tema lama tidak memuat jawaban per soal. UI perlu dihubungkan ke RPC dan view sebelum data baru muncul.
