# UX Pilot

> **An AI-native workspace for UX research** — open your data, ask questions, get structured analyses with one-click visualizations. Powered by **uxiiimon**, an autonomous research agent that reads your files, thinks, and delivers results directly in the app.

![UX Pilot screenshot](docs/screenshot.png)

---

## What is UX Pilot?

UX Pilot is a local-first desktop web app that brings AI-powered UX research to your own machine. Point it at a folder of interview transcripts, survey exports, or field notes — then chat with the agent to run analyses, explore your data, and build research artefacts without ever leaving the app.

Everything runs locally. Your data never leaves your machine unless you configure a cloud LLM provider. Results are stored in an embedded vector database (LanceDB) and rendered as interactive visualisations inside the app.

---

## Features

### uxiiimon — your autonomous research agent
- Reads and writes files in your project folder autonomously
- Chains multiple tool calls to answer complex questions
- Streams responses in real-time with live agent step indicators
- Works with any LLM: OpenAI, Claude, Gemini, Ollama (local), GitHub Models, Azure OpenAI

### Five built-in UX analysis tools
| Analysis | What it does |
|---|---|
| **Affinity Diagram** | Groups raw observations into labelled clusters and themes |
| **User Personas** | Generates data-driven personas with goals, pain points, and behaviour patterns |
| **Sentiment Analysis** | Scores positive / negative / neutral sentiment across your research data |
| **Theme Clustering** | Identifies and groups recurring themes with frequency counts |
| **Journey Map** | Builds a customer journey map with stages, touchpoints, emotions, and opportunities |

### VS Code-inspired workspace
- **File Explorer** — Browse and preview any file in your project folder
- **Multi-tab viewer** — Open multiple files and analysis results side by side
- **Chat panel** — Persistent chat history with multiple sessions, stored in `localStorage`
- **Results panel** — All analyses saved to LanceDB and rendered with interactive visualisations
- **Expandable panels** — Right panel can take over the full screen for focused analysis

### Built for real research workflows
- Select specific files before running an analysis to scope it precisely
- Clickable file paths in chat open the file directly in the viewer
- Agent step indicators show exactly what uxiiimon is doing while it works
- Collapsible reasoning blocks keep the chat clean while staying transparent

---

## Screenshots

| Chat + file explorer | Analysis results |
|---|---|
| *(ask uxiiimon anything about your data)* | *(interactive affinity diagram, persona cards, journey maps…)* |

---

## Quick start

### Requirements
- **Python 3.10+**
- **Node.js 18+**
- An LLM API key — or [Ollama](https://ollama.ai) running locally (free, no key needed)

### 1. Clone

```bash
git clone https://github.com/your-username/ux-pilot.git
cd ux-pilot
```

### 2. Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate       # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env
# Open .env and set your LLM provider + API key (see LLM configuration below)

python main.py
# → Running on http://localhost:8000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
# → Running on http://localhost:3000
```

### Or use the one-command start scripts

```bash
# Terminal 1 — backend
./start-backend.sh

# Terminal 2 — frontend
./start-frontend.sh
```

Open **http://localhost:3000** and you're ready to go.

---

## LLM configuration

Edit `backend/.env` to choose your provider:

```env
# OpenAI (GPT-4o recommended)
LLM_PROVIDER=openai
LLM_MODEL=gpt-4o
LLM_API_KEY=sk-...

# Anthropic Claude
LLM_PROVIDER=anthropic
LLM_MODEL=claude-3-5-sonnet-20241022
LLM_API_KEY=sk-ant-...

# Ollama — fully local, no API key needed
LLM_PROVIDER=ollama
LLM_MODEL=llama3.1:8b
LLM_API_BASE=http://localhost:11434

# GitHub Models (free tier available)
LLM_PROVIDER=github_copilot
LLM_MODEL=gpt-4o
LLM_API_KEY=ghp_...
LLM_API_BASE=https://models.inference.ai.azure.com

# Azure OpenAI
LLM_PROVIDER=azure
LLM_MODEL=azure/gpt-4o
LLM_API_KEY=...
LLM_API_BASE=https://your-resource.openai.azure.com
```

You can also change the provider at any time via the **Settings** gear icon inside the app — no restart required.

---

## How to use it

1. **Open a folder** — click "Open Folder" in the sidebar and type the absolute path to your research data directory (interview transcripts, CSV exports, notes, anything text-based)
2. **Select files** — tick the checkboxes next to files you want to analyse
3. **Chat with uxiiimon** — describe what you want in plain English:
   - *"Create an affinity diagram from the selected files"*
   - *"Generate 3 user personas based on these interviews"*
   - *"What are the main pain points customers mention?"*
   - *"Read interview-3.txt and summarise the key insights"*
   - *"Write a research summary to findings/summary.md"*
4. **View results** — analyses appear in the **Results** tab as interactive visualisations and are saved locally
5. **Open files from chat** — file paths mentioned by uxiiimon are clickable and open directly in the viewer
6. **Check capabilities** — click the **ⓘ** info button in the sidebar header to see all built-in features

---

## Architecture

```
ux-pilot/
├── backend/
│   ├── main.py              FastAPI server — all API endpoints
│   ├── config.py            Pydantic settings (LLM provider, model, keys)
│   ├── requirements.txt
│   ├── .env.example
│   ├── agent/
│   │   └── uxiiimon.py      Autonomous agent loop — file tools + UX tools
│   ├── tools/
│   │   └── ux_tools.py      5 UX analysis tools (LiteLLM powered)
│   ├── vectordb/
│   │   └── store.py         LanceDB results store + sentence-transformer embeddings
│   └── models/
│       └── schemas.py       Pydantic request/response models
│
└── frontend/
    ├── app/
    │   ├── page.tsx          Main layout — explorer, viewer, chat, results
    │   └── globals.css       Catppuccin-inspired dark theme
    ├── components/
    │   ├── chat/
    │   │   ├── ChatPanel.tsx         Chat state, streaming, history
    │   │   ├── ChatHistory.tsx       Collapsible session list
    │   │   ├── MessageRenderer.tsx   Markdown + file badge rendering
    │   │   └── AgentStateIndicator.tsx  Live tool step display
    │   ├── explorer/
    │   │   ├── FileExplorer.tsx
    │   │   └── FileViewer.tsx
    │   ├── results/
    │   │   ├── ResultViewer.tsx
    │   │   ├── AffinityDiagram.tsx
    │   │   ├── PersonaCards.tsx
    │   │   ├── SentimentChart.tsx
    │   │   ├── ThemeBubbles.tsx
    │   │   └── JourneyMap.tsx
    │   └── settings/
    │       └── SettingsPanel.tsx
    └── lib/
        ├── api.ts            API client + SSE streaming
        └── utils.ts
```

**Tech stack:** Next.js 15 · TypeScript · Tailwind CSS · FastAPI · LiteLLM · LanceDB · sentence-transformers

---

## Data privacy

- All research data stays on your machine
- Results are stored in a local LanceDB database inside your project folder (`.uxpilot/`)
- The only external network call is to your configured LLM provider API — and only when you send a message
- With Ollama, the entire stack runs 100% offline

---

## Contributing

Contributions are welcome. Please open an issue first to discuss significant changes.

```bash
# Run backend in dev mode (auto-reload)
cd backend && uvicorn main:app --reload --port 8000

# Run frontend in dev mode
cd frontend && npm run dev
```

---

## License

MIT
