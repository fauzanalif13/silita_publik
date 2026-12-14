package model

import "time"

// Status penugasan yang lahir dari surat masuk berisi kegiatan.
const (
	AssignmentPending  = "pending"  // menunggu penetapan petugas
	AssignmentAssigned = "assigned" // petugas sudah ditetapkan
)

// TaskAssignment adalah permintaan penetapan petugas yang otomatis dibuat saat
// sebuah surat masuk memuat kegiatan bertanggal namun belum ditunjuk pelaksananya.
// Superadmin, Admin Kepegawaian, dan Atasan diberi tahu untuk menentukan siapa
// yang ditugaskan. Setelah ditetapkan, disposisi surat diperbarui sehingga
// kalender & briefing otomatis menampilkan petugasnya.
type TaskAssignment struct {
	ID           uint   `gorm:"primaryKey;autoIncrement" json:"id"`
	SuratID      uint   `gorm:"index;not null" json:"surat_id"`
	Nomor        string `gorm:"size:190" json:"nomor,omitempty"`
	Title        string `gorm:"size:300" json:"title"`
	Perihal      string `gorm:"size:500" json:"perihal,omitempty"`
	AsalInstansi string `gorm:"size:300" json:"asal_instansi,omitempty"`
	EventDate    string `gorm:"size:10;index" json:"event_date"` // ISO YYYY-MM-DD
	Lokasi       string `gorm:"size:300" json:"lokasi,omitempty"`

	Status string `gorm:"size:20;index;default:pending" json:"status"`

	AssignedUserID   *int       `json:"assigned_user_id,omitempty"`
	AssignedUserName string     `gorm:"size:150" json:"assigned_user_name,omitempty"`
	Note             string     `gorm:"size:500" json:"note,omitempty"`
	AssignedByID     int        `json:"assigned_by_id,omitempty"`
	AssignedByName   string     `gorm:"size:150" json:"assigned_by_name,omitempty"`
	AssignedAt       *time.Time `json:"assigned_at,omitempty"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName menetapkan nama tabel PostgreSQL.
func (TaskAssignment) TableName() string { return "silita_task_assignments" }
