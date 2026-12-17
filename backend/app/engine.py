import re
from typing import Any

from sqlalchemy.orm import Session

from . import providers
from .db import Agent, UploadedFile

NODE_TYPES = {"input", "agent", "condition", "merge", "output"}
CONDITION_MODES = {"contains", "not_contains", "regex"}


def _label(node: dict[str, Any]) -> str:
    return str((node.get("data") or {}).get("label") or node.get("type") or "Узел")


def _topological_order(ids: dict[str, dict[str, Any]], edges: list[dict[str, Any]]) -> list[str] | None:
    adjacency: dict[str, list[str]] = {nid: [] for nid in ids}
    indegree: dict[str, int] = {nid: 0 for nid in ids}
    for edge in edges:
        if not isinstance(edge, dict):
            continue
        source, target = str(edge.get("source")), str(edge.get("target"))
        if source in ids and target in ids:
            adjacency[source].append(target)
            indegree[target] += 1
    queue = [nid for nid, deg in indegree.items() if deg == 0]
    order: list[str] = []
    while queue:
        current = queue.pop(0)
        order.append(current)
        for nxt in adjacency[current]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)
    return order if len(order) == len(ids) else None


def validate_graph(graph: dict[str, Any], agent_ids: set[int]) -> list[str]:
    errors: list[str] = []
    if not isinstance(graph, dict):
        return ["Некорректный формат графа"]
    nodes = graph.get("nodes")
    edges = graph.get("edges")
    if not isinstance(nodes, list) or not nodes:
        return ["Граф пуст"]
    if not isinstance(edges, list):
        edges = []

    ids: dict[str, dict[str, Any]] = {}
    for node in nodes:
        if not isinstance(node, dict) or not node.get("id"):
            errors.append("Найден узел без идентификатора")
            continue
        nid = str(node["id"])
        ids[nid] = node
        node_type = node.get("type")
        data = node.get("data") or {}
        if node_type not in NODE_TYPES:
            errors.append(f"Неизвестный тип узла: {node_type}")
        if node_type == "agent":
            try:
                agent_id = int(data.get("agentId"))
            except (TypeError, ValueError):
                errors.append(f"Узел «{_label(node)}» не привязан к агенту")
                continue
            if agent_id not in agent_ids:
                errors.append(f"Агент для узла «{_label(node)}» не найден в библиотеке")
        if node_type == "condition":
            if data.get("mode") not in CONDITION_MODES:
                errors.append(f"Условие «{_label(node)}»: неизвестный режим проверки")
            if not str(data.get("pattern") or "").strip():
                errors.append(f"Условие «{_label(node)}»: не задан шаблон")
            elif data.get("mode") == "regex":
                try:
                    re.compile(str(data.get("pattern")))
                except re.error as exc:
                    errors.append(f"Условие «{_label(node)}»: некорректное регулярное выражение ({exc})")

    if not any(n.get("type") == "input" for n in ids.values()):
        errors.append("Добавьте на холст узел «Вход»")
    if not any(n.get("type") == "output" for n in ids.values()):
        errors.append("Добавьте на холст узел «Выход»")

    for edge in edges:
        if not isinstance(edge, dict):
            errors.append("Некорректная связь")
            continue
        source, target = str(edge.get("source")), str(edge.get("target"))
        if source not in ids or target not in ids:
            errors.append("Связь ссылается на несуществующий узел")
            continue
        if source == target:
            errors.append(f"Узел «{_label(ids[source])}» соединён сам с собой")
            continue
        if ids[source].get("type") == "condition" and edge.get("sourceHandle") not in ("true", "false"):
            errors.append(f"Условие «{_label(ids[source])}»: связь должна выходить из «да» или «нет»")

    if ids and _topological_order(ids, edges) is None:
        errors.append("Граф содержит цикл — допустимы только ациклические цепочки (DAG)")
    return errors


def _union_files(groups: list[list[UploadedFile]]) -> list[UploadedFile]:
    result: list[UploadedFile] = []
    seen: set[str] = set()
    for group in groups:
        for file in group:
            if file.id not in seen:
                seen.add(file.id)
                result.append(file)
    return result


