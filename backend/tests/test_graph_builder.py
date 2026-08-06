from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.graph_builder import build_graph, get_display_name, render_tree
from app.main import app
from app.models import TreeData

SAMPLE_PATH = Path(__file__).resolve().parent.parent.parent / "frontend" / "sample-data-en.json"


@pytest.fixture()
def sample_data() -> dict:
    return json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))


def test_display_name_strips_index_suffix():
    assert get_display_name("Патрик Хилл-1") == "Патрик Хилл"
    assert get_display_name("Джон") == "Джон"


def test_build_graph_generations_start_at_one(sample_data):
    _, gen_map = build_graph(sample_data)
    assert min(gen_map.values()) == 1
    # Root couple should be generation 1
    assert gen_map["Джон"] == 1
    assert gen_map["Сара"] == 1


def test_render_tree_svg_bytes(sample_data):
    svg = render_tree(sample_data, fmt="svg")
    assert svg.startswith(b"<?xml") or b"<svg" in svg[:200]


def test_model_rejects_gender_overlap():
    with pytest.raises(ValueError):
        TreeData(families=[], males=["A"], females=["A"])


def test_model_rejects_unknown_reference():
    with pytest.raises(ValueError):
        TreeData(families=[[["A"], ["B"]]], males=["A"], females=[])


client = TestClient(app)


def test_api_render_svg(sample_data):
    response = client.post("/api/render/svg", json={"data": sample_data})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("image/svg+xml")


def test_api_render_rejects_invalid_payload():
    response = client.post(
        "/api/render/svg",
        json={"data": {"families": [[["A"], ["B"]]], "males": [], "females": []}},
    )
    assert response.status_code == 422