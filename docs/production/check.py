"""ゲーム資料の構造を検査する。意味と採否の判断は担当者が行う。"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ID = r'([A-Z]+-\d{2,})@([1-9]\d*)'


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def rows(name):
    for line in read(name).splitlines():
        if line.startswith('| ') and not line.startswith(('| 項目と版 ', '| 旧版 ')):
            cells = [s.strip() for s in line.strip('|').split('|')]
            require(len(cells) == 4 and all(cells), f"{name} 表の形式を確認 {line}")
            yield cells


def parse(key):
    m = re.fullmatch(ID, key)
    require(m, f"項目番号を確認 {key}")
    return m[1], int(m[2])


def check():
    current, past, expected, actual = {}, {}, {}, {}
    for key, status, scope, link in rows("README.md"):
        topic, number = parse(key)
        require(topic not in current, f"現行が重複 {topic}")
        current[topic] = number
        require(status in ("採用", "試作"), f"状態を確認 {key}")
        m = re.fullmatch(r"\[([^]]+)\]\(([a-z]+\.md)#([a-z0-9-]+)\)", link)
        require(m and m[3] == key.lower().replace("@", ""), f"リンクを確認 {key}")
        expected[key] = (m[2], f"**{status}｜{scope}｜{m[1]}**")
    for path in ROOT.glob('*.md'):
        if path.name in ("README.md", "history.md"):
            continue
        for block in read(path.name).split('\n## ')[1:]:
            lines = block.strip().splitlines()
            key = lines[0]
            parse(key)
            require(key not in actual and len(lines) >= 5, f"本文の重複か欠落 {key}")
            actual[key] = (path.name, lines[2])
    require(current and expected == actual, "一覧と本文の項目・版・状態・範囲・見出しが不一致")
    for key, successor, date, reason in rows('history.md'):
        topic, number = parse(key)
        require(key not in past and key not in expected, f"旧版が重複 {key}")
        require(successor in ("廃止", f"{topic}@{number+1}"), f"後継版を確認 {key}")
        require(re.fullmatch(r'\d{4}-\d{2}-\d{2}', date), f"日付を確認 {key}")
        past[key] = successor
    for key in set(past) | set(expected):
        topic, number = parse(key)
        if number > 1:
            require(past.get(f"{topic}@{number-1}") == key, f"旧版が未記録 {key}")
    for key, successor in past.items():
        require(successor == "廃止" or successor in past or successor in expected,
                f"後継の本文が見つからない {key}")
    print(f"現行 {len(current)} 件、旧版 {len(past)} 件の整合を確認")


if __name__ == "__main__":
    check()
