from pydantic import BaseModel
from typing import Optional, List, Any, Dict
from enum import Enum


class LLMProvider(str, Enum):
    openai = "openai"
    anthropic = "anthropic"
    github_copilot = "github_copilot"
    ollama = "ollama"
    azure = "azure"


class LLMConfig(BaseModel):
    provider: LLMProvider = LLMProvider.openai
    model: str = "gpt-4o"
    api_key: Optional[str] = None
    api_base: Optional[str] = None
    temperature: float = 0.7


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant" | "system"
    content: str


class ChatRequest(BaseModel):
    message: str
    project_path: Optional[str] = None
    selected_files: Optional[List[str]] = []
    conversation_id: Optional[str] = None


class AnalysisType(str, Enum):
    affinity_diagram = "affinity_diagram"
    persona = "persona"
    sentiment = "sentiment"
    theme_clustering = "theme_clustering"
    journey_map = "journey_map"


class AnalysisRequest(BaseModel):
    analysis_type: AnalysisType
    file_paths: List[str]
    project_path: str
    parameters: Optional[Dict[str, Any]] = {}


class FileNode(BaseModel):
    name: str
    path: str
    is_dir: bool
    children: Optional[List["FileNode"]] = None
    size: Optional[int] = None
    extension: Optional[str] = None


FileNode.model_rebuild()


class AnalysisResult(BaseModel):
    id: str
    analysis_type: str
    title: str
    summary: str
    data: Dict[str, Any]
    visualization_type: str  # "affinity_diagram" | "persona_card" | "bar_chart" | "text" etc.
    created_at: str
    source_files: List[str]


class ProjectContext(BaseModel):
    project_path: str
    name: str
    files_count: int
    analyses_count: int


# ─── Annotation API ──────────────────────────────────────────────────────────

class UxrCategorySchema(BaseModel):
    id: str
    label: str
    color: str
    description: Optional[str] = None


class AnnotateRequest(BaseModel):
    docId: str
    text: str                          # plain text extracted from the document
    focus: str                         # e.g. "Find all pain points"
    categories: List[UxrCategorySchema]
    existingAnnotationIds: Optional[List[str]] = []


class AiAnnotationSchema(BaseModel):
    categoryId: str
    quote: str
    comment: str
    confidence: float
    positionHint: Dict[str, Any]       # { contextBefore, contextAfter }


class AnnotateResponse(BaseModel):
    docId: str
    annotations: List[AiAnnotationSchema]
    modelUsed: str
    focusUsed: str


# ─── Workspace Settings ───────────────────────────────────────────────────────

class WorkspaceSettings(BaseModel):
    """Stored in {workspace}/.uxpilot/settings.json"""
    categories: List[UxrCategorySchema] = []
