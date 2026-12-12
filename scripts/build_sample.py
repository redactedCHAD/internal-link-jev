"""Publish only five saved suggestions, never the full report's hidden copy."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def build_sample(output):
    folder = ROOT / 'examples' / 'distropixel' / 'data'
    links = json.loads((folder / 'links.json').read_text(encoding='utf-8'))
    pages = json.loads((folder / 'pages.json').read_text(encoding='utf-8'))
    judgments = json.loads((folder / 'judgements.json').read_text(encoding='utf-8'))
    sample = {
        'audit': {'site_url': 'https://distropixel.com', 'created_at': '2026-12-10',
                  'page_count': len(pages), 'decision_count': len(judgments),
                  'suggestion_count': len(links), 'full_access': False},
        'suggestions': [{'rank': i+1, 'source_url': row['source'], 'target_url': row['target'],
                         'anchor': row['anchor'], 'paragraph': row['text'],
                         'scores': {'confidence': row['confidence']}}
                        for i, row in enumerate(links[:5])],
    }
    output.parent.mkdir(exist_ok=True, parents=True)
    output.write_text(json.dumps(sample, ensure_ascii=False), encoding='utf-8')

if __name__ == '__main__':
    build_sample(ROOT / 'site' / 'sample-distropixel.json')
