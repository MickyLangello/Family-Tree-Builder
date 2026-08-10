# Родословная

[![Deploy to GitHub Pages](https://github.com/mickylangello/Family-Tree-Builder/actions/workflows/deploy.yml/badge.svg)](https://github.com/mickylangello/Family-Tree-Builder/actions)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Online-brightgreen)](https://mickylangello.github.io/Family-Tree-Builder/)
![Graphviz WASM](https://img.shields.io/badge/graphviz-wasm-orange.svg)
![Platform](https://img.shields.io/badge/platform-Web-lightgrey.svg)

Веб-редактор семейного древа: конструктор или JSON, SVG-превью, экспорт
в SVG/PNG/PDF/JSON. Статический сайт без сборки и без бэкенда — все данные
хранятся в `localStorage` браузера.

Попробовать проект в браузере: [https://mickylangello.github.io/Family-Tree-Builder/](https://mickylangello.github.io/Family-Tree-Builder/)

![Скриншот страницы](docs/screenshots/page.png)

## Стек

- Рендер дерева: `@hpcc-js/wasm` (Graphviz в WebAssembly), в браузере
- Фронтенд: ES-модули JS, без фреймворка и сборщика, CodeMirror
- PDF-экспорт: jsPDF + svg2pdf.js
- Деплой: GitHub Pages через GitHub Actions

## Структура

```
index.html, css/, favicon.svg
js/
  graph-builder.js     Построение DOT-графа из данных дерева
  render.js             Рендер DOT → SVG через @hpcc-js/wasm
  export-pdf.js          Экспорт SVG в PDF
  sample.js               Загрузка встроенных примеров
  model.js                 Состояние дерева и валидация формата
  canvas.js                 Рендер-цикл, pan/zoom, фокус на узле
  editor-constructor.js, editor-json.js   Режимы редактирования
  storage.js                Сохранённые деревья и черновик в localStorage
  i18n.js                    Мультиязычность (ru/en)
sample-data-en.json, sample-data-jp.json
.github/workflows/deploy.yml   Деплой на GitHub Pages при пуше в main
```

## Локальный запуск

Нужен HTTP-сервер из-за ES-модулей и fetch примеров:

```bash
python -m http.server 8000
```

Открыть `http://localhost:8000`.

## Self-hosted версия

В ветке `backend-python` есть отдельная self-hosted версия с Python-бэкендом
и системным Graphviz. Раскладка там доступна только через `neato`, но
рендер визуально более качественный, чем у WASM-сборки.

## Скриншоты
|                                       |                                    |
| :-------------------------------------------: | :--------------------------------------------: |
| ![jp, dot](docs/screenshots/jp_dot.png)       | ![jp, neato](docs/screenshots/jp_neato.png)    |

![en, dot](docs/screenshots/en_dot.png)