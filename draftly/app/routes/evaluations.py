from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth import get_verified_token

router = APIRouter()


@router.get("")
async def list_evaluations(token: dict = Depends(get_verified_token)) -> dict:
    return {"runs": []}
