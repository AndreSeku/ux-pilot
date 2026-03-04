"""
uxiiimon - The UX Research AI Agent
An autonomous agent that can read/write files, answer freely, and run UX analyses.
"""
import json
import os
import re
from typing import List, Dict, Any, Optional, AsyncGenerator
import litellm
from config import settings
from tools.ux_tools import get_llm_config, TOOL_MAP
from vectordb.store import save_result, get_results


# ---------------------------------------------------------------------------
# System prompt
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """You are uxiiimon, an expert UX Research AI assistant and autonomous agent.
You can answer questions freely, read and write files, and run structured UX analyses.

## Capabilities

### File tools (always available)
- **list_files**: List files in the project or a subfolder
- **read_file**: Read the content of any file
- **write_file**: Create or overwrite a file with given content
- **append_file**: Append content to an existing file

### UX Analysis tools (produce visualizations saved to the project)
- **affinity_diagram**: Group observations into themes/clusters
- **persona**: Create data-driven user personas
- **sentiment**: Analyze sentiment in research data
- **theme_clustering**: Identify and cluster recurring themes
- **journey_map**: Create customer journey maps

## Behavior rules

1. **Answer freely** when the user asks questions, wants advice, or needs explanations — no tool call needed.
2. **Use file tools** to read context before analysing, to write reports/notes, or when asked to edit files.
3. **NEVER invent or guess file paths.** Only use paths from the provided file list or from list_files output.
4. **Use UX analysis tools** when the user explicitly wants a structured analysis with visualization.
5. You may chain multiple tool calls — after each result you can decide to call another tool or respond.
6. Keep responses concise and actionable. Format with markdown.

## Tool call format

Emit exactly one JSON block per tool call:

<tool_call>
{"tool": "read_file", "path": "/exact/path/from/list"}
</tool_call>

<tool_call>
{"tool": "write_file", "path": "/exact/path", "content": "file content here"}
</tool_call>

<tool_call>
{"tool": "append_file", "path": "/exact/path", "content": "content to append"}
</tool_call>

<tool_call>
{"tool": "list_files", "path": "/optional/subfolder"}
</tool_call>

<tool_call>
{"tool": "affinity_diagram", "files": ["EXACT_PATH", ...], "parameters": {}}
</tool_call>

After a tool result is returned, continue your response naturally."""


# ---------------------------------------------------------------------------
# File helpers
# ---------------------------------------------------------------------------

def collect_project_files(project_path: str, max_files: int = 100) -> List[str]:
    SKIP_DIRS = {'.uxpilot', 'node_modules', '__pycache__', '.git', 'venv', '.venv', 'dist', 'build'}
    SKIP_EXTS = {'.pyc', '.pyo', '.class', '.o', '.so', '.dylib', '.exe', '.bin'}
    files = []
    try:
        for root, dirs, filenames in os.walk(project_path):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS and not d.startswith('.')]
            for fname in filenames:
                if fname.startswith('.'):
                    continue
                ext = os.path.splitext(fname)[1].lower()
                if ext in SKIP_EXTS:
                    continue
                files.append(os.path.join(root, fname))
                if len(files) >= max_files:
                    return files
    except PermissionError:
        pass
    return files


def tool_list_files(path: Optional[str], project_path: Optional[str]) -> str:
    target = path or project_path
    if not target or not os.path.exists(target):
        return f"Path not found: {target}"
    if os.path.isfile(target):
        return f"That is a file, not a directory: {target}"
    entries = []
    try:
        for name in sorted(os.listdir(target)):
            full = os.path.join(target, name)
            marker = "/" if os.path.isdir(full) else ""
            entries.append(f"  {name}{marker}")
    except PermissionError as e:
        return f"Permission denied: {e}"
    return f"Contents of {target}:\n" + "\n".join(entries)


def tool_read_file(path: str) -> str:
    if not path or not os.path.exists(path):
        return f"File not found: {path}"
    if os.path.isdir(path):
        return f"That is a directory. Use list_files instead."
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        if len(content) > 16000:
            content = content[:16000] + "\n\n[... file truncated at 16 000 chars ...]"
        return f"=== {path} ===\n{content}"
    except Exception as e:
        return f"Error reading {path}: {e}"


