"""Refresh the static gallery from the artwork folders."""

from html import escape, unescape
from pathlib import Path
import re
from urllib.parse import quote

folder = Path(__file__).resolve().parent
gallery = folder / "index.html"
items = []
for artwork in sorted(folder.glob("*/index.html")):
    name = artwork.parent.name
    title_match = re.search(r"<title>(.*?)</title>", artwork.read_text(encoding="utf-8"), re.I | re.S)
    title = unescape(title_match[1]).strip() if title_match else ""
    label = title or name.replace("-", " ").replace("_", " ").capitalize()
    items.append((label, name))

source = gallery.read_text(encoding="utf-8")
start = source.index('\n', source.index('<ul id="artworks">')) + 1
end = source.index('            </ul>', start)
links = "".join(
    f'                <li><a href="{quote(name)}/index.html">{escape(label)}</a></li>\n'
    for label, name in sorted(items, key=lambda item: (item[0].casefold(), item[1]))
)
gallery.write_text(source[:start] + links + source[end:], encoding="utf-8")
