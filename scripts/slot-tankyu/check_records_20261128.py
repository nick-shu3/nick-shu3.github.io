"""Verify the November 28 article and isolate changes to dated editorial fixtures."""
import json
import re
import subprocess
from pathlib import Path

from editorial_views import daily_list, latest_feed

HERE = Path(__file__).resolve().parent
BASE = 'c04ec3ce592a21539bf32461d5f1f1532f6e900f'
RECORD = 'record-god-20261128'
DAILY = 'daily-20261128'
NEW_PAGES = {RECORD, DAILY}
RECORD_LINK = '2026-11-28/god-kiseki/'
HISTORY = [70, 251, 165, 218, 348, 71, 93, 242, 203, 113, 87, 598, 63, 605,
           41, 585, 93, 178, 156, 345, 281, 763, 129, 82, 153, 215, 371, 444, 219]


def previous_bytes(path):
    current = (HERE / path).read_bytes()
    if path not in {'pages/listing.json', 'data/latest.json'}:
        return current

    previous = subprocess.check_output(
        ['git', 'show', f'{BASE}:scripts/slot-tankyu/{path}'], cwd=HERE
    )
    candidate = json.loads(current)
    expected = json.loads(previous)
    if path == 'data/latest.json':
        entry = candidate['entries'].pop(0)
        assert (entry['source'], entry['date'], entry['group'], entry['anchor']) == (
            RECORD, '2026-11-28', 'record-god-kiseki-20261128', ''
        )
    else:
        card = rf'<a class="card" href="{re.escape(RECORD_LINK)}">.*?</a>'
        candidate['body'], count = re.subn(card, '', candidate['body'], flags=re.S)
        assert count == 1 and candidate['updated'] == '2026-11-28'
        candidate['updated'] = expected['updated']
    assert candidate == expected, f'Previous content changed in {path}'
    return previous


def main():
    for path in ('pages/listing.json', 'data/latest.json'):
        previous_bytes(path)
    record = json.loads((HERE / f'pages/{RECORD}.json').read_text())
    daily = json.loads((HERE / f'pages/{DAILY}.json').read_text())
    pairs = re.findall(r'<tr><th scope="row">(\d+)</th><td>(\d+)G</td></tr>', record['body'])
    assert [int(position) for position, _ in pairs] == list(range(1, 30))
    assert [int(games) for _, games in pairs] == HISTORY and sum(HISTORY) == 7182
    assert '約247.7G' in record['body'] and '約29.6%' in record['body']
    assert '＋3,020枚' in record['body'] and '＋3,020枚' in daily['body']
    assert 'href="god-kiseki/"' in daily['body'] and 'href="../"' in record['body']
    assert f'href="records/{RECORD_LINK}"' in latest_feed('docs/slot-tankyu/index.html')
    assert 'href="2026-11-28/"' in daily_list('docs/slot-tankyu/records/index.html')
    print('PASS: November 28 history and navigation; previous listing and feed retained')


if __name__ == '__main__':
    main()
