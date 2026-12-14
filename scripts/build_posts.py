#!/usr/bin/env python3
"""
Generate posts/index.json from YAML frontmatter in posts/*.md.
Uses only Python standard library so it runs locally or in GitHub Actions with zero dependencies.
"""
from __future__ import annotations

import json
import math
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
POSTS_DIR = ROOT / 'posts'
OUT_FILE = POSTS_DIR / 'index.json'

FRONTMATTER_RE = re.compile(r'\A---\s*\r?\n(.*?)\r?\n---\s*(?:\r?\n|\Z)', re.S)


def parse_frontmatter(text: str) -> tuple[dict[str, object], str]:
    m = FRONTMATTER_RE.match(text)
    if not m:
        return {}, text
    raw, body = m.group(1), text[m.end():]
    meta: dict[str, object] = {}
    for line in raw.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith('#') or ':' not in stripped:
            continue
        key, val = stripped.split(':', 1)
        key = key.strip()
        val = val.strip()
        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            val = val[1:-1]
        if val.lower() == 'true':
            meta[key] = True
        elif val.lower() == 'false':
            meta[key] = False
        else:
            meta[key] = val
    return meta, body


def estimate_read_time(body: str) -> str:
    plain = re.sub(r'```.*?```', ' ', body, flags=re.S)
    plain = re.sub(r'[#>*`|\[\]\(\)!_-]', ' ', plain)
    cjk = len(re.findall(r'[\u4e00-\u9fff]', plain))
    words = len(re.findall(r'[A-Za-z0-9]+', re.sub(r'[\u4e00-\u9fff]', ' ', plain)))
    mins = max(1, math.ceil(cjk / 420 + words / 200))
    return f'{mins} min read'


def extract_excerpt(body: str) -> str:
    lines = []
    in_code = False
    for line in body.splitlines():
        s = line.strip()
        if s.startswith('```'):
            in_code = not in_code
            continue
        if in_code or not s or s.startswith('#') or s.startswith('|') or s.startswith('>'):
            if lines:
                break
            continue
        lines.append(re.sub(r'[*_`]', '', s))
        if len(' '.join(lines)) >= 180:
            break
    text = ' '.join(lines).strip()
    if len(text) > 200:
        text = text[:197].rstrip() + '...'
    return text


def main() -> None:
    POSTS_DIR.mkdir(parents=True, exist_ok=True)
    posts: list[dict[str, object]] = []

    for path in sorted(POSTS_DIR.glob('*.md')):
        if path.name.startswith('_') or path.name.lower() == 'readme.md':
            continue
        raw = path.read_text(encoding='utf-8')
        meta, body = parse_frontmatter(raw)
        if meta.get('draft') is True:
            continue

        slug = str(meta.get('slug') or path.stem).strip()
        title = str(meta.get('title') or slug.replace('-', ' ').title()).strip()
        date = str(meta.get('date') or '').strip()
        tag = str(meta.get('tag') or 'Notes').strip()
        read_time = str(meta.get('readTime') or estimate_read_time(body)).strip()
        excerpt = str(meta.get('excerpt') or extract_excerpt(body)).strip()

        entry: dict[str, object] = {
            'slug': slug,
            'title': title,
            'date': date,
            'tag': tag,
            'readTime': read_time,
            'excerpt': excerpt,
            'file': f'posts/{path.name}',
        }
        if meta.get('lang'):
            entry['bodyLang'] = str(meta['lang']).strip()
        if meta.get('externalUrl'):
            entry['externalUrl'] = str(meta['externalUrl']).strip()
        if meta.get('externalLabel'):
            entry['externalLabel'] = str(meta['externalLabel']).strip()

        posts.append(entry)

    posts.sort(key=lambda p: (str(p.get('date', '')), str(p.get('slug', ''))), reverse=True)
    OUT_FILE.write_text(json.dumps(posts, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Wrote {len(posts)} posts to {OUT_FILE.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
