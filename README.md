# Родословная

Веб-редактор семейного древа: конструктор или JSON, SVG-превью и
экспорт в SVG/PNG/PDF/JSON. Полностью статический сайт — без бэкенда
и без сборки. Все данные хранятся только в `localStorage` браузера,
на сервер вообще ничего не отправляется.

## Стек

- **Рендер дерева**: `@hpcc-js/wasm` — Graphviz (движок `neato`), скомпилированный
  в WebAssembly, выполняется прямо в браузере
- **Фронтенд**: ES-модули JS (без фреймворка и без сборщика), CodeMirror, `localStorage`
- **PDF-экспорт**: jsPDF + svg2pdf.js (тоже в браузере)
- **Инфраструктура**: GitHub Pages, деплой через GitHub Actions

Раньше рендер SVG/PDF выполнял Python/FastAPI-бэкенд, вызывавший системный
бинарник Graphviz. Теперь та же логика построения графа (`js/graph-builder.js`)
и та же вычислительная часть (BFS поколений) перенесены на JS, а сам layout
(`neato`) выполняет WASM-сборка настоящего Graphviz — результат идентичен
прежнему серверному рендеру. Backend, Docker и Python в проекте больше не нужны.

## Структура

```
index.html, css/, favicon.svg
js/
  graph-builder.js   Построение DOT-графа (порт бывшего backend/app/graph_builder.py)
  render.js          Рендер DOT → SVG через @hpcc-js/wasm (движок neato)
  export-pdf.js       Экспорт готового SVG в PDF (jsPDF + svg2pdf.js)
  sample.js           Загрузка встроенных примеров (JSON-файлы рядом с сайтом)
  model.js            Состояние дерева + валидация формата
  canvas.js           Рендер-цикл, pan/zoom, фокус на узле
  editor-constructor.js, editor-json.js   Два режима редактирования
  storage.js          Сохранённые деревья и черновик в localStorage
  i18n.js             Мультиязычность (ru/en)
sample-data-en.json, sample-data-jp.json
.github/workflows/deploy.yml   Деплой на GitHub Pages при пуше в main
```

## Локальный запуск

Сборка не требуется — просто раздайте папку любым статическим сервером
и откройте её в браузере (нужен именно HTTP, не `file://`, из-за ES-модулей
и fetch примеров):

```bash
python3 -m http.server 8000
```

Открыть `http://localhost:8000`.

## Деплой на GitHub Pages

1. В настройках репозитория: **Settings → Pages → Source → GitHub Actions**.
2. Запушить в `main` — сработает `.github/workflows/deploy.yml` и сайт
   появится по адресу `https://<username>.github.io/<repo>/`.

Собирать образ, ставить Python или системный Graphviz не нужно — вся
раскладка графа считается в браузере пользователя через WebAssembly.

## Известные отличия от серверной версии

- PDF-экспорт теперь идёт через конвертацию готового SVG (`svg2pdf.js`),
  а не напрямую из Graphviz — в очень редких случаях возможны небольшие
  отличия в рендере шрифтов по сравнению с прежним PDF.
- Первый рендер дерева на странице требует загрузки `~2 МБ` WASM-модуля
  Graphviz с CDN (кешируется браузером после первого раза).
