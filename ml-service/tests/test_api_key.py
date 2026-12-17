"""Test header X-API-Key antara BE dan ML service."""

import importlib

import pytest
from fastapi.testclient import TestClient

BODY = {"task_id": "T001", "user_id": "U123",
        "features": {"size": 10, "type": "laporan", "course_mastery": 3}}


@pytest.fixture
def client_dengan_key(monkeypatch):
    monkeypatch.setenv("ML_API_KEY", "kunci-test")
    import app
    importlib.reload(app)
    yield TestClient(app.app)
    monkeypatch.delenv("ML_API_KEY")
    importlib.reload(app)


def test_tanpa_header_ditolak(client_dengan_key):
    assert client_dengan_key.post("/ml/predict-duration", json=BODY).status_code == 401


def test_key_salah_ditolak(client_dengan_key):
    res = client_dengan_key.post("/ml/predict-duration", json=BODY,
                                 headers={"X-API-Key": "salah"})
    assert res.status_code == 401


def test_key_benar_diterima(client_dengan_key):
    res = client_dengan_key.post("/ml/predict-duration", json=BODY,
                                 headers={"X-API-Key": "kunci-test"})
    assert res.status_code == 200


def test_health_tidak_butuh_key(client_dengan_key):
    assert client_dengan_key.get("/ml/health").status_code == 200
