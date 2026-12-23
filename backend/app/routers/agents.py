from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import Agent, get_db
from ..schemas import AgentIn, AgentOut, AgentUpdate

router = APIRouter(prefix="/api/agents", tags=["agents"])


def _agent_out(agent: Agent) -> AgentOut:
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


@router.get("", response_model=list[AgentOut])
def list_agents(db: Session = Depends(get_db)):
    agents = db.scalars(select(Agent).order_by(Agent.id)).all()
    return [_agent_out(agent) for agent in agents]


@router.post("", response_model=AgentOut)
def create_agent(payload: AgentIn, db: Session = Depends(get_db)):
    agent = Agent(**payload.model_dump())
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return _agent_out(agent)


@router.put("/{agent_id}", response_model=AgentOut)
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
    return _agent_out(agent)


@router.delete("/{agent_id}")
def delete_agent(agent_id: int, db: Session = Depends(get_db)):
    agent = db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(404, "Агент не найден")
    db.delete(agent)
    db.commit()
    return {"ok": True}
