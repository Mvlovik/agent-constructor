# Агентный конструктор

Локальное веб-приложение для сборки цепочек из настроенных LLM-агентов.

## Возможности

- Библиотека агентов: DeepSeek API и Gemini API, у каждого агента свой `baseURL`, токен, модель, температура, системный промпт и галочка «Режим рассуждения».
- Визуальный конструктор на React Flow: узлы «Вход», агент, «Условие», «Слияние», «Выход».
- Ветвление и слияние цепочек, условные переходы (проверка текста на вхождение подстроки или регулярное выражение), только DAG.
- Вложения: текст, PDF (извлекается текст) и изображения (передаются в Gemini; DeepSeek изображения не поддерживает).
- Сохранение и загрузка цепочек в PostgreSQL, результаты выполнения по каждому узлу.

## Структура

```
agent-constructor/
  backend/
    app/
      main.py       запуск FastAPI, CORS, подключение роутеров
      routers/      маршруты API: agents, workflows, uploads, run
      engine.py     проверка и выполнение графа
      providers.py  DeepSeek API и Gemini API
      files.py      загрузка и извлечение текста
      db.py         модели SQLAlchemy
      schemas.py    Pydantic-схемы
  frontend/
    src/
      App.tsx       вкладки «Конструктор» и «Агенты»
      pages/        страницы агентов и конструктора
      components/   палитра, инспектор, запуск, результаты, уведомления
      graph.ts      начальный граф и сериализация
      nodes.tsx     визуальные узлы React Flow
      api.ts        запросы к backend
  docs/             схема архитектуры, скриншоты, пояснительная записка
```

## Документация

- `docs/images/architecture.png` — схема архитектуры приложения.
- `docs/images/agents.png` — библиотека агентов.
- `docs/images/constructor.png` — конструктор цепочек с ветвлением.
- `docs/images/results.png` — результаты выполнения цепочки.
- `docs/Курсовой_проект_Илюхин_Агентный_конструктор.docx` — пояснительная записка курсового проекта.

## Запуск

Быстрый запуск backend и frontend в отдельных окнах:

```powershell
.\start.bat
```

Скрипт сам создаст `.venv` и установит `node_modules`, если их нет, запустит FastAPI и Vite и откроет `http://localhost:5173`.

### 1. PostgreSQL

Создайте базу данных:

```powershell
psql -U postgres -c "CREATE DATABASE agent_constructor;"
```

Скопируйте `backend/.env.example` в `backend/.env` и укажите в `DATABASE_URL` пароль пользователя `postgres`:

```
DATABASE_URL=postgresql+psycopg://postgres:ВАШ_ПАРОЛЬ@localhost:5432/agent_constructor
```

Таблицы создаются автоматически при старте бэкенда.

### 2. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

API будет доступно на http://localhost:8000 (документация — http://localhost:8000/docs).

### 3. Frontend

Во втором терминале:

```powershell
cd frontend
npm install
npm run dev
```

Откройте http://localhost:5173. Запросы к `/api` проксируются на `localhost:8000`.

## Как пользоваться

1. Вкладка **«Агенты»** — добавьте агента: провайдер, токен, модель, при необходимости `baseURL`, системный промпт и режим рассуждения.
2. Вкладка **«Конструктор»** — узлы «Вход» и «Выход» уже на холсте; из палитры добавляются агенты, условия и слияния. Соединяйте выходы со входами: у условия два выхода — «да» и «нет». Узлы удаляются клавишами Delete/Backspace или кнопкой в инспекторе.
3. Сохраните цепочку и запустите её: введите запрос, при необходимости прикрепите файлы и нажмите «Запустить цепочку».

## Провайдеры

- **DeepSeek**: `baseURL` по умолчанию `https://api.deepseek.com`, модели `deepseek-chat` / `deepseek-reasoner`. Галочка «Режим рассуждения» переключает модель на `deepseek-reasoner`, если в названии модели нет `reasoner` или `r1`.
- **Gemini**: `baseURL` по умолчанию `https://generativelanguage.googleapis.com`, например модель `gemini-2.5-flash`. Галочка «Режим рассуждения» добавляет `thinkingConfig.includeThoughts`, размышления показываются отдельным блоком.

## Ограничения MVP

- Граф выполняется последовательно в топологическом порядке (без параллельных потоков).
- Вложения прикрепляются к запуску и доступны всем агентам цепочки.
- Размер файла — до 20 МБ, извлекаемого текста — до 60 000 символов.
