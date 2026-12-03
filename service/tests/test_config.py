"""Where the app keeps things, and that what was made when it was called Pixora is still found."""

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pixipi_service.api import create_app
from pixipi_service.config import Config

from test_people import ENGINE_THRESHOLDS
from test_people import FakeEngine as FakeFaces
from test_studio import FakeStudioEngine, run


@pytest.fixture
def home(tmp_path, monkeypatch):
    """The home folder of someone with no settings of their own."""
    for name in list(os.environ):
        if name.startswith(("PIXIPI_", "PIXORA_")):
            monkeypatch.delenv(name)
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local"))
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    return tmp_path


def touch(path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.touch()
    return path


def test_a_new_library_has_the_new_name(home):
    config = Config.load()
    assert config.db_path == home / "local" / "Pixipi" / "pixipi.db"
    assert config.models_dir == home / "local" / "Pixipi" / "models"
    assert config.creations_dir == home / "Pictures" / "Pixipi Creations"


def test_a_library_from_before_the_rename_is_used_where_it_is(home):
    old = touch(home / "local" / "Pixora" / "pixora.db")
    (home / "local" / "Pixipi").mkdir()  # a folder with no library in it does not hide the old one
    config = Config.load()
    assert (config.data_dir, config.db_path) == (old.parent, old)
    # The same in a folder of the user's choice.
    chosen = touch(home / "elsewhere" / "pixora.db")
    assert Config.load(data_dir=chosen.parent).db_path == chosen


def test_a_library_with_the_new_name_comes_first(home):
    touch(home / "local" / "Pixora" / "pixora.db")
    new = touch(home / "local" / "Pixipi" / "pixipi.db")
    assert Config.load().db_path == new
    touch(new.with_name("pixora.db"))  # as an older copy of the app would leave there
    assert Config.load().db_path == new


def test_folders_set_under_the_old_names_still_count(home, monkeypatch):
    for setting in ("DATA_DIR", "MODELS_DIR", "CREATIONS_DIR"):
        monkeypatch.setenv(f"PIXORA_{setting}", str(home / "old" / setting))
    config = Config.load()
    assert config.data_dir == home / "old" / "DATA_DIR"
    assert config.models_dir == home / "old" / "MODELS_DIR"
    assert config.creations_dir == home / "old" / "CREATIONS_DIR"
    monkeypatch.setenv("PIXIPI_DATA_DIR", str(home / "new"))
    assert Config.load().data_dir == home / "new"


def test_pictures_made_before_the_rename_can_still_be_deleted(home, monkeypatch):
    monkeypatch.setitem(ENGINE_THRESHOLDS, FakeFaces.version, FakeFaces.thresholds)
    monkeypatch.setattr("pixipi_service.trash._recycle", lambda path: False)  # keep the test out of the Recycle Bin

    def open_app(**folders):
        return TestClient(
            create_app(Config.load(workers=1, **folders), engine_factory=FakeFaces, studio_factory=FakeStudioEngine)
        )

    old_folder = home / "Pictures" / "Pixora Creations"
    with open_app(creations_dir=old_folder) as before:
        made = run(before, operation="generate", prompt="a red bicycle")["results"][0]
    assert len(list(old_folder.iterdir())) == 1

    with open_app() as now:
        new = run(now, operation="generate", prompt="a blue boat", seed=2)["results"][0]
        assert [f.parent for f in (home / "Pictures").rglob("*.jpg")].count(home / "Pictures" / "Pixipi Creations") == 1
        for picture in (made, new):
            assert now.delete(f"/api/photos/{picture['id']}").json() == {"deleted": picture["id"]}
    assert list((home / "Pictures").rglob("*.jpg")) == []
