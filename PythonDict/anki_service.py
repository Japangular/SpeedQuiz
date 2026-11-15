"""Reads Anki .apkg exports with Anki's own library.

Anki's Rust backend reads every export format (legacy collection.anki2,
collection.anki21 and the zstd-compressed collection.anki21b), so this
service does not depend on Anki's internal table layout.
"""
import shutil
import tempfile
from pathlib import Path

from anki.collection import (
    Collection,
    ImportAnkiPackageOptions,
    ImportAnkiPackageRequest,
)
from anki.errors import AnkiException
from fastapi import APIRouter, File, HTTPException, UploadFile

router = APIRouter()


def read_apkg(apkg_path: Path) -> list[dict]:
    """Returns one entry per note type: its field names in Anki's order and its notes."""
    with tempfile.TemporaryDirectory() as tmp:
        col = Collection(str(Path(tmp) / "collection.anki2"))
        try:
            col.import_anki_package(
                ImportAnkiPackageRequest(
                    package_path=str(apkg_path),
                    options=ImportAnkiPackageOptions(with_scheduling=False),
                )
            )

            note_types: dict[int, dict] = {}
            for note_id in col.find_notes(""):
                note = col.get_note(note_id)
                note_type = note.note_type()
                entry = note_types.get(note_type["id"])
                if entry is None:
                    entry = {
                        "noteTypeId": str(note_type["id"]),
                        "noteTypeName": note_type["name"],
                        "fields": [f["name"] for f in note_type["flds"]],
                        "notes": [],
                    }
                    note_types[note_type["id"]] = entry
                entry["notes"].append(dict(zip(entry["fields"], note.fields)))
            return list(note_types.values())
        finally:
            col.close()


# Plain def, not async def: Anki and the file copy block, so FastAPI runs
# this in its thread pool instead of on the event loop.
@router.post("/parse-apkg")
def parse_apkg(file: UploadFile = File(...)):
    if not (file.filename or "").lower().endswith(".apkg"):
        raise HTTPException(status_code=400, detail="Expected an .apkg file")

    with tempfile.TemporaryDirectory() as tmp:
        # Fixed name: the client's filename must never become part of a path.
        apkg_path = Path(tmp) / "upload.apkg"
        with apkg_path.open("wb") as out:
            shutil.copyfileobj(file.file, out)
        try:
            note_types = read_apkg(apkg_path)
        except AnkiException as e:
            raise HTTPException(
                status_code=422, detail="Not a readable Anki package"
            ) from e

    return {"filename": file.filename, "noteTypes": note_types}
