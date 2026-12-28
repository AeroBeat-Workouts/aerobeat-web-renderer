"""Pending Settings Avatar motions. Zero-based 30 Hz JSON frames, [start, end)."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from flow_notes import DOUBLES, pairs


def describe(note):
    side, cell, direction = note
    hand = 'Right' if side == 1 else 'Left'
    return f'{hand} {cell} {direction or "dot"}'


def flow():
    # Mirror avatar-studies.py:flow_sequence. Each tier opens with three
    # approved horizontal clips that replace the matching outward strokes.
    singles = list(pairs())
    outward = ((1, 6, 'right'), (-1, 5, 'left'))
    start = 0
    cuts, doubles = [], []
    for tier in range(5):
        start += 3 * 60
        for pair in singles[tier::5]:
            remaining = [note for note in pair if note not in outward]
            end = start + 60 * len(remaining)
            # note_motion connects both cuts (contacts +28 and +52).
            # Loop the whole phrase; splitting it would jump mid-swing.
            for order, note in zip(('first', 'second'), remaining):
                if note[2] not in ('left', 'right'):
                    cuts.append((f'{describe(note)} ({order})', start, end))
            start = end
        for double in DOUBLES[2*tier:2*tier+2]:
            if double == outward:
                continue
            if double[0][2] not in ('left', 'right'):
                doubles.append((' + '.join(map(describe, double)), start, start + 60))
            start += 60
    return cuts, doubles


def boxing():
    # export-avatar-motion.py:boxing uses 19 seconds per stance: guard,
    # 17 guard-to-guard moves, switch. Stance +1 has the right foot rear.
    moves = ('Jab', 'Cross', 'Rear hook', 'Lead uppercut', 'Rear uppercut',
             'Squat', 'Weave', 'Lead hook', 'Body jab', 'Body cross',
             'Lead body hook', 'Rear body hook', 'Lead knee', 'Rear knee',
             'High block', 'Middle block', 'Low block')
    for offset, stance in ((0, 'Orthodox'), (570, 'Southpaw')):
        for second, move in enumerate(moves, 1):
            start = offset + second * 30
            yield f'{stance}: {move}', start, start + 30


def motions():
    singles, doubles = flow()
    for prefix, group, mode, clips in (('F', 'Flow singles', 'flow', singles),
                                       ('D', 'Flow doubles', 'flow', doubles),
                                       ('B', 'Boxing', 'boxing', boxing())):
        for n, (name, start, end) in enumerate(clips, 1):
            yield dict(id=f'{prefix}{n:02}', name=name, group=group, mode=mode,
                       start=start, end=end)


if __name__ == '__main__':
    print(json.dumps(list(motions())))
