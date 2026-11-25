import pytest

from backend.tests.test_api import headers, register


@pytest.fixture(autouse=True)
def fast_password_hash(monkeypatch):
    from backend.routers import auth
    monkeypatch.setattr(auth, "hash_password", lambda _password: "test-hash")


def test_profile_update_and_phone_validation(client):
    token = register(client, "profile@example.com")
    auth = headers(token)

    assert client.get("/api/auth/me").status_code == 401
    created = client.get("/api/auth/me", headers=auth).json()
    assert created["phone"] is None

    updated = client.patch("/api/auth/me", headers=auth, json={
        "name": "Updated Name", "email": "updated@example.com", "phone": "+919876543210",
    })
    assert updated.status_code == 200, updated.text
    assert updated.json()["name"] == "Updated Name"
    assert updated.json()["email"] == "updated@example.com"
    assert updated.json()["phone"] == "+919876543210"
    assert client.get("/api/auth/me", headers=auth).json()["name"] == "Updated Name"

    for phone in ("123456789", "1234567890123456", "+123456789012345", "12+34567890", "123 456 7890"):
        response = client.patch("/api/auth/me", headers=auth, json={"phone": phone})
        assert response.status_code == 422
        registration = client.post("/api/auth/register", json={
            "name": "Phone Test", "email": f"phone{len(phone)}{phone[0]}@example.com",
            "password": "safe-password-123", "phone": phone,
        })
        assert registration.status_code == 422

    for phone in ("9876543210", "+919876543210"):
        response = client.post("/api/auth/register", json={
            "name": "Phone Test", "email": f"valid{len(phone)}{phone[0]}@example.com",
            "password": "safe-password-123", "phone": phone,
        })
        assert response.status_code == 201, response.text
        assert response.json()["user"]["phone"] == phone


def test_profile_email_conflict_and_restricted_patch_fields(client):
    owner = headers(register(client, "owner@example.com"))
    register(client, "taken@example.com")
    conflict = client.patch("/api/auth/me", headers=owner, json={"email": "taken@example.com"})
    assert conflict.status_code == 409
    rejected = client.patch("/api/auth/me", headers=owner, json={"password": "new-password"})
    assert rejected.status_code == 422
