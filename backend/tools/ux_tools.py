"""
UX Research Tools for uxiiimon agent.
Each tool performs a specific UX analysis task.
"""
import json
import uuid
from datetime import datetime
from typing import List, Dict, Any, Optional
import litellm
from config import settings


def get_llm_config() -> Dict[str, Any]:
    """Get LLM configuration for litellm."""
    config = {
        "model": settings.llm_model,
        "temperature": settings.llm_temperature,
    }
    if settings.llm_api_key:
        config["api_key"] = settings.llm_api_key
    if settings.llm_api_base:
        config["api_base"] = settings.llm_api_base

    provider = settings.llm_provider
    if provider == "anthropic" and not settings.llm_model.startswith("claude"):
        config["model"] = "claude-3-5-sonnet-20241022"
    elif provider == "ollama":
        config["api_base"] = settings.llm_api_base or "http://localhost:11434"
        # LiteLLM requires "ollama/<model>" — but the model name from Ollama already
        # includes the tag (e.g. "llama3.1:8b"), so we just prefix it.
        model = settings.llm_model
        if not model.startswith("ollama/"):
            model = f"ollama/{model}"
        config["model"] = model
    elif provider == "github_copilot":
        config["api_base"] = settings.llm_api_base or "https://models.inference.ai.azure.com"

    return config


def read_files(file_paths: List[str]) -> str:
    """Read content from multiple files."""
    contents = []
    for path in file_paths:
        try:
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
                contents.append(f"=== File: {path} ===\n{content}\n")
        except Exception as e:
            contents.append(f"=== File: {path} (Error: {e}) ===\n")
    return "\n".join(contents)


async def create_affinity_diagram(file_paths: List[str], parameters: Dict[str, Any] = {}) -> Dict[str, Any]:
    """Create an affinity diagram from research data."""
    file_content = read_files(file_paths)
    max_chars = 12000
    if len(file_content) > max_chars:
        file_content = file_content[:max_chars] + "\n\n[... truncated ...]"

    prompt = f"""You are a UX Research expert. Analyze the following research data and create an affinity diagram.

Research Data:
{file_content}

Create a structured affinity diagram with:
1. Main themes/clusters (3-7 clusters)
2. Sub-themes within each cluster
3. Key observations/quotes for each sub-theme

Return ONLY valid JSON in this exact format:
{{
  "clusters": [
    {{
      "id": "cluster_1",
      "theme": "Theme Name",
      "color": "#hex_color",
      "subthemes": [
        {{
          "id": "sub_1",
          "name": "Sub-theme name",
          "observations": ["observation 1", "observation 2"],
          "count": 3
        }}
      ],
      "total_observations": 5
    }}
  ],
  "summary": "Brief summary of key findings",
  "total_items": 20
}}"""

    config = get_llm_config()
    response = await litellm.acompletion(
        messages=[{"role": "user", "content": prompt}],
        **config
    )

    raw = response.choices[0].message.content.strip()
    # Extract JSON if wrapped in markdown
    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()

    data = json.loads(raw)

    return {
        "id": str(uuid.uuid4()),
        "analysis_type": "affinity_diagram",
        "title": "Affinity Diagram",
        "summary": data.get("summary", ""),
        "data": data,
        "visualization_type": "affinity_diagram",
        "created_at": datetime.now().isoformat(),
        "source_files": file_paths,
    }


async def create_persona(file_paths: List[str], parameters: Dict[str, Any] = {}) -> Dict[str, Any]:
    """Create user personas from research data."""
    file_content = read_files(file_paths)
    max_chars = 12000
    if len(file_content) > max_chars:
        file_content = file_content[:max_chars] + "\n\n[... truncated ...]"

    num_personas = parameters.get("count", 2)

    prompt = f"""You are a UX Research expert. Analyze the following research data and create {num_personas} user persona(s).

Research Data:
{file_content}

Create realistic, data-driven personas. Return ONLY valid JSON in this exact format:
{{
  "personas": [
    {{
      "id": "persona_1",
      "name": "Persona Name",
      "age": 32,
      "occupation": "Job Title",
      "avatar_emoji": "👩‍💼",
      "tagline": "Short memorable quote",
      "bio": "2-3 sentence background",
      "goals": ["goal 1", "goal 2", "goal 3"],
      "frustrations": ["frustration 1", "frustration 2"],
      "motivations": ["motivation 1", "motivation 2"],
      "behaviors": ["behavior 1", "behavior 2"],
      "tech_savviness": 7,
      "quotes": ["Direct quote from research data"],
      "demographics": {{
        "location": "City, Country",
        "education": "Education level",
        "household": "Living situation"
      }}
    }}
  ],
  "summary": "Overview of user segments identified"
}}"""

    config = get_llm_config()
    response = await litellm.acompletion(
        messages=[{"role": "user", "content": prompt}],
        **config
    )

    raw = response.choices[0].message.content.strip()
    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()

    data = json.loads(raw)

    return {
        "id": str(uuid.uuid4()),
        "analysis_type": "persona",
        "title": f"User Personas ({len(data.get('personas', []))})",
        "summary": data.get("summary", ""),
        "data": data,
        "visualization_type": "persona_card",
        "created_at": datetime.now().isoformat(),
        "source_files": file_paths,
    }


