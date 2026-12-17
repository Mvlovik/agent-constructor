import base64
from dataclasses import dataclass
from typing import Any

import httpx

from .db import Agent, UploadedFile

DEFAULT_BASE_URLS = {
    "deepseek": "https://api.deepseek.com",
    "gemini": "https://generativelanguage.googleapis.com",
}


@dataclass
class AgentResult:
    text: str
    reasoning: str = ""


def _prepare_input(text: str, files: list[UploadedFile]) -> tuple[str, list[UploadedFile]]:
    chunks: list[str] = [text or ""]
    images: list[UploadedFile] = []
    for file in files:
        if file.kind == "image":
            images.append(file)
        elif file.text_content:
            chunks.append(f"[Файл: {file.filename}]\n{file.text_content}")
    return "\n\n".join(chunk for chunk in chunks if chunk).strip(), images


def call_agent(agent: Agent, text: str, files: list[UploadedFile]) -> AgentResult:
    user_text, images = _prepare_input(text, files)
    if agent.provider == "deepseek":
        return _call_deepseek(agent, user_text, images)
    if agent.provider == "gemini":
        return _call_gemini(agent, user_text, images)
    raise RuntimeError(f"Неизвестный провайдер: {agent.provider}")


def _call_deepseek(agent: Agent, user_text: str, images: list[UploadedFile]) -> AgentResult:
    if not agent.api_token:
        raise RuntimeError("Не задан API-токен DeepSeek")
    base = (agent.base_url or DEFAULT_BASE_URLS["deepseek"]).rstrip("/")
    model = agent.model.strip()
    if agent.reasoning and "reason" not in model.lower() and "r1" not in model.lower():
        model = "deepseek-reasoner"
    if images:
        names = ", ".join(file.filename for file in images)
        user_text += f"\n\n[Изображения не переданы: DeepSeek не поддерживает изображения ({names})]"

    messages: list[dict[str, str]] = []
    if agent.system_prompt.strip():
        messages.append({"role": "system", "content": agent.system_prompt})
    messages.append({"role": "user", "content": user_text})

    payload = {
        "model": model,
        "messages": messages,
        "temperature": agent.temperature,
        "stream": False,
    }
    try:
        response = httpx.post(
            f"{base}/chat/completions",
            headers={"Authorization": f"Bearer {agent.api_token}"},
            json=payload,
            timeout=180,
        )
    except httpx.HTTPError as exc:
        raise RuntimeError(f"DeepSeek: ошибка сети — {exc}") from exc
    if response.status_code >= 400:
        raise RuntimeError(f"DeepSeek {response.status_code}: {response.text[:500]}")

    data: dict[str, Any] = response.json()
    message = (data.get("choices") or [{}])[0].get("message") or {}
    return AgentResult(
        text=message.get("content") or "",
        reasoning=message.get("reasoning_content") or "",
    )


def _call_gemini(agent: Agent, user_text: str, images: list[UploadedFile]) -> AgentResult:
    if not agent.api_token:
        raise RuntimeError("Не задан API-ключ Gemini")
    base = (agent.base_url or DEFAULT_BASE_URLS["gemini"]).rstrip("/")
    model = agent.model.strip()
    url = f"{base}/v1beta/models/{model}:generateContent"

    parts: list[dict[str, Any]] = []
    if user_text:
        parts.append({"text": user_text})
    for file in images:
        try:
            raw = open(file.path, "rb").read()
        except OSError as exc:
            raise RuntimeError(f"Не удалось прочитать изображение {file.filename}: {exc}") from exc
        parts.append(
            {
                "inlineData": {
                    "mimeType": file.mime,
                    "data": base64.b64encode(raw).decode("ascii"),
                }
            }
        )
    if not parts:
        parts.append({"text": ""})

    payload: dict[str, Any] = {"contents": [{"role": "user", "parts": parts}]}
    if agent.system_prompt.strip():
        payload["systemInstruction"] = {"parts": [{"text": agent.system_prompt}]}
    generation_config: dict[str, Any] = {"temperature": agent.temperature}
    if agent.reasoning:
        generation_config["thinkingConfig"] = {"includeThoughts": True}
    payload["generationConfig"] = generation_config

    try:
        response = httpx.post(url, params={"key": agent.api_token}, json=payload, timeout=180)
    except httpx.HTTPError as exc:
        raise RuntimeError(f"Gemini: ошибка сети — {exc}") from exc
    if response.status_code >= 400:
        raise RuntimeError(f"Gemini {response.status_code}: {response.text[:500]}")

    data: dict[str, Any] = response.json()
    candidates = data.get("candidates") or []
    if not candidates:
        block = (data.get("promptFeedback") or {}).get("blockReason")
        suffix = f" (blockReason: {block})" if block else ""
        raise RuntimeError(f"Gemini не вернул ответ{suffix}")

    out_parts = (candidates[0].get("content") or {}).get("parts") or []
    texts: list[str] = []
    thoughts: list[str] = []
    for part in out_parts:
        if "text" not in part:
            continue
        if part.get("thought"):
            thoughts.append(part["text"])
        else:
            texts.append(part["text"])
    return AgentResult(text="\n".join(texts).strip(), reasoning="\n".join(thoughts).strip())
