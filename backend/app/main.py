import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import Agent, Base, UploadedFile, Workflow, engine, get_db
from .engine import run_graph, validate_graph
from .files import MAX_FILE_SIZE, UPLOAD_DIR, detect_kind, extract_text, guess_mime
from .schemas import (
    AgentIn,
    AgentOut,
    AgentUpdate,
    FileOut,
    RunRequest,
    WorkflowIn,
    WorkflowOut,
    WorkflowSummary,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Агентный конструктор", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def agent_out(agent: Agent) -> AgentOut:
    return AgentOut(
        id=agent.id,
        name=agent.name,
        description=agent.description,
        provider=agent.provider,
        base_url=agent.base_url,
        model=agent.model,
        reasoning=agent.reasoning,
        system_prompt=agent.system_prompt,
        temperature=agent.temperature,
        has_token=bool(agent.api_token),
    )


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/agents", response_model=list[AgentOut])
def list_agents(db: Session = Depends(get_db)):
    agents = db.scalars(select(Agent).order_by(Agent.id)).all()
    return [agent_out(agent) for agent in agents]


@app.post("/api/agents", response_model=AgentOut)
def create_agent(payload: AgentIn, db: Session = Depends(get_db)):
    agent = Agent(**payload.model_dump())
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return agent_out(agent)


@app.put("/api/agents/{agent_id}", response_model=AgentOut)
def update_agent(agent_id: int, payload: AgentUpdate, db: Session = Depends(get_db)):
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(404, "Агент не найден")
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "api_token" and not value:
            continue
        if value is not None:
            setattr(agent, field, value)
    db.commit()
    db.refresh(agent)
    return agent_out(agent)


@app.delete("/api/agents/{agent_id}")
def delete_agent(agent_id: int, db: Session = Depends(get_db)):
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(404, "Агент не найден")
    db.delete(agent)
    db.commit()
    return {"ok": True}


@app.get("/api/workflows", response_model=list[WorkflowSummary])
def list_workflows(db: Session = Depends(get_db)):
    return db.scalars(select(Workflow).order_by(Workflow.id.desc())).all()


@app.get("/api/workflows/{workflow_id}", response_model=WorkflowOut)
def get_workflow(workflow_id: int, db: Session = Depends(get_db)):
    workflow = db.get(Workflow, workflow_id)
    if not workflow:
        raise HTTPException(404, "Цепочка не найдена")
    return workflow


@app.post("/api/workflows", response_model=WorkflowOut)
def create_workflow(payload: WorkflowIn, db: Session = Depends(get_db)):
    workflow = Workflow(name=payload.name, graph=payload.graph)
    db.add(workflow)
    db.commit()
    db.refresh(workflow)
    return workflow


@app.put("/api/workflows/{workflow_id}", response_model=WorkflowOut)
def update_workflow(workflow_id: int, payload: WorkflowIn, db: Session = Depends(get_db)):
    workflow = db.get(Workflow, workflow_id)
    if not workflow:
        raise HTTPException(404, "Цепочка не найдена")
    workflow.name = payload.name
    workflow.graph = payload.graph
    db.commit()
    db.refresh(workflow)
    return workflow


@app.post("/api/files", response_model=FileOut)
async def upload_file(file: UploadFile = File(...), db: Session = Depends(get_db)):
    filename = file.filename or "file"
    data = await file.read()
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(413, "Файл больше 20 МБ")
    mime = guess_mime(filename, file.content_type)
    kind = detect_kind(filename, mime)
    if kind == "image" and not mime.startswith("image/"):
        mime = guess_mime(filename, None)

    file_id = str(uuid.uuid4())
    ext = Path(filename).suffix.lower()
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    path = UPLOAD_DIR / f"{file_id}{ext}"
    path.write_bytes(data)

    try:
        text_content = extract_text(kind, path)
    except HTTPException:
        path.unlink(missing_ok=True)
        raise

    stored = UploadedFile(
        id=file_id,
        filename=filename,
        mime=mime,
        kind=kind,
        path=str(path),
        text_content=text_content,
    )
    db.add(stored)
    db.commit()
    db.refresh(stored)
    return stored


@app.post("/api/run")
def execute_graph(payload: RunRequest, db: Session = Depends(get_db)):
    agents = db.scalars(select(Agent)).all()
    errors = validate_graph(payload.graph, {agent.id for agent in agents})
    if errors:
        raise HTTPException(400, "\n".join(errors))

    files: list[UploadedFile] = []
    for file_id in payload.file_ids:
        stored = db.get(UploadedFile, file_id)
        if not stored:
            raise HTTPException(400, f"Вложение не найдено: {file_id}")
        files.append(stored)

    return run_graph(db, payload.graph, payload.prompt, files)
