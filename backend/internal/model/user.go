package model

import "time"

// Role mendefinisikan peran pengguna SILITA. Sebuah akun dapat memegang
// beberapa role sekaligus (lihat User.Roles) — setiap role "membuka" menu
// tertentu pada sidebar dashboard. Superadmin secara implisit memegang semua
// hak akses.
type Role string

const (
	RoleSuperadmin   Role = "superadmin"    // Akses penuh + manajemen pengguna
	RoleAdmin        Role = "admin"         // Administrator umum (cadangan tahap berikutnya)
	RoleAdminWebsite Role = "admin_website" // Pengelola konten website tamalanreakec
	RoleAdminSurat   Role = "admin_surat"   // Pengelola persuratan internal (fase berikutnya)
	// RoleAdminKepegawaian mengelola modul Kepegawaian (monitoring KGB, data
	// pegawai) serta dapat mengirim notifikasi internal ke pegawai.
	RoleAdminKepegawaian Role = "admin_kepegawaian"
	RoleAtasan           Role = "atasan" // Camat, Sekcam, Kasubag, Kasi, Lurah
	RoleStaff            Role = "staff"  // Staf kecamatan/kelurahan
)

// ValidRoles berisi semua role yang dikenal sistem.
var ValidRoles = []Role{RoleSuperadmin, RoleAdmin, RoleAdminWebsite, RoleAdminSurat, RoleAdminKepegawaian, RoleAtasan, RoleStaff}

// rolePriority menentukan urutan hak akses (angka lebih besar = lebih tinggi).
// Dipakai untuk menghitung "role utama" sebuah akun bagi keperluan tampilan
// (badge) dan klaim `role` tunggal pada JWT (kompatibilitas).
var rolePriority = map[Role]int{
	RoleSuperadmin:       100,
	RoleAdmin:            80,
	RoleAdminWebsite:     60,
	RoleAdminSurat:       55,
	RoleAdminKepegawaian: 50,
	RoleAtasan:           40,
	RoleStaff:            20,
}

// IsValidRole mengecek apakah string merupakan role yang dikenal.
func IsValidRole(r string) bool {
	for _, v := range ValidRoles {
		if string(v) == r {
			return true
		}
	}
	return false
}

// RoleLabel mengembalikan label tampilan untuk sebuah role.
func RoleLabel(r Role) string {
	switch r {
	case RoleSuperadmin:
		return "Superadmin"
	case RoleAdmin:
		return "Admin"
	case RoleAdminWebsite:
		return "Admin Website"
	case RoleAdminSurat:
		return "Admin Surat"
	case RoleAdminKepegawaian:
		return "Admin Kepegawaian"
	case RoleAtasan:
		return "Atasan"
	case RoleStaff:
		return "Staff"
	}
	return string(r)
}

// RoleList adalah kumpulan role yang dipegang satu akun. Disimpan sebagai JSON
// pada satu kolom (serializer GORM) agar tetap sederhana namun mendukung
// multi-role secara additive.
type RoleList []Role

// Has mengembalikan true bila daftar memuat role tertentu.
func (rl RoleList) Has(r Role) bool {
	for _, v := range rl {
		if v == r {
			return true
		}
	}
	return false
}

// HasAny mengembalikan true bila daftar memuat salah satu role yang diberikan.
func (rl RoleList) HasAny(roles ...Role) bool {
	for _, r := range roles {
		if rl.Has(r) {
			return true
		}
	}
	return false
}

// Strings mengubah daftar role menjadi []string (mis. untuk klaim JWT).
func (rl RoleList) Strings() []string {
	out := make([]string, 0, len(rl))
	for _, r := range rl {
		out = append(out, string(r))
	}
	return out
}

// Primary mengembalikan role dengan prioritas tertinggi pada daftar. Dipakai
// untuk badge tampilan & klaim `role` tunggal (kompatibilitas lama). Bila
// kosong, kembalikan RoleStaff sebagai default aman.
func (rl RoleList) Primary() Role {
	best := Role("")
	bestP := -1
	for _, r := range rl {
		if p := rolePriority[r]; p > bestP {
			bestP, best = p, r
		}
	}
	if best == "" {
		return RoleStaff
	}
	return best
}

// NormalizeRoles membersihkan input role: buang yang tidak valid & duplikat,
// pertahankan urutan kemunculan. Bila hasil kosong, kembalikan [staff].
func NormalizeRoles(in []string) RoleList {
	seen := map[string]bool{}
	out := RoleList{}
	for _, s := range in {
		if !IsValidRole(s) || seen[s] {
			continue
		}
		seen[s] = true
		out = append(out, Role(s))
	}
	if len(out) == 0 {
		return RoleList{RoleStaff}
	}
	return out
}

// User merepresentasikan akun internal SILITA.
// Tabel diberi prefix `silita_` karena berada di database yang sama
// dengan website publik tamalanreakec_web.
type User struct {
	ID       int    `gorm:"primaryKey;autoIncrement" json:"id"`
	Username string `gorm:"size:60;uniqueIndex;not null" json:"username"`
	Name     string `gorm:"size:150;not null" json:"name"`
	Email    string `gorm:"size:150" json:"email,omitempty"`
	Position string `gorm:"size:200" json:"position,omitempty"` // Jabatan (mis. Camat, Lurah, Staf Kasi)
	// Role adalah role utama (prioritas tertinggi) — dipertahankan untuk
	// kompatibilitas & pengurutan. Sumber kebenaran hak akses ada di Roles.
	Role Role `gorm:"size:30;index;not null" json:"role"`
	// Roles adalah kumpulan role yang dipegang akun (multi-role, additive).
	Roles        RoleList `gorm:"serializer:json" json:"roles"`
	PhotoURL     string   `gorm:"size:512" json:"photo_url,omitempty"` // Foto profil, diunggah sendiri oleh pengguna
	PasswordHash string   `gorm:"size:200;not null" json:"-"`
	IsActive     bool     `gorm:"default:true" json:"is_active"`
	// IsProtected menandai akun sistem (superadmin utama) yang tidak boleh
	// dihapus, dinonaktifkan, atau diturunkan role-nya oleh siapa pun.
	IsProtected bool       `gorm:"default:false" json:"is_protected"`
	LastLoginAt *time.Time `json:"last_login_at,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`

	// Profile menyimpan data kepegawaian lengkap (opsional, relasi 1:1).
	// Di-preload saat menampilkan detail pengguna di Manajemen Pengguna.
	Profile *EmployeeProfile `gorm:"foreignKey:UserID" json:"profile,omitempty"`
}

// TableName menetapkan nama tabel PostgreSQL untuk entitas User.
func (User) TableName() string {
	return "silita_users"
}

// SyncPrimaryRole menyelaraskan field Role (tunggal) dari Roles (daftar).
// Panggil sebelum menyimpan agar keduanya konsisten.
func (u *User) SyncPrimaryRole() {
	if len(u.Roles) == 0 {
		u.Roles = RoleList{RoleStaff}
	}
	u.Role = u.Roles.Primary()
}
