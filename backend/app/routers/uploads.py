import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..db import UploadedFile, get_db
from ..files import MAX_FILE_SIZE, UPLOAD_DIR, detect_kind, extract_text, guess_mime
from ..schemas import FileOut

router = APIRouter(prefix="/api/files", tags=["files"])


@router.post("", response_model=FileOut)
async def upload_file(file: UploadFile = File(...), db: Session = Depends(get_db)):
    filename = file.filename or "file"
    data = await file.read()
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(413, "Файл больше 20 МБ")

    mime = guess_mime(filename, file.content_type)
    kind = detect_kind(filename, mime)
    if kind == "image" and not mime.startswith("image/"):
        mime = guess_mime(filename, None)

    file_id = str(uuid.uuid4())
    ext = Path(filename).suffix.lower()
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    path = UPLOAD_DIR / f"{file_id}{ext}"
    path.write_bytes(data)

    try:
        text_content = extract_text(kind, path)
    except HTTPException:
        path.unlink(missing_ok=True)
        raise

    stored = UploadedFile(
        id=file_id,
        filename=filename,
        mime=mime,
        kind=kind,
        path=str(path),
        text_content=text_content,
    )
    db.add(stored)
    db.commit()
    db.refresh(stored)
    return stored
