import tempfile
from pathlib import Path

import pytest
from anki.collection import Collection, ExportAnkiPackageOptions
from fastapi import FastAPI
from fastapi.testclient import TestClient

from anki_service import router

app = FastAPI()
app.include_router(router)
client = TestClient(app)

NAVI_FIELDS = ["Na'vi", "IPA", "Part of speech", "English", "German"]


def add_note_type(col: Collection, name: str, fields: list[str]) -> dict:
    models = col.models
    note_type = models.new(name)
    for field in fields:
        models.add_field(note_type, models.new_field(field))
    template = models.new_template("Card 1")
    template["qfmt"] = "{{%s}}" % fields[0]
    template["afmt"] = "{{%s}}" % fields[-1]
    models.add_template(note_type, template)
    models.add(note_type)
    return models.by_name(name)


def build_apkg(out_path: Path, legacy: bool) -> None:
    """A deck with a 5-field Na'vi note type and a plain 2-field Basic note type."""
    with tempfile.TemporaryDirectory() as tmp:
        col = Collection(str(Path(tmp) / "collection.anki2"))
        try:
            deck_id = col.decks.id("Na'vi test")
            navi = add_note_type(col, "Na'vi vocab", NAVI_FIELDS)
            basic = add_note_type(col, "Front/back", ["Front", "Back"])

            note = col.new_note(navi)
            for field, value in zip(
                    NAVI_FIELDS, ["kaltxì", "kal.ˈt'ɪ", "intj.", "hello", "hallo"]
            ):
                note[field] = value
            col.add_note(note, deck_id)

            note = col.new_note(basic)
            note["Front"], note["Back"] = "tìkangkem", "work"
            col.add_note(note, deck_id)

            col.export_anki_package(
                out_path=str(out_path),
                options=ExportAnkiPackageOptions(
                    with_scheduling=False, with_media=False, legacy=legacy
                ),
                limit=None,
            )
        finally:
            col.close()


@pytest.mark.parametrize("legacy", [False, True], ids=["anki21b", "legacy"])
def test_reads_every_field_of_every_note_type(tmp_path, legacy):
    apkg = tmp_path / "navi.apkg"
    build_apkg(apkg, legacy)

    with apkg.open("rb") as f:
        response = client.post(
            "/parse-apkg", files={"file": ("navi.apkg", f, "application/octet-stream")}
        )

    assert response.status_code == 200
    by_name = {nt["noteTypeName"]: nt for nt in response.json()["noteTypes"]}
    assert by_name["Na'vi vocab"]["fields"] == NAVI_FIELDS
    assert by_name["Na'vi vocab"]["notes"] == [
        {"Na'vi": "kaltxì", "IPA": "kal.ˈt'ɪ", "Part of speech": "intj.",
         "English": "hello", "German": "hallo"}
    ]
    assert by_name["Front/back"]["notes"] == [{"Front": "tìkangkem", "Back": "work"}]


def test_rejects_other_file_types():
    response = client.post("/parse-apkg", files={"file": ("deck.csv", b"a;b")})
    assert response.status_code == 400


def test_rejects_a_broken_package():
    response = client.post("/parse-apkg", files={"file": ("deck.apkg", b"not a zip")})
    assert response.status_code == 422