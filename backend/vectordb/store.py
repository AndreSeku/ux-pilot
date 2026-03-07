import os
import json
from datetime import datetime
from typing import List, Optional, Dict, Any

# Force offline mode — never contact HuggingFace Hub at runtime.
# The sentence-transformers model must be pre-downloaded (it is, via venv install).
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

from config import settings

# Cached embedding model — loaded once on first use
_embedding_model = None


def _get_lancedb():
    """Lazy import of lancedb — avoids crashing at module-load time in frozen builds."""
    import lancedb  # noqa: PLC0415
    return lancedb


def _get_pyarrow():
    """Lazy import of pyarrow."""
    import pyarrow as pa  # noqa: PLC0415
    return pa


def _get_schema():
    pa = _get_pyarrow()
    return pa.schema([
        pa.field("id", pa.string()),
        pa.field("analysis_type", pa.string()),
        pa.field("title", pa.string()),
        pa.field("summary", pa.string()),
        pa.field("data_json", pa.string()),
        pa.field("visualization_type", pa.string()),
        pa.field("created_at", pa.string()),
        pa.field("source_files_json", pa.string()),
        pa.field("vector", pa.list_(pa.float32(), 384)),
    ])


def get_db(project_path: str):
    """Open (or create) a LanceDB database for the given project path."""
    lancedb = _get_lancedb()
    db_path = os.path.join(project_path, ".uxpilot", "lancedb")
    os.makedirs(db_path, exist_ok=True)
    return lancedb.connect(db_path)


def get_embedding(text: str) -> List[float]:
    """Get embedding for text using sentence-transformers (model cached at module level)."""
    global _embedding_model
    try:
        from sentence_transformers import SentenceTransformer
        if _embedding_model is None:
            _embedding_model = SentenceTransformer(settings.embedding_model)
        embedding = _embedding_model.encode(text)
        return embedding.tolist()
    except Exception:
        # Fallback: zero vector
        return [0.0] * 384


def save_result(project_path: str, result: Dict[str, Any]) -> str:
    """Save an analysis result to LanceDB."""
    db = get_db(project_path)

    try:
        table = db.open_table("results")
    except Exception:
        table = db.create_table("results", schema=_get_schema())

    embedding_text = f"{result['title']} {result['summary']}"
    vector = get_embedding(embedding_text)

    record = {
        "id": result["id"],
        "analysis_type": result["analysis_type"],
        "title": result["title"],
        "summary": result["summary"],
        "data_json": json.dumps(result["data"]),
        "visualization_type": result["visualization_type"],
        "created_at": result.get("created_at", datetime.now().isoformat()),
        "source_files_json": json.dumps(result.get("source_files", [])),
        "vector": vector,
    }

    table.add([record])
    return result["id"]


def get_results(project_path: str, analysis_type: Optional[str] = None) -> List[Dict[str, Any]]:
    """Retrieve all analysis results for a project."""
    db = get_db(project_path)

    try:
        table = db.open_table("results")
    except Exception:
        return []

    try:
        results = table.to_pandas()
        if analysis_type:
            results = results[results["analysis_type"] == analysis_type]

        # Sort by created_at ascending so newest analyses are last
        results = results.sort_values("created_at", ascending=True)

        output = []
        for _, row in results.iterrows():
            output.append({
                "id": row["id"],
                "analysis_type": row["analysis_type"],
                "title": row["title"],
                "summary": row["summary"],
                "data": json.loads(row["data_json"]),
                "visualization_type": row["visualization_type"],
                "created_at": row["created_at"],
                "source_files": json.loads(row["source_files_json"]),
            })
        return output
    except Exception as e:
        print(f"Error reading results: {e}")
        return []


def search_results(project_path: str, query: str, limit: int = 5) -> List[Dict[str, Any]]:
    """Semantic search over analysis results."""
    db = get_db(project_path)

    try:
        table = db.open_table("results")
    except Exception:
        return []

    try:
        query_vector = get_embedding(query)
        results = table.search(query_vector).limit(limit).to_pandas()

        output = []
        for _, row in results.iterrows():
            output.append({
                "id": row["id"],
                "analysis_type": row["analysis_type"],
                "title": row["title"],
                "summary": row["summary"],
                "data": json.loads(row["data_json"]),
                "visualization_type": row["visualization_type"],
                "created_at": row["created_at"],
                "source_files": json.loads(row["source_files_json"]),
            })
        return output
    except Exception as e:
        print(f"Error searching results: {e}")
        return []


def delete_result(project_path: str, result_id: str) -> bool:
    """Delete a specific result."""
    db = get_db(project_path)
    try:
        table = db.open_table("results")
        table.delete(f"id = '{result_id}'")
        return True
    except Exception:
        return False
