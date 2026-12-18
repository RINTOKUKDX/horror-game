"""Build a standalone, local-only screen review. No server or external packages."""
import argparse
import base64
import hashlib
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TYPES = {".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp",
         ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}


def script_value(value):
    return json.dumps(value, ensure_ascii=False).replace("<", r"\u003c").replace(">", r"\u003e")


def render(config_path):
    config = json.loads(config_path.read_text(encoding="utf-8"))
    folder = config_path.parent.resolve()
    title, version = config["title"], config["version"]
    if not title.strip() or not version.strip():
        raise ValueError("案件名と版を指定してください")
    key = hashlib.sha256((title + "|" + version).encode()).hexdigest()[:24]
    images = {}

    def embed(side, name):
        path = (folder / name).resolve()
        mime = TYPES.get(path.suffix.lower())
        if not path.is_relative_to(folder) or not mime:
            raise ValueError(f"案件フォルダ内の画像を指定してください: {name}")
        images[side + "/" + name] = "data:" + mime + ";base64," + base64.b64encode(path.read_bytes()).decode()

    slides = config["slides"]
    if not slides or len({s["id"] for s in slides}) != len(slides):
        raise ValueError("図番号の欠落または重複")
    for slide in slides:
        if not re.fullmatch(r"[0-9]{1,3}[a-z]?", slide["id"]):
            raise ValueError("図番号は 01、01a などを指定してください")
        for field in ("title", "group", "ids", "foot", "kind"):
            slide[field] = html.escape(slide.get(field, ""))
        if slide.get("old"):
            embed("before", slide["old"])
        options = slide["opts"]
        if not 1 <= len(options) <= 3:
            raise ValueError("候補は1〜3件です")
        for i, option in enumerate(options):
            embed("after", option["img"])
            label = option.get("label", "")
            if len(options) > 1 and not label.startswith("ABC"[i]):
                raise ValueError("候補名は A、B、C の順にしてください")
            option["label"] = html.escape(label)
            for mark in option["ann"]:
                if len(mark) != 6 or any(type(n) is not int or not 0 <= n <= limit
                                        for n, limit in zip(mark[:4], (390, 820, 390, 820))):
                    raise ValueError("注釈の位置・形式が正しくありません")
                mark[4:] = [html.escape(s) for s in mark[4:]]

    def read(file):
        return (ROOT / file).read_text(encoding="utf-8")

    parts = {
        "__TITLE__": html.escape(title), "%%PLAIN_TITLE%%": script_value(title),
        "__LOCAL_KEY__": key, "%%CSS%%": read("viewer.css"),
        "%%PLACEMENT_CSS%%": read("placement.css"), "%%PLACEMENT_JS%%": read("placement.js"),
        "%%SLIDES%%": script_value(slides), "%%DATA%%": script_value(images),
        "%%REQUEST%%": script_value(read("UI-review-request.txt")),
    }
    # Single pass so placeholders in project text stay literal.
    return re.sub("|".join(map(re.escape, parts)), lambda m: parts[m[0]], read("viewer.html.in"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("screens", type=Path, nargs="?", default=ROOT / "example/screens.json")
    parser.add_argument("-o", "--output", type=Path)
    args = parser.parse_args()
    path = args.output or args.screens.with_name("review.html")
    page = render(args.screens)
    with path.open("x", encoding="utf-8") as out:
        out.write(page)
    print("Saved", path)
