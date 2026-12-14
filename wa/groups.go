package main

import (
	"context"
	"errors"
	"sort"
	"time"

	"go.mau.fi/whatsmeow/types"
)

// errNotMember: nomor SILITA bukan (lagi) anggota grup tujuan. Permanen — tidak dicoba ulang.
var errNotMember = errors.New("nomor SILITA bukan anggota grup ini (atau sudah dikeluarkan)")

// groupCacheFor: daftar grup jarang berubah; GetJoinedGroups cukup dipanggil ulang
// paling sering tiap 10 menit (atau saat admin menekan Muat ulang).
const groupCacheFor = 10 * time.Minute

// groupInfo adalah ringkasan grup untuk dashboard SILITA. Daftar anggota tidak dikirim
// (berisi nomor pribadi); cukup jumlahnya.
type groupInfo struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Members    int    `json:"members"`
	AdminsOnly bool   `json:"adminsOnly"` // hanya admin grup yang boleh mengirim
	IsAdmin    bool   `json:"isAdmin"`    // nomor SILITA admin di grup ini
	CanSend    bool   `json:"canSend"`
}

// clearGroups mengosongkan cache grup. Dipanggil (sebagai goroutine) saat sesi dilepas.
func (gw *gateway) clearGroups() {
	gw.groupMu.Lock()
	gw.groupList, gw.groupAt = nil, time.Time{}
	gw.groupMu.Unlock()
}

// groups mengembalikan grup yang diikuti nomor SILITA, terurut menurut nama.
func (gw *gateway) groups(ctx context.Context, refresh bool) ([]groupInfo, error) {
	// Urutan kunci: gw.mu (lewat client/ready) selalu dilepas sebelum groupMu diambil,
	// agar tidak bertabrakan dengan resetLocked yang memegang gw.mu.
	cli := gw.client()
	if cli == nil || !gw.ready() {
		return nil, errors.New("WhatsApp belum tersambung.")
	}
	gw.groupMu.Lock()
	defer gw.groupMu.Unlock()
	if !refresh && gw.groupList != nil && time.Since(gw.groupAt) < groupCacheFor {
		return gw.groupList, nil
	}
	c, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	raw, err := cli.GetJoinedGroups(c)
	if err != nil {
		return nil, err
	}
	var own, ownLID string
	if cli.Store.ID != nil {
		own = cli.Store.ID.User
	}
	ownLID = cli.Store.GetLID().User

	out := make([]groupInfo, 0, len(raw))
	for _, g := range raw {
		if g == nil || g.IsParent { // komunitas induk tidak bisa dikirimi pesan
			continue
		}
		gi := groupInfo{ID: g.JID.String(), Name: g.Name, Members: len(g.Participants), AdminsOnly: g.IsAnnounce}
		if gi.Members == 0 {
			gi.Members = g.ParticipantCount
		}
		for _, p := range g.Participants {
			me := (own != "" && (p.PhoneNumber.User == own || p.JID.User == own)) ||
				(ownLID != "" && (p.LID.User == ownLID || p.JID.User == ownLID))
			if me {
				gi.IsAdmin = p.IsAdmin || p.IsSuperAdmin
				break
			}
		}
		gi.CanSend = !gi.AdminsOnly || gi.IsAdmin
		if gi.Name == "" {
			gi.Name = "(grup tanpa nama)"
		}
		out = append(out, gi)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	gw.groupList, gw.groupAt = out, time.Now()
	return out, nil
}

// groupJID memastikan nomor SILITA masih anggota grup tujuan sebelum mengirim.
func (gw *gateway) groupJID(ctx context.Context, target string) (types.JID, error) {
	jid, err := types.ParseJID(target)
	if err != nil || jid.Server != types.GroupServer {
		return types.JID{}, errors.New("JID grup tidak valid")
	}
	list, err := gw.groups(ctx, false)
	if err != nil {
		return types.JID{}, err
	}
	for _, g := range list {
		if g.ID == jid.String() {
			if !g.CanSend {
				return types.JID{}, errors.New("grup hanya mengizinkan admin mengirim pesan; jadikan nomor SILITA admin grup")
			}
			return jid, nil
		}
	}
	// Tidak ada di cache: mungkin baru bergabung. Muat ulang sekali.
	if list, err = gw.groups(ctx, true); err == nil {
		for _, g := range list {
			if g.ID == jid.String() && g.CanSend {
				return jid, nil
			}
		}
	}
	return types.JID{}, errNotMember
}
