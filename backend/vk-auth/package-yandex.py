"""Build only the 3 explicitly named files. Never include .env, credentials or SDKs."""
from pathlib import Path
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
base = Path(__file__).resolve().parent
archive = Path(sys.argv[1] if len(sys.argv) > 1 else "last-station-vk-yandex-function.zip")
with ZipFile(archive, "w") as z:
    for name in ("index.js", "core.mjs", "package.json"):
        item = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        item.compress_type = ZIP_DEFLATED
        item.external_attr = 0o100644 << 16
        z.writestr(item, (base/name).read_bytes())
print(archive)
