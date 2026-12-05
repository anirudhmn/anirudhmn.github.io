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
    items.append(f'                <li><a href="{quote(name)}/index.html">{escape(label)}</a></li>')

source = gallery.read_text(encoding="utf-8")
start = source.index('\n', source.index('<ul id="artworks">')) + 1
end = source.index('            </ul>', start)
gallery.write_text(source[:start] + "".join(item + "\n" for item in items) + source[end:], encoding="utf-8")
