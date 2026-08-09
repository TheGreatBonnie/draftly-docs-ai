from __future__ import annotations

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from infrastructure.cockroachdb.migrate import apply_schema
from memory.cockroachdb import close_pool, get_pool


async def main() -> None:
    await get_pool()
    await apply_schema()
    print("schema applied")
    await close_pool()


if __name__ == "__main__":
    asyncio.run(main())
