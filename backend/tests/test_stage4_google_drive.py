from fastapi.testclient import TestClient

from app.core.security import decrypt_token, encrypt_token
from app.main import app
from app.services.google_drive import extract_drive_folder_id


client = TestClient(app)


def test_token_encryption_roundtrip() -> None:
    secret = "ya29.test-access-token-12345"
    encrypted = encrypt_token(secret)
    assert encrypted != secret
    assert decrypt_token(encrypted) == secret


def test_extract_drive_folder_id_variants() -> None:
    assert extract_drive_folder_id("root") == "root"
    assert extract_drive_folder_id("1AbCdEfGhIjKlMnOpQrStUvWxYz") == "1AbCdEfGhIjKlMnOpQrStUvWxYz"
    assert (
        extract_drive_folder_id("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp?usp=sharing")
        == "1AbCdEfGhIjKlMnOp"
    )
    assert (
        extract_drive_folder_id("https://drive.google.com/open?id=1ZyXwVuTsRqPoNmLk")
        == "1ZyXwVuTsRqPoNmLk"
    )


def test_google_login_url_generation() -> None:
    response = client.get("/api/v1/auth/google/login")
    assert response.status_code == 200
    data = response.json()
    assert "auth_url" in data
    assert "accounts.google.com/o/oauth2/auth" in data["auth_url"]
    assert "access_type=offline" in data["auth_url"]


def test_list_connections_endpoint() -> None:
    response = client.get("/api/v1/auth/connections")
    assert response.status_code == 200
    assert isinstance(response.json(), list)
