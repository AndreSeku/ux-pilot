"""
FastAPI Backend for UX-Pilot
"""
import os
import json
import uuid
from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from models.schemas import (
    ChatRequest, AnalysisRequest, FileNode,
    LLMConfig, LLMProvider
)
from agent.uxiiimon import chat_with_agent
from tools.ux_tools import TOOL_MAP
from vectordb.store import get_results, search_results, delete_result, save_result
from config import settings

app = FastAPI(title="UX-Pilot API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory conversation store (per session)
conversations: dict = {}


# ---- File System Endpoints ----

@app.get("/api/files")
async def list_files(path: str, depth: int = 3):
    """List files in a directory recursively."""
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Path not found")

    def build_tree(p: str, current_depth: int) -> FileNode:
        name = os.path.basename(p) or p
        is_dir = os.path.isdir(p)

        if is_dir:
            children = []
            if current_depth > 0:
                try:
                    entries = sorted(os.listdir(p))
                    for entry in entries:
                        if entry.startswith('.') or entry in ['node_modules', '__pycache__', 'venv']:
                            continue
                        child_path = os.path.join(p, entry)
                        children.append(build_tree(child_path, current_depth - 1))
                except PermissionError:
                    pass
            return FileNode(name=name, path=p, is_dir=True, children=children)
        else:
            ext = os.path.splitext(name)[1]
            size = os.path.getsize(p)
            return FileNode(name=name, path=p, is_dir=False, extension=ext, size=size)

    tree = build_tree(path, depth)
    return tree


@app.get("/api/files/content")
async def get_file_content(path: str):
    """Get content of a file."""
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not found")
    if os.path.isdir(path):
        raise HTTPException(status_code=400, detail="Path is a directory")

    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        return {"path": path, "content": content, "size": len(content)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ---- Chat / Agent Endpoints ----

@app.post("/api/chat")
async def chat(request: ChatRequest):
    """Stream chat response from uxiiimon."""
    conv_id = request.conversation_id or str(uuid.uuid4())

    if conv_id not in conversations:
        conversations[conv_id] = []

    history = conversations[conv_id]

    async def generate():
        full_response = ""
        try:
            async for chunk in chat_with_agent(
                message=request.message,
                conversation_history=history,
                project_path=request.project_path,
                selected_files=request.selected_files,
            ):
                if chunk.startswith("text:"):
                    text = chunk[5:]
                    full_response += text
                    yield f"data: {json.dumps({'type': 'text', 'content': text})}\n\n"
                elif chunk.startswith("tool_start:"):
                    tool = chunk[11:]
                    yield f"data: {json.dumps({'type': 'tool_start', 'tool': tool})}\n\n"
                elif chunk.startswith("tool_result:"):
                    result_json = chunk[12:]
                    result = json.loads(result_json)
                    yield f"data: {json.dumps({'type': 'tool_result', 'result': result})}\n\n"
                elif chunk.startswith("tool_error:"):
                    error = chunk[11:]
                    yield f"data: {json.dumps({'type': 'tool_error', 'error': error})}\n\n"

        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'error': str(e)})}\n\n"

        # Save to conversation history
        history.append({"role": "user", "content": request.message})
        history.append({"role": "assistant", "content": full_response})
        conversations[conv_id] = history[-20:]  # Keep last 20 messages

        yield f"data: {json.dumps({'type': 'done', 'conversation_id': conv_id})}\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"X-Conversation-ID": conv_id}
    )


@app.delete("/api/chat/{conversation_id}")
async def clear_conversation(conversation_id: str):
    """Clear conversation history."""
    if conversation_id in conversations:
        del conversations[conversation_id]
    return {"status": "cleared"}


# ---- Analysis Endpoints ----

@app.post("/api/analyze")
async def run_analysis(request: AnalysisRequest):
    """Run a specific UX analysis."""
    tool_name = request.analysis_type.value
    if tool_name not in TOOL_MAP:
        raise HTTPException(status_code=400, detail=f"Unknown analysis type: {tool_name}")

    tool_fn = TOOL_MAP[tool_name]
    result = await tool_fn(request.file_paths, request.parameters or {})
    save_result(request.project_path, result)
    return result


# ---- Results Endpoints ----

@app.get("/api/results")
async def list_results(project_path: str, analysis_type: Optional[str] = None):
    """List all analysis results for a project."""
    results = get_results(project_path, analysis_type)
    return {"results": results, "total": len(results)}


@app.get("/api/results/search")
async def search(project_path: str, query: str, limit: int = 5):
    """Semantic search over results."""
    results = search_results(project_path, query, limit)
    return {"results": results}


@app.delete("/api/results/{result_id}")
async def remove_result(result_id: str, project_path: str):
    """Delete a result."""
    success = delete_result(project_path, result_id)
    if not success:
        raise HTTPException(status_code=404, detail="Result not found")
    return {"status": "deleted"}


# ---- Config Endpoints ----

@app.get("/api/config")
async def get_config():
    """Get current LLM configuration."""
    return {
        "provider": settings.llm_provider,
        "model": settings.llm_model,
        "api_base": settings.llm_api_base,
        "temperature": settings.llm_temperature,
        "has_api_key": bool(settings.llm_api_key),
    }


@app.post("/api/config")
async def update_config(config: dict):
    """Update LLM configuration (writes to .env file)."""
    env_path = os.path.join(os.path.dirname(__file__), ".env")

    env_lines = []
    if os.path.exists(env_path):
        with open(env_path, "r") as f:
            env_lines = f.readlines()

    updates = {
        "LLM_PROVIDER": config.get("provider", settings.llm_provider),
        "LLM_MODEL": config.get("model", settings.llm_model),
        "LLM_TEMPERATURE": str(config.get("temperature", settings.llm_temperature)),
    }
    if config.get("api_key"):
        updates["LLM_API_KEY"] = config["api_key"]
    if config.get("api_base"):
        updates["LLM_API_BASE"] = config["api_base"]

    existing_keys = set()
    new_lines = []
    for line in env_lines:
        key = line.split("=")[0].strip()
        if key in updates:
            new_lines.append(f"{key}={updates[key]}\n")
            existing_keys.add(key)
        else:
            new_lines.append(line)

    for key, value in updates.items():
        if key not in existing_keys:
            new_lines.append(f"{key}={value}\n")

    with open(env_path, "w") as f:
        f.writelines(new_lines)

    # Update settings in memory
    settings.llm_provider = updates["LLM_PROVIDER"]
    settings.llm_model = updates["LLM_MODEL"]
    settings.llm_temperature = float(updates["LLM_TEMPERATURE"])
    if config.get("api_key"):
        settings.llm_api_key = config["api_key"]
    if "api_base" in config:
        # Allow explicitly clearing api_base (empty string → None)
        settings.llm_api_base = config["api_base"] or None
    elif config.get("provider") not in ("ollama", "azure", "github_copilot"):
        # Switching to a provider that doesn't need a custom base — clear it
        settings.llm_api_base = None

    return {"status": "updated"}


@app.get("/api/ollama/models")
async def get_ollama_models(api_base: Optional[str] = None):
    """Fetch locally available Ollama models."""
    base = api_base or settings.llm_api_base or "http://localhost:11434"
    base = base.rstrip("/")
    try:
        import httpx
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{base}/api/tags")
            resp.raise_for_status()
            data = resp.json()
            models = [m["name"] for m in data.get("models", [])]
            return {"models": models}
    except Exception as e:
        return {"models": [], "error": str(e)}


@app.get("/api/health")
async def health():
    return {"status": "ok", "agent": "uxiiimon"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=settings.host, port=settings.port, reload=settings.debug)
