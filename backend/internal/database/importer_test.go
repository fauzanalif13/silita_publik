package database

import (
	"encoding/json"
	"testing"
)

// Repo ini publik: data pegawai asli tidak boleh ikut ter-commit.
func TestEmployeesJSONKosong(t *testing.T) {
	var employees []importedEmployee
	if err := json.Unmarshal(employeesJSON, &employees); err != nil {
		t.Fatalf("employees.json tidak valid: %v", err)
	}
	if len(employees) != 0 {
		t.Fatalf("employees.json berisi %d data pegawai; kosongkan menjadi []", len(employees))
	}
}
