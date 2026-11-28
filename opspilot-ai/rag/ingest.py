import os
import re
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from pgvector.psycopg import register_vector
from sentence_transformers import SentenceTransformer

load_dotenv()

RUNBOOKS_DIR = Path(__file__).parent / "runbooks"
MODEL_NAME = "all-MiniLM-L6-v2"

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS knowledge_chunks (
    id SERIAL PRIMARY KEY,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    text TEXT NOT NULL,
    embedding vector(384) NOT NULL
);
"""


def get_title(markdown: str) -> str:
    """The first '# ' line is the runbook's title."""
    for line in markdown.splitlines():
        if line.startswith("# "):
            return line[2:].strip()
    return "Untitled runbook"


def split_into_sections(markdown: str) -> list[tuple[str, str]]:
    """Split a runbook into (heading, body) pairs on its '## ' headings."""
    parts = re.split(r"^## (.+)$", markdown, flags=re.MULTILINE)
    sections = []
    for i in range(1, len(parts), 2):
        heading = parts[i].strip()
        body = parts[i + 1].strip()
        sections.append((heading, body))
    return sections


def main() -> None:
    model = SentenceTransformer(MODEL_NAME)

    rows = []  # (source, title, text)
    for path in sorted(RUNBOOKS_DIR.glob("*.md")):
        if path.name == "README.md":
            continue
        markdown = path.read_text(encoding="utf-8")
        doc_title = get_title(markdown)
        for heading, body in split_into_sections(markdown):
            rows.append((path.name, f"{doc_title} - {heading}", body))

    texts = [text for _, _, text in rows]
    embeddings = model.encode(texts, normalize_embeddings=True)

    with psycopg.connect(os.environ["OPSPILOT_DB_URL"]) as conn:
        with conn.cursor() as cur:
            cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
        conn.commit()

        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute(CREATE_TABLE_SQL)
            cur.execute("DELETE FROM knowledge_chunks")
            for (source, title, text), embedding in zip(rows, embeddings):
                cur.execute(
                    """
                    INSERT INTO knowledge_chunks (source, title, text, embedding)
                    VALUES (%s, %s, %s, %s)
                    """,
                    (source, title, text, embedding),
                )
        conn.commit()

    print(f"Inserted {len(rows)} chunks.")


if __name__ == "__main__":
    main()
