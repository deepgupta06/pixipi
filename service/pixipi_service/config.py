from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

THUMB_SIZES = (256, 1024)

# The app was called Pixora before. What was made under that name is used where it is and
# never moved: a database has a write-ahead file that must stay beside it, and the library
# records the full path of every picture.


def _env_folder(name: str) -> Path | None:
    """A folder given in the environment. The old PIXORA_ name still counts: older launchers set it."""
    value = os.environ.get(name) or os.environ.get(name.replace("PIXIPI_", "PIXORA_"))
    return Path(value) if value else None


def library_file(data_dir: Path) -> Path:
    """The library's database in `data_dir`, under its old name if that is the one there."""
    new, old = data_dir / "pixipi.db", data_dir / "pixora.db"
    return old if old.exists() and not new.exists() else new


def default_data_dir() -> Path:
    override = _env_folder("PIXIPI_DATA_DIR")
    if override:
        return override
    base = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".local" / "share")
    new, old = base / "Pixipi", base / "Pixora"
    return old if library_file(old).exists() and not library_file(new).exists() else new


@dataclass(frozen=True)
class Config:
    data_dir: Path
    workers: int
    models_dir: Path
    # Where edited and generated pictures are saved, as ordinary files.
    creations_dir: Path

    @property
    def db_path(self) -> Path:
        return library_file(self.data_dir)

    @property
    def all_creations_dirs(self) -> tuple[Path, ...]:
        """`creations_dir`, and the folder the app's pictures went to when it was called Pixora."""
        return self.creations_dir, Path.home() / "Pictures" / "Pixora Creations"

    def thumb_path(self, content_hash: str, size: int) -> Path:
        return self.data_dir / "thumbs" / str(size) / content_hash[:2] / f"{content_hash}.webp"

    def face_crop_path(self, face_id: int) -> Path:
        return self.data_dir / "faces" / f"{face_id % 256:02x}" / f"{face_id}.webp"

    @classmethod
    def load(
        cls,
        data_dir: Path | None = None,
        workers: int | None = None,
        models_dir: Path | None = None,
        creations_dir: Path | None = None,
    ) -> "Config":
        if workers is None:
            env = os.environ.get("PIXIPI_WORKERS")
            # Leave half the cores to the interface and the rest of the PC.
            workers = int(env) if env else max(1, min(6, (os.cpu_count() or 2) // 2))
        data_dir = data_dir or default_data_dir()
        if models_dir is None:
            # Model weights are downloaded here; they are never part of the repository.
            models_dir = _env_folder("PIXIPI_MODELS_DIR") or data_dir / "models"
        if creations_dir is None:
            # Outside the data folder: these are the user's pictures, not a cache.
            creations_dir = _env_folder("PIXIPI_CREATIONS_DIR") or Path.home() / "Pictures" / "Pixipi Creations"
        # Absolute, because the library records each file's full path.
        creations_dir = Path(os.path.abspath(creations_dir))
        cfg = cls(data_dir=data_dir, workers=workers, models_dir=models_dir, creations_dir=creations_dir)
        cfg.data_dir.mkdir(parents=True, exist_ok=True)
        return cfg
