"""How close a student's answer is to the answer key, from 0.0 to 1.0.

Default: half TF-IDF cosine, half coverage of the key's words. It compares
words, not meaning. Set SIMILARITY_MODEL=all-MiniLM-L6-v2 (and install
sentence-transformers) to compare meaning instead.
"""
import os
from functools import lru_cache

from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


@lru_cache(maxsize=1)
def _model(name):
    from sentence_transformers import SentenceTransformer
    return SentenceTransformer(name)


def _words(text):
    vectorizer = TfidfVectorizer(stop_words="english")
    analyze = vectorizer.build_analyzer()
    # Very small stemmer so "network" and "networks" match.
    return [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w
            for w in analyze(text)]


def calculate_similarity(student, key):
    if not student.strip() or not key.strip():
        return 0.0
    name = os.getenv("SIMILARITY_MODEL")
    if name:
        a, b = _model(name).encode([student, key])
        return float(max(0.0, min(1.0, cosine_similarity([a], [b])[0][0])))
    student_words, key_words = _words(student), _words(key)
    if not student_words or not key_words:
        return 0.0
    matrix = TfidfVectorizer(analyzer=lambda words: words).fit_transform([student_words, key_words])
    cosine = cosine_similarity(matrix[0], matrix[1])[0][0]
    coverage = len(set(student_words) & set(key_words)) / len(set(key_words))
    return float(min(1.0, (cosine + coverage) / 2))
