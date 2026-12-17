from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class AgentIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    provider: Literal["deepseek", "gemini"]
    base_url: str = ""
    api_token: str = ""
    model: str = Field(min_length=1, max_length=120)
    reasoning: bool = False
    system_prompt: str = ""
    temperature: float = Field(default=0.7, ge=0, le=2)


class AgentUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    provider: Literal["deepseek", "gemini"] | None = None
    base_url: str | None = None
    api_token: str | None = None
    model: str | None = None
    reasoning: bool | None = None
    system_prompt: str | None = None
    temperature: float | None = Field(default=None, ge=0, le=2)


class AgentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    provider: str
    base_url: str
    model: str
    reasoning: bool
    system_prompt: str
    temperature: float
    has_token: bool = False


class WorkflowIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    graph: dict[str, Any]


class WorkflowOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    graph: dict[str, Any]


class WorkflowSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class FileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    filename: str
    mime: str
    kind: str


class RunRequest(BaseModel):
    graph: dict[str, Any]
    prompt: str = ""
    file_ids: list[str] = []
