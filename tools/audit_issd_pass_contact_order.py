"""Audit natural contact-gate call order in previously verified pass replays."""
import argparse
import json
from audit_issd_directional_b_ball_words import ROOT, ANALYSIS, digest, read_words
from audit_issd_pass_candidate_priority import records


def build():
    prior = json.loads((ROOT / 'docs/issd-pass-receipt-store.json').read_text(encoding='utf8'))
    cases = {}
    for direction in ('Left', 'Right'):
        folder = ANALYSIS / 'directional-b-receipt-store' / direction
        words_path, hooks_path = folder / 'words.jsonl', folder / 'receipt-hooks.jsonl'
        if digest(words_path) != prior['cases'][direction]['words_sha256'] or digest(hooks_path) != prior['cases'][direction]['hooks_sha256']:
            raise ValueError(f'Capture differs from verified replay: {direction}')
        words, rows = read_words(words_path), records(hooks_path)
        frame_order = {}
        start = 4283 if direction == 'Left' else 4282
        for row in rows:
            if row.get('type') != 'exec' or row.get('site') != '84E8B0': continue
            frame = row['frame']
            if not start <= frame <= (4286 if direction == 'Left' else 4294): continue
            if row['link_a6'] != 0: raise ValueError('Contact observed with an existing link')
            frame_order.setdefault(frame, []).append({'actor': row['d'], 'team': row['actor_team'],
                                                     'actor_68': row['actor_68'], 'ball_type': row['ball_type']})
        expected_end = 4286 if direction == 'Left' else 4294
        if sorted(frame_order) != list(range(start, expected_end + 1)):
            raise ValueError(f'Missing frame in {direction}')
        if any(words[frame]['link_a6'] != 0 for frame in frame_order):
            raise ValueError('Unexpected frame-end possession')
        cases[direction] = {'words_sha256': digest(words_path), 'hooks_sha256': digest(hooks_path),
                            'frames': [{'frame': frame, 'gate_calls': calls} for frame, calls in sorted(frame_order.items())]}
    right = cases['Right']['frames']
    first = [[entry['actor'] for entry in item['gate_calls']] for item in right[:8]]
    if first[:4] != first[4:8] or len({tuple(order) for order in first[:4]}) != 4:
        raise ValueError('Expected four distinct repeating observed orders')
    if any(order[0] != 0x0f00 for order in first): raise ValueError('Unexpected first observed gate caller')
    return {
        'schema': 'issd-pass-contact-order/v1', 'state_sha256': prior['state_sha256'],
        'cases': cases,
        'right_repeating_observed_window': {'first_frame': 4282, 'last_frame': 4289,
                                            'period_in_recorded_calls': 4},
        'limitations': [
            'One saved state, weather and actor configuration; these are contact gate calls, not a complete actor update trace.',
            'An actor absent from a frame may have updated without calling this gate; no global scheduler or cause is proven.',
            'The repeated four-frame pattern is observed only for the specified eight-frame window.',
            'Gate call order alone does not prove priority when multiple players simultaneously meet every possession condition.',
            'Original ROM and raw captures remain local.',
        ],
    }


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    output=ROOT/'docs/issd-pass-contact-order.json';result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8'))!=result: raise ValueError('Report differs from capture')
    else:
        output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print('OK: audited natural contact-gate call order in two directional replays')
