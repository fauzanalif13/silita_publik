package handler

import (
	"sort"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"github.com/tamalanreakec/silita-backend/internal/model"
	"github.com/tamalanreakec/silita-backend/pkg/response"
)

// OrgHandler menangani CRUD struktur organisasi — menulis langsung ke tabel
// `organization_members` yang dibaca website publik tamalanreakec_web.
type OrgHandler struct {
	db *gorm.DB
}

// NewOrgHandler membuat instance baru OrgHandler
func NewOrgHandler(db *gorm.DB) *OrgHandler {
	return &OrgHandler{db: db}
}

// List menangani GET /organization — daftar datar (untuk tabel CMS)
func (h *OrgHandler) List(c *gin.Context) {
	var members []model.Organization
	if err := h.db.Order("level, order_no, id").Find(&members).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil struktur organisasi", err.Error())
		return
	}
	response.OK(c, "Struktur organisasi", members)
}

// Tree menangani GET /organization/tree — bentuk hierarki (untuk pratinjau bagan)
func (h *OrgHandler) Tree(c *gin.Context) {
	var members []model.Organization
	if err := h.db.Order("level, order_no, id").Find(&members).Error; err != nil {
		response.InternalServerError(c, "Gagal mengambil struktur organisasi", err.Error())
		return
	}

	byID := make(map[int]*model.Organization, len(members))
	for i := range members {
		byID[members[i].ID] = &members[i]
	}
	var roots []*model.Organization
	for i := range members {
		m := &members[i]
		if m.ParentID != nil {
			if parent, ok := byID[*m.ParentID]; ok {
				parent.Children = append(parent.Children, m)
				continue
			}
		}
		roots = append(roots, m)
	}
	sort.SliceStable(roots, func(i, j int) bool { return roots[i].OrderNo < roots[j].OrderNo })

	response.OK(c, "Bagan struktur organisasi", roots)
}

type orgPayload struct {
	Name        string `json:"name" binding:"required"`
	Position    string `json:"position" binding:"required"`
	NIP         string `json:"nip"`
	PhotoURL    string `json:"photo_url"`
	Level       int    `json:"level" binding:"required,min=1"`
	ParentID    *int   `json:"parent_id"`
	Description string `json:"description"`
	OrderNo     int    `json:"order_no"`
	MemberType  string `json:"member_type"`
}

// validMemberTypes membatasi nilai member_type agar tidak ada kelompok liar
// yang tidak dikenali frontend. Kosong tetap diizinkan (= data lama, kelompok
// ditentukan dari level & jabatan seperti sebelumnya).
var validMemberTypes = map[string]bool{
	"":           true,
	"camat":      true,
	"sekretaris": true,
	"kasubag":    true,
	"kasi":       true,
	"lurah":      true,
	"staf":       true,
}

// Create menangani POST /organization
func (h *OrgHandler) Create(c *gin.Context) {
	var body orgPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Nama, jabatan, dan level wajib diisi", err.Error())
		return
	}

	memberType := strings.ToLower(strings.TrimSpace(body.MemberType))
	if !validMemberTypes[memberType] {
		response.BadRequest(c, "Kelompok jabatan tidak dikenal", "member_type tidak valid")
		return
	}

	member := model.Organization{
		Name:        strings.TrimSpace(body.Name),
		Position:    strings.TrimSpace(body.Position),
		NIP:         strings.TrimSpace(body.NIP),
		PhotoURL:    body.PhotoURL,
		Level:       body.Level,
		ParentID:    body.ParentID,
		Description: body.Description,
		OrderNo:     body.OrderNo,
		MemberType:  memberType,
	}
	if err := h.db.Create(&member).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan anggota organisasi", err.Error())
		return
	}
	response.Created(c, "Anggota organisasi berhasil ditambahkan", member)
}