def _combine(active: list[tuple[dict[str, Any], dict[str, Any]]]) -> str:
    if len(active) == 1:
        return (active[0][1]["output"] or "").strip()
    parts = []
    for _, state in active:
        label = state["label"] or "Узел"
        parts.append(f"[{label}]\n{(state['output'] or '').strip()}")
    return "\n\n".join(parts).strip()


def run_graph(
    db: Session,
    graph: dict[str, Any],
    prompt: str = "",
    files: list[UploadedFile] | None = None,
) -> dict[str, Any]:
    files = files or []
    nodes = graph.get("nodes") or []
    edges = [edge for edge in (graph.get("edges") or []) if isinstance(edge, dict)]
    by_id = {str(node["id"]): node for node in nodes}
    order = _topological_order(by_id, edges) or []
    incoming: dict[str, list[dict[str, Any]]] = {nid: [] for nid in by_id}
    for edge in edges:
        target = str(edge.get("target"))
        if target in incoming and str(edge.get("source")) in by_id:
            incoming[target].append(edge)

    states: dict[str, dict[str, Any]] = {}

    def new_state(node: dict[str, Any], **extra: Any) -> dict[str, Any]:
        state = {
            "id": str(node["id"]),
            "label": _label(node),
            "type": node.get("type"),
            "status": "done",
            "output": "",
            "reasoning": "",
            "error": "",
            "cond": None,
            "files": [],
        }
        state.update(extra)
        return state

    for nid in order:
        node = by_id[nid]
        node_type = node.get("type")
        data = node.get("data") or {}

        if node_type == "input":
            states[nid] = new_state(node, output=prompt, files=list(files))
            continue

        active: list[tuple[dict[str, Any], dict[str, Any]]] = []
        for edge in incoming[nid]:
            source_id = str(edge.get("source"))
            source_state = states.get(source_id)
            if not source_state or source_state["status"] != "done":
                continue
            if by_id[source_id].get("type") == "condition":
                handle = edge.get("sourceHandle")
                if handle == "true" and source_state["cond"] is True:
                    active.append((edge, source_state))
                elif handle == "false" and source_state["cond"] is False:
                    active.append((edge, source_state))
            else:
                active.append((edge, source_state))

        if not active:
            states[nid] = new_state(node, status="skipped")
            continue

        combined = _combine(active)
        attachments = _union_files([source["files"] for _, source in active])

        if node_type == "condition":
            mode = data.get("mode") or "contains"
            pattern = str(data.get("pattern") or "")
            try:
                if mode == "contains":
                    matched = pattern.lower() in combined.lower()
                elif mode == "not_contains":
                    matched = pattern.lower() not in combined.lower()
                else:
                    matched = re.search(pattern, combined, flags=re.IGNORECASE) is not None
            except re.error as exc:
                states[nid] = new_state(node, status="error", error=f"Ошибка регулярного выражения: {exc}")
                continue
            states[nid] = new_state(node, output=combined, cond=matched, files=attachments)

        elif node_type in ("merge", "output"):
            states[nid] = new_state(node, output=combined, files=attachments)

        elif node_type == "agent":
            try:
                agent_id = int(data.get("agentId"))
            except (TypeError, ValueError):
                states[nid] = new_state(node, status="error", error="Узел не привязан к агенту")
                continue
            agent = db.get(Agent, agent_id)
            if not agent:
                states[nid] = new_state(node, status="error", error="Агент не найден в библиотеке")
                continue
            try:
                result = providers.call_agent(agent, combined, attachments)
                states[nid] = new_state(
                    node,
                    output=result.text,
                    reasoning=result.reasoning,
                    files=attachments,
                )
            except Exception as exc:  # noqa: BLE001 - ошибка узла не должна ронять весь запуск
                states[nid] = new_state(node, status="error", error=str(exc), files=attachments)

    final: list[dict[str, Any]] = []
    for nid, node in by_id.items():
        state = states.get(nid)
        if node.get("type") == "output" and state and state["status"] == "done":
            final.append({"nodeId": nid, "label": state["label"], "text": state["output"]})

    node_results = []
    for nid in order:
        state = states.get(nid)
        if not state:
            continue
        node_results.append(
            {
                "id": state["id"],
                "label": state["label"],
                "type": state["type"],
                "status": state["status"],
                "output": state["output"],
                "reasoning": state["reasoning"],
                "error": state["error"],
                "cond": state["cond"],
            }
        )
    return {"final": final, "nodes": node_results}