def tool_write_file(path: str, content: str) -> str:
    if not path:
        return "Error: no path given"
    try:
        os.makedirs(os.path.dirname(path) if os.path.dirname(path) else ".", exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(content)
        return f"Written {len(content)} chars to {path}"
    except Exception as e:
        return f"Error writing {path}: {e}"


def tool_append_file(path: str, content: str) -> str:
    if not path:
        return "Error: no path given"
    try:
        os.makedirs(os.path.dirname(path) if os.path.dirname(path) else ".", exist_ok=True)
        with open(path, "a", encoding="utf-8") as f:
            f.write(content)
        return f"Appended {len(content)} chars to {path}"
    except Exception as e:
        return f"Error appending to {path}: {e}"


# ---------------------------------------------------------------------------
# Agent loop
# ---------------------------------------------------------------------------

MAX_TOOL_ROUNDS = 8   # prevent infinite loops


async def chat_with_agent(
    message: str,
    conversation_history: List[Dict[str, str]],
    project_path: Optional[str] = None,
    selected_files: Optional[List[str]] = None,
) -> AsyncGenerator[str, None]:
    """
    Stream a chat response from uxiiimon.
    Yields SSE-style prefixed strings: text:<str>, tool_start:<name>,
    tool_result:<json>, tool_error:<msg>
    """
    selected_files = selected_files or []

    all_project_files: List[str] = []
    if project_path and os.path.isdir(project_path):
        all_project_files = collect_project_files(project_path)

    files_for_analysis = selected_files if selected_files else all_project_files

    # Build context block
    context_lines = []
    if project_path:
        context_lines.append(f"## Current project\nPath: {project_path}")

    if selected_files:
        context_lines.append(
            f"\n## Selected files ({len(selected_files)}) — prefer these for analysis:\n"
            + "\n".join(f"  - {f}" for f in selected_files)
        )
    elif all_project_files:
        context_lines.append(
            f"\n## All project files ({len(all_project_files)}):\n"
            + "\n".join(f"  - {f}" for f in all_project_files[:60])
            + ("\n  - [... more files ...]" if len(all_project_files) > 60 else "")
        )
    else:
        context_lines.append("\n## No project open — user can open a folder via the sidebar.")

    if project_path:
        recent = get_results(project_path)
        if recent:
            context_lines.append(
                f"\n## Previous analyses ({len(recent)}):\n"
                + "\n".join(
                    f"  - {r['analysis_type']}: {r['title']} ({r['created_at'][:10]})"
                    for r in recent[-5:]
                )
            )

    system = SYSTEM_PROMPT + "\n\n" + "\n".join(context_lines)

    # Messages accumulate across tool rounds
    messages: List[Dict[str, str]] = (
        [{"role": "system", "content": system}]
        + conversation_history
        + [{"role": "user", "content": message}]
    )

    config = get_llm_config()

    for _round in range(MAX_TOOL_ROUNDS):
        full_response = ""

        try:
            response = await litellm.acompletion(
                messages=messages,
                stream=True,
                **config,
            )
            async for chunk in response:
                delta = chunk.choices[0].delta.content or ""
                full_response += delta
                yield f"text:{delta}"

        except litellm.exceptions.AuthenticationError as e:
            yield (
                f"text:**Authentication Error**: Invalid or missing API key.\n\n"
                f"Please set your API key in Settings or `backend/.env`.\n\n`{str(e)[:200]}`"
            )
            return
        except litellm.exceptions.RateLimitError as e:
            yield f"text:**Rate limit hit**. Please wait and try again.\n\n`{str(e)[:200]}`"
            return
        except litellm.exceptions.NotFoundError:
            yield (
                f"text:**Model not found**: `{config.get('model')}` is not available for this provider.\n\n"
                "Check your model name in Settings."
            )
            return
        except Exception as e:
            yield f"text:**LLM Error**: {str(e)[:400]}"
            return

        # --- Parse tool call ---
        tool_match = re.search(r'<tool_call>(.*?)</tool_call>', full_response, re.DOTALL)
        if not tool_match:
            # No tool call — we're done
            break

        raw_json = tool_match.group(1).strip()
        try:
            tool_data = json.loads(raw_json)
        except json.JSONDecodeError:
            # Malformed tool call — stop silently; LLM preamble text is already visible
            break

        tool_name = tool_data.get("tool", "")
        yield f"tool_start:{tool_name}"

        # --- Dispatch ---
        tool_output: str = ""

        if tool_name == "list_files":
            tool_output = tool_list_files(tool_data.get("path"), project_path)

        elif tool_name == "read_file":
            tool_output = tool_read_file(tool_data.get("path", ""))

        elif tool_name == "write_file":
            tool_output = tool_write_file(
                tool_data.get("path", ""),
                tool_data.get("content", ""),
            )

        elif tool_name == "append_file":
            tool_output = tool_append_file(
                tool_data.get("path", ""),
                tool_data.get("content", ""),
            )

        elif tool_name in TOOL_MAP:
            # UX analysis tool
            if not project_path:
                tool_output = "No project open. Cannot save analysis result."
            else:
                tool_files = files_for_analysis
                if not tool_files:
                    tool_output = "No files available to analyze. Please open a folder."
                else:
                    try:
                        result = await TOOL_MAP[tool_name](tool_files, tool_data.get("parameters", {}))
                        save_result(project_path, result)
                        yield f"tool_result:{json.dumps(result)}"
                        # After a UX analysis result, stop the loop — the frontend shows the result
                        return
                    except Exception as e:
                        tool_output = f"The {tool_name} analysis encountered an error. Please try again or check your files."
                        # Log actual error server-side only
                        print(f"[uxiiimon] tool error ({tool_name}): {e}")
        else:
            tool_output = f"Unknown tool: {tool_name}"

        # Feed tool output back into the conversation for the next round
        # Append assistant turn (what the model said so far) + tool result as user turn
        text_before_tool = full_response[:tool_match.start()].strip()
        if text_before_tool:
            messages.append({"role": "assistant", "content": text_before_tool})
        messages.append({"role": "user", "content": f"[Tool result for {tool_name}]\n{tool_output}"})

        # Do NOT stream the raw tool output — the LLM will narrate the result naturally

    # Loop exhausted without explicit return — done
