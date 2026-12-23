from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import Workflow, get_db
from ..schemas import WorkflowIn, WorkflowOut, WorkflowSummary

router = APIRouter(prefix="/api/workflows", tags=["workflows"])


@router.get("", response_model=list[WorkflowSummary])
def list_workflows(db: Session = Depends(get_db)):
    return db.scalars(select(Workflow).order_by(Workflow.id.desc())).all()


@router.get("/{workflow_id}", response_model=WorkflowOut)
def get_workflow(workflow_id: int, db: Session = Depends(get_db)):
    workflow = db.get(Workflow, workflow_id)
    if not workflow:
        raise HTTPException(404, "Цепочка не найдена")
    return workflow


@router.post("", response_model=WorkflowOut)
def create_workflow(payload: WorkflowIn, db: Session = Depends(get_db)):
    workflow = Workflow(name=payload.name, graph=payload.graph)
    db.add(workflow)
    db.commit()
    db.refresh(workflow)
    return workflow


@router.put("/{workflow_id}", response_model=WorkflowOut)
def update_workflow(workflow_id: int, payload: WorkflowIn, db: Session = Depends(get_db)):
    workflow = db.get(Workflow, workflow_id)
    if not workflow:
        raise HTTPException(404, "Цепочка не найдена")
    workflow.name = payload.name
    workflow.graph = payload.graph
    db.commit()
    db.refresh(workflow)
    return workflow
