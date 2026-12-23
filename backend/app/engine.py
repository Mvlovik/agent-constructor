import re
from collections import deque
from typing import Any

from sqlalchemy.orm import Session

from . import providers
from .db import Agent, UploadedFile

NODE_TYPES = {"input", "agent", "condition", "merge", "output"}
CONDITION_MODES = {"contains", "not_contains", "regex"}


def _label(node: dict[str, Any]) -> str:
    return str((node.get("data") or {}).get("label") or node.get("type") or "Узел")


def _topological_order(nodes: dict[str, dict[str, Any]], edges: list[Any]) -> list[str] | None:
    adjacency: dict[str, list[str]] = {nid: [] for nid in nodes}
    indegree = {nid: 0 for nid in nodes}
    for edge in edges:
        if not isinstance(edge, dict):
            continue
        source, target = str(edge.get("source")), str(edge.get("target"))
        if source in nodes and target in nodes:
            adjacency[source].append(target)
            indegree[target] += 1

    queue = deque(nid for nid, degree in indegree.items() if degree == 0)
    order: list[str] = []
    while queue:
        current = queue.popleft()
        order.append(current)
        for nxt in adjacency[current]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)
    return order if len(order) == len(nodes) else None


def validate_graph(graph: dict[str, Any], agent_ids: set[int]) -> list[str]:
    if not isinstance(graph, dict):
        return ["Некорректный формат графа"]
    raw_nodes = graph.get("nodes")
    if not isinstance(raw_nodes, list) or not raw_nodes:
        return ["Граф пуст"]

    errors: list[str] = []
    nodes: dict[str, dict[str, Any]] = {}
    for node in raw_nodes:
        if not isinstance(node, dict) or not node.get("id"):
            errors.append("Найден узел без идентификатора")
            continue
        nid = str(node["id"])
        nodes[nid] = node
        node_type = node.get("type")
        data = node.get("data") or {}
        label = _label(node)
        if node_type not in NODE_TYPES:
            errors.append(f"Неизвестный тип узла: {node_type}")
        elif node_type == "agent":
            try:
                agent_id = int(data.get("agentId"))
            except (TypeError, ValueError):
                errors.append(f"Узел «{label}» не привязан к агенту")
                continue
            if agent_id not in agent_ids:
                errors.append(f"Агент для узла «{label}» не найден в библиотеке")
        elif node_type == "condition":
            mode = data.get("mode")
            pattern = str(data.get("pattern") or "").strip()
            if mode not in CONDITION_MODES:
                errors.append(f"Условие «{label}»: неизвестный режим проверки")
            if not pattern:
                errors.append(f"Условие «{label}»: не задан шаблон")
            elif mode == "regex":
                try:
                    re.compile(pattern)
                except re.error as exc:
                    errors.append(f"Условие «{label}»: некорректное регулярное выражение ({exc})")

    node_types = {node.get("type") for node in nodes.values()}
    if "input" not in node_types:
        errors.append("Добавьте на холст узел «Вход»")
    if "output" not in node_types:
        errors.append("Добавьте на холст узел «Выход»")

    edges = graph.get("edges") if isinstance(graph.get("edges"), list) else []
    for edge in edges:
        if not isinstance(edge, dict):
            errors.append("Некорректная связь")
            continue
        source, target = str(edge.get("source")), str(edge.get("target"))
        if source not in nodes or target not in nodes:
            errors.append("Связь ссылается на несуществующий узел")
            continue
        if source == target:
            errors.append(f"Узел «{_label(nodes[source])}» соединён сам с собой")
            continue
        if nodes[source].get("type") == "condition" and edge.get("sourceHandle") not in ("true", "false"):
            errors.append(f"Условие «{_label(nodes[source])}»: связь должна выходить из «да» или «нет»")

    if nodes and _topological_order(nodes, edges) is None:
        errors.append("Граф содержит цикл — допустимы только ациклические цепочки (DAG)")
    return errors


def _condition_result(mode: str, pattern: str, text: str) -> bool:
    if mode == "not_contains":
        return pattern.lower() not in text.lower()
    if mode == "regex":
        return re.search(pattern, text, flags=re.IGNORECASE) is not None
    return pattern.lower() in text.lower()


