from memory.chunking import chunk_text


def test_chunk_text_splits_and_dedupes() -> None:
    chunks = chunk_text("one\n\ntwo\n\ntwo" * 100)
    assert len(chunks) > 1
    assert len(set(chunks)) == len(chunks)
