"""Family-tree graph construction.

Refactored from the original ``neato.py`` script: the generation-stabilizing
BFS, the colour scheme, and the union-node connection logic are unchanged,
but the function now takes an in-memory dict (matching ``models.TreeData``)
instead of reading ``data.json`` from disk, and renders to bytes instead of
writing a file, so it can be called once per HTTP request.
"""
from __future__ import annotations

import re
from collections import deque
from typing import Any, Dict, List, Literal, Optional, Set, Tuple

import graphviz

GEN_COLORS: Dict[int, str] = {
    1: "#C1E1C1",
    2: "#FFF9C4",
    3: "#FFE0B2",
    4: "#F8BBD0",
    5: "#BBDEFB",
    6: "#E1BEE7",
}
DEFAULT_GEN_COLOR = "#FFFFFF"
MALE_BORDER = "#1F77B4"
FEMALE_BORDER = "#D62728"
UNKNOWN_BORDER = "#7F8C8D"

RenderFormat = Literal["svg", "pdf"]

_INDEX_SUFFIX = re.compile(r"-\d+$")


def get_display_name(name: str) -> str:
    """Strip a trailing '-N' disambiguation index (e.g. 'Alex-1' -> 'Alex')."""
    return _INDEX_SUFFIX.sub("", name)


def _compute_generations(all_people: Set[str], families: List[List[List[str]]]) -> Dict[str, int]:
    """BFS over a relative-distance graph so every connected branch lines up
    on the same generation axis, then shift so the eldest ancestor is gen 1.
    """
    adjacency: Dict[str, Dict[str, int]] = {person: {} for person in all_people}

    for parents, children in families:
        if len(parents) == 2:
            p1, p2 = parents
            adjacency[p1][p2] = 0
            adjacency[p2][p1] = 0
        for parent in parents:
            for child in children:
                adjacency[parent][child] = 1
                adjacency[child][parent] = -1

    generation: Dict[str, int] = {}
    for start in all_people:
        if start in generation:
            continue
        generation[start] = 0
        queue: deque[str] = deque([start])
        while queue:
            current = queue.popleft()
            for neighbor, diff in adjacency[current].items():
                if neighbor not in generation:
                    generation[neighbor] = generation[current] + diff
                    queue.append(neighbor)

    if generation:
        offset = 1 - min(generation.values())
        for person in generation:
            generation[person] += offset

    return generation


def build_graph(
    data: Dict[str, Any], seed: Optional[int] = None
) -> Tuple[graphviz.Digraph, Dict[str, int]]:
    families: List[List[List[str]]] = data["families"]
    males: Set[str] = set(data["males"])
    females: Set[str] = set(data["females"])
    all_people: Set[str] = males | females
    # Names referenced only inside `families` (not listed as male/female)
    # still get drawn, just with a neutral border, rather than crashing.
    for parents, children in families:
        all_people.update(parents)
        all_people.update(children)

    gen_map = _compute_generations(all_people, families)

    g = graphviz.Digraph("FamilyTree", engine="neato")
    g.attr(
        bgcolor="#FDFEFE",
        overlap="false",
        splines="true",
        sep="+45",
        pad="1.0",
        fontname="Arial",
    )
    if seed is not None:
        # `start=random<N>` reseeds neato's initial node placement; without it
        # neato's default initial layout is a deterministic function of the
        # input graph, so re-rendering identical data always produced the
        # identical picture. Passing a fresh seed per request restores the
        # "different layout each time" behaviour the old script had, and
        # lets the person nudge a crooked layout into a different one via
        # "Перегенерировать" without touching their data.
        g.attr(start=f"random{seed}")

    for name in all_people:
        gen = gen_map.get(name, 1)
        fill_color = GEN_COLORS.get(gen, DEFAULT_GEN_COLOR)
        if name in males:
            border_color = MALE_BORDER
        elif name in females:
            border_color = FEMALE_BORDER
        else:
            border_color = UNKNOWN_BORDER

        g.node(
            name,
            label=get_display_name(name),
            shape="box",
            style="filled,rounded,bold",
            fillcolor=fill_color,
            color=border_color,
            fontname="Arial",
            fontsize="11",
            margin="0.2,0.1",
        )

    for i, (parents, children) in enumerate(families):
        if len(parents) == 2:
            union_id = f"u_{i}"
            g.node(union_id, label="", shape="point", width="0.04", color="#27AE60")
            for parent in parents:
                g.edge(parent, union_id, dir="none", color="#27AE60", penwidth="2", len="0.8")
            for child in children:
                g.edge(union_id, child, color="#7F8C8D", penwidth="1.2", arrowsize="0.7", len="1.2")
        else:
            (parent,) = parents
            for child in children:
                g.edge(parent, child, color="#7F8C8D", penwidth="1.2", arrowsize="0.7", len="1.3")

    if gen_map:
        max_gen = max(gen_map.values())
        rows = "".join(
            f'<TR><TD BGCOLOR="{GEN_COLORS.get(n, DEFAULT_GEN_COLOR)}" WIDTH="20"></TD>'
            f'<TD BORDER="0">Поколение {n}</TD></TR>'
            for n in range(1, max_gen + 1)
        )
        legend_html = (
            '<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="4">'
            '<TR><TD COLSPAN="2" BORDER="0"><B>Поколения</B></TD></TR>'
            f"{rows}</TABLE>>"
        )
        g.node("legend", label=legend_html, shape="none", pos="-3,-3!")

    return g, gen_map


def render_tree(
    data: Dict[str, Any], fmt: RenderFormat = "svg", seed: Optional[int] = None
) -> bytes:
    """Build the graph and render it to bytes in the given format."""
    graph, _ = build_graph(data, seed=seed)
    return graph.pipe(format=fmt)
