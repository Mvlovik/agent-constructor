import mimetypes
import os
from pathlib import Path

from fastapi import HTTPException
from pypdf import PdfReader

BACKEND_DIR = Path(__file__).resolve().parent.parent

_upload_setting = os.getenv("UPLOAD_DIR", "data/uploads")
UPLOAD_DIR = Path(_upload_setting)
if not UPLOAD_DIR.is_absolute():
    UPLOAD_DIR = BACKEND_DIR / UPLOAD_DIR

TEXT_EXTS = {
    ".txt", ".md", ".csv", ".json", ".log", ".py", ".js", ".ts", ".tsx", ".jsx",
    ".html", ".css", ".xml", ".yaml", ".yml", ".sql", ".java", ".c", ".cpp", ".h",
    ".cs", ".go", ".rs", ".kt", ".ini", ".toml",
}
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}
MAX_FILE_SIZE = 20 * 1024 * 1024
MAX_TEXT_CHARS = 60000


def detect_kind(filename: str, mime: str) -> str:
    ext = Path(filename).suffix.lower()
    if mime.startswith("image/") or ext in IMAGE_EXTS:
        return "image"
    if ext == ".pdf" or mime == "application/pdf":
        return "pdf"
    if ext in TEXT_EXTS or mime.startswith("text/"):
        return "text"
    raise HTTPException(400, f"Неподдерживаемый тип файла: {filename}. Разрешены текст, PDF и изображения.")


def guess_mime(filename: str, provided: str | None) -> str:
    if provided and provided != "application/octet-stream":
        return provided
    return mimetypes.guess_type(filename)[0] or "application/octet-stream"


def extract_text(kind: str, path: Path) -> str | None:
    if kind == "text":
        data = path.read_bytes()
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            text = data.decode("cp1251", errors="ignore")
        return text[:MAX_TEXT_CHARS]
    if kind == "pdf":
        try:
            reader = PdfReader(str(path))
            chunks: list[str] = []
            total = 0
            for page in reader.pages:
                chunk = page.extract_text() or ""
                chunks.append(chunk)
                total += len(chunk)
                if total > MAX_TEXT_CHARS:
                    break
            return "\n".join(chunks)[:MAX_TEXT_CHARS]
        except Exception as exc:
            raise HTTPException(400, f"Не удалось прочитать PDF: {exc}") from exc
    return None