async def analyze_sentiment(file_paths: List[str], parameters: Dict[str, Any] = {}) -> Dict[str, Any]:
    """Perform sentiment analysis on research data."""
    file_content = read_files(file_paths)
    max_chars = 12000
    if len(file_content) > max_chars:
        file_content = file_content[:max_chars] + "\n\n[... truncated ...]"

    prompt = f"""You are a UX Research expert. Perform sentiment analysis on the following research data.

Research Data:
{file_content}

Analyze sentiments expressed about different topics/features. Return ONLY valid JSON:
{{
  "overall_sentiment": {{
    "positive": 45,
    "neutral": 30,
    "negative": 25
  }},
  "topics": [
    {{
      "topic": "Topic Name",
      "positive": 60,
      "neutral": 20,
      "negative": 20,
      "representative_quotes": {{
        "positive": "positive quote",
        "negative": "negative quote"
      }}
    }}
  ],
  "sentiment_over_time": [],
  "key_pain_points": ["pain point 1", "pain point 2"],
  "key_delights": ["delight 1", "delight 2"],
  "summary": "Overall sentiment summary"
}}"""

    config = get_llm_config()
    response = await litellm.acompletion(
        messages=[{"role": "user", "content": prompt}],
        **config
    )

    raw = response.choices[0].message.content.strip()
    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()

    data = json.loads(raw)

    return {
        "id": str(uuid.uuid4()),
        "analysis_type": "sentiment",
        "title": "Sentiment Analysis",
        "summary": data.get("summary", ""),
        "data": data,
        "visualization_type": "sentiment_chart",
        "created_at": datetime.now().isoformat(),
        "source_files": file_paths,
    }


async def cluster_themes(file_paths: List[str], parameters: Dict[str, Any] = {}) -> Dict[str, Any]:
    """Identify and cluster themes in research data."""
    file_content = read_files(file_paths)
    max_chars = 12000
    if len(file_content) > max_chars:
        file_content = file_content[:max_chars] + "\n\n[... truncated ...]"

    prompt = f"""You are a UX Research expert. Identify and cluster the main themes in the following research data.

Research Data:
{file_content}

Return ONLY valid JSON:
{{
  "themes": [
    {{
      "id": "theme_1",
      "name": "Theme Name",
      "frequency": 15,
      "importance": "high",
      "description": "What this theme represents",
      "sub_themes": ["sub1", "sub2"],
      "evidence": ["quote or observation 1", "quote 2"]
    }}
  ],
  "theme_relationships": [
    {{"source": "theme_1", "target": "theme_2", "relationship": "related"}}
  ],
  "summary": "Summary of thematic analysis",
  "top_insights": ["insight 1", "insight 2", "insight 3"]
}}"""

    config = get_llm_config()
    response = await litellm.acompletion(
        messages=[{"role": "user", "content": prompt}],
        **config
    )

    raw = response.choices[0].message.content.strip()
    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()

    data = json.loads(raw)

    return {
        "id": str(uuid.uuid4()),
        "analysis_type": "theme_clustering",
        "title": "Theme Analysis",
        "summary": data.get("summary", ""),
        "data": data,
        "visualization_type": "theme_bubbles",
        "created_at": datetime.now().isoformat(),
        "source_files": file_paths,
    }


async def create_journey_map(file_paths: List[str], parameters: Dict[str, Any] = {}) -> Dict[str, Any]:
    """Create a customer journey map from research data."""
    file_content = read_files(file_paths)
    max_chars = 12000
    if len(file_content) > max_chars:
        file_content = file_content[:max_chars] + "\n\n[... truncated ...]"

    prompt = f"""You are a UX Research expert. Create a customer journey map from the following research data.

Research Data:
{file_content}

Return ONLY valid JSON:
{{
  "persona_name": "Primary Persona",
  "scenario": "Scenario description",
  "stages": [
    {{
      "id": "stage_1",
      "name": "Stage Name",
      "actions": ["action 1", "action 2"],
      "thoughts": ["thought 1"],
      "emotions": ["frustrated", "confused"],
      "sentiment_score": -0.3,
      "touchpoints": ["touchpoint 1"],
      "pain_points": ["pain point"],
      "opportunities": ["opportunity"]
    }}
  ],
  "summary": "Journey map summary",
  "key_opportunities": ["opportunity 1", "opportunity 2"]
}}"""

    config = get_llm_config()
    response = await litellm.acompletion(
        messages=[{"role": "user", "content": prompt}],
        **config
    )

    raw = response.choices[0].message.content.strip()
    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()

    data = json.loads(raw)

    return {
        "id": str(uuid.uuid4()),
        "analysis_type": "journey_map",
        "title": "Customer Journey Map",
        "summary": data.get("summary", ""),
        "data": data,
        "visualization_type": "journey_map",
        "created_at": datetime.now().isoformat(),
        "source_files": file_paths,
    }


TOOL_MAP = {
    "affinity_diagram": create_affinity_diagram,
    "persona": create_persona,
    "sentiment": analyze_sentiment,
    "theme_clustering": cluster_themes,
    "journey_map": create_journey_map,
}
