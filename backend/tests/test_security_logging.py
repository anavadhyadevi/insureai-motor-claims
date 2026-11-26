import json

from backend.security_log import LOG_PATH, configure_security_logger


def test_login_security_log_line_omits_email(client, tmp_path):
    email = "private-login@example.com"
    registered = client.post("/api/auth/register", json={
        "name": "Private Login", "email": email, "password": "safe-password-123",
    })
    assert registered.status_code == 201

    log_path = tmp_path / "security.log"
    configure_security_logger(log_path)
    try:
        response = client.post("/api/auth/login", json={
            "email": email, "password": "safe-password-123",
        })
        assert response.status_code == 200
        line = log_path.read_text(encoding="utf-8").splitlines()[-1]
        entry = json.loads(line)
        assert entry["event"] == "login_success"
        assert entry["user_id"] is not None
        assert entry["session_id"]
        assert email not in line
    finally:
        configure_security_logger(LOG_PATH)