def run_graph(
    db: Session,
    graph: dict[str, Any],
    prompt: str = "",
    files: list[UploadedFile] | None = None,
) -> dict[str, Any]:
    files = files or []
    nodes = {
        str(node["id"]): node
        for node in (graph.get("nodes") or [])
        if isinstance(node, dict) and node.get("id")
    }
    edges = [edge for edge in (graph.get("edges") or []) if isinstance(edge, dict)]
    order = _topological_order(nodes, edges) or []

    incoming: dict[str, list[dict[str, Any]]] = {nid: [] for nid in nodes}
    for edge in edges:
        source, target = str(edge.get("source")), str(edge.get("target"))
        if source in nodes and target in incoming:
            incoming[target].append(edge)

    states: dict[str, dict[str, Any]] = {}

    def make_state(node: dict[str, Any], **extra: Any) -> dict[str, Any]:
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
        node = nodes[nid]
        node_type = node.get("type")
        data = node.get("data") or {}

        if node_type == "input":
            states[nid] = make_state(node, output=prompt, files=list(files))
            continue

        active: list[tuple[dict[str, Any], dict[str, Any]]] = []
        for edge in incoming[nid]:
            source_id = str(edge.get("source"))
            source_state = states.get(source_id)
            if not source_state or source_state["status"] != "done":
                continue
            if nodes[source_id].get("type") == "condition":
                expected = "true" if source_state["cond"] else "false"
                if edge.get("sourceHandle") != expected:
                    continue
            active.append((edge, source_state))

        if not active:
            states[nid] = make_state(node, status="skipped")
            continue

        if len(active) == 1:
            combined = (active[0][1]["output"] or "").strip()
        else:
            combined = "\n\n".join(
                f"[{state['label'] or 'Узел'}]\n{(state['output'] or '').strip()}"
                for _, state in active
            ).strip()

        attachments: list[UploadedFile] = []
        seen_files: set[str] = set()
        for _, state in active:
            for file in state["files"]:
                if file.id not in seen_files:
                    seen_files.add(file.id)
                    attachments.append(file)

        if node_type == "condition":
            mode = data.get("mode") or "contains"
            pattern = str(data.get("pattern") or "")
            try:
                matched = _condition_result(mode, pattern, combined)
            except re.error as exc:
                states[nid] = make_state(node, status="error", error=f"Ошибка регулярного выражения: {exc}")
                continue
            states[nid] = make_state(node, output=combined, cond=matched, files=attachments)

        elif node_type in ("merge", "output"):
            states[nid] = make_state(node, output=combined, files=attachments)

        elif node_type == "agent":
            try:
                agent_id = int(data.get("agentId"))
            except (TypeError, ValueError):
                states[nid] = make_state(node, status="error", error="Узел не привязан к агенту")
                continue
            agent = db.get(Agent, agent_id)
            if not agent:
                states[nid] = make_state(node, status="error", error="Агент не найден в библиотеке")
                continue
            try:
                result = providers.call_agent(agent, combined, attachments)
                states[nid] = make_state(
                    node,
                    output=result.text,
                    reasoning=result.reasoning,
                    files=attachments,
                )
            except Exception as exc:  # noqa: BLE001 - ошибка узла не должна ронять весь запуск
                states[nid] = make_state(node, status="error", error=str(exc), files=attachments)

        else:
            states[nid] = make_state(node, status="error", error="Неизвестный тип узла")

    final = [
        {"nodeId": nid, "label": states[nid]["label"], "text": states[nid]["output"]}
        for nid, node in nodes.items()
        if node.get("type") == "output" and nid in states and states[nid]["status"] == "done"
    ]
    node_results = [
        {
            "id": states[nid]["id"],
            "label": states[nid]["label"],
            "type": states[nid]["type"],
            "status": states[nid]["status"],
            "output": states[nid]["output"],
            "reasoning": states[nid]["reasoning"],
            "error": states[nid]["error"],
            "cond": states[nid]["cond"],
        }
        for nid in order
        if nid in states
    ]
    return {"final": final, "nodes": node_results}
