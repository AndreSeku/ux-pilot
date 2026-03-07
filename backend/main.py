"""
FastAPI Backend for UX-Pilot
"""
import sys
import os

# ── tiktoken cache — MUST be set before any litellm/tiktoken import ──────────
# litellm's default_encoding.py unconditionally overwrites TIKTOKEN_CACHE_DIR
# with the value of CUSTOM_TIKTOKEN_CACHE_DIR (falling back to its own
# litellm_core_utils/tokenizers/ directory found via importlib.resources).
# In a frozen binary importlib.resources cannot resolve package paths, so we
# must point CUSTOM_TIKTOKEN_CACHE_DIR at the pre-bundled tokenizer files
# inside sys._MEIPASS before litellm is first imported.
if getattr(sys, 'frozen', False):
    _tiktoken_cache = os.path.join(
        sys._MEIPASS, 'litellm', 'litellm_core_utils', 'tokenizers'
    )
    os.environ['CUSTOM_TIKTOKEN_CACHE_DIR'] = _tiktoken_cache
    # Also set TIKTOKEN_CACHE_DIR as a belt-and-suspenders fallback in case
    # litellm's logic changes in a future version.
    os.environ['TIKTOKEN_CACHE_DIR'] = _tiktoken_cache

# ── Crash logger (frozen builds only) ────────────────────────────────────────
# When frozen by PyInstaller, stdout/stderr are detached from a terminal.
# Redirect to a log file so startup errors are discoverable.
if getattr(sys, 'frozen', False):
    _log_dir = os.path.expanduser("~/Library/Logs/UX Pilot")
    os.makedirs(_log_dir, exist_ok=True)
    _log_path = os.path.join(_log_dir, "backend.log")
    _lf = open(_log_path, 'a', buffering=1)
    sys.stdout = _lf
    sys.stderr = _lf
    print(f"[uxpilot-backend] starting, pid={os.getpid()}", flush=True)

try:
    import json
    import uuid
    from typing import List, Optional
    from fastapi import FastAPI, HTTPException
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import StreamingResponse
    from models.schemas import (
        ChatRequest, AnalysisRequest, FileNode,
        LLMConfig, LLMProvider,
        AnnotateRequest, AnnotateResponse, AiAnnotationSchema,
        UxrCategorySchema, WorkspaceSettings,
    )
    from agent.uxiiimon import chat_with_agent
    from tools.ux_tools import TOOL_MAP
    from vectordb.store import get_results, search_results, delete_result, save_result
    from config import settings
except BaseException as _import_err:
    import traceback
    _tb = traceback.format_exc()
    _msg = f"[uxpilot-backend] IMPORT ERROR: {_import_err}\n{_tb}\n"
    try:
        sys.stderr.write(_msg)
        sys.stderr.flush()
    except Exception:
        pass
    try:
        _crash_path = os.path.expanduser("~/Library/Logs/UX Pilot/backend.log")
        with open(_crash_path, 'a') as _cf:
            _cf.write(_msg)
    except Exception:
        pass
    sys.exit(1)
# ─────────────────────────────────────────────────────────────────────────────

