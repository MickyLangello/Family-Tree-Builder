from __future__ import annotations

import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles

from .graph_builder import render_tree
from .models import RenderRequest

logger = logging.getLogger("family_tree")

BACKEND_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BACKEND_DIR.parent / "frontend"

# Two bundled sample trees, offered as pinned, undeletable entries at the
# bottom of the "Мои деревья" dropdown on the frontend ("Пример: японцы" /
# "Пример: англичане"). "jp" is also what's loaded on a brand-new visit
# (empty localStorage) so people never land on a blank canvas.
SAMPLE_FILES = {
    "jp": "sample-data-jp.json",
    "en": "sample-data-en.json",
}

app = FastAPI(title="Family Tree Editor", version="1.0.0")

# Same-origin in production (frontend is served by this app), kept open for
# local frontend-only dev servers (e.g. `python -m http.server`) hitting the API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/sample")
def sample(variant: str = "jp") -> Response:
    filename = SAMPLE_FILES.get(variant)
    if filename is None:
        raise HTTPException(status_code=404, detail=f"unknown sample variant: {variant!r}")
    sample_path = FRONTEND_DIR / filename
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="sample data not found")
    return Response(content=sample_path.read_bytes(), media_type="application/json")


def _render(payload: RenderRequest, fmt: str) -> bytes:
    try:
        return render_tree(payload.data.model_dump(), fmt=fmt, seed=payload.seed)  # type: ignore[arg-type]
    except Exception as exc:  # graphviz raised at pipe() time (e.g. bad name/edge)
        logger.exception("graph render failed")
        raise HTTPException(status_code=422, detail=f"render failed: {exc}") from exc


@app.post("/api/render/svg")
def render_svg(payload: RenderRequest) -> Response:
    svg_bytes = _render(payload, "svg")
    return Response(content=svg_bytes, media_type="image/svg+xml")


@app.post("/api/render/pdf")
def render_pdf(payload: RenderRequest) -> Response:
    pdf_bytes = _render(payload, "pdf")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="family-tree.pdf"'},
    )


# Serve the editor UI. Mounted last so it never shadows the /api/* routes above.
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")