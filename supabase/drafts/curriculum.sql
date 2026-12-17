-- Kilinggo editorial draft. Run explicitly in Dev, never as an automatic migration.
-- Existing IDs retain their edits. A conflicting position aborts the entire transaction.
begin;
create temporary table plan (
 level_id text, pos int, title text, topic text, words text, pattern text, practice text, goal text,
 id text generated always as (lower(level_id)||'-c'||lpad(pos::text,2,'0')) stored primary key
) on commit drop;
insert into plan(level_id,pos,title,topic,words,pattern,practice,goal) values
('A0',1,'Huruf dan bunyi','Nama dan ejaan','name, letter, spell, repeat, please','How do you spell …?','Mendengarkan ejaan nama','Mengeja nama sendiri dan meminta pengulangan'),
('A0',2,'Sapaan pertama','Bertemu dan berpisah','hello, hi, good morning, goodbye, see you','I’m … / You’re …','Memilih sapaan sesuai waktu','Menyapa teman baru dan berpamitan'),
('A0',3,'Kenalan dengan Kiki','Identitas diri','from, city, student, friend, teacher','I am, you are, she is','Mengenali asal dan peran pembicara','Memperkenalkan nama, asal, dan pekerjaan dalam tiga kalimat'),
('A0',4,'Angka di sekitarku','Benda dan jumlah','one, two, three, pen, book, bag','One book / two books','Mencocokkan jumlah dengan gambar','Menyebutkan jumlah tiga jenis benda'),
('A0',5,'Isi tas sekolah','Benda tunggal','pencil, eraser, ruler, apple, umbrella','A, an, dan the','Membedakan benda baru dan benda yang sudah disebut','Menjelaskan dua benda di tas lalu menyebutnya kembali'),
('A0',6,'Warna dan bentuk','Benda dekat dan jauh','red, blue, round, square, this, those','This is … / Those are …','Memilih benda sesuai petunjuk','Menunjukkan benda dekat dan jauh beserta warnanya'),
('A0',7,'Apa kabarmu?','Perasaan dan kondisi','happy, tired, hungry, thirsty, fine','I am … / Are you …?','Mengenali perasaan dari dialog','Menanyakan kabar dan menjawab dengan kondisi diri'),
('A0',8,'Keluargaku','Orang terdekat','mother, father, sister, brother, parents','My, your, his, her','Menghubungkan foto dengan pemiliknya','Mengenalkan dua anggota keluarga dan nama mereka'),
('A0',9,'Kegiatan sederhana','Kata kerja dasar','eat, drink, read, play, sleep','I + kata kerja / I am + sifat','Membedakan keadaan dan tindakan','Menyampaikan satu kondisi dan dua kegiatan'),
('A0',10,'Tantangan perkenalan','Mengulang sapaan dan identitas','hello, name, from, family, happy','Tanya jawab dengan be','Memahami profil teman baru','Melakukan percakapan empat giliran tanpa melihat contoh'),
('A1',1,'Rutinitas pagi','Kebiasaan harian','wake up, get up, brush my teeth, have breakfast, leave','I wake up / She wakes up','Mengurutkan kegiatan pagi','Menceritakan tiga kebiasaan diri dan satu kebiasaan teman'),
('A1',2,'Makanan dan minuman','Menu sarapan','rice, bread, eggs, milk, a glass of','Some, a, dan an','Memilih isi pesanan','Memesan makanan dan minuman dengan jumlah yang tepat'),
('A1',3,'Rumahku','Ruangan dan perabot','bedroom, kitchen, bed, desk, chair','There is / There are','Mengenali ruangan dari deskripsi','Mendeskripsikan isi kamar dalam tiga kalimat'),
('A1',4,'Di sekitar rumah','Posisi dan lokasi','park, shop, school, next to, opposite','Where is …? / It’s near …','Membaca peta sederhana','Menjelaskan posisi dua tempat kepada teman'),
('A1',5,'Jam dan jadwal','Waktu dan hari','morning, noon, Monday, weekend, half past','At, on, dan in untuk waktu','Membaca jadwal kelas','Menyepakati hari dan jam bertemu'),
('A1',6,'Hobi favorit','Waktu luang','swim, draw, cook, read, cycle','Like / don’t like + -ing','Mencocokkan orang dengan hobinya','Menjelaskan dua hobi dan menanyakan hobi teman'),
('A1',7,'Orang dan pekerjaan','Profesi sehari-hari','nurse, driver, teach, work, office','Do dan does dalam pertanyaan','Menebak profesi dari rutinitas','Mewawancarai teman tentang pekerjaan keluarganya'),
('A1',8,'Sedang apa?','Kegiatan saat ini','wait, walk, talk, sit, write','Am, is, are + -ing','Membedakan kebiasaan dan kegiatan sekarang','Menggambarkan tiga orang dalam satu foto'),
('A1',9,'Belanja di pasar','Harga dan jumlah','price, kilo, bottle, cheap, change','How much / How many','Mencatat harga dan jumlah barang','Menanyakan harga dan membeli dua jenis barang'),
('A1',10,'Pergi ke kota','Pilihan transportasi','bus, train, ticket, ride, stop','Can dan can’t','Menemukan transportasi yang tersedia','Meminta bantuan untuk mencapai tujuan'),
('A1',11,'Akhir pekan lalu','Pengalaman singkat','yesterday, visited, went, saw, stayed','Was, were, dan simple past','Mengurutkan kejadian kemarin','Menceritakan akhir pekan dalam tiga kalimat'),
('A1',12,'Rencana liburan','Rencana dekat','tomorrow, next week, visit, pack, travel','Be going to','Memahami rencana perjalanan','Menjelaskan tujuan dan waktu keberangkatan'),
('A1',13,'Tantangan sehari-hari','Mengulang rutinitas dan rencana','usually, now, yesterday, tomorrow, together','Membedakan waktu kejadian','Membaca pesan dari teman','Membalas pesan dengan kebiasaan, pengalaman, dan rencana'),
('A2',1,'Berbagi tugas rumah','Pekerjaan rumah','tidy up, wash up, take turns','Adverbia frekuensi','Membandingkan rutinitas keluarga','Menyusun jadwal tugas bersama'),
('A2',2,'Memilih barang','Belanja dan pembayaran','discount, receipt, fit','Comparative dan superlative','Membaca dua penawaran','Memilih produk dan memberi dua alasan'),
('A2',3,'Mencari jalan','Petunjuk arah','turn left, go past, corner','Kalimat perintah dan could you','Mengikuti arahan dari stasiun','Memberi petunjuk menuju hotel'),
('A2',4,'Di restoran','Pesanan dan preferensi','order, menu, bill','Would like dan any','Mengonfirmasi pesanan','Memesan dan meminta perubahan menu'),
('A2',5,'Ketika kurang sehat','Gejala dan kebiasaan','cough, rest, feel better','Should dan have to','Memahami percakapan tentang kondisi tubuh','Menjelaskan keluhan dan menanggapi saran'),
('A2',6,'Perjalanan pertama','Pengalaman perjalanan','ever, never, abroad','Present perfect untuk pengalaman','Memahami cerita perjalanan','Bertukar pengalaman dan menanyakan waktu kejadian'),
('B1',1,'Cerita yang tak terduga','Urutan kejadian','while, suddenly, eventually','Past continuous dan simple past','Menentukan latar sebuah kejadian','Menulis cerita dengan awal, masalah, dan akhir'),
('B1',2,'Belajar keterampilan','Pendidikan','practice, improve, give up','For dan since','Membaca profil pembelajar','Menceritakan perkembangan kemampuan'),
('B1',3,'Kerja tim','Proyek dan tanggung jawab','deadline, task, agree on','First conditional','Menyusun rencana cadangan','Membagi tugas dan menjelaskan konsekuensi'),
('B1',4,'Kebiasaan ramah lingkungan','Lingkungan','reduce, waste, reuse','Passive voice dasar','Mengikuti proses daur ulang','Menjelaskan tahapan suatu proses'),
('B1',5,'Kabar dari teman','Media dan informasi','report, mention, explain','Reported speech','Membandingkan pesan asli dan ringkasan','Menyampaikan kembali kabar secara akurat'),
('B1',6,'Pilihan sulit','Pendapat dan keputusan','option, benefit, drawback','Second conditional','Menimbang dua sudut pandang','Memberi rekomendasi dengan alasan dan pengandaian'),
('B2',1,'Mengajukan ide','Usaha dan inovasi','pitch, demand, viable','Relative clauses','Mengidentifikasi kebutuhan pelanggan','Mempresentasikan solusi dan menjawab keberatan'),
('B2',2,'Membaca data','Tren ekonomi','fluctuate, decline, peak','Perbandingan dan penanda derajat','Membandingkan dua grafik','Menjelaskan perubahan tanpa melebihkan data'),
('B2',3,'Memeriksa klaim','Sains dan bukti','claim, evidence, likely','Modalitas kemungkinan','Menilai kekuatan bukti','Membedakan dugaan dan kesimpulan'),
('B2',4,'Dampak teknologi','Privasi digital','consent, privacy, trade-off','Although dan despite','Menelusuri argumen pro dan kontra','Menulis opini seimbang tentang teknologi'),
('B2',5,'Mengulas karya','Seni dan budaya','portray, setting, compelling','Participle clauses','Menganalisis sudut pandang dalam ulasan','Mengulas karya dengan contoh spesifik'),
('B2',6,'Debat publik','Persuasi','counterpoint, concede, rebut','Third conditional','Mengenali asumsi yang tidak terpenuhi','Menanggapi argumen dan menawarkan alternatif'),
('C1',1,'Merangkum literatur','Bahasa akademik','findings, indicate, reconcile','Reporting verbs dan hedging','Menandai tingkat kepastian sumber','Menyintesis dua sumber dengan atribusi jelas'),
('C1',2,'Menulis untuk pimpinan','Korespondensi profesional','outline, priority, implication','Nominalisasi dan bentuk aktif','Menyaring informasi penting','Menulis ringkasan keputusan untuk dua audiens'),
('C1',3,'Negosiasi lintas budaya','Diplomasi','compromise, common ground, reservation','Pertanyaan tidak langsung','Mengenali penolakan tersirat','Merumuskan kompromi dengan tetap menjaga hubungan'),
('C1',4,'Menjelaskan gagasan abstrak','Filsafat dan konsep','premise, distinction, paradox','Cleft sentences','Mengidentifikasi fokus argumen','Menjelaskan konsep melalui analogi dan batasannya'),
('C1',5,'Bahasa dan nada','Kolokasi dan idiom','raise concerns, brush off, spell out','Register dan verba frasal','Mendeteksi pergeseran nada','Mengubah pesan informal menjadi formal'),
('C1',6,'Forum kebijakan','Dampak jangka panjang','incentive, unintended effect, equity','Mixed conditionals','Membandingkan dampak antarwaktu','Mempertahankan rekomendasi dalam sesi tanya jawab'),
('C2',1,'Presisi makna','Nuansa leksikal','imply, insinuate, suggest','Konotasi dan pola pelengkap','Menilai dampak pilihan kata','Menyunting pernyataan tanpa menggeser maksud'),
('C2',2,'Membaca ironi','Makna tersirat','understatement, irony, subtext','Elipsis dan implikatur','Mengidentifikasi petunjuk kontekstual','Menjelaskan dua penafsiran yang masuk akal'),
('C2',3,'Suara narator','Analisis sastra','voice, motif, perspective','Pergeseran kala dan sudut pandang','Membandingkan dua versi adegan','Menulis ulang adegan dari sudut pandang lain'),
('C2',4,'Batas kepastian','Wacana ilmiah','qualify, caveat, robust','Lingkup negasi dan modalitas','Mendeteksi klaim yang terlalu luas','Menyunting abstrak agar sesuai dengan bukti'),
('C2',5,'Retorika persuasif','Pidato dan debat','cadence, contrast, emphasis','Inversi dan paralelisme','Menganalisis ritme pidato','Menyampaikan argumen dengan penekanan terukur'),
('C2',6,'Sintesis lintas audiens','Komunikasi kompleks','synthesize, contextualize, nuance','Kohesi dan variasi register','Memetakan klaim yang bertentangan','Menyusun ringkasan ahli dan versi publik yang setara maknanya');

insert into public.chapters(id,level_id,position,title,objective,published)
select id,level_id,pos,title,goal||'.',false from plan
on conflict(id) do nothing;
insert into public.units(id,chapter_id,position,title,published)
select p.id||'-u'||v.n,p.id,v.n,v.name,false
from plan p cross join lateral (values (1,p.topic),(2,p.practice)) v(n,name)
on conflict(id) do nothing;
insert into public.lessons(id,unit_id,position,title,objective,pass_percent,published)
select p.id||'-u'||v.u||'-l'||v.n,p.id||'-u'||v.u,v.n,v.name,v.aim,80,false
from plan p cross join lateral (values
 (1,1,'Kosakata · '||p.topic,'Kenali dan gunakan ungkapan berikut dalam konteks: '||p.words||'.'),
 (1,2,p.pattern,'Buat dua contoh menggunakan pola ini dan kosakata dari pelajaran sebelumnya.'),
 (2,1,p.practice,'Gunakan kembali ungkapan dari unit pertama dengan bantuan contoh.'),
 (2,2,'Tantangan · '||p.title,p.goal||'. Coba tanpa petunjuk, lalu ulangi bagian yang masih sulit.')
) v(u,n,name,aim)
on conflict(id) do nothing;
commit;