app = FastAPI(title="UX-Pilot API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    # Allow all origins: the backend is local-only and the Electron renderer
    # sends requests with Origin: null (file://) which a whitelist would block.
    allow_origins=["*"],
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
        "embedding_model": settings.embedding_model,
        "embedding_dimensions": settings.embedding_dimensions,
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
        "EMBEDDING_MODEL": config.get("embedding_model", settings.embedding_model),
        "EMBEDDING_DIMENSIONS": str(config.get("embedding_dimensions", settings.embedding_dimensions)),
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
    settings.embedding_model = updates["EMBEDDING_MODEL"]
    settings.embedding_dimensions = int(updates["EMBEDDING_DIMENSIONS"])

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


@app.post("/api/annotate", response_model=AnnotateResponse)
async def annotate_document(request: AnnotateRequest):
    """
    AI auto-annotation endpoint.

    Sends the document text + focus prompt to the LLM and asks it to return
    structured annotations (quote, category, comment, confidence, context).
    Uses quote-based anchoring — the frontend maps quotes back to editor positions.
    """
    from tools.ux_tools import get_llm_config

    # Build category palette description for the prompt
    cat_lines = "\n".join(
        f'  - id="{c.id}" label="{c.label}"'
        + (f': {c.description}' if c.description else '')
        for c in request.categories
    )

    system_prompt = (
        "You are an expert qualitative UX researcher. "
        "Your job is to annotate research documents by finding relevant passages and coding them.\n\n"
        "You MUST respond with a single valid JSON array (no markdown, no prose) of annotation objects.\n"
        "Each object MUST have these exact keys:\n"
        '  "categoryId"    - one of the provided category ids\n'
        '  "quote"         - an EXACT verbatim substring from the provided text (do NOT paraphrase)\n'
        '  "comment"       - brief rationale (1-2 sentences)\n'
        '  "confidence"    - float 0.0-1.0\n'
        '  "positionHint"  - object with keys "contextBefore" (≤40 chars before quote) and "contextAfter" (≤40 chars after)\n\n'
        "Return ONLY the JSON array. Example:\n"
        '[\n'
        '  {\n'
        '    "categoryId": "pain-point",\n'
        '    "quote": "I can never find the settings",\n'
        '    "comment": "User expresses frustration with navigation.",\n'
        '    "confidence": 0.92,\n'
        '    "positionHint": {"contextBefore": "After ten minutes ", "contextAfter": " and gave up."}\n'
        '  }\n'
        ']'
    )

    user_prompt = (
        f"Focus instruction: {request.focus}\n\n"
        f"Category palette:\n{cat_lines}\n\n"
        "Document text:\n"
        "---\n"
        f"{request.text[:12000]}\n"  # cap at 12k chars to stay within context
        "---\n\n"
        "Return a JSON array of annotation objects as described."
    )

    config = get_llm_config()
    # Lower temperature for more deterministic structured output
    config = {**config, "temperature": 0.2}

    try:
        import litellm
        response = await litellm.acompletion(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            stream=False,
            **config,
        )
        raw = response.choices[0].message.content or "[]"
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM error: {str(e)[:300]}")

    # Strip markdown code fences if the model wrapped the JSON
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```", 2)[1]
        if raw.startswith("json"):
            raw = raw[4:]
        raw = raw.rsplit("```", 1)[0].strip()

    try:
        raw_list = json.loads(raw)
        if not isinstance(raw_list, list):
            raw_list = []
    except json.JSONDecodeError:
        raw_list = []

    valid_category_ids = {c.id for c in request.categories}
    annotations: list[AiAnnotationSchema] = []

    for item in raw_list:
        if not isinstance(item, dict):
            continue
        cat_id = item.get("categoryId", "")
        quote = item.get("quote", "").strip()
        if not cat_id or not quote:
            continue
        # Accept close-enough category ids (model sometimes returns label instead of id)
        if cat_id not in valid_category_ids:
            # Try matching by label (case-insensitive)
            matched = next(
                (c.id for c in request.categories if c.label.lower() == cat_id.lower()),
                None
            )
            if not matched:
                continue
            cat_id = matched
        # Verify the quote actually appears in the text (guard against hallucination)
        if quote not in request.text:
            # Try a trimmed version (handles leading/trailing whitespace)
            if quote.strip() not in request.text:
                continue

        hint = item.get("positionHint", {})
        if not isinstance(hint, dict):
            hint = {}

        annotations.append(AiAnnotationSchema(
            categoryId=cat_id,
            quote=quote,
            comment=str(item.get("comment", "")),
            confidence=float(item.get("confidence", 0.7)),
            positionHint={
                "contextBefore": str(hint.get("contextBefore", ""))[:50],
                "contextAfter": str(hint.get("contextAfter", ""))[:50],
            }
        ))

    model_used = config.get("model", "unknown")

    return AnnotateResponse(
        docId=request.docId,
        annotations=annotations,
        modelUsed=model_used,
        focusUsed=request.focus,
    )


@app.get("/api/health")
async def health():
    return {"status": "ok", "agent": "uxiiimon"}


# ---- Workspace Settings Endpoints ----

WORKSPACE_SETTINGS_FILENAME = ".uxpilot/settings.json"


def _settings_path(workspace_path: str) -> str:
    return os.path.join(workspace_path, WORKSPACE_SETTINGS_FILENAME)


def _load_workspace_settings(workspace_path: str) -> WorkspaceSettings:
    path = _settings_path(workspace_path)
    if not os.path.exists(path):
        return WorkspaceSettings()
    try:
        with open(path, "r", encoding="utf-8") as f:
            return WorkspaceSettings(**json.load(f))
    except Exception:
        return WorkspaceSettings()


def _save_workspace_settings(workspace_path: str, ws: WorkspaceSettings):
    path = _settings_path(workspace_path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(ws.model_dump(), f, indent=2)


@app.get("/api/workspace/categories")
async def get_workspace_categories(workspace_path: str):
    """Return custom category palette for a workspace (from .uxpilot/settings.json)."""
    if not os.path.isdir(workspace_path):
        raise HTTPException(status_code=404, detail="Workspace path not found")
    ws = _load_workspace_settings(workspace_path)
    return {"categories": [c.model_dump() for c in ws.categories]}


@app.put("/api/workspace/categories")
async def set_workspace_categories(workspace_path: str, body: WorkspaceSettings):
    """Persist category palette for a workspace into .uxpilot/settings.json."""
    if not os.path.isdir(workspace_path):
        raise HTTPException(status_code=404, detail="Workspace path not found")
    _save_workspace_settings(workspace_path, body)
    return {"status": "saved", "count": len(body.categories)}


if __name__ == "__main__":
    import argparse
    import uvicorn

    parser = argparse.ArgumentParser(description="UX-Pilot backend")
    parser.add_argument("--port", type=int, default=settings.port, help="Port to listen on")
    parser.add_argument("--host", type=str, default=settings.host, help="Host to bind to")
    args = parser.parse_args()

    # Never use reload in a frozen PyInstaller binary — reload spawns subprocesses
    # with internal arguments that crash our argparse. Reload is dev-only.
    use_reload = settings.debug and not getattr(sys, 'frozen', False)
    # Pass the app object directly when frozen (uvicorn cannot import "main" by name
    # from a PyInstaller bundle — there is no filesystem main.py at runtime).
    app_target = "main:app" if use_reload else app
    uvicorn.run(app_target, host=args.host, port=args.port, reload=use_reload)
