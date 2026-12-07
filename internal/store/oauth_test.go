package store

import (
	"testing"
	"time"

	"github.com/glebarez/sqlite"
)

func TestRefreshOAuthTokenDefaultsRefreshExpiry(t *testing.T) {
	ctx := t.Context()
	s, err := Open(ctx, sqlite.Open("file:oauth-refresh-expiry?mode=memory&cache=shared"), "admin@example.com", "Admin")
	if err != nil {
		t.Fatal(err)
	}
	db, err := s.db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Error(err)
		}
	})
	user, err := s.UserByEmail(ctx, "admin@example.com")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	previous := OAuthToken{
		AccessHash: "previous-access", RefreshHash: "previous-refresh",
		Family: "family", ClientID: "client", UserID: user.ID, Resource: "https://example.com/mcp", Scope: "mcp",
		AccessExpiresAt: now.Add(-time.Hour), RefreshExpiresAt: now.Add(48 * time.Hour),
	}
	if err := s.CreateOAuthToken(ctx, previous); err != nil {
		t.Fatal(err)
	}
	rotated := OAuthToken{
		AccessHash: "rotated-access", RefreshHash: "rotated-refresh",
		AccessExpiresAt: now.Add(30 * 24 * time.Hour),
	}
	if err := s.RefreshOAuthToken(ctx, previous.RefreshHash, previous.ClientID, previous.Resource, &rotated); err != nil {
		t.Fatal(err)
	}
	const ttl = 90 * 24 * time.Hour
	if remaining := time.Until(rotated.RefreshExpiresAt); remaining < ttl-time.Minute || remaining > ttl {
		t.Fatalf("remaining refresh lifetime %v, want approximately %v", remaining, ttl)
	}
	var persisted OAuthToken
	if err := s.db.WithContext(ctx).Where("access_hash = ?", rotated.AccessHash).First(&persisted).Error; err != nil {
		t.Fatal(err)
	}
	if !persisted.RefreshExpiresAt.Equal(rotated.RefreshExpiresAt) {
		t.Fatal("default refresh expiry was not persisted")
	}
}
