from memory.chunking import chunk_text


def test_chunk_text_splits_long_text() -> None:
    chunks = chunk_text("one\n\ntwo\n\ntwo" * 100)
    assert len(chunks) > 1
    assert len(set(chunks)) == len(chunks)


def test_chunk_text_short_document() -> None:
    """Short documents produce a single chunk."""
    text = "Hello world. This is a short document."
    chunks = chunk_text(text)
    assert len(chunks) == 1
    assert chunks[0] == text


def test_chunk_text_long_document() -> None:
    """Long documents produce multiple overlapping chunks."""
    text = "This is a sentence about topic A. " * 100
    chunks = chunk_text(text)
    assert len(chunks) >= 2
    combined = " ".join(chunks)
    assert "topic A" in combined


def test_chunk_text_empty() -> None:
    """Empty text returns empty list."""
    assert chunk_text("") == []
    assert chunk_text("   ") == []


def test_chunk_text_preserves_code_blocks() -> None:
    """Code blocks are not split mid-line."""
    text = (
        "# Title\n\nSome intro text.\n\n```python\n"
        "def hello():\n    print('hello')\n```\n\nConclusion."
    )
    chunks = chunk_text(text)
    combined = " ".join(chunks)
    assert "def hello():" in combined
    assert "Conclusion." in combined
