"""Audit the common ball-contact gate immediately before two ball links."""
import argparse
import json
from audit_issd_directional_b_ball_words import ROOT, ANALYSIS, digest, read_words


def build():
    prior = json.loads((ROOT / 'docs/issd-directional-b-ball-directions-audit.json').read_text(encoding='utf8'))
    results = {}
    for direction in ('Left', 'Right'):
        case = prior['cases'][direction]
        folder = ANALYSIS / 'directional-b-receipt' / direction
        words_path, hooks_path = folder / 'words.jsonl', folder / 'receipt-hooks.jsonl'
        if digest(words_path) != case['action_words_sha256']:
            raise ValueError(f'Replay does not match earlier capture: {direction}')
        words = read_words(words_path)
        rows = [json.loads(line) for line in hooks_path.read_text(encoding='utf8').splitlines() if line.strip()]
        if rows[0].get('schema') != 'issd-directional-b-receipt-hooks/v1' or rows[-1].get('type') != 'session_end':
            raise ValueError('Incomplete receipt capture')
        link_frame = case['following_frame']['frame']
        target = case['following_frame']['link_a6']
        if words[link_frame - 1]['link_a6'] != 0 or words[link_frame]['link_a6'] != target:
            raise ValueError('Unexpected link transition')
        selected = [row for row in rows if row.get('type') == 'exec' and row.get('site') == '84E8E4'
                    and row['frame'] == link_frame - 1 and row['d'] == target]
        if len(selected) != 1 or selected[0]['carry'] != 0 or selected[0]['link_a6'] != 0:
            raise ValueError(f'Expected accepted contact gate: {direction}')
        writes = [row for row in rows if row.get('type') == 'write']
        results[direction] = {
            'words_sha256': digest(words_path), 'hooks_sha256': digest(hooks_path),
            'link_frame_end': link_frame, 'target_actor': target,
            'gate_before_link': selected[0], 'memory_write_callbacks_observed': len(writes),
        }
    return {
        'schema': 'issd-pass-receipt-gate/v1', 'state_sha256': prior['state_sha256'],
        'cases': results,
        'limitations': [
            'Two input directions from one saved state, player, weather and control configuration.',
            'The accepted gate and following link are correlated; no instruction writing the link was captured.',
            'System Bus write callbacks did not fire, so these captures cannot identify the link writer.',
            'Carry clear at the end of the common gate is not proof that this gate alone causes possession.',
            'Browser coordinate scale, airborne pass physics and general receiver ordering remain unvalidated.',
            'ROM and raw captures remain local.',
        ],
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    output = ROOT / 'docs/issd-pass-receipt-gate.json'
    result = build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8')) != result:
            raise ValueError('Report differs from local evidence')
    else:
        output.write_text(json.dumps(result, indent=2) + '\n', encoding='utf8')
    print(f"OK: {len(result['cases'])} accepted contact gates before ball links")
