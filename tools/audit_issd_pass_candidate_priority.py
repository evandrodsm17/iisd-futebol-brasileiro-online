"""Compare an isolated synthetic contact candidate against its natural replay."""
import argparse
import hashlib
import json
from audit_issd_directional_b_ball_words import ROOT, ANALYSIS, digest, read_words

ROM = ROOT / 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc'


def records(path):
    rows = [json.loads(line) for line in path.read_text(encoding='utf8').splitlines() if line.strip()]
    if rows[0].get('schema') != 'issd-directional-b-receipt-hooks/v1' or rows[-1].get('type') != 'session_end':
        raise ValueError('Incomplete hook capture')
    return rows


def build():
    prior = json.loads((ROOT / 'docs/issd-pass-receipt-store.json').read_text(encoding='utf8'))
    control = ANALYSIS / 'directional-b-receipt-store/Left'
    action = ANALYSIS / 'directional-b-priority/Left'
    control_words, action_words = read_words(control / 'words.jsonl'), read_words(action / 'words.jsonl')
    if digest(control / 'words.jsonl') != prior['cases']['Left']['words_sha256']:
        raise ValueError('Control capture differs from verified replay')
    frames = sorted(control_words.keys() & action_words.keys())
    pre = [frame for frame in frames if frame <= 4286]
    if len(pre) < 480 or any(control_words[frame] != action_words[frame] for frame in pre):
        raise ValueError('Recorded frame-end baseline differs before intervention')
    original, synthetic = records(control / 'receipt-hooks.jsonl'), records(action / 'receipt-hooks.jsonl')
    at = next(i for i, row in enumerate(synthetic) if row.get('type') == 'intervention_before')
    before, after = synthetic[at], synthetic[at + 1]
    if after.get('type') != 'intervention_after' or before['frame'] != 4286 or before['d'] != 0x1300:
        raise ValueError('Unexpected intervention')
    prefix = [row for row in original if row.get('type') == 'exec' and row.get('frame') == 4286]
    changed_prefix = [row for row in synthetic[:at] if row.get('type') == 'exec' and row.get('frame') == 4286]
    if not changed_prefix or prefix[:len(changed_prefix)] != changed_prefix:
        raise ValueError('Hook observations differ before intervention')
    original_gate = next(row for row in original if row.get('frame') == 4286 and row.get('site') == '84E8E4'
                         and row.get('d') == 0x0e00)
    gate = next(row for row in synthetic[at:] if row.get('site') == '84E8E4' and row.get('d') == 0x1300)
    store = next(row for row in synthetic[at:] if row.get('site') == '85EED5' and row.get('d') == 0x1300)
    linked = next(row for row in synthetic[at:] if row.get('site') == '85EED8' and row.get('d') == 0x1300)
    if (after['actor_x'] - after['ball_x'], after['actor_y'] - after['ball_y'], after['actor_z']) != (10, 7, 0):
        raise ValueError('Unexpected synthetic position')
    if gate['carry'] != 0 or original_gate['carry'] != 0 or store['x'] != 0x1300 or store['link_a6'] != 0 or linked['link_a6'] != 0x1300:
        raise ValueError('Unexpected contact or link result')
    if any(gate[key] != original_gate[key] for key in ('ball_x', 'ball_y', 'ball_z')):
        raise ValueError('Ball integer positions differ at contact')
    if control_words[4287]['link_a6'] != 0x0e00 or action_words[4287]['link_a6'] != 0x1300:
        raise ValueError('Unexpected frame-end possession')
    def distance_squared(row):
        return (row['actor_x'] - row['ball_x']) ** 2 + (row['actor_y'] - row['ball_y']) ** 2
    if distance_squared(gate) <= distance_squared(original_gate):
        raise ValueError('Synthetic candidate is not farther in recorded native XY coordinates')
    rom = ROM.read_bytes(); header = len(rom) % 0x8000
    if header not in (0, 512): raise ValueError('Unexpected ROM header')
    rom = rom[header:]
    if rom[0x2eed5:0x2eed8] != bytes.fromhex('8ea600'): raise ValueError('Unexpected link instruction')
    return {
        'schema': 'issd-pass-candidate-priority/v1', 'rom_sha256': hashlib.sha256(rom).hexdigest(),
        'state_sha256': prior['state_sha256'], 'control_words_sha256': digest(control / 'words.jsonl'),
        'control_hooks_sha256': digest(control / 'receipt-hooks.jsonl'),
        'synthetic_words_sha256': digest(action / 'words.jsonl'), 'synthetic_hooks_sha256': digest(action / 'receipt-hooks.jsonl'),
        'matching_frame_end_count_before_intervention': len(pre),
        'matching_instruction_hooks_in_intervention_frame_before_intervention': len(changed_prefix),
        'original_candidate': original_gate, 'synthetic_before': before, 'synthetic_after': after,
        'synthetic_accepted_gate': gate, 'synthetic_store_before': store, 'synthetic_store_after': linked,
        'original_distance_squared_xy': distance_squared(original_gate),
        'synthetic_distance_squared_xy': distance_squared(gate),
        'limitations': [
            'Synthetic intervention moves actor 0x1300 in an isolated emulator at frame 4286; it is not a natural game recording.',
            'The natural candidate 0x0e00 is observed later in the separate control replay, not processed after the synthetic possession.',
            'One actor, saved state, player order, weather and ball type; this does not establish all simultaneous contact priority rules.',
            'Distance uses integer native XY only, not browser scale, subpixel coordinates, or a proven metric of original selection.',
            'Earlier state equality covers recorded fields and hooks only; raw captures and original ROM remain local.',
        ],
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    output = ROOT / 'docs/issd-pass-candidate-priority.json'
    result = build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8')) != result: raise ValueError('Report differs from capture')
    else:
        output.write_text(json.dumps(result, indent=2) + '\n', encoding='utf8')
    print('OK: synthetic earlier farther candidate acquired possession in isolated replay')
