from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import Agent, UploadedFile, get_db
from .. import engine
from ..schemas import RunRequest

router = APIRouter(prefix="/api/run", tags=["run"])


@router.post("")
def run_graph(payload: RunRequest, db: Session = Depends(get_db)):
    agents = db.scalars(select(Agent)).all()
    errors = engine.validate_graph(payload.graph, {agent.id for agent in agents})
    if errors:
        raise HTTPException(400, "\n".join(errors))

    files: list[UploadedFile] = []
    for file_id in payload.file_ids:
        stored = db.get(UploadedFile, file_id)
        if not stored:
            raise HTTPException(400, f"Вложение не найдено: {file_id}")
        files.append(stored)

    return engine.run_graph(db, payload.graph, payload.prompt, files)
