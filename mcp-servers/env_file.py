"""The settings file at the top of the repository, shared by the three servers."""

from pathlib import Path

from dotenv import load_dotenv

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def load_env(path: Path = ENV_FILE) -> None:
    """Reads .env. A variable already set in the terminal wins; a missing file is fine."""
    load_dotenv(path)
