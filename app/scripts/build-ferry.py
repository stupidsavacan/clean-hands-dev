"""The ferry (Night Crossing), built from a deck plan instead of hand-written coordinates (2026-12-03, Claude).

Run from app/:  python scripts/build-ferry.py
Writes src/data/ferry-layout.json and ferry-schedule.json and ferry-dialogue.json, and moves the position fields of
ferry-mission.json and ferry-detection.json (clothes, acts, devices, blend spots, recorder, items) to the new plan.

The ship follows a real Japanese overnight ferry (about 190-200 m long, 27-28 m wide, a three-deck atrium; e.g. the
LNG ferry Sunflower Kurenai, 199.9 m): x runs from the stern (0) to the bow (186), z from port (0) to starboard (27).
  D0 (y 0)    engine room aft, the vehicle deck forward of it (bow door, side casings with the stair towers)
  D1 (y 3.5)  public deck: restaurant aft with its galley, the indoor promenade, the entrance hall and atrium, the
              second-class cabin block, the game corner, the forward crew stair
  D2 (y 7)    the party lounge and its open terrace aft, the bath, the atrium gallery, the first-class cabins,
              crew quarters forward
  D3 (y 10.5) the open aft deck around the funnel, boat decks on both sides, the atrium top, the suites, officers and
              the bridge with its wings
Walls come from the room plan: every edge between two rooms or between a room and the outside is a wall unless it is
listed as a door or an open boundary. Passengers and crew follow personal schedules made here.
"""
import json, math, random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'src' / 'data'
L, B = 186, 27
Y = {0: 0.0, 1: 3.5, 2: 7.0, 3: 10.5}
CELL = 0.5
CREW = ['deckhand', 'engineer', 'navigator', 'ferry_captain', 'ferry_security', 'ferry_waiter', 'ferry_cook',
        'ferry_cleaner', 'ferry_clerk', 'ferry_medic']

# ---------------------------------------------------------------- rooms
# id: (label, type, social, disguises, indoor, surface)
ZONES = {
    'steering': ('操舵機室', 'staff', 'work', ['engineer'], True, 'service'),
    'engine': ('機関室', 'staff', 'work', ['engineer'], True, 'service'),
    'control': ('機関制御室', 'staff', 'work', ['engineer'], True, 'service'),
    'workshop': ('工作室・倉庫', 'staff', 'work', ['engineer', 'deckhand'], True, 'service'),
    'garage': ('車両甲板', 'staff', 'work', ['deckhand', 'engineer', 'ferry_security', 'driver'], True, 'service'),
    'mooring': ('後部係留甲板', 'staff', 'work', ['deckhand'], False, 'deck'),
    'restaurant': ('レストラン', 'public', 'purpose', [], True, 'carpet'),
    'pantry': ('配膳室', 'staff', 'work', ['ferry_waiter', 'ferry_cook'], True, 'service'),
    'kitchen': ('厨房', 'staff', 'work', ['ferry_cook', 'ferry_waiter'], True, 'service'),
    'crew_change': ('船員通路・更衣室', 'staff', 'work', CREW, True, 'service'),
    'laundry': ('洗濯・リネン室', 'staff', 'work', CREW, True, 'service'),
    'medical': ('医務室', 'staff', 'work', CREW, True, 'service'),
    'info': ('案内所・事務室', 'staff', 'work', CREW, True, 'carpet'),
    'star_walk': ('プロムナード', 'public', 'public', [], True, 'carpet'),
    'atrium': ('エントランスホール', 'public', 'public', [], True, 'carpet'),
    'games': ('売店・ゲームコーナー', 'public', 'public', [], True, 'carpet'),
    'berths': ('二等客室', 'public', 'private', [], True, 'carpet'),
    'crew_hall': ('前部の船員区画', 'staff', 'work', CREW, True, 'service'),
    'terrace': ('ラウンジのテラス', 'staff', 'regulated', ['ferry_waiter', 'invitee', 'bodyguard'], False, 'deck'),
    'banquet': ('祝宴ラウンジ', 'staff', 'regulated', ['ferry_waiter', 'invitee', 'bodyguard'], True, 'carpet'),
    'bath': ('大浴場', 'public', 'purpose', [], True, 'tile'),
    'bath_rest': ('浴場の休憩室', 'public', 'purpose', [], True, 'carpet'),
    'gallery': ('吹き抜けの回廊', 'public', 'public', [], True, 'carpet'),
    'first_class': ('一等客室', 'public', 'private', [], True, 'carpet'),
    'crew_living': ('船員居住区', 'staff', 'work', CREW, True, 'service'),
    'aft': ('後部デッキ・喫煙所', 'public', 'public', [], False, 'deck'),
    'stack': ('煙突ケーシング・機械室', 'staff', 'work', ['engineer'], True, 'service'),
    'port_boats': ('左舷のボート甲板', 'staff', 'work', ['deckhand'], False, 'deck'),
    'star_boats': ('右舷のボート甲板', 'public', 'public', [], False, 'deck'),
    'suite_hall': ('スイートの廊下', 'public', 'private', [], True, 'carpet'),
    'chair_suite': ('特等室（会長）', 'staff', 'personal', ['ferry_waiter', 'bodyguard'], True, 'carpet'),
    'broker_suite': ('特等室（仲介人）', 'staff', 'personal', [], True, 'carpet'),
    'captain_room': ('船長室', 'staff', 'personal', ['ferry_captain'], True, 'carpet'),
    'watch': ('当直控室・無線室', 'staff', 'work', ['navigator', 'ferry_captain'], True, 'service'),
    'bridge': ('操舵室', 'staff', 'work', ['navigator', 'ferry_captain'], True, 'service'),
}
# (zone, floor, minX, maxX, minZ, maxZ); later rects win where they overlap.
RECTS = [
    # D0
    ('engine', 0, 12, 47, 1, 26), ('steering', 0, 3, 12, 6, 21),
    ('control', 0, 40, 47, 4, 11.5), ('workshop', 0, 40, 47, 15.5, 26),
    ('garage', 0, 47, 158, 1, 26), ('garage', 0, 158, 168, 3, 24), ('garage', 0, 168, 174, 7, 20),
    # D1
    ('mooring', 1, 2, 16, 2, 25), ('restaurant', 1, 16, 36, 1, 26),
    ('pantry', 1, 36, 42, 8, 19), ('kitchen', 1, 42, 60, 8, 19),
    ('crew_change', 1, 36, 52, 1, 8), ('laundry', 1, 52, 60, 1, 8), ('medical', 1, 60, 66, 1, 8),
    ('info', 1, 66, 76, 1, 8), ('star_walk', 1, 36, 76, 19, 26),
    ('atrium', 1, 60, 100, 8, 19), ('atrium', 1, 76, 100, 1, 8), ('games', 1, 76, 100, 19, 26),
    ('berths', 1, 100, 150, 1, 26), ('games', 1, 150, 160, 3, 24), ('crew_hall', 1, 160, 168, 5, 22),
    # D2
    ('terrace', 2, 16, 36, 2, 25), ('banquet', 2, 36, 54, 1, 26),
    ('bath', 2, 54, 72, 1, 11), ('gallery', 2, 54, 72, 11, 16), ('bath_rest', 2, 54, 72, 16, 26),
    ('gallery', 2, 72, 100, 1, 26), ('first_class', 2, 100, 156, 1, 26), ('crew_living', 2, 148, 166, 3, 15.5),
    ('crew_living', 2, 156, 166, 15.5, 24),
    # D3
    ('aft', 3, 36, 60, 0, 27), ('stack', 3, 46, 58, 8, 19),
    ('port_boats', 3, 60, 150, 0, 4), ('star_boats', 3, 60, 150, 23, 27),
    ('gallery', 3, 60, 100, 4, 23), ('suite_hall', 3, 100, 132, 4, 23),
    ('broker_suite', 3, 116, 132, 4, 12), ('chair_suite', 3, 116, 132, 15, 23),
    ('captain_room', 3, 132, 142, 4, 12), ('watch', 3, 132, 150, 12, 23), ('watch', 3, 142, 150, 4, 12),
    ('bridge', 3, 150, 162, 0, 27),
]
# Cabins: small rooms of a zone, walls between them, a door to the corridor each.
CABIN_ROWS = []  # (zone, floor, x0, x1, z0, z1, width, door_side)  door_side: '+z' or '-z'
CABIN_ROWS += [('berths', 1, 102, 148, 1, 7.5, 5.75, '+z'), ('berths', 1, 102, 148, 19.5, 26, 5.75, '-z'),
               ('berths', 1, 104, 146, 9.5, 13.5, 7, '-z'), ('berths', 1, 104, 146, 13.5, 17.5, 7, '+z')]
CABIN_ROWS += [('first_class', 2, 102, 148, 1, 6.5, 4.6, '+z'), ('first_class', 2, 102, 148, 20.5, 26, 4.6, '-z'),
               ('first_class', 2, 104, 146, 8.5, 13.5, 6, '-z'), ('first_class', 2, 104, 146, 13.5, 18.5, 6, '+z')]
CABIN_ROWS += [('crew_living', 2, 157, 165, 3, 8, 4, '+z'), ('crew_living', 2, 157, 165, 19, 24, 4, '-z')]
CABIN_ROWS += [('suite_hall', 3, 102, 116, 4, 12, 7, '+z'), ('suite_hall', 3, 102, 116, 15, 23, 7, '-z')]


def owner_grid():
    nx, nz = int(L / CELL), int(B / CELL)
    grid = {f: [[None] * nz for _ in range(nx)] for f in Y}
    for zone, f, x0, x1, z0, z1 in RECTS:
        for i in range(int(x0 / CELL), int(x1 / CELL)):
            for j in range(int(z0 / CELL), int(z1 / CELL)):
                grid[f][i][j] = zone
    return grid, nx, nz


def merged_rooms(grid, nx, nz):
    """Rectangles per zone and floor from the grid (greedy, rows first) - the zones the engine reads."""
    out = []
    for f in Y:
        seen = [[False] * nz for _ in range(nx)]
        g = grid[f]
        for i in range(nx):
            for j in range(nz):
                if seen[i][j] or g[i][j] is None:
                    continue
                z = g[i][j]
                j1 = j
                while j1 < nz and g[i][j1] == z and not seen[i][j1]:
                    j1 += 1
                i1 = i
                while i1 < nx and all(g[i1][k] == z and not seen[i1][k] for k in range(j, j1)):
                    i1 += 1
                for a in range(i, i1):
                    for k in range(j, j1):
                        seen[a][k] = True
                label, typ, social, dis, indoor, surface = ZONES[z]
                out.append({'id': z, 'label': label, 'floor': f, 'type': typ, 'social': social,
                            'minX': i * CELL, 'maxX': i1 * CELL, 'minZ': j * CELL, 'maxZ': j1 * CELL,
                            'indoor': indoor, 'surface': surface, 'allowedDisguises': dis})
    return out


# ---------------------------------------------------------------- doors and open boundaries
# (a, b, floor, x, z, width, opts)  - the boundary between a and b at (x, z); a wall gap, a door unless opts['open'].
DOORS = []
CABIN_DOOR = {}  # (zone, cabin index) -> index in DOORS
CABIN_USERS = {}  # cabin seat place -> the people who sleep there


def door(a, b, f, x, z, w=1.6, **o):
    DOORS.append({'a': a, 'b': b, 'f': f, 'x': x, 'z': z, 'w': w, **o})


