import os

import psycopg
from dotenv import load_dotenv
from pgvector.psycopg import register_vector
from sentence_transformers import SentenceTransformer

load_dotenv()

MODEL_NAME = "all-MiniLM-L6-v2"
model = SentenceTransformer(MODEL_NAME)


def search_runbooks(query: str, k: int = 3) -> list[dict]:
    """Return the k runbook chunks closest in meaning to query, most similar first."""
    embedding = model.encode(query, normalize_embeddings=True)

    with psycopg.connect(os.environ["OPSPILOT_DB_URL"]) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT source, title, text, 1 - (embedding <=> %s) AS score
                FROM knowledge_chunks
                ORDER BY embedding <=> %s
                LIMIT %s
                """,
                (embedding, embedding, k),
            )
            rows = cur.fetchall()

    return [
        {"source": source, "title": title, "text": text, "score": score}
        for source, title, text, score in rows
    ]


if __name__ == "__main__":
    for r in search_runbooks("requests are slow because of the cache", k=3):
        print(f"{r['score']:.3f}  {r['title']}")
