"""Visualizer API endpoints — async job pattern.

POST /api/visualize/generate — submit a generation job, returns job_id immediately
GET  /api/visualize/{job_id}  — poll job status and retrieve images when ready
"""

from __future__ import annotations

import asyncio
import uuid
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api/visualize", tags=["visualize"])

# ---------------------------------------------------------------------------
# In-memory job store (simple; production would use Redis/DB)
# ---------------------------------------------------------------------------

_JOBS: dict[str, dict] = {}


class GenerateRequest(BaseModel):
    prompt: str
    model_id: str
    scene_hint: str
    family_hint: str | None = None
    n: int = 3


class GenerateResponse(BaseModel):
    job_id: str
    status: Literal["queued"] = "queued"


class JobStatusResponse(BaseModel):
    job_id: str
    status: Literal["queued", "processing", "done", "error"]
    images: list[dict] | None = None
    error: str | None = None
    stub: bool = False


@router.post("/generate", response_model=GenerateResponse)
async def generate_visual_job(
    request: GenerateRequest,
    background_tasks: BackgroundTasks,
) -> GenerateResponse:
    """Submit a visual generation job. Returns job_id immediately."""
    job_id = str(uuid.uuid4())
    _JOBS[job_id] = {"status": "queued", "images": None, "error": None}

    background_tasks.add_task(_run_generation, job_id, request)
    return GenerateResponse(job_id=job_id)


@router.get("/{job_id}", response_model=JobStatusResponse)
async def get_job_status(job_id: str) -> JobStatusResponse:
    """Poll job status. When status='done', images are included."""
    job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail=f"Job {job_id} not found.")

    stub = any(img.get("stub", False) for img in (job.get("images") or []))

    return JobStatusResponse(
        job_id=job_id,
        status=job["status"],
        images=job.get("images"),
        error=job.get("error"),
        stub=stub,
    )


async def _run_generation(job_id: str, request: GenerateRequest) -> None:
    """Background task — calls Gemini Image and updates job store."""
    _JOBS[job_id]["status"] = "processing"

    try:
        from app.providers.gemini_image import generate_visual, validate_prompt

        if not validate_prompt(request.prompt):
            _JOBS[job_id]["status"] = "error"
            _JOBS[job_id]["error"] = "Prompt rejected by safety filter."
            return

        images = await generate_visual(
            prompt=request.prompt,
            model_id=request.model_id,
            scene_hint=request.scene_hint,
            family_hint=request.family_hint,
            n=request.n,
        )
        _JOBS[job_id]["status"] = "done"
        _JOBS[job_id]["images"] = images

    except Exception as exc:
        _JOBS[job_id]["status"] = "error"
        _JOBS[job_id]["error"] = str(exc)