# D0
door('steering', 'engine', 0, 12, 13.5, kind='staff', label='操舵機室の扉')
door('engine', 'control', 0, 40, 8, kind='staff', label='機関制御室の扉')
door('engine', 'workshop', 0, 43.5, 15.5, kind='staff', label='工作室の扉')
door('engine', 'garage', 0, 47, 13.5, w=1.8, kind='staff', label='機関室の水密扉', startsClosed=True)
door('control', 'garage', 0, 47, 8, kind='staff', label='制御室の扉')
door('workshop', 'garage', 0, 47, 20, w=2.4, kind='staff', label='倉庫の扉')
# D1
door('mooring', 'restaurant', 1, 16, 6, kind='staff', label='係留甲板の扉', startsClosed=True)
door('restaurant', 'pantry', 1, 36, 17, w=2.4, kind='staff', label='配膳口')
door('restaurant', 'crew_change', 1, 36, 6, kind='staff', label='船員通路の扉')
door('restaurant', 'star_walk', 1, 36, 22.5, w=4, open=True)
door('pantry', 'kitchen', 1, 42, 13.5, w=2, kind='staff', open=True)
door('pantry', 'crew_change', 1, 40.5, 8, kind='staff', label='配膳室の扉')
door('kitchen', 'crew_change', 1, 48, 8, kind='staff', label='厨房の扉')
door('crew_change', 'laundry', 1, 52, 4.5, kind='staff', label='リネン室の扉')
door('laundry', 'medical', 1, 60, 4.5, kind='staff', label='医務室の奥の扉')
door('medical', 'atrium', 1, 63, 8, kind='staff', label='医務室の扉')
door('info', 'atrium', 1, 71, 8, kind='staff', label='案内所の扉')
door('info', 'medical', 1, 66, 5, kind='staff', label='事務室の扉')
door('kitchen', 'atrium', 1, 60, 10, kind='staff', label='厨房の通用口', startsClosed=True)
door('star_walk', 'atrium', 1, 69, 19, w=6, open=True)
door('games', 'atrium', 1, 88, 19, w=8, open=True)
door('games', 'star_walk', 1, 76, 22.5, w=4, open=True)
door('atrium', 'berths', 1, 100, 13.5, w=3, open=True)
door('atrium', 'berths', 1, 100, 4.5, w=1.6, label='二等客室の扉')
door('games', 'berths', 1, 100, 22.5, w=1.6, label='二等客室の扉')
door('berths', 'games', 1, 150, 13.5, w=3, open=True)
door('berths', 'games', 1, 150, 8.5, w=1.6, label='ゲームコーナーの扉')
door('berths', 'games', 1, 150, 18.5, w=1.6, label='ゲームコーナーの扉')
door('games', 'crew_hall', 1, 160, 13.5, kind='staff', label='関係者以外立入禁止')
# D2
door('terrace', 'banquet', 2, 36, 8, w=2, label='ラウンジのテラス扉')
door('terrace', 'banquet', 2, 36, 19, w=2, label='ラウンジのテラス扉')
door('banquet', 'gallery', 2, 54, 13.5, w=2.4, label='祝宴ラウンジの入口', checkpoint=True)
door('bath', 'gallery', 2, 63, 11, w=2, open=True)
door('bath_rest', 'gallery', 2, 63, 16, w=3, open=True)
door('bath', 'bath_rest', 2, 70, 11, w=1, kind='staff', label='浴場の裏口')
door('gallery', 'first_class', 2, 100, 13.5, w=3, open=True)
door('first_class', 'crew_living', 2, 152, 15.5, kind='staff', label='関係者以外立入禁止')
# D3
door('aft', 'gallery', 3, 60, 13.5, w=2.4, label='回廊の扉')
door('aft', 'stack', 3, 46, 11, kind='staff', label='機械室の扉')
door('stack', 'port_boats', 3, 56, 8, kind='staff', label='機械室の扉')
door('gallery', 'star_boats', 3, 80, 23, w=2, label='ボート甲板への扉')
door('gallery', 'port_boats', 3, 80, 4, kind='staff', label='ボート甲板への扉（乗組員）')
door('gallery', 'suite_hall', 3, 100, 13.5, w=2, open=True)
door('suite_hall', 'chair_suite', 3, 124, 15, label='特等室の扉', key='keycard', startsClosed=True, guardAccess=True,
     users=['chair', 'broker', 'secretary'])
door('suite_hall', 'broker_suite', 3, 124, 12, label='特等室の扉', key='keycard', startsClosed=True, guardAccess=True,
     users=['chair', 'broker', 'secretary'])
door('suite_hall', 'watch', 3, 132, 13.5, kind='staff', label='乗組員区画の扉')
door('watch', 'captain_room', 3, 137, 12, kind='staff', label='船長室の扉')
door('captain_room', 'watch', 3, 142, 8, kind='staff', label='船長室の奥の扉')
door('watch', 'bridge', 3, 150, 17, w=2, kind='staff', label='操舵室の扉')
door('watch', 'port_boats', 3, 144, 4, kind='staff', label='乗組員区画の外扉')
door('aft', 'port_boats', 3, 60, 2, w=4, open=True, kind='staff')
door('aft', 'star_boats', 3, 60, 25, w=4, open=True, kind='outdoor')
door('broker_suite', 'port_boats', 3, 124, 4, w=1.6, label='特等室の窓', window=True)

# ---------------------------------------------------------------- stairs and shortcuts
STAIRS = [
    # id, a, b, style, minX, maxX, minZ, maxZ, low, high, rise, floor
    ('front_guest', 'garage', 'atrium', 'restricted', 90, 98, 3.5, 6, 0, 3.5, '+x', 0),
    ('fore_guest_lower', 'garage', 'games', 'public', 152, 158, 4, 6.5, 0, 3.5, '+x', 0),
    ('rear_engine_lower', 'engine', 'crew_change', 'staff', 41, 47, 1.5, 3.5, 0, 3.5, '+x', 0),
    ('rear_garage', 'garage', 'laundry', 'staff', 52, 58, 2.5, 4.5, 0, 3.5, '+x', 0),
    ('front_crew_lower', 'garage', 'crew_hall', 'staff', 160, 166, 6, 8, 0, 3.5, '+x', 0),
    ('grand', 'atrium', 'gallery', 'public', 90, 98, 12, 15, 3.5, 7, '+x', 1),
    ('aft_guest', 'star_walk', 'bath_rest', 'public', 56, 64, 22.5, 25, 3.5, 7, '+x', 1),
    ('service_stair', 'pantry', 'banquet', 'staff', 36.3, 38.8, 9, 15, 3.5, 7, '+z', 1),
    ('fore_guest_upper', 'games', 'first_class', 'public', 150.5, 156.5, 20.5, 23, 3.5, 7, '-x', 1),
    ('front_crew_upper', 'crew_hall', 'crew_living', 'staff', 160, 166, 12.5, 14.5, 3.5, 7, '-x', 1),
    ('grand_upper', 'gallery', 'gallery', 'public', 82, 90, 20, 23, 7, 10.5, '-x', 2),
    ('aft_upper', 'bath_rest', 'aft', 'public', 50, 58, 19.5, 22, 7, 10.5, '-x', 2),
    ('terrace_port', 'terrace', 'aft', 'outdoor', 30, 36, 3, 5, 7, 10.5, '+x', 2),
    ('terrace_star', 'terrace', 'aft', 'outdoor', 30, 36, 22, 24, 7, 10.5, '+x', 2),
    ('watch_stair', 'crew_living', 'watch', 'staff', 149.8, 155.8, 10, 12, 7, 10.5, '-x', 2),
]
LADDERS = [
    # id, kind, a, b, x, z, yLow, yHigh, step direction (dx, dz) to the landing on top, users
    ('emergency', 'ladder', 'garage', 'star_walk', 70, 24.6, 0, 3.5, (0, -1.4), ['deckhand1', 'deckhand2']),
    ('steering_ladder', 'ladder', 'steering', 'mooring', 6, 7.2, 0, 3.5, (0, 1.4), ['engineer1']),
    ('stack_ladder', 'ladder', 'engine', 'stack', 46.8, 13.5, 0, 10.5, (1.4, 0), ['engineer1', 'engineer2']),
    ('mooring_pipe', 'drainpipe', 'mooring', 'terrace', 15.4, 23.6, 3.5, 7, (0, 0), None),
]


# ---------------------------------------------------------------- build
def build():
    grid, nx, nz = owner_grid()
    rooms = merged_rooms(grid, nx, nz)
    walls, doors, openings, shafts = [], [], [], []
    rnd = random.Random(7)

    # cabins: extra partitions inside a zone, each with a door on its corridor side
    partitions = []  # (floor, x0, z0, x1, z1)  axis-aligned segments
    cabin_spots = {}  # zone -> list of (floor, cx, cz, door_side, x0, x1, z0, z1)
    for zone, f, x0, x1, z0, z1, w, side in CABIN_ROWS:
        n = int(round((x1 - x0) / w))
        w = (x1 - x0) / n
        corridor_z = z1 if side == '+z' else z0
        back_z = z0 if side == '+z' else z1
        partitions.append((f, x0, corridor_z, x1, corridor_z, zone))
        for k in range(n + 1):
            x = x0 + k * w
            partitions.append((f, x, z0, x, z1, zone))
        for k in range(n):
            cx = x0 + (k + .5) * w
            cabin_spots.setdefault(zone, []).append((f, cx, (z0 + z1) / 2, side, x0 + k * w, x0 + (k + 1) * w, z0, z1))
            CABIN_DOOR[(zone, len(cabin_spots[zone]) - 1)] = len(DOORS)
            # 1 m doors centred on a 0.5 m nav cell, so two cells always pass with a person's clearance
            DOORS.append({'a': zone, 'b': zone, 'f': f, 'x': math.floor((cx + w * .25) * 2) / 2 + .25, 'z': corridor_z,
                          'w': 1.0,
                          'label': {'berths': '二等客室の扉', 'first_class': '一等客室の扉', 'crew_living': '船員室の扉',
                                    'suite_hall': 'スイートの扉'}[zone], 'cabin': True,
                          'kind': 'staff' if zone == 'crew_living' else None, 'startsClosed': True})

    # wall segments from the grid: boundaries between different owners, as unit segments on cell edges
    def wall_kind(f, a, b):
        if a is None and b is None:
            return None
        if a == b:
            return None
        if a is None or b is None:
            z = a or b
            return 'rail' if not ZONES[z][4] else 'hull'
        ia, ib = ZONES[a][4], ZONES[b][4]
        if not ia and not ib:
            return 'rail'
        return 'wall'

    segs = {}  # (f, kind, axis, line) -> list of (start, end)
    for f in Y:
        g = grid[f]
        for i in range(nx + 1):  # lines x = i*CELL, segments along z
            for j in range(nz):
                a = g[i - 1][j] if i > 0 else None
                b = g[i][j] if i < nx else None
                if f == 0 and (a is None or b is None) and (a or b):
                    k = 'hull'
                else:
                    k = wall_kind(f, a, b)
                if k:
                    segs.setdefault((f, k, 'z', i * CELL), []).append((j * CELL, (j + 1) * CELL, a, b))
        for j in range(nz + 1):
            for i in range(nx):
                a = g[i][j - 1] if j > 0 else None
                b = g[i][j] if j < nz else None
                if f == 0 and (a is None or b is None) and (a or b):
                    k = 'hull'
                else:
                    k = wall_kind(f, a, b)
                if k:
                    segs.setdefault((f, k, 'x', j * CELL), []).append((i * CELL, (i + 1) * CELL, a, b))
    for f, x0, z0, x1, z1, zone in partitions:
        if x0 == x1:
            for j in range(int(z0 / CELL), int(z1 / CELL)):
                segs.setdefault((f, 'wall', 'z', x0), []).append((j * CELL, (j + 1) * CELL, zone, zone))
        else:
            for i in range(int(x0 / CELL), int(x1 / CELL)):
                segs.setdefault((f, 'wall', 'x', z0), []).append((i * CELL, (i + 1) * CELL, zone, zone))

    # gaps from doors
    gaps = {}  # (f, axis, line) -> list of (start, end)
    for d in DOORS:
        f, x, z, w = d['f'], d['x'], d['z'], d['w']
        # which line: a door sits on a vertical line (x const) if x is on a boundary between its rooms
        on_x = abs(x / CELL - round(x / CELL)) < 1e-6 and any(
            key[0] == f and key[2] == 'z' and abs(key[3] - x) < 1e-6 and any(s <= z <= e for s, e, *_ in v)
            for key, v in segs.items())
        on_z = abs(z / CELL - round(z / CELL)) < 1e-6 and any(
            key[0] == f and key[2] == 'x' and abs(key[3] - z) < 1e-6 and any(s <= x <= e for s, e, *_ in v)
            for key, v in segs.items())
        if d.get('cabin'):
            on_x, on_z = False, True
        if on_x and on_z:  # prefer the boundary between the named rooms
            ga = grid[f][min(int(x / CELL), nx - 1) - 1][int(z / CELL)] if x > 0 else None
            on_z = not ({ga} & {d['a'], d['b']})
        axis = 'z' if on_x and not on_z else 'x'
        line = x if axis == 'z' else z
        at = z if axis == 'z' else x
        d['axis'] = axis
        gaps.setdefault((f, axis, line), []).append((at - w / 2, at + w / 2))
    for s in STAIRS:
        pass  # compileMapGeometry cuts walls over stairs

    def merge(items):
        items = sorted(items)
        out = []
        for s, e in items:
            if out and abs(out[-1][1] - s) < 1e-6:
                out[-1][1] = e
            else:
                out.append([s, e])
        return out

    H = {'wall': 3.3, 'hull': 3.4, 'rail': 1.1}
    T = {'wall': .14, 'hull': .22, 'rail': .08}
    n = 0
    for (f, kind, axis, line), parts in segs.items():
        runs = merge([(s, e) for s, e, *_ in parts])
        cut = gaps.get((f, axis, line), [])
        for s, e in runs:
            pieces = [[s, e]]
            for gs, ge in cut:
                nxt = []
                for ps, pe in pieces:
                    if ge <= ps or gs >= pe:
                        nxt.append([ps, pe])
                        continue
                    if gs > ps:
                        nxt.append([ps, gs])
                    if ge < pe:
                        nxt.append([ge, pe])
                pieces = nxt
            for ps, pe in pieces:
                if pe - ps < .05:
                    continue
                n += 1
                c = (ps + pe) / 2
                if axis == 'z':
                    x, z, w, d_ = line, c, T[kind], pe - ps
                else:
                    x, z, w, d_ = c, line, pe - ps, T[kind]
                walls.append({'id': f'{kind}-{f}-{n}', 'x': round(x, 3), 'z': round(z, 3), 'w': round(w, 3),
                              'd': round(d_, 3), 'h': H[kind], 'y': Y[f], 'floor': f})

    # door objects and declared openings
    for k, d in enumerate(DOORS):
        f = d['f']
        at = {'x': d['x'], 'y': Y[f], 'z': d['z']}
        if d.get('open'):
            openings.append({'a': d['a'], 'b': d['b'], 'axis': d['axis'], 'at': at, 'kind': d.get('kind') or 'arch'})
            continue
        did = f"door-{d['a']}-{d['b']}-{k}"
        o = {'id': did, 'label': d.get('label', '扉'), 'x': d['x'], 'y': Y[f], 'z': d['z'],
             'w': .16 if d['axis'] == 'z' else d['w'], 'd': d['w'] if d['axis'] == 'z' else .16, 'h': 2.2,
             'floor': f, 'startsClosed': bool(d.get('startsClosed'))}
        if d.get('window'):
            o.update({'kind': 'window', 'h': 1.3, 'y': Y[f] + .9, 'interactionY': Y[f], 'startsClosed': True})
        for key in ('key', 'guardAccess', 'users'):
            if d.get(key):
                o[key] = d[key]
        if d.get('key'):
            o['pryable'] = False
        doors.append(o)
        d['id'] = did
        if not d.get('cabin'):
            openings.append({'a': d['a'], 'b': d['b'], 'axis': d['axis'], 'at': at,
                             'kind': 'key' if d.get('key') else 'checkpoint' if d.get('checkpoint') else
                             'window' if d.get('window') else d.get('kind') or 'door'})

    stairs = [{'id': i, 'a': a, 'b': b, 'style': st, 'minX': x0, 'maxX': x1, 'minZ': z0, 'maxZ': z1, 'low': lo,
               'high': hi, 'rise': r, 'floor': f} for i, a, b, st, x0, x1, z0, z1, lo, hi, r, f in STAIRS]

    traversals = []
    for tid, kind, a, b, x, z, y0, y1, (dx, dz), users in LADDERS:
        if kind == 'drainpipe':
            t = {'id': tid, 'kind': kind, 'a': a, 'b': b, 'start': {'x': x, 'y': y0, 'z': z - .9},
                 'via': [{'x': x, 'y': y0, 'z': z}, {'x': x, 'y': y1, 'z': z}], 'end': {'x': x + 1.2, 'y': y1, 'z': z},
                 'facing': 0}
        else:
            t = {'id': tid, 'kind': kind, 'a': a, 'b': b, 'start': {'x': x - dx * .5 if dx else x, 'y': y0,
                                                                     'z': z - dz * .5 if dz else z},
                 'via': [{'x': x, 'y': y0, 'z': z}, {'x': x, 'y': y1, 'z': z}],
                 'end': {'x': x + dx, 'y': y1, 'z': z + dz}, 'facing': math.atan2(-dx, -dz) if (dx or dz) else 0}
            if kind == 'ladder' and tid == 'stack_ladder':
                t['start'] = {'x': x - .9, 'y': y0, 'z': z}
        if users:
            t['users'] = users
        traversals.append(t)
        for f in Y:
            if y0 < Y[f] <= y1:
                shafts.append({'minX': x - .65, 'maxX': x + .65, 'minZ': z - .65, 'maxZ': z + .65, 'floor': f})
    traversals += [
        {'id': 'galley_duct', 'kind': 'duct', 'a': 'kitchen', 'b': 'banquet', 'seconds': 5,
         'start': {'x': 43.4, 'y': 3.5, 'z': 14.6}, 'via': [{'x': 43.4, 'y': 4.6, 'z': 17.2}, {'x': 43.4, 'y': 7.6, 'z': 17.2},
                                                       {'x': 41.2, 'y': 7.6, 'z': 17.2}],
         'end': {'x': 41.2, 'y': 7, 'z': 18.6}},
        {'id': 'suite_duct', 'kind': 'duct', 'a': 'watch', 'b': 'chair_suite', 'seconds': 5,
         'start': {'x': 134.5, 'y': 10.5, 'z': 21.2}, 'via': [{'x': 133.6, 'y': 12.6, 'z': 21.2},
                                                             {'x': 130.4, 'y': 12.6, 'z': 21.2}],
         'end': {'x': 129.4, 'y': 10.5, 'z': 21.2}},
        {'id': 'bridge_wing', 'kind': 'ledge', 'a': 'star_boats', 'b': 'bridge', 'seconds': 2,
         'start': {'x': 148.6, 'y': 10.5, 'z': 25.2}, 'via': [{'x': 149.5, 'y': 11.4, 'z': 25.2}],
         'end': {'x': 151.4, 'y': 10.5, 'z': 24.4}},
        {'id': 'suite_window', 'kind': 'window', 'a': 'port_boats', 'b': 'broker_suite', 'seconds': 1.8,
         'door': next(d['id'] for d in DOORS if d.get('window')),
         'start': {'x': 124, 'y': 10.5, 'z': 2.5}, 'via': [{'x': 124, 'y': 11.45, 'z': 3.8}, {'x': 124, 'y': 11.45, 'z': 4.2}],
         'end': {'x': 124, 'y': 10.5, 'z': 5.5}},
    ]
    shafts.append({'minX': 42.7, 'maxX': 44.1, 'minZ': 16.5, 'maxZ': 17.9, 'floor': 2})
    shafts += [{'minX': 78, 'maxX': 90, 'minZ': 10, 'maxZ': 17, 'floor': f} for f in (2, 3)]
    return rooms, walls, doors, openings, stairs, traversals, shafts, cabin_spots, grid


# ---------------------------------------------------------------- furniture, places and people
def furnish(cabin_spots):
    F = []
    P = {}

    keep_out = []
    for _i, _a, _b, _st, x0, x1, z0, z1, lo, hi, r, f0 in STAIRS:
        ax = r.endswith('x')
        for ff in (f0, f0 + 1):
            keep_out.append((ff, x0 - (1.5 if ax else .2), x1 + (1.5 if ax else .2),
                             z0 - (.2 if ax else 1.5), z1 + (.2 if ax else 1.5)))
    for _i, _k, _a, _b, x, z, y0, y1, (dx, dz), _u in LADDERS:
        for ff in Y:
            if y0 <= Y[ff] <= y1:
                keep_out.append((ff, x - 1 - abs(dx), x + 1 + abs(dx), z - 1 - abs(dz), z + 1 + abs(dz)))
    for ff, x, z in ((1, 43.4, 14.6), (2, 41.2, 18.6), (2, 43.4, 17.2), (3, 134.5, 21.2), (3, 129.4, 21.2),
                     (3, 148.6, 25.2), (3, 151.4, 24.4), (3, 124, 2.5), (3, 124, 5.5)):
        keep_out.append((ff, x - .9, x + .9, z - .9, z + .9))
    skipped = []

    def add(id_, x, z, f, w, d, h, y=None, **o):
        if not id_.startswith(('rail-', 'casing-')) and any(
                ff == f and x + w / 2 > a and x - w / 2 < b and z + d / 2 > c and z - d / 2 < e
                for ff, a, b, c, e in keep_out):
            skipped.append(id_)
            return False
        F.append({'id': id_, 'x': round(x, 2), 'y': Y[f] if y is None else y, 'z': round(z, 2), 'floor': f,
                  'w': w, 'd': d, 'h': h, **o})

    def place(id_, x, z, f, label, heading=0.0, outdoor=False, seat=None):
        if seat:
            # A seat's place is where the sitter stands before sitting back: 0.35 m in front of the seat's edge
            # (as in the club). The sit-down then moves them `back` 0.54 m into it.
            b = next(b for b in reversed(F) if b['id'] == seat)
            fx, fz = math.sin(heading), math.cos(heading)
            reach = (b['d'] if abs(fz) >= abs(fx) else b['w']) / 2 + .35
            x, z = b['x'] + fx * reach, b['z'] + fz * reach
        p = {'x': round(x, 2), 'y': Y[f], 'z': round(z, 2), 'label': label, 'outdoor': outdoor,
             'heading': round(heading, 4)}
        if seat:
            p['seat'] = {'furniture': seat, 'height': .45, 'back': .54}
        P[id_] = p

    def sofa(id_, x, z, f, heading, label, w=.9, d=.8):
        if add(id_, x, z, f, w, d, .9) is False:
            return None
        place(id_ + '_seat', x, z, f, label, heading, seat=id_)
        return id_ + '_seat'

    # D0: vehicles in lanes, the engines, the steering gear
    lanes = [4.1, 7.9, 11.7, 15.3, 19.1, 22.9]  # 3.8 m lanes leave a lashing gap to walk between
    k = 0
    for li, lz in enumerate(lanes):
        x = 52.0
        while x < 152:
            truck = (li in (1, 2, 3, 4)) and x < 120
            length = 12 if truck else 4.6
            if 88 < x < 100 and li == 0:
                x += 13
                continue
            add(('truck-' if truck else 'car-') + str(k), x + length / 2, lz, 0, length, 2.5 if truck else 1.9,
                3.1 if truck else 1.55)
            k += 1
            x += length + (1.6 if truck else 1.2)
    for z in (7.5, 19.5):
        add(f'machine-main-engine-{z}', 26, z, 0, 14, 4.2, 2.9)
        add(f'machine-gen-{z}', 37, z, 0, 4, 2.2, 1.8)
    add('machine-steering-gear', 6, 15, 0, 3.2, 3.2, 1.6)
    add('desk-engine-console', 43.5, 9, 0, 4.5, .9, 1.1)
    add('rack-workshop-1', 41, 21, 0, .7, 5, 2)
    add('rack-workshop-2', 46.2, 23.5, 0, .7, 4, 2)
    add('counter-workbench', 43.5, 18, 0, 3, .9, .95)
    # D1 restaurant: tables with chairs, partitions
    seats = []
    t = 0
    # Two-person tables, 4.5 m apart: the chairs stand back far enough that a guest has room to step in between
    # chair and table before sitting (the 0.5 m walking grid needs a 0.5 m clear band there), with an aisle behind.
    for x in (19.5, 23.5, 27.5, 31.5):
        for z in (3.5, 8.0, 12.5, 17.0, 21.5):
            add(f'table-rest-{t}', x, z, 1, 1.4, .6, .75)
            for side, dz in (('n', -1.6), ('s', 1.6)):
                sid = f'sofa-rest-{t}{side}'
                seats.append(sofa(sid, x, z + dz, 1, 0 if dz < 0 else math.pi, 'レストランの席', w=1.2, d=.5))
            t += 1
    for x, z in ((21.5, 10.25), (29.5, 19.25)):
        add(f'planter-rest-{z}', x, z, 1, .8, 1.6, 1.5)
    add('counter-buffet', 34, 13.5, 1, 1.2, 8, 1.05)
    add('counter-pantry', 38.5, 18, 1, 4, .7, 1.05)
    for i, x in enumerate((44, 49, 54)):
        add(f'stove-galley-{i}', x, 11, 1, 3.4, 1, 1)
        add(f'counter-galley-{i}', x, 16, 1, 3.4, 1, 1)
    add('shelf-galley', 58.6, 13.5, 1, .7, 6, 2)
    add('shelf-medical', 63, 1.6, 1, 3, .5, 1.9)
    add('bed-medical', 62, 6.4, 1, 1, 2, .6)
    add('counter-info', 71, 9, 1, 7, .8, 1.05)
    add('desk-info-office', 70, 3.5, 1, 3, 1, .76)
    add('shelf-info', 74.6, 4.5, 1, .6, 4, 1.9)
    add('rack-laundry', 56, 6.8, 1, 5, .7, 1.7)
    add('machine-laundry', 58.8, 6.6, 1, 1.4, 1.6, 1.2)
    for i, x in enumerate(range(38, 50, 3)):
        add(f'shelf-locker-{i}', x + .7, 7.4, 1, 2, .5, 1.9)
    # promenade: sofas facing the windows, pillars
    prom = []
    for i, x in enumerate(range(39, 74, 4)):
        if 55 <= x <= 64:
            continue
        prom.append(sofa(f'sofa-prom-{i}', x, 24.2, 1, 0, 'プロムナードのソファ', w=2, d=.8))
    for x in (46, 58, 70):
        add(f'tower-prom-{x}', x, 20.2, 1, .6, .6, 3.2)
    # atrium: pillars around the void, the info counter, the shop
    for x, z in ((78, 9.4), (98, 9.4), (78, 17.6), (98, 17.6)):
        add(f'tower-atrium-{x}-{z}', x, z, 1, .8, .8, 3.3)
    for x in (80, 86, 92, 96):
        add(f'shelf-shop-{x}', x, 23.5, 1, 3, .7, 1.6)
    add('counter-shop', 84, 20.4, 1, 3.6, .7, 1.05)
    atrium_sofas = [sofa(f'sofa-atrium-{i}', x, z, 1, h, 'ホールのソファ', w=2, d=.8)
                    for i, (x, z, h) in enumerate(((83, 11, 0), (70, 11, 0), (83, 16, math.pi), (70, 16, math.pi)))]
    # game corner fore
    games = []
    for i, z in enumerate((9.5, 11.5, 13.5)):
        add(f'machine-game-{i}', 150.9, z, 1, .9, 1.1, 1.75)
        place(f'game_{i}', 151.8, z, 1, 'ゲーム機', math.pi / 2)
        games.append(f'game_{i}')
    for i, z in enumerate((17, 20)):
        add(f'machine-vending-{i}', 159.2, z, 1, .9, 1.4, 1.85)
    kids = sofa('sofa-games-0', 153, 15.5, 1, math.pi / 2, 'ゲームコーナーの長椅子', w=.8, d=2.4)
    # cabins: bunks (second class), beds (first), crew bunks, suite furniture
    bunks = {}
    for zone, spots in cabin_spots.items():
        for i, (f, cx, cz, side, x0, x1, z0, z1) in enumerate(spots):
            far = z0 + .55 if side == '+z' else z1 - .55
            near_door = z1 - .4 if side == '+z' else z0 + .4
            if zone in ('berths', 'crew_living'):
                add(f'bed-{zone}-{i}a', x0 + .55, (z0 + z1) / 2 - (.3 if side == '+z' else -.3), f, .9,
                    (z1 - z0) - 1.4, 1.6)
                if x1 - x0 > 5:
                    add(f'bed-{zone}-{i}b', x1 - .55, (z0 + z1) / 2 - (.3 if side == '+z' else -.3), f, .9,
                        (z1 - z0) - 1.4, 1.6)
                sid = f'sofa-{zone}-{i}'
                add(sid, cx, far + (.35 if side == '+z' else -.35), f, 1.2, .5, .9)
                place(sid + '_seat', cx, far + (.35 if side == '+z' else -.35), f, '客室の腰掛け',
                      0 if side == '+z' else math.pi, seat=sid)
                bunks.setdefault(zone, []).append(sid + '_seat')
            elif zone == 'first_class':
                add(f'bed-{zone}-{i}', cx - .6, (z0 + z1) / 2, f, 1.4, 2, .55)
                add(f'shelf-{zone}-{i}', x1 - .35, (z0 + z1) / 2, f, .5, 1.2, 1.8)
                sid = f'sofa-{zone}-{i}'
                add(sid, cx + .7, far + (.4 if side == '+z' else -.4), f, .7, .7, .9)
                place(sid + '_seat', cx + .7, far + (.4 if side == '+z' else -.4), f, '客室の椅子',
                      0 if side == '+z' else math.pi, seat=sid)
                bunks.setdefault(zone, []).append(sid + '_seat')
            else:  # suites
                add(f'bed-{zone}-{i}', cx, (z0 + z1) / 2, f, 2, 2.1, .6)
                add(f'shelf-{zone}-{i}', x1 - .35, far, f, .5, 1.4, 1.8)
    # bath: partitions, the tubs (low), lockers
    add('shelf-bath-lockers', 55.2, 6, 2, .6, 8, 1.9)
    add('backdrop-bath-screen', 59, 6, 2, .15, 7, 2.2)
    add('tank-bath-tub', 66, 4.5, 2, 9, 5, .6)
    add('counter-bath-wash', 70.8, 6, 2, .7, 7, .9)
    rest = [sofa(f'sofa-rest2-{i}', x, 24.2, 2, 0, '休憩室のソファ', w=2, d=.8) for i, x in enumerate((67.5, 70.6))]
    rest += [sofa(f'sofa-rest3-{i}', x, 16.6, 2, 0, '休憩室のソファ', w=2, d=.8) for i, x in enumerate((66, 70))]
    add('backdrop-rest-screen', 63, 19.9, 2, .15, 3.4, 1.6)
    add('backdrop-rest-screen-2', 68.5, 21.4, 2, 3, .15, 1.6)
    # banquet: tables, screens, bar, stage
    for i, (x, z) in enumerate(((40, 7), (46, 7), (39.6, 22.4), (46, 20), (47, 9.6))):
        add(f'table-banquet-{i}', x, z, 2, 1.2, 1.2, 1.05)
    add('counter-banquet-bar', 52.8, 5, 2, .8, 6, 1.1)
    add('backdrop-banquet-screen-1', 43, 11, 2, 4, .15, 1.8)
    add('backdrop-banquet-screen-2', 43, 16, 2, 4, .15, 1.8)
    add('stage-banquet', 52.6, 13.5, 2, 2.2, 4, .35)
    add('counter-banquet-pantry', 39.2, 2.2, 2, 2, .7, 1)
    for x, z in ((26, 6), (26, 21), (32, 13.5)):
        add(f'planter-terrace-{x}-{z}', x, z, 2, 1.2, 1.2, 1.5)
    # gallery D2/D3: railing around the void, sofas by the windows
    gal2 = [sofa(f'sofa-gal2-{i}', x, z, 2, h, '回廊のソファ', w=2, d=.8)
            for i, (x, z, h) in enumerate(((76, 2, 0), (84, 2, 0), (92, 2, 0), (76, 25, math.pi), (92, 25, math.pi)))]
    for f in (2, 3):
        add(f'rail-void-n-{f}', 84, 9.9, f, 12.2, .1, 1.05)
        add(f'rail-void-s-{f}', 84, 17.1, f, 12.2, .1, 1.05)
        add(f'rail-void-w-{f}', 77.9, 13.5, f, .1, 7.2, 1.05)
        if f == 3:
            add(f'rail-void-e-{f}', 90.1, 13.5, f, .1, 7.2, 1.05)
        else:
            add(f'rail-void-e-{f}a', 90.1, 10.95, f, .1, 2.1, 1.05)
            add(f'rail-void-e-{f}b', 90.1, 16.05, f, .1, 2.1, 1.05)
    for x, z in ((74, 6), (74, 21)):
        add(f'tower-gal-{x}-{z}', x, z, 2, .7, .7, 3.3)
        add(f'tower-gal3-{x}-{z}', x, z, 3, .7, .7, 3.3)
    gal3 = [sofa(f'sofa-gal3-{i}', x, z, 3, h, '吹き抜けのソファ', w=2, d=.8)
            for i, (x, z, h) in enumerate(((66, 6, 0), (66, 21, math.pi), (98, 6, 0)))]
    # crew living: mess table
    add('table-crew-mess', 152, 6.2, 2, 4, .8, .76)
    crew_mess = [sofa(f'sofa-crew-{i}', 150.5 + i * 1.5, 4.5, 2, 0, '船員食堂の席', w=.6, d=.5) for i in range(3)]
    add('shelf-crew-store', 148.6, 13.6, 2, .5, 2, 1.9)
    # D3: funnel base, boats, suites, bridge
    for ff in (1, 2):
        add(f'casing-engine-{ff}', 46.8, 13.5, ff, 1.6, 1.6, 3.3)
    add('machine-stack-fan', 52, 12, 3, 3, 3, 2.4)
    add('machine-stack-fan2', 52, 16, 3, 3, 1.8, 2.4)
    for x in (66, 84, 102, 120, 138):
        add(f'crate-raft-p-{x}', x, .9, 3, 1.6, .9, 1.5)
        add(f'crate-raft-s-{x}', x, 26.1, 3, 1.6, .9, 1.5)
    for x, z in ((40, 6), (40, 21), (56, 4), (56, 23)):
        add(f'planter-aft-{x}-{z}', x, z, 3, 1.4, 1.4, 1.5)
    aft_bench = [sofa(f'sofa-aft-{i}', x, z, 3, h, '後部デッキのベンチ', w=2, d=.7)
                 for i, (x, z, h) in enumerate(((44, 6, 0), (44, 21, math.pi), (38.5, 13.5, math.pi / 2)))]
    add('table-chair-suite', 128, 19, 3, 1.2, 1.2, .75)
    add('sofa-chair-suite', 120, 20.8, 3, 2.4, .9, .9)
    place('chair_sofa_seat', 120, 20.8, 3, '特等室のソファ', 0, seat='sofa-chair-suite')
    add('table-broker-suite', 128, 8, 3, 1.2, 1.2, .75)
    add('sofa-broker-suite', 120, 6.2, 3, 2.4, .9, .9)
    place('broker_sofa_seat', 120, 6.2, 3, '特等室のソファ', math.pi, seat='sofa-broker-suite')
    add('desk-captain', 136, 5.5, 3, 2, 1, .76)
    add('shelf-captain', 132.4, 8, 3, .5, 3, 1.9)
    add('desk-radio', 139, 22.2, 3, 4, .8, 1)
    add('shelf-watch', 133, 18, 3, .5, 3, 1.9)
    add('shelf-watch-2', 149.4, 6, 3, .5, 2.4, 1.9)
    add('desk-bridge-console', 158, 13.5, 3, 1.2, 12, 1.15)
    add('desk-chart', 154, 6, 3, 2, 1.2, .95)
    add('shelf-bridge', 151, 21, 3, .5, 3, 1.7)
    add('shelf-bridge2', 151, 5, 3, .5, 3, 1.7)
    # mooring deck: winches and bitts
    for z in (6, 21):
        add(f'machine-winch-{z}', 9, z, 1, 2.4, 2, 1.5)
    add('barrel-mooring', 4, 13.5, 1, .8, .8, 1)
    print('kept clear of stairs and ladders:', ' '.join(skipped))
    clean = lambda v: [x for x in v if x]
    return F, P, dict(seats=clean(seats), prom=clean(prom), atrium=clean(atrium_sofas), games=games, kids=kids,
                      bunks={k: clean(v) for k, v in bunks.items()}, rest=clean(rest), gal2=clean(gal2),
                      gal3=clean(gal3), aft=clean(aft_bench), crew_mess=clean(crew_mess))


def main():
    rooms, walls, doors, openings, stairs, traversals, shafts, cabin_spots, grid = build()
    furniture, places, spots = furnish(cabin_spots)
    old = json.loads((DATA / 'ferry-layout.json').read_text(encoding='utf8'))
    mission = json.loads((DATA / 'ferry-mission.json').read_text(encoding='utf8'))
    detection = json.loads((DATA / 'ferry-detection.json').read_text(encoding='utf8'))
    look = json.loads((DATA / 'ferry-look.json').read_text(encoding='utf8'))

    def P(id_, x, z, f, label, heading=0.0, outdoor=None):
        places[id_] = {'x': round(x, 2), 'y': Y[f], 'z': round(z, 2), 'label': label,
                       'outdoor': (not ZONES[zone_at(grid, f, x, z)][4]) if outdoor is None else outdoor,
                       'heading': round(heading, 4)}
        return id_

    # zone centres (people and the debug panel use them)
    for r in rooms:
        if r['id'] in places:
            continue
    centres = {
        'steering': (6, 18, 0), 'engine': (30, 13.5, 0), 'control': (43.5, 7, 0), 'workshop': (43.5, 22, 0),
        'garage': (110, 13.5, 0), 'mooring': (9, 13.5, 1), 'restaurant': (25.5, 13.5, 1), 'pantry': (40.6, 12, 1),
        'kitchen': (50, 13.5, 1), 'crew_change': (44, 5.5, 1), 'laundry': (55, 5.5, 1), 'medical': (63, 4.5, 1),
        'info': (71, 5.5, 1), 'star_walk': (50, 22.5, 1), 'atrium': (88, 13.5, 1), 'games': (88, 22.5, 1),
        'berths': (125, 8.5, 1), 'crew_hall': (163, 15, 1), 'terrace': (29, 13.5, 2), 'banquet': (45, 13.5, 2),
        'bath': (63, 8, 2), 'bath_rest': (63, 21, 2), 'gallery': (86, 6, 2), 'first_class': (125, 7.5, 2),
        'crew_living': (158, 16.5, 2), 'aft': (44, 13.5, 3), 'stack': (55, 13.5, 3), 'port_boats': (100, 2, 3),
        'star_boats': (100, 25, 3), 'suite_hall': (110, 13.5, 3), 'chair_suite': (124, 19, 3),
        'broker_suite': (124, 8, 3), 'captain_room': (137, 8, 3), 'watch': (139, 17, 3), 'bridge': (153, 13.5, 3),
    }
    for zid, (x, z, f) in centres.items():
        P(zid, x, z, f, ZONES[zid][0])

    # the story places (ids the mission script, dialogue and chances use)
    P('chair_cabin', 124, 17.5, 3, '会長の特等室', math.pi / 2)
    P('broker_cabin', 124, 9.5, 3, '仲介人の特等室', math.pi / 2)
    P('toast', 40.5, 13.5, 2, '乾杯の壇', -math.pi / 2 * -1)
    P('toast_tray', 37.6, 5, 2, '乾杯の盆', math.pi)
    P('inspection', 26, 10.3, 0, '主機の前', 0)
    P('steam_valve', 24, 10.2, 0, '蒸気管の弁', 0)
    P('engine_board', 43.5, 10, 0, '機関制御室の予定表', 0)
    P('chief_inspection', 27.6, 10.4, 0, '主機の脇', -math.pi / 2)
    P('bridge_visit', 152, 12, 3, '操舵室', math.pi / 2)
    P('bath_visit', 64, 8.5, 2, '大浴場', 0)
    P('meeting', 125.5, 19.8, 3, '会長の特等室', -math.pi / 2)
    P('meeting_broker', 123.2, 19.8, 3, '会長の特等室', math.pi / 2)
    P('truck', 110, 10.2, 0, '仲介人のトラック', math.pi)
    P('smoke', 44, 0.85, 3, '後部デッキの手すり', math.pi)
    P('toast_talk', 39, 15.5, 1, '配膳室', math.pi)
    P('night_talk', 20, 3.5, 1, 'レストランの奥の席', math.pi / 2)
    P('breaker_point', 45.0, 16.5, 3, '後部デッキのブレーカー', math.pi / 2)
    P('galley_port', 43, 15, 1, '厨房のダクト', 0)
    # homes
    homes = {
        'chair': ('chair_cabin',), 'broker': ('broker_cabin',),
        'secretary': (110, 9, 3, 'スイートの廊下', 0), 'guard1': (122, 14.2, 3, '特等室の前', 0),
        'guard2': (126, 14.2, 3, '特等室の前', 0), 'captain': (137, 7, 3, '船長室', 0),
        'navigator1': (157, 10, 3, '操舵室', math.pi / 2), 'navigator2': (157, 17, 3, '操舵室', math.pi / 2),
        'deckchief': (9, 16, 1, '後部係留甲板', 0), 'deckhand1': (100, 2, 3, '左舷のボート甲板', 0),
        'deckhand2': (60, 22, 0, '車両甲板', 0), 'chief': (43.5, 7.6, 0, '機関制御室', math.pi),
        'engineer1': (33, 13.5, 0, '機関室', 0), 'engineer2': (44, 21.5, 0, '工作室', 0),
        'head_cook': (49, 12.1, 1, '厨房', 0), 'cook1': (44, 15, 1, '厨房', 0), 'cook2': (54, 15, 1, '厨房', 0),
        'waiter1': (39.2, 16.8, 1, '配膳室', 0), 'waiter2': (38.2, 15.2, 1, '配膳室', math.pi),
        'waiter3': (33, 11, 1, 'レストラン', 0), 'clerk': (71, 9.9, 1, '案内所のカウンター', math.pi),
        'cleaner': (56, 4, 1, 'リネン室', 0), 'medic': (62.5, 3.5, 1, '医務室', 0),
        'security1': (55.6, 13.5, 2, '祝宴ラウンジの入口', -math.pi / 2), 'security2': (88, 7, 1, 'エントランスホール', 0),
        'security3': (86, 18, 3, '吹き抜けの回廊', 0), 'driver1': (21.2, 3.5, 1, 'レストランの奥の席', -math.pi / 2),
        'driver2': (18.8, 3.5, 1, 'レストランの奥の席', math.pi / 2),
        'invitee1': (44, 8.5, 2, '祝宴ラウンジ', math.pi), 'invitee2': (44, 6.4, 2, '祝宴ラウンジ', 0),
        'invitee3': (47, 19.5, 2, '祝宴ラウンジ', math.pi / 2), 'invitee4': (49.4, 19.5, 2, '祝宴ラウンジ', -math.pi / 2),
    }
    for nid, h in homes.items():
        if len(h) == 1:
            places[nid + '_home'] = dict(places[h[0]])
        else:
            P(nid + '_home', h[0], h[1], h[2], h[3], h[4])

    plans, dialogue_extra = people(places, spots, P)
    # a cabin door opens for the people who sleep behind it (and the cleaner on her rounds)
    for seat, ids in CABIN_USERS.items():
        zone, i = seat[len('sofa-'):-len('_seat')].rsplit('-', 1)
        k = CABIN_DOOR[(zone, int(i))]
        d = next(o for o in doors if o['id'] == f'door-{zone}-{zone}-{k}')
        d['users'] = ids + ['cleaner']

    # npcs: keep the old definitions, move them to their homes
    npcs = []
    for n in old['npcs']:
        if n['id'].startswith('passenger_'):
            continue
        h = places[n['id'] + '_home']
        n = dict(n)
        n['floor'] = int(round(h['y'] / 3.5))
        n['route'] = [[h['x'], h['z'], n['floor']]]
        n['look'] = [round(h['x'] + math.sin(h['heading']), 2), round(h['z'] + math.cos(h['heading']), 2)]
        if n['id'] == 'security2':
            n['route'] = [[88, 7, 1], [88, 17.5, 1], [68, 16, 1], [50, 22.5, 1], [88, 17.5, 1]]
        if n['id'] == 'security3':
            n['route'] = [[86, 18, 3], [110, 13.5, 3], [86, 18, 3], [80, 21, 3], [66, 13.5, 3]]
        npcs.append(n)
    models = ['guest_suit', 'guest_dress', 'professor', 'photographer', 'guest_suit', 'guest_dress', 'investor',
              'wine_merchant', 'driver', 'delivery']
    for pid, plan in plans.items():
        if not pid.startswith('passenger_'):
            continue
        h = places[plan['plan'][0]['place']]
        npcs.append({'id': pid, 'label': '乗客', 'role': 'guest', 'outfit': 'suit', 'model': plan.pop('model'),
                     'floor': int(round(h['y'] / 3.5)), 'route': [[h['x'], h['z'], int(round(h['y'] / 3.5))]],
                     'look': [round(h['x'] + math.sin(h['heading']), 2), round(h['z'] + math.cos(h['heading']), 2)],
                     'faction': 'ferry', 'securityRole': '', 'combatProfile': 'civilian', 'disguiseId': 'suit',
                     'knowsFaces': []})

    hides = []
    for i, (x, z, f, hd) in enumerate([
        (14, 3, 0, 0), (38, 25, 0, math.pi), (45.5, 25.3, 0, math.pi), (150, 1.7, 0, 0), (170, 8, 0, 0),
        (8, 23.4, 1, math.pi), (59.3, 1.7, 1, 0), (46, 1.7, 1, 0), (162, 21.3, 1, math.pi), (74.5, 1.7, 1, 0),
        (55.3, 13, 2, math.pi / 2), (151, 22.8, 2, math.pi), (36.8, 24.6, 2, math.pi), (99, 1.8, 2, 0),
        (57.5, 22.3, 3, math.pi), (143.5, 21.6, 3, math.pi), (131.3, 9.5, 3, -math.pi / 2), (96, 3.4, 3, math.pi),
    ]):
        hides.append({'id': f'locker-ferry-{i + 1}', 'label': '収納庫', 'x': x, 'y': Y[f], 'z': z,
                      'heading': round(hd, 4), 'capacity': 2,
                      'approach': {'x': round(math.sin(hd), 3), 'z': round(math.cos(hd), 3)},
                      'size': {'w': .9, 'd': .62, 'h': 1.95}})
    cover = [{'id': f'cover-{i + 1}', 'at': {'x': x, 'y': Y[f], 'z': z}, 'heading': h}
             for i, (x, z, f, h) in enumerate([(51, 12, 0, 0), (34.8, 9, 1, 0), (61, 14.4, 2, 0), (39, 9.4, 3, 0),
                                                (152, 9, 1, 0)])]

    layout = {
        'version': 1, 'name': 'フェリー', 'ground': {'minX': 0, 'maxX': L, 'minZ': 0, 'maxZ': B},
        'spawn': {'x': places['passenger_spawn']['x'], 'y': 3.5, 'z': places['passenger_spawn']['z']},
        'spawnHeading': places['passenger_spawn']['heading'],
        'rooms': rooms, 'walls': walls, 'furniture': furniture, 'stairs': stairs, 'traversals': traversals,
        'geometry': {'floors': [{'floor': f, 'y': Y[f]} for f in (1, 2, 3)], 'shafts': shafts},
        'openings': openings,
        'water': [{'minX': -210, 'maxX': 400, 'minZ': -210, 'maxZ': 240, 'y': -3,
                   'dry': {'minX': 0, 'maxX': L, 'minZ': 0, 'maxZ': B}}],
        'doors': doors, 'hides': hides, 'devices': [], 'worldItems': [], 'npcs': npcs, 'schedulePlaces': places,
        'exits': [
            {'id': 'E1', 'label': '右舷の救命艇', 'x': 111, 'z': 25.6, 'floor': 3, 'radius': 1.2},
            {'id': 'E2', 'label': '舷門の連絡艇', 'x': 122, 'z': 1.8, 'floor': 0, 'radius': 1.2, 'key': 'cellar_key'},
            {'id': 'E3', 'label': '左舷の救命艇', 'x': 111, 'z': 1.4, 'floor': 3, 'radius': 1.2},
        ],
        'markers': [], 'traversalRules': old['traversalRules'], 'uniformGates': [],
        'checkpoints': [{'id': 'banquet_invitation', 'label': '祝宴の招待確認', 'x': 55.2, 'y': 7, 'z': 13.5, 'floor': 2,
                         'width': 2.6, 'normal': {'x': -1, 'z': 0}, 'zone': 'regulated', 'guardId': 'security1',
                         'exempt': ['ferry_waiter', 'bodyguard'], 'weaponPolicy': 'no_weapons',
                         'credential': 'ferry_invitation'}],
        'playerCover': cover,
        'waterPushes': [{'at': {'x': 44, 'y': 10.5, 'z': .85}, 'landing': {'x': 44, 'y': -6.5, 'z': -2.5}, 'radius': .8}],
        'topology': {
            'critical': ['pantry', 'banquet', 'engine', 'control', 'aft', 'chair_suite', 'broker_suite', 'star_boats',
                         'garage', 'port_boats'],
            'routeFamilies': {
                'inside': ['berths', 'atrium', 'gallery', 'suite_hall', 'chair_suite'],
                'outer': ['atrium', 'star_walk', 'bath_rest', 'aft', 'star_boats', 'bridge'],
                'lower': ['berths', 'games', 'garage', 'engine', 'stack', 'aft'],
            },
            'service': ['kitchen', 'pantry', 'crew_change', 'laundry', 'garage', 'crew_hall', 'crew_living', 'watch',
                        'bridge'],
        },
    }
    devices = [{'id': 'aft_breaker', 'kind': 'breaker', 'label': '後部デッキのブレーカー', 'x': 52, 'y': Y[3] + 1,
                'z': 19.6, 'floor': 3, 'heading': 0, 'approach': {'x': 52, 'z': 20.6}, 'switchable': False}]
    layout['devices'] = devices
    items = [{'id': 'engineer_wrench', 'item': 'wrench', 'x': 43.5, 'z': 18.9, 'floor': 0},
             {'id': 'office_card', 'item': 'keycard', 'x': 70, 'z': 4.3, 'floor': 1},
             {'id': 'captain_gate_key', 'item': 'cellar_key', 'x': 136, 'z': 6.4, 'floor': 3}]
    layout['worldItems'] = items
    detection['worldItems'] = items
    detection['recorder'] = {**detection['recorder'], 'x': 69, 'z': 2, 'floor': 1}
    mission['devices'] = devices
    clothes = {'ferry_waiter_uniform': (39, 4, 1), 'ferry_cleaner_uniform': (57, 4.4, 1),
               'engineer_uniform': (45.5, 17.5, 0), 'deckhand_uniform': (42, 4.6, 1),
               'navigator_uniform': (140, 21, 3), 'invitee_coat': (60.5, 23.5, 2)}
    for c in mission['clothes']:
        x, z, f = clothes[c['id']]
        c['pos'] = {'x': x, 'y': Y[f], 'z': z}
    acts = {'medical_shelf': (63, 2.4, 1), 'prepare_toast': (37.6, 5, 2), 'read_inspection': (43.5, 10, 0),
            'arm_valve': (24, 10.2, 0), 'aft_dark': (45.0, 16.5, 3), 'take_deck_key': (110.5, 11.2, 0),
            'take_invitation': (73, 9.9, 1)}
    for a in mission['acts']:
        x, z, f = acts[a['id']]
        a['at'] = {'x': x, 'y': Y[f], 'z': z}
    blends = {'suit': (83, 11, 1), 'engineer': (33, 11, 0), 'ferry_waiter': (38.5, 17, 1), 'ferry_cook': (49, 15, 1),
              'deckhand': (9, 8, 1), 'navigator': (139, 21.4, 3), 'ferry_captain': (150, 7.2, 3),
              'ferry_security': (88, 9, 1), 'ferry_cleaner': (57, 6, 1), 'ferry_clerk': (71, 9.9, 1),
              'ferry_medic': (62.5, 2.6, 1), 'bodyguard': (52, 9, 2), 'invitee': (46, 19.5, 2), 'driver': (108, 13.3, 0)}
    for b in mission['duties']['blend']:
        x, z, f = blends[b['disguises'][0]]
        b.update({'x': x, 'z': z, 'floor': f})
    mission['scenes']['smoke']['stages'][0]['enter'][0]['order']['heading'] = math.pi
    mission['scenes']['toast']['stages'][0]['enter'][0]['order']['heading'] = math.pi / 2
    mission['scenes']['toast']['stages'][1]['enter'][0]['order']['heading'] = math.pi / 2
    mission['scenes']['inspection']['stages'][0]['enter'][0]['order']['heading'] = 0

    # lights: warm in public rooms, cool in crew spaces, a few on the decks
    pts = []
    for x, z, f in [(20, 7, 1), (30, 20, 1), (50, 13.5, 1), (88, 13.5, 1), (60, 22.5, 1), (125, 13.5, 1),
                    (155, 13.5, 1), (45, 13.5, 2), (63, 6, 2), (63, 21, 2), (86, 4, 2), (86, 23, 2), (125, 13.5, 2),
                    (158, 13.5, 2), (86, 13.5, 3), (110, 13.5, 3), (124, 19, 3), (124, 8, 3), (139, 17, 3),
                    (153, 13.5, 3)]:
        pts.append({'x': x, 'y': Y[f] + 2.9, 'z': z, 'color': '#ffd29a', 'intensity': 14, 'distance': 14})
    for x, z, f in [(30, 13.5, 0), (75, 13.5, 0), (110, 13.5, 0), (145, 13.5, 0), (44, 13.5, 1), (9, 13.5, 1),
                    (160, 13.5, 1), (43.5, 7, 0)]:
        pts.append({'x': x, 'y': Y[f] + 2.9, 'z': z, 'color': '#d8e6ee', 'intensity': 12, 'distance': 16})
    for x, z, f in [(29, 13.5, 2), (44, 6, 3), (44, 21, 3), (90, 25, 3), (120, 25, 3), (90, 2, 3), (120, 2, 3)]:
        pts.append({'x': x, 'y': Y[f] + 2.6, 'z': z, 'color': '#ffc989', 'intensity': 10, 'distance': 11})
    look['points'] = pts
    look['walls'] = [['wall', '#c9ced0'], ['hull', '#dfe3e3'], ['rail', '#e9ecec'], ['sill', '#bac2c5']]

    # every standing spot (people, acts, blend spots, items) moves off furniture, walls and stair holes
    def free(x, z, f):
        if not any(r['floor'] == f and r['minX'] + .4 < x < r['maxX'] - .4 and r['minZ'] + .4 < z < r['maxZ'] - .4
                   for r in rooms):
            return False
        for b in furniture + walls:
            if b.get('floor', 0) == f and abs(b['x'] - x) < b['w'] / 2 + .42 and abs(b['z'] - z) < b['d'] / 2 + .42:
                return False
        for s_ in stairs:
            if f in (s_['floor'], s_['floor'] + 1) and s_['minX'] - .3 < x < s_['maxX'] + .3 and \
                    s_['minZ'] - .3 < z < s_['maxZ'] + .3:
                return False
        return not any(h['floor'] == f and h['minX'] - .3 < x < h['maxX'] + .3 and h['minZ'] - .3 < z < h['maxZ'] + .3
                       for h in shafts)

    moved = []

    def snap(x, z, f, what):
        if free(x, z, f):
            return x, z
        for r in [i * .25 for i in range(1, 17)]:
            for k in range(16):
                a = k * math.pi / 8
                nx, nz = round(x + math.sin(a) * r, 2), round(z + math.cos(a) * r, 2)
                if zone_at(grid, f, nx, nz) == zone_at(grid, f, x, z) and free(nx, nz, f):
                    moved.append(f'{what} {r:.2f}m')
                    return nx, nz
        raise RuntimeError(f'no free spot near {what} ({x},{z},F{f})')

    for pid, p in places.items():
        if 'seat' not in p:
            p['x'], p['z'] = snap(p['x'], p['z'], round(p['y'] / 3.5), pid)
    for a in mission['acts']:
        a['at']['x'], a['at']['z'] = snap(a['at']['x'], a['at']['z'], round(a['at']['y'] / 3.5), a['id'])
    for b in mission['duties']['blend']:
        b['x'], b['z'] = snap(b['x'], b['z'], b['floor'], b['id'])
    for c in mission['clothes']:
        c['pos']['x'], c['pos']['z'] = snap(c['pos']['x'], c['pos']['z'], round(c['pos']['y'] / 3.5), c['id'])
    for it in items:
        it['x'], it['z'] = snap(it['x'], it['z'], it['floor'], it['id'])
    layout['spawn']['x'], layout['spawn']['z'] = places['passenger_spawn']['x'], places['passenger_spawn']['z']
    # people start where their evening starts (off the seat, on a free cell); patrols keep their routes on free cells
    for n in npcs:
        first = places.get(n['id'] + '_home') or places[plans[n['id']]['plan'][0]['place']]
        f = int(round(first['y'] / 3.5))
        x, z = snap(first['x'], first['z'], f, n['id'] + ' start') if 'seat' in first else (first['x'], first['z'])
        n['route'] = [[*snap(rx, rz, rf, n['id'] + ' route'), rf] for rx, rz, rf in n['route']]             if len(n['route']) > 1 else [[x, z, f]]
        n['floor'] = f
        n['look'] = [round(x + math.sin(first['heading']), 2), round(z + math.cos(first['heading']), 2)]
    if moved:
        print('moved off furniture:', ', '.join(moved))

    dialogue = json.loads((DATA / 'ferry-dialogue.json').read_text(encoding='utf8'))
    dialogue = {k: v for k, v in dialogue.items() if not v.get('ambient')}
    dialogue.update(dialogue_extra)

    def write(name, data):
        (DATA / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf8', newline='\n')

    write('ferry-layout.json', layout)
    write('ferry-schedule.json', {'actors': plans})
    write('ferry-mission.json', mission)
    write('ferry-detection.json', detection)
    write('ferry-look.json', look)
    write('ferry-dialogue.json', dialogue)
    print(f"rooms {len(rooms)}  walls {len(walls)}  doors {len(doors)}  furniture {len(furniture)}  "
          f"npcs {len(npcs)}  places {len(places)}  dialogue {len(dialogue)}")


def zone_at(grid, f, x, z):
    i, j = min(int(x / CELL), int(L / CELL) - 1), min(int(z / CELL), int(B / CELL) - 1)
    return grid[f][i][j]


# ---------------------------------------------------------------- people
def people(places, spots, P):
    """Plans for everyone: crew who work in short rounds, targets as before, and passengers with their own nights.
    Couples and friends share a schedule and stand facing each other; what they say is in the ambient dialogue."""
    rnd = random.Random(20261203)
    loop = 1800

    def plan(*rows):
        out, t = [], 0
        for place, do, secs in rows:
            out.append({'from': t, 'to': min(loop, t + secs), 'place': place, 'do': do})
            t += secs
            if t >= loop:
                break
        if out[-1]['to'] < loop:
            out[-1]['to'] = loop
        return {'plan': out}

    def cycle(rows, start=0):
        """Repeat a round until the loop ends, starting part-way in so the same crew never move in step."""
        seq, total = [], sum(s for _, _, s in rows)
        k = start
        t = 0
        while t < loop:
            p, d, s = rows[k % len(rows)]
            seq.append((p, d, s))
            t += s
            k += 1
        return plan(*seq)

    def spot(id_, x, z, f, label, heading):
        return P(id_, x, z, f, label, heading)

    A = {}
    # targets keep their story times (the scenes in ferry-mission.json run on them)
    A['chair'] = {'plan': [
        {'from': 0, 'to': 240, 'place': 'chair_cabin', 'do': 'phone'},
        {'from': 240, 'to': 480, 'place': 'toast', 'do': 'chat'},
        {'from': 480, 'to': 720, 'place': 'inspection', 'do': 'chat'},
        {'from': 720, 'to': 930, 'place': 'bridge_visit', 'do': 'chat'},
        {'from': 930, 'to': 1030, 'place': 'bath_visit', 'do': 'idle'},
        {'from': 1030, 'to': 1110, 'place': 'bath_rest', 'do': 'idle'},
        {'from': 1110, 'to': 1340, 'place': 'meeting', 'do': 'chat'},
        {'from': 1340, 'to': 1800, 'place': 'chair_cabin', 'do': 'phone'}]}
    A['broker'] = {'plan': [
        {'from': 0, 'to': 240, 'place': 'broker_cabin', 'do': 'phone'},
        {'from': 240, 'to': 400, 'place': spot('broker_shop', 84, 21.4, 1, '売店', 0), 'do': 'inspect'},
        {'from': 400, 'to': 580, 'place': 'broker_meal', 'do': 'drink'},
        {'from': 580, 'to': 910, 'place': 'truck', 'do': 'chat'},
        {'from': 910, 'to': 1110, 'place': 'broker_cabin', 'do': 'phone'},
        {'from': 1110, 'to': 1340, 'place': 'meeting_broker', 'do': 'chat'},
        {'from': 1340, 'to': 1550, 'place': 'smoke', 'do': 'smoke'},
        {'from': 1550, 'to': 1800, 'place': 'broker_cabin', 'do': 'phone'}]}
    places['broker_meal'] = dict(places[spots['seats'].pop(2)])
    places['broker_meal']['label'] = 'レストランの席'
    A['secretary'] = plan(('secretary_home', 'phone', 240), ('toast', 'chat', 0), )
    A['secretary'] = {'plan': [
        {'from': 0, 'to': 230, 'place': 'secretary_home', 'do': 'phone'},
        {'from': 230, 'to': 480, 'place': spot('secretary_toast', 42, 15.4, 2, '祝宴ラウンジ', -math.pi / 2), 'do': 'chat'},
        {'from': 480, 'to': 720, 'place': spot('secretary_engine', 28.4, 11.4, 0, '主機の脇', -math.pi / 2), 'do': 'phone'},
        {'from': 720, 'to': 930, 'place': spot('secretary_bridge', 151, 15.4, 3, '操舵室', math.pi / 2), 'do': 'phone'},
        {'from': 930, 'to': 1110, 'place': spot('secretary_gallery', 98, 6, 3, '吹き抜けの回廊', 0), 'do': 'phone'},
        {'from': 1110, 'to': 1340, 'place': 'secretary_home', 'do': 'phone'},
        {'from': 1340, 'to': 1800, 'place': spot('secretary_lounge', 66, 6, 3, '吹き抜けのソファ', 0), 'do': 'phone'}]}
    A['guard1'] = {'plan': [], 'follow': 'chair', 'offset': [1.8, 1.2]}
    A['guard2'] = {'plan': [], 'follow': 'chair', 'offset': [-1.8, 1.2]}
    A['captain'] = {'plan': [
        {'from': 0, 'to': 300, 'place': 'captain_home', 'do': 'work'},
        {'from': 300, 'to': 480, 'place': spot('captain_banquet', 41.5, 11.2, 2, '祝宴ラウンジ', -math.pi / 2), 'do': 'chat'},
        {'from': 480, 'to': 700, 'place': spot('captain_chart', 150, 7.2, 3, '海図台', math.pi), 'do': 'work'},
        {'from': 700, 'to': 950, 'place': spot('captain_visit', 153.5, 12, 3, '操舵室', -math.pi / 2), 'do': 'chat'},
        {'from': 950, 'to': 1260, 'place': spot('captain_radio', 139, 21.4, 3, '無線室', 0), 'do': 'radio'},
        {'from': 1260, 'to': 1800, 'place': 'captain_home', 'do': 'work'}]}
    # bridge watch: two officers, a handover at 900 s
    nav1 = spot('nav_console_1', 156.8, 11, 3, '操舵卓', math.pi / 2)
    nav2 = spot('nav_console_2', 156.8, 16, 3, '操舵卓', math.pi / 2)
    nav_chart = spot('nav_chart', 150, 4.8, 3, '海図台', 0)
    nav_wing = spot('nav_wing', 158.6, 23.6, 3, '右舷のウイング', 0)
    nav_radio = spot('nav_radio', 140.5, 21.4, 3, '無線機', 0)
    A['navigator1'] = cycle([(nav1, 'work', 150), (nav_chart, 'work', 70), (nav1, 'radio', 120), (nav_wing, 'inspect', 60)])
    A['navigator2'] = cycle([(nav2, 'work', 140), (nav_radio, 'radio', 90), (nav2, 'work', 110), (nav_chart, 'work', 60)], 2)
    # deck crew: rounds on the decks, the vehicle deck lashings, the mooring deck
    A['deckchief'] = {'plan': [
        {'from': 0, 'to': 260, 'place': 'deckchief_home', 'do': 'work'},
        {'from': 260, 'to': 520, 'place': spot('deckchief_boats', 84, 2, 3, '救命艇', 0), 'do': 'inspect'},
        {'from': 520, 'to': 950, 'place': spot('deckchief_truck', 111.6, 11.2, 0, 'トラックの脇', math.pi), 'do': 'chat'},
        {'from': 950, 'to': 1180, 'place': spot('deckchief_lash', 75, 7, 0, '車両の固縛', 0), 'do': 'inspect'},
        {'from': 1180, 'to': 1380, 'place': 'mooring', 'do': 'work'},
        {'from': 1380, 'to': 1800, 'place': 'deckchief_home', 'do': 'work'}]}
    lash = [spot(f'lash_{i}', x, z, 0, '車両の固縛', h) for i, (x, z, h) in
            enumerate(((64, 10.2, 0), (90, 13.5, 0), (120, 17, math.pi), (140, 7, 0), (150, 20.2, math.pi)))]
    boats = [spot(f'boat_check_{i}', x, z, 3, '救命設備', h) for i, (x, z, h) in
             enumerate(((70, 1.8, math.pi), (100, 25.2, 0), (130, 1.8, math.pi), (120, 25.2, 0)))]
    A['deckhand1'] = cycle([(boats[0], 'inspect', 80), (boats[2], 'inspect', 90), ('deckhand1_home', 'work', 120),
                            (boats[1], 'inspect', 70), (boats[3], 'inspect', 80)])
    A['deckhand2'] = cycle([(lash[0], 'inspect', 70), (lash[1], 'inspect', 80), (lash[2], 'inspect', 70),
                            ('deckhand2_home', 'work', 110), (lash[3], 'inspect', 70), (lash[4], 'inspect', 80)], 1)
    # engine room
    gauges = [spot(f'gauge_{i}', x, z, 0, '主機の計器', h) for i, (x, z, h) in
              enumerate(((20, 10.4, 0), (32, 16.6, math.pi), (37, 10.6, 0), (14.5, 13.5, math.pi / 2)))]
    A['chief'] = {'plan': [
        {'from': 0, 'to': 440, 'place': 'chief_home', 'do': 'work'},
        {'from': 440, 'to': 720, 'place': 'chief_inspection', 'do': 'chat'},
        {'from': 720, 'to': 900, 'place': gauges[2], 'do': 'inspect'},
        {'from': 900, 'to': 1800, 'place': 'chief_home', 'do': 'work'}]}
    A['engineer1'] = cycle([(gauges[0], 'inspect', 90), ('engineer1_home', 'work', 100), (gauges[1], 'inspect', 80),
                            (gauges[3], 'inspect', 70), ('engine_board', 'work', 60)])
    A['engineer2'] = cycle([('engineer2_home', 'work', 140), (gauges[2], 'inspect', 70),
                            (spot('steering_check', 7.5, 12.4, 0, '操舵機', 0), 'inspect', 80), (gauges[1], 'work', 70)], 2)
    # galley and restaurant: cooks at their stations, waiters carrying between the pass and the tables
    stoves = [spot(f'stove_{i}', x, 12.1, 1, 'コンロ', 0) for i, x in enumerate((44, 49, 54))]
    boards = [spot(f'board_{i}', x, 15, 1, '調理台', math.pi) for i, x in enumerate((44, 49, 54))]
    A['head_cook'] = cycle([('head_cook_home', 'cook', 120), (boards[1], 'cook', 90), ('toast_talk', 'chat', 40),
                            (stoves[2], 'cook', 100)])
    A['cook1'] = cycle([(stoves[0], 'cook', 110), (boards[0], 'cook', 90), (spot('galley_shelf', 57.8, 12, 1, '食品棚', math.pi / 2), 'work', 50)], 1)
    A['cook2'] = cycle([(boards[2], 'cook', 100), (stoves[1], 'cook', 110), ('galley_shelf', 'work', 40)], 2)
    tables = [spot(f'wait_{i}', x, z, 1, 'レストランの客席', h) for i, (x, z, h) in
              enumerate(((19.5, 5.5, 0), (27.5, 9.8, math.pi), (31.5, 17.3, 0), (23.5, 21.5, math.pi),
                         (19.5, 13.5, math.pi / 2), (29.5, 13.5, -math.pi / 2)))]
    pass_ = spot('pass', 35.2, 13.5, 1, '配膳口', -math.pi / 2)
    A['waiter1'] = {'plan': [
        {'from': 0, 'to': 300, 'place': 'waiter1_home', 'do': 'chat'},
        {'from': 300, 'to': 360, 'place': tables[0], 'do': 'serve'},
        {'from': 360, 'to': 420, 'place': pass_, 'do': 'serve'},
        {'from': 420, 'to': 790, 'place': spot('waiter_toast', 39.4, 11.6, 2, '祝宴ラウンジ', -math.pi / 2), 'do': 'serve'},
        {'from': 790, 'to': 870, 'place': tables[2], 'do': 'serve'},
        {'from': 870, 'to': 1200, 'place': 'waiter1_home', 'do': 'chat'},
        {'from': 1200, 'to': 1290, 'place': tables[4], 'do': 'serve'},
        {'from': 1290, 'to': 1800, 'place': 'waiter1_home', 'do': 'chat'}]}
    A['waiter2'] = {'plan': [
        {'from': 0, 'to': 300, 'place': 'waiter2_home', 'do': 'chat'},
        {'from': 300, 'to': 380, 'place': tables[1], 'do': 'serve'},
        {'from': 380, 'to': 450, 'place': pass_, 'do': 'serve'},
        {'from': 450, 'to': 540, 'place': tables[3], 'do': 'serve'},
        {'from': 540, 'to': 900, 'place': 'waiter2_home', 'do': 'chat'},
        {'from': 900, 'to': 980, 'place': tables[5], 'do': 'serve'},
        {'from': 980, 'to': 1800, 'place': 'waiter2_home', 'do': 'chat'}]}
    A['waiter3'] = cycle([(tables[2], 'serve', 70), (pass_, 'serve', 45), (tables[3], 'serve', 70),
                          (tables[0], 'serve', 60), (pass_, 'serve', 45), (tables[5], 'serve', 70)])
    A['clerk'] = cycle([('clerk_home', 'work', 200), (spot('clerk_desk', 70, 4.6, 1, '事務室の机', math.pi), 'phone', 70),
                        ('clerk_home', 'work', 150), (spot('clerk_board', 86, 18.3, 1, '案内板', 0), 'work', 40)])
    mops = [spot(f'mop_{i}', x, z, f, l, h) for i, (x, z, f, l, h) in
            enumerate(((60, 21.5, 1, 'プロムナード', math.pi / 2), (88, 15, 1, 'エントランスホール', 0),
                       (125, 9, 1, '二等客室の通路', math.pi / 2), (110, 7.4, 2, '一等客室の通路', -math.pi / 2),
                       (63, 13.5, 2, '浴場の前', math.pi / 2), (86, 18.4, 2, '吹き抜けの回廊', math.pi / 2)))]
    A['cleaner'] = cycle([(mops[0], 'mop_floor', 110), (mops[1], 'mop_floor', 100), ('cleaner_home', 'clean', 80),
                          (mops[2], 'mop_floor', 120), (mops[4], 'mop_floor', 100), (mops[3], 'mop_floor', 110),
                          (mops[5], 'mop_floor', 100)])
    A['medic'] = cycle([('medic_home', 'work', 220), (spot('medic_bed', 62, 5, 1, '医務室のベッド', 0), 'work', 80),
                        (spot('medic_info', 68, 6.2, 1, '事務室', math.pi / 2), 'chat', 60)])
    A['security1'] = {'plan': [{'from': 0, 'to': 1800, 'place': 'security1_home', 'do': 'work'}]}
    A['security2'] = {'plan': [{'from': 0, 'to': 1800, 'place': 'security2_home', 'do': 'work'}]}
    A['security3'] = {'plan': [{'from': 0, 'to': 1800, 'place': 'security3_home', 'do': 'work'}]}
    A['driver1'] = {'plan': [
        {'from': 0, 'to': 710, 'place': 'driver1_home', 'do': 'drink'},
        {'from': 710, 'to': 950, 'place': spot('driver1_truck', 108.4, 15.2, 0, '自分のトラック', 0), 'do': 'work'},
        {'from': 950, 'to': 1250, 'place': spot('driver1_bath', 70, 20.4, 2, '浴場の休憩室', math.pi), 'do': 'idle'},
        {'from': 1250, 'to': 1800, 'place': 'driver1_home', 'do': 'drink'}]}
    A['driver2'] = {'plan': [
        {'from': 0, 'to': 710, 'place': 'driver2_home', 'do': 'drink'},
        {'from': 710, 'to': 1000, 'place': spot('driver2_game', 158.1, 8, 1, 'ゲーム機', -math.pi / 2), 'do': 'work'},
        {'from': 1000, 'to': 1250, 'place': spot('driver2_bath', 66, 20.4, 2, '浴場の休憩室', math.pi), 'do': 'idle'},
        {'from': 1250, 'to': 1800, 'place': 'driver2_home', 'do': 'drink'}]}
    for i in range(1, 5):
        A[f'invitee{i}'] = {'plan': [{'from': 0, 'to': 1800, 'place': f'invitee{i}_home', 'do': 'chat'}]}
    A['invitee3']['plan'] = [{'from': 0, 'to': 600, 'place': 'invitee3_home', 'do': 'chat'},
                             {'from': 600, 'to': 900, 'place': spot('invitee3_terrace', 27, 9, 2, 'テラス', 0), 'do': 'drink'},
                             {'from': 900, 'to': 1800, 'place': 'invitee3_home', 'do': 'chat'}]
    A['invitee4']['plan'] = [{'from': 0, 'to': 600, 'place': 'invitee4_home', 'do': 'chat'},
                             {'from': 600, 'to': 900, 'place': spot('invitee4_terrace', 27, 10.6, 2, 'テラス', math.pi), 'do': 'drink'},
                             {'from': 900, 'to': 1800, 'place': 'invitee4_home', 'do': 'chat'}]

    # passengers: households with their own evening; a pair moves together and talks face to face
    D = {}
    free = {k: list(v) for k, v in spots.items() if isinstance(v, list)}
    free['bunks_b'] = list(spots['bunks']['berths'])
    free['bunks_f'] = list(spots['bunks']['first_class'])
    rnd.shuffle(free['seats'])

    def take(kind):
        for k in (kind, 'gal3', 'gal2', 'atrium', 'prom', 'rest', 'seats'):
            if free.get(k):
                return free[k].pop(0)
        raise RuntimeError(f'no free spot for {kind}')

    def pair_spots(name, x, z, f, label, heading, gap=1.1):
        """Two people face to face: returns their two place ids."""
        dx, dz = math.sin(heading + math.pi / 2) * gap / 2, math.cos(heading + math.pi / 2) * gap / 2
        a = P(f'{name}_a', x - dx, z - dz, f, label, math.atan2(dx, dz))
        b = P(f'{name}_b', x + dx, z + dz, f, label, math.atan2(-dx, -dz))
        return a, b

    def table_pair():
        """Two facing seats at one restaurant table."""
        for s in list(free['seats']):
            if s.endswith('n_seat'):
                other = s.replace('n_seat', 's_seat')
                if other in free['seats']:
                    free['seats'].remove(s)
                    free['seats'].remove(other)
                    return s, other
        raise RuntimeError('no table')

    households = []
    n = 0
    # (kind, people)
    for kind in ['couple', 'couple', 'couple', 'friends', 'friends', 'family', 'solo', 'solo', 'solo', 'solo',
                 'trucker', 'trucker', 'couple', 'friends', 'solo', 'solo', 'trucker', 'solo', 'couple']:
        size = {'couple': 2, 'friends': 2, 'family': 3, 'solo': 1, 'trucker': 1}[kind]
        ids = [f'passenger_{n + k + 1:02d}' for k in range(size)]
        n += size
        households.append((kind, ids))

    deck_rail = [(x, 26.2, 3, 0) for x in (66, 76, 90, 110, 128)] + [(x, .8, 3, math.pi) for x in ()] + \
                [(38.2, z, 3, -math.pi / 2) for z in (8, 19)]
    rail_i = 0
    talk_turn = {k: rnd.randrange(len(v)) for k, v in TALK.items()}
    model_cycle = ['guest_suit', 'guest_dress', 'professor', 'photographer', 'investor', 'wine_merchant']
    for hi, (kind, ids) in enumerate(households):
        start = rnd.randrange(0, 240)
        rows = []  # (places per person, do per person, seconds, talk?)
        cabin_zone = 'bunks_f' if kind in ('couple', 'family') and hi % 2 == 0 else 'bunks_b'
        seat0 = take(cabin_zone)
        CABIN_USERS[seat0] = list(ids)
        s0 = places[seat0]
        inward = 1.4 if abs(s0['heading']) < 1 else -1.4
        cabin = [seat0] + [P(f'{pid}_cabin', s0['x'] + (k - 1) * .9, s0['z'] + inward, int(round(s0['y'] / 3.5)),
                             s0['label'], s0['heading'] + math.pi) for k, pid in enumerate(ids[1:], 1)]
        if kind in ('couple', 'friends', 'family'):
            t_a, t_b = table_pair()
            pr = pair_spots(f'h{hi}_prom', (41, 45, 49, 53, 67)[hi % 5] + (hi // 5) * .6, 22.4, 1, 'プロムナード', 0)
            rail = deck_rail[rail_i % len(deck_rail)]
            rail_i += 1
            rl = pair_spots(f'h{hi}_rail', rail[0], rail[1] - (.6 if rail[3] == 0 else 0), 3, '手すり', rail[3])
            shop = pair_spots(f'h{hi}_shop', 80 + (hi * 3) % 16, 21.6, 1, '売店', 0, 1.3)
            gal = pair_spots(f'h{hi}_gal', 80 + (hi * 4) % 14, 9.3 if hi % 2 else 17.7, 2, '吹き抜けの手すり',
                             0 if hi % 2 else math.pi, 1.3)
            seq = [((t_a, t_b), ('drink', 'chat'), 240, 'table'), ((pr[0], pr[1]), ('chat', 'chat'), 150, 'prom'),
                   ((shop[0], shop[1]), ('inspect', 'chat'), 100, 'shop'), ((gal[0], gal[1]), ('photo', 'chat'), 110, 'gal'),
                   ((rl[0], rl[1]), ('photo', 'chat'), 160, 'rail'), (tuple(cabin[:2]), ('idle', 'chat'), 240, 'cabin')]
            if kind == 'friends':
                seq.insert(3, (('h%d_bath' % hi, 'h%d_bath2' % hi), ('idle', 'idle'), 200, None))
                P(f'h{hi}_bath', 60 + (hi % 3) * 2.4, 7.4, 2, '大浴場', 0)
                P(f'h{hi}_bath2', 61 + (hi % 3) * 2.4, 7.4, 2, '大浴場', 0)
            rot = rnd.randrange(len(seq))
            seq = seq[rot:] + seq[:rot]
            for k, pid in enumerate(ids):
                D[pid] = {'model': ['guest_suit', 'guest_dress', 'professor'][k % 3] if kind != 'friends' else
                          model_cycle[(hi + k) % len(model_cycle)], 'rows': []}
            for places_, dos, secs, talk in seq:
                for k, pid in enumerate(ids):
                    p = places_[min(k, len(places_) - 1)] if k < 2 else cabin[k] if places_ == tuple(cabin[:2]) else \
                        places_[1]
                    if k == 2 and places_ != tuple(cabin[:2]):
                        p = P(f'{pid}_{places_[1]}', places[places_[1]]['x'] + .9, places[places_[1]]['z'] + .2,
                              int(round(places[places_[1]]['y'] / 3.5)), places[places_[1]]['label'],
                              places[places_[1]]['heading'] + .6)
                    D[pid]['rows'].append((p, dos[min(k, 1)], secs))
                if talk:
                    pool = TALK[talk]
                    D.setdefault('_talk', []).append((ids[0], ids[1], places_[0], pool[talk_turn[talk] % len(pool)]))
                    talk_turn[talk] += 1
        else:
            pid = ids[0]
            if kind == 'trucker':
                seat = take('seats')
                seq = [(seat, 'drink', 300), (P(f'{pid}_bath', 62 + hi % 4, 9.2, 2, '大浴場', 0), 'idle', 220),
                       (take('rest'), 'idle', 260), (cabin[0], 'idle', 400), (take('games') if free['games'] else seat, 'work', 120)]
                model = 'driver' if hi % 2 else 'delivery'
            else:
                choice = [(take('prom') if free['prom'] else take('seats'), 'phone', 220),
                          (take('seats'), 'drink', 200),
                          (take('gal2') if free['gal2'] else take('atrium'), 'phone', 160),
                          (P(f'{pid}_rail', 70 + hi * 4.3 % 60, 26.1, 3, '手すり', 0), 'photo', 120),
                          (take('atrium') if free['atrium'] else take('gal3'), 'idle', 140),
                          (cabin[0], 'idle', 300)]
                rnd.shuffle(choice)
                seq = choice
                model = model_cycle[hi % len(model_cycle)]
            rot = rnd.randrange(len(seq))
            seq = seq[rot:] + seq[:rot]
            D[pid] = {'model': model, 'rows': seq}
        for pid in ids:
            rows = D[pid]['rows']
            # each household starts somewhere in its evening, so the ship is never in step
            shift = start
            seq, t, k = [], 0, 0
            while t < loop:
                p, d, s = rows[k % len(rows)]
                s = s if k else max(60, s - shift % s)
                seq.append({'from': t, 'to': min(loop, t + s), 'place': p, 'do': d})
                t += s
                k += 1
            seq[-1]['to'] = loop
            A[pid] = {'plan': seq, 'model': D[pid]['model']}
    # the player starts in an empty second-class cabin
    sp = free['bunks_b'].pop(0)
    places['passenger_spawn'] = dict(places[sp])
    places['passenger_spawn'].pop('seat', None)
    # stand between the bunks, a step from the bench toward the door
    places['passenger_spawn']['z'] += 1.2 if abs(places[sp]['heading']) < 1 else -1.2
    places['passenger_spawn']['label'] = '二等客室（開始）'

    # ambient conversations: a pair talks when they stand at that spot and the agent is near
    extra = {}
    for a, b, at, lines in D.get('_talk', []):
        key = f'talk_{a}_{at}'
        while key in extra:
            key += '_'
        extra[key] = {'place': at, 'speakers': [a, b], 'ambient': True,
                      'lines': [[a if i % 2 == 0 else b, s] for i, s in enumerate(lines)]}
    for key, (speakers, at, lines) in CREW_TALK.items():
        if len(speakers) == 2:
            best = None
            for e1 in A[speakers[0]]['plan']:
                for e2 in A[speakers[1]]['plan']:
                    p1, p2 = places[e1['place']], places[e2['place']]
                    overlap = min(e1['to'], e2['to']) - max(e1['from'], e2['from'])
                    d = math.hypot(p1['x'] - p2['x'], p1['z'] - p2['z'])
                    if overlap >= 30 and abs(p1['y'] - p2['y']) < .3 and d < 8 and (best is None or d < best[0]):
                        best = (d, p1, p2)
            if best:
                _, p1, p2 = best
                at = P(key + '_spot', (p1['x'] + p2['x']) / 2, (p1['z'] + p2['z']) / 2, int(round(p1['y'] / 3.5)),
                       p1['label'], 0)
        extra[key] = {'place': at, 'speakers': speakers, 'ambient': True,
                      'lines': [[speakers[i % len(speakers)], s] for i, s in enumerate(lines)]}
    return A, extra


# Small talk by where the pair stands: food at the table, the ship indoors, the sea and the sky outside.
TALK = {
    'table': [
        ['ここの定食、意外とおいしい。', 'フェリーの飯は昔からうまいんだ。', 'もう一杯、頼もうかな。'],
        ['明日の朝、何時に着くんだっけ。', '八時半。朝ごはんは七時から。', 'じゃあ、今夜は少し飲めるね。'],
        ['あのラウンジ、今夜は貸し切りだって。', '船会社の偉い人が乗ってるらしい。', 'どうりで警備が多いわけだ。'],
        ['お風呂、先に行ってきていい？', '混む前に行っておいで。', 'じゃあ、売店で待ってて。'],
        ['このお刺身、港で揚がったやつかな。', 'たぶんね。明日は市場に寄ろう。'],
    ],
    'prom': [
        ['揺れ、思ったより少ないね。', '大きい船だからな。', '酔い止め、いらなかったかも。'],
        ['二等の部屋、意外と広いね。', 'カーテンで仕切れるのがいい。', 'いびきの人がいなければね。'],
        ['トラックの人たち、もう寝たかな。', '朝が早いからね。', '私たちはのんびりしよう。'],
        ['窓の外、ずっと真っ暗だね。', 'たまに漁船の灯りが見えるよ。'],
    ],
    'gal': [
        ['昔、この航路で修学旅行に来たの。', 'その頃の船、まだ走ってる？', 'もう引退したって聞いた。'],
        ['船長さん、さっき見かけたよ。', '制服の帽子、かっこいいね。'],
        ['売店、閉まるの何時？', '十一時だって、放送で言ってた。', 'お土産、明日でいいか。'],
        ['吹き抜け、ホテルみたいだね。', '上の階は一等の客室だって。'],
        ['ゲームコーナーで子どもが待ってる。', '先に行ってて。すぐ行く。'],
    ],
    'shop': [
        ['これ、お土産にどう？', '日持ちするなら、いいね。'],
        ['飲み物、何にする？', '温かいお茶にしよう。'],
        ['船のキーホルダーだって。', '子どもに買っていこうか。'],
    ],
    'cabin': [
        ['明日、何時に起きる？', '六時半。目覚ましかけた。'],
        ['少し横になろうかな。', 'うん、着いたら起こすよ。'],
        ['充電、どこでできるの？', '枕元にコンセントがあるよ。'],
    ],
    'rail': [
        ['向こうの灯り、どこの町だろう。', 'たぶん、もう島の方だよ。', '夜の海って、真っ黒だね。'],
        ['甲板、寒くない？', '少し。でも星がきれい。', 'もう少しだけ見ていよう。'],
        ['写真、もう一枚撮って。', '暗くて何も写らないよ。', 'いいの、雰囲気だけで。'],
        ['風、強くなってきたね。', '船の後ろ、波が白いよ。', 'ずっと見ていられる。'],
    ],
}
CREW_TALK = {
    'galley_talk': (['head_cook', 'cook1'], 'head_cook_home',
                    ['祝宴の皿、九時半に上げるぞ。', '配膳リフト、また引っかかってます。', 'あとで機関士を呼べ。']),
    'bridge_talk': (['navigator1', 'navigator2'], 'nav_console_1',
                    ['針路そのまま。風が少し出てきた。', '前方に漁船の灯り、二つ。', '了解。見張りを続ける。']),
    'clerk_talk': (['clerk'], 'clerk_home',
                   ['ご案内します。大浴場は午後十一時まで。', '売店は十一時で閉まります。']),
    'garage_talk': (['deckhand2'], 'deckhand2_home',
                    ['固縛よし。次の列。', '航行中は車両甲板に入らないでくださいよ。']),
    'engine_talk': (['engineer1'], 'engineer1_home',
                    ['二番の排気温度、少し高いな。', '記録しておこう。']),
}


if __name__ == '__main__':
    main()