// Update menangani PUT /organization/:id
func (h *OrgHandler) Update(c *gin.Context) {
	var member model.Organization
	if err := h.db.First(&member, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Anggota organisasi tidak ditemukan")
		return
	}

	var body orgPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		response.BadRequest(c, "Nama, jabatan, dan level wajib diisi", err.Error())
		return
	}

	// Cegah anggota menjadi atasan dirinya sendiri
	if body.ParentID != nil && *body.ParentID == member.ID {
		response.BadRequest(c, "Anggota tidak dapat menjadi atasan dirinya sendiri", "parent_id tidak valid")
		return
	}

	// Cegah lingkaran hierarki (A → B → A).
	//
	// Pemeriksaan diri sendiri di atas tidak menangkap kasus tidak langsung.
	// Akibat lingkaran bukan sekadar data aneh: pembangun bagan di /tree
	// menempatkan setiap anggota sebagai anak dari atasannya, sehingga anggota
	// yang saling menjadi atasan TIDAK PERNAH menjadi akar — keduanya lenyap
	// dari bagan struktur di website publik tanpa pesan galat apa pun.
	if body.ParentID != nil {
		cyclic, err := h.createsCycle(member.ID, *body.ParentID)
		if err != nil {
			response.InternalServerError(c, "Gagal memeriksa hierarki organisasi", err.Error())
			return
		}
		if cyclic {
			response.BadRequest(c,
				"Atasan yang dipilih merupakan bawahan dari anggota ini",
				"parent_id membentuk lingkaran hierarki")
			return
		}
	}

	member.Name = strings.TrimSpace(body.Name)
	member.Position = strings.TrimSpace(body.Position)
	member.NIP = strings.TrimSpace(body.NIP)
	member.PhotoURL = body.PhotoURL
	member.Level = body.Level
	member.ParentID = body.ParentID
	member.Description = body.Description
	member.OrderNo = body.OrderNo

	memberType := strings.ToLower(strings.TrimSpace(body.MemberType))
	if !validMemberTypes[memberType] {
		response.BadRequest(c, "Kelompok jabatan tidak dikenal", "member_type tidak valid")
		return
	}
	member.MemberType = memberType

	if err := h.db.Save(&member).Error; err != nil {
		response.InternalServerError(c, "Gagal menyimpan anggota organisasi", err.Error())
		return
	}
	response.OK(c, "Anggota organisasi berhasil diperbarui", member)
}

// createsCycle melaporkan apakah menjadikan `parentID` sebagai atasan `memberID`
// akan membentuk lingkaran — yakni bila `parentID` ternyata berada di dalam
// rantai bawahan `memberID`.
//
// Penelusuran dilakukan ke ATAS dari calon atasan: bila dalam perjalanan menuju
// akar kita berjumpa `memberID`, berarti calon atasan itu bawahan kita sendiri.
// Batas langkah dipasang sebagai jaring pengaman bila data lama sudah terlanjur
// memuat lingkaran, agar permintaan tidak menggantung selamanya.
func (h *OrgHandler) createsCycle(memberID, parentID int) (bool, error) {
	const maxDepth = 64
	current := parentID
	for i := 0; i < maxDepth; i++ {
		if current == memberID {
			return true, nil
		}
		var node model.Organization
		if err := h.db.Select("id", "parent_id").First(&node, current).Error; err != nil {
			// Atasan tidak ditemukan → rantai berakhir, tidak ada lingkaran.
			return false, nil
		}
		if node.ParentID == nil {
			return false, nil
		}
		current = *node.ParentID
	}
	// Kedalaman tak wajar: perlakukan sebagai lingkaran agar tidak diperparah.
	return true, nil
}

// Delete menangani DELETE /organization/:id
func (h *OrgHandler) Delete(c *gin.Context) {
	var member model.Organization
	if err := h.db.First(&member, c.Param("id")).Error; err != nil {
		response.NotFound(c, "Anggota organisasi tidak ditemukan")
		return
	}

	// Cegah penghapusan bila masih punya bawahan
	var childCount int64
	h.db.Model(&model.Organization{}).Where("parent_id = ?", member.ID).Count(&childCount)
	if childCount > 0 {
		response.BadRequest(c, "Anggota masih memiliki bawahan", "pindahkan/hapus bawahan terlebih dahulu")
		return
	}

	if err := h.db.Delete(&member).Error; err != nil {
		response.InternalServerError(c, "Gagal menghapus anggota organisasi", err.Error())
		return
	}
	response.OK(c, "Anggota organisasi berhasil dihapus", nil)
}
