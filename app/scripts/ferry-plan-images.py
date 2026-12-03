"""Draw the ferry's deck plans from src/data/ferry-layout.json (2026-12-03).

python scripts/ferry-plan-images.py  ->  ../investigation/ferry-deck-D0..D3-20261203.png and ferry-decks-20261203.png
Rooms are coloured by their social category, with walls, doors, stairs, ladders and ducts, furniture,
hiding places, exits and the hull outline the scenery draws around them.
"""
import json
import math
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, Rectangle

APP = Path(__file__).resolve().parents[1]
OUT = APP.parent / 'investigation'
layout = json.loads((APP / 'src/data/ferry-layout.json').read_text(encoding='utf8'))
plt.rcParams['font.family'] = ['Yu Gothic', 'Meiryo', 'MS Gothic', 'sans-serif']

L, B, MID = 186, 27, 13.5
COLOURS = {'public': '#cfe3f2', 'purpose': '#d9ecd0', 'regulated': '#f4dcc0', 'private': '#efd0d8', 'work': '#dddddd',
           'personal': '#e9e1f4'}
DECK = {0: 'D0 車両甲板・機関室', 1: 'D1 レストラン・ホール・二等客室', 2: 'D2 祝宴・浴場・一等客室', 3: 'D3 後部デッキ・スイート・操舵室'}


def half_beam(x):
    if x <= 0:
        return MID - .5
    if x < 1.5:
        return MID - .5 + x / 3
    if x <= 150:
        return MID
    t = min(1, (x - 150) / 36)
    return MID * math.sqrt(max(0, 1 - t * t))


def draw(ax, f):
    xs = [i * .5 for i in range(0, L * 2 + 1)]
    hull = [(x, MID - half_beam(x)) for x in xs] + [(x, MID + half_beam(x)) for x in reversed(xs)]
    ax.add_patch(Polygon(hull, closed=True, fc='#f6f6f2', ec='#1e2d47', lw=1.2, zorder=0))
    labelled = set()
    for r in layout['rooms']:
        if r['floor'] != f:
            continue
        c = COLOURS.get(r.get('social'), '#eeeeee')
        ax.add_patch(Rectangle((r['minX'], r['minZ']), r['maxX'] - r['minX'], r['maxZ'] - r['minZ'], fc=c,
                               ec='none', alpha=.55 if not r.get('indoor', True) else 1, zorder=1,
                               hatch='..' if not r.get('indoor', True) else None))
    for r in sorted((r for r in layout['rooms'] if r['floor'] == f),
                    key=lambda r: -(r['maxX'] - r['minX']) * (r['maxZ'] - r['minZ'])):
        if r['id'] in labelled:
            continue
        labelled.add(r['id'])
        ax.text((r['minX'] + r['maxX']) / 2, (r['minZ'] + r['maxZ']) / 2, r['label'], ha='center', va='center',
                fontsize=6.5, zorder=6, color='#222')
    for b in layout['furniture']:
        if b.get('floor', 0) != f:
            continue
        tall = b['h'] >= 1.45
        ax.add_patch(Rectangle((b['x'] - b['w'] / 2, b['z'] - b['d'] / 2), b['w'], b['d'],
                               fc='#8a8f93' if tall else '#b9bdbf', ec='none', zorder=2))
    for w in layout['walls']:
        if w.get('floor', 0) != f:
            continue
        kind = w['id'].split('-')[0]
        ax.add_patch(Rectangle((w['x'] - w['w'] / 2, w['z'] - w['d'] / 2), w['w'], w['d'],
                               fc={'hull': '#1e2d47', 'rail': '#7f97a8'}.get(kind, '#333'), ec='none', zorder=3))
    for d in layout['doors']:
        if d['floor'] != f:
            continue
        col = '#c0392b' if d.get('key') else '#d4762c' if d.get('kind') == 'window' else '#2e86c1'
        ax.add_patch(Rectangle((d['x'] - d['w'] / 2, d['z'] - d['d'] / 2), d['w'], d['d'], fc=col, ec='none', zorder=4))
    for s in layout['stairs']:
        if f not in (s['floor'], s['floor'] + 1):
            continue
        ax.add_patch(Rectangle((s['minX'], s['minZ']), s['maxX'] - s['minX'], s['maxZ'] - s['minZ'], fc='#fff7d6',
                               ec='#9a7d0a', lw=.8, hatch='////', zorder=4))
    for t in layout['traversals']:
        ends = [p for p in (t['start'], t['end']) if round(p['y'] / 3.5) == f]
        for p in ends:
            ax.plot(p['x'], p['z'], marker={'duct': 's', 'ladder': '^', 'drainpipe': '^', 'ledge': 'D',
                                            'window': 'P'}.get(t['kind'], 'o'),
                    ms=5, color='#7d3c98', zorder=7)
        if len(ends) == 2 and t['kind'] == 'duct':
            pts = [t['start'], *t.get('via', []), t['end']]
            ax.plot([p['x'] for p in pts], [p['z'] for p in pts], ls=':', color='#7d3c98', lw=1.2, zorder=7)
    for e in layout['exits']:
        if e['floor'] == f:
            ax.plot(e['x'], e['z'], marker='*', ms=11, color='#27ae60', zorder=8)
            ax.text(e['x'], e['z'] - 1.2 if e['z'] > MID else e['z'] + 1.6, e['id'], ha='center', fontsize=7,
                    color='#1e8449', zorder=8)
    if f == round(layout['spawn']['y'] / 3.5):
        ax.plot(layout['spawn']['x'], layout['spawn']['z'], marker='o', ms=6, mfc='white', mec='#c0392b', zorder=8)
    ax.set_xlim(-4, L + 4)
    ax.set_ylim(B + 3, -3)  # port (z 0) at the top, as seen from above with the bow to the right
    ax.set_aspect('equal')
    ax.set_xticks(range(0, L + 1, 10))
    ax.tick_params(labelsize=6)
    ax.set_title(DECK[f], fontsize=9, loc='left')


def main():
    for f in range(4):
        fig, ax = plt.subplots(figsize=(19, 3.6), dpi=130)
        draw(ax, f)
        fig.tight_layout()
        fig.savefig(OUT / f'ferry-deck-D{f}-20261203.png')
        plt.close(fig)
    fig, axes = plt.subplots(4, 1, figsize=(19, 13.4), dpi=110)
    for f, ax in zip((3, 2, 1, 0), axes):
        draw(ax, f)
    fig.suptitle('フェリー（全長 186 m・幅 27 m） 左が船尾、右が船首。上が左舷。青=扉 赤=鍵 橙=窓 黄=階段 紫=はしご・ダクト 緑★=脱出',
                 fontsize=10)
    fig.tight_layout()
    fig.savefig(OUT / 'ferry-decks-20261203.png')
    plt.close(fig)


if __name__ == '__main__':
    main()
