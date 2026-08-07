# Родословная

Веб-редактор семейного древа: конструктор или JSON, SVG-превью и
экспорт в PDF. Данные хранятся только в `localStorage` браузера —
на сервер уходят лишь во время самого рендера.

## Стек

- **Бэкенд**: FastAPI, Pydantic, graphviz (`neato`), pytest, ruff
- **Фронтенд**: ES-модули JS, CodeMirror, `localStorage`
- **Инфраструктура**: Docker, GitHub Actions (тесты → образ в GHCR → деплой)

## Структура

```
backend/app/
  models.py         Pydantic-схема и валидация
  graph_builder.py   Построение графа (BFS поколений, рендер в SVG/PDF)
  main.py            /api/render/*, /api/sample
frontend/
  index.html, css/, js/
  js/i18n.js         Мультиязычность (ru/en), язык браузера + переключатель
.github/workflows/ci.yml
```

## Локальный запуск

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Открыть `http://localhost:8000` — фронтенд

## Docker

```bash
docker build -f backend/Dockerfile -t family-tree .
docker run -p 8000:8000 family-tree
```

## Тесты и линт

```bash
pip install -r backend/requirements-dev.txt
pytest
ruff check backend
```