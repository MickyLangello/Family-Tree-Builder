import graphviz
import os
import re
import json
from typing import List, Dict, Set, Tuple, Any

# Папка для вывода
BASE_DIR: str = os.path.dirname(os.path.abspath(__file__))
OUT_DIR: str = os.path.join(BASE_DIR, "outputs")
DATA_FILE: str = os.path.join(BASE_DIR, "data.json")
os.makedirs(OUT_DIR, exist_ok=True)

# ── 1. ЗАГРУЗКА ДАННЫХ ───────────────────────────────────────────────────────
with open(DATA_FILE, "r", encoding="utf-8") as f:
    data: Dict[str, Any] = json.load(f)

families: List[List[List[str]]] = data["families"]
MALES: Set[str] = set(data["males"])
FEMALES: Set[str] = set(data["females"])

# ── 2. ВСПОМОГАТЕЛЬНАЯ ФУНКЦИЯ ДЛЯ ОЧИСТКИ ИМЕНИ ─────────────────────────────
def get_display_name(name: str) -> str:
    """Удаляет индекс (напр. 'Саша-1' -> 'Саша') для отображения на графе."""
    return re.sub(r'-\d+$', '', name)

# ── 3. АЛГОРИТМ СТАБИЛИЗАЦИИ ПОКОЛЕНИЙ ───────────────────────────────────────
all_people: Set[str] = MALES | FEMALES

# Строим граф относительных расстояний между поколениями.
# Ключ: человек, Значение: словарь {сосед: разница_в_поколениях}
adj: Dict[str, Dict[str, int]] = {p: {} for p in all_people}

for parents, children in families:
    # Супруги строго одного поколения (разница 0)
    if len(parents) == 2:
        p1, p2 = parents
        adj[p1][p2] = 0
        adj[p2][p1] = 0
    
    # Дети на 1 поколение младше родителей (+1), родители на 1 старше (-1)
    for p in parents:
        for c in children:
            adj[p][c] = 1
            adj[c][p] = -1

# Обход графа (BFS) для вычисления относительных поколений
gen_map: Dict[str, int] = {}
for start_node in all_people:
    if start_node not in gen_map:
        queue: List[str] = [start_node]
        gen_map[start_node] = 0  # Точка отсчета для текущей ветви
        
        while queue:
            curr: str = queue.pop(0)
            for neighbor, diff in adj[curr].items():
                if neighbor not in gen_map:
                    # Назначаем поколение относительно текущего человека
                    gen_map[neighbor] = gen_map[curr] + diff
                    queue.append(neighbor)

# Сдвигаем все поколения так, чтобы самый старший предок получил поколение 1.
min_gen: int = min(gen_map.values())
offset: int = 1 - min_gen
for p in gen_map:
    gen_map[p] += offset

GEN_COLORS: Dict[int, str] = {
    1: "#C1E1C1", 2: "#FFF9C4", 3: "#FFE0B2", 4: "#F8BBD0", 5: "#BBDEFB", 6: "#E1BEE7"
}

# ── 4. СОЗДАНИЕ ГРАФА ────────────────────────────────────────────────────────
g = graphviz.Digraph("FamilyTreeFinal", engine="neato")
g.attr(
    bgcolor="#FDFEFE", overlap="false", splines="true",
    sep="+45", pad="1.0", fontname="Arial"
)

# Узлы людей
for name in all_people:
    gen: int = gen_map.get(name, 1)
    fill_color: str = GEN_COLORS.get(gen, "#FFFFFF")
    border_color: str = "#1F77B4" if name in MALES else "#D62728"
    
    g.node(name, label=get_display_name(name), 
           shape="box", style="filled,rounded,bold", 
           fillcolor=fill_color, color=border_color,
           fontname="Arial", fontsize="11", margin="0.2,0.1")

# Узлы связей
for i, (parents, children) in enumerate(families):
    if len(parents) == 2:
        uid: str = f"u_{i}"
        g.node(uid, label="", shape="point", width="0.04", color="#27AE60")
        for p in parents:
            g.edge(p, uid, dir="none", color="#27AE60", penwidth="2", len="0.8")
        for child in children:
            g.edge(uid, child, color="#7F8C8D", penwidth="1.2", arrowsize="0.7", len="1.2")
    elif len(parents) == 1:
        p: str = parents[0]
        for child in children:
            g.edge(p, child, color="#7F8C8D", penwidth="1.2", arrowsize="0.7", len="1.3")

# ── 5. ЛЕГЕНДА ───────────────────────────────────────────────────────────────
max_gen: int = max(gen_map.values())
legend_html: str = '<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="4">'
legend_html += '<TR><TD COLSPAN="2" BORDER="0"><B>Поколения</B></TD></TR>'
for g_num in range(1, max_gen + 1):
    c: str = GEN_COLORS.get(g_num, "#FFFFFF")
    legend_html += f'<TR><TD BGCOLOR="{c}" WIDTH="20"></TD><TD BORDER="0">Поколение {g_num}</TD></TR>'
legend_html += '</TABLE>>'

g.node("legend", label=legend_html, shape="none", pos="-3,-3!")

# ── 6. СОХРАНЕНИЕ ───────────────────────────────────────────────────────────
output_path: str = os.path.join(OUT_DIR, "family_tree")
g.render(output_path, format="pdf", cleanup=True)

print(f"Готово! Файл: {output_path}.pdf")