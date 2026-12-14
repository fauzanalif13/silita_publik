package surat

// stopwords: kata umum bahasa Indonesia + istilah administrasi persuratan yang
// tidak berguna sebagai kata kunci kategori. Sengaja ringkas namun mencakup
// kata-kata yang paling sering muncul di kop & badan surat dinas.
var stopwords = map[string]bool{
	"yang": true, "dan": true, "atau": true, "dari": true, "untuk": true, "pada": true,
	"dengan": true, "atas": true, "akan": true, "ini": true, "itu": true, "kami": true,
	"kita": true, "kepada": true, "agar": true, "dalam": true, "oleh": true, "sebagai": true,
	"tahun": true, "bapak": true, "ibu": true, "saudara": true, "demikian": true,
	"terima": true, "kasih": true, "hormat": true, "nomor": true, "perihal": true,
	"lampiran": true, "tanggal": true, "sifat": true, "tembusan": true, "yth": true,
	"pemerintah": true, "kota": true, "kecamatan": true, "kelurahan": true, "dinas": true,
	"badan": true, "kantor": true, "sekretariat": true, "nama": true, "jabatan": true,
	"tempat": true, "waktu": true, "acara": true, "hari": true, "pukul": true, "wita": true,
	"telah": true, "adalah": true, "tersebut": true, "melalui": true, "guna": true,
	"serta": true, "juga": true, "dapat": true, "harap": true, "mohon": true, "dimohon": true,
	"bahwa": true, "maka": true, "berdasarkan": true, "sehubungan": true, "menindaklanjuti": true,
	"disampaikan": true, "menyampaikan": true, "diberitahukan": true, "sebagaimana": true,
	"mestinya": true, "dibuat": true, "digunakan": true, "keperluan": true, "administrasi": true,
	"republik": true, "indonesia": true, "provinsi": true, "makassar": true, "sulawesi": true,
	"selatan": true, "jalan": true, "nomor.": true, "kode": true, "pos": true, "email": true,
}
