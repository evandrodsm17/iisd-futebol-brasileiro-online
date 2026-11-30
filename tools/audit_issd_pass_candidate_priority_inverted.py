"""Compare an earlier synthetic opponent with a later natural teammate."""
import argparse
import hashlib
import json
from audit_issd_directional_b_ball_words import ROOT, ANALYSIS, digest, read_words
from audit_issd_pass_candidate_priority import ROM, records


def build():
    prior = json.loads((ROOT / 'docs/issd-pass-receipt-store.json').read_text(encoding='utf8'))
    control = ANALYSIS / 'directional-b-receipt-store/Right'
    action = ANALYSIS / 'directional-b-priority-inverted/Right'
    control_words, action_words = read_words(control / 'words.jsonl'), read_words(action / 'words.jsonl')
    if digest(control / 'words.jsonl') != prior['cases']['Right']['words_sha256']:
        raise ValueError('Control capture differs from verified replay')
    frames = sorted(control_words.keys() & action_words.keys())
    pre = [frame for frame in frames if frame <= 4294]
    if len(pre) < 480 or any(control_words[frame] != action_words[frame] for frame in pre):
        raise ValueError('Recorded frame-end baseline differs before intervention')
    original, synthetic = records(control / 'receipt-hooks.jsonl'), records(action / 'receipt-hooks.jsonl')
    at = next(i for i, row in enumerate(synthetic) if row.get('type') == 'intervention_before')
    before, after = synthetic[at], synthetic[at + 1]
    if after.get('type') != 'intervention_after' or before['frame'] != 4294 or before['d'] != 0x0f00:
        raise ValueError('Unexpected synthetic intervention')
    prior_event = next(row for row in original if row.get('type') == 'exec' and row.get('frame') == 4294
                       and row.get('site') == '84E8B0' and row.get('d') == 0x0f00)
    if any(before[key] != prior_event[key] for key in prior_event if key != 'type'):
        raise ValueError('State at intervention differs from control')
    original_gate = next(row for row in original if row.get('frame') == 4294 and row.get('site') == '84E8E4'
                         and row.get('d') == 0x1200)
    gate = next(row for row in synthetic[at:] if row.get('site') == '84E8E4' and row.get('d') == 0x0f00)
    store = next(row for row in synthetic[at:] if row.get('site') == '85EED5' and row.get('d') == 0x0f00)
    linked = next(row for row in synthetic[at:] if row.get('site') == '85EED8' and row.get('d') == 0x0f00)
    sites = [row['site'] for row in synthetic[at:] if row.get('type') == 'exec' and row.get('frame') == 4294
             and row.get('d') == 0x0f00]
    route = ['84E8B0', '84E8BD', '84E8E4', '8486EF', '84B9F7', '84BA01', '84BA6F',
             '84BAA8', '84BAB7', '84BAFB', '84BB14', '85EECE', '85F8C5', '85EED5', '85EED8']
    if sites != route: raise ValueError('Unexpected candidate execution path')
    if (after['actor_x'] - after['ball_x'], after['actor_y'] - after['ball_y'], after['actor_z']) != (10, 7, 0):
        raise ValueError('Unexpected synthetic position')
    if gate['carry'] != 0 or original_gate['carry'] != 0 or gate['stack_word'] != 0x86ee:
        raise ValueError('Unexpected contact result or caller')
    if gate['actor_team'] == original_gate['actor_team'] or store['x'] != 0x0f00 or store['link_a6'] != 0 or linked['link_a6'] != 0x0f00:
        raise ValueError('Unexpected team or link result')
    if any(gate[key] != original_gate[key] for key in ('ball_x', 'ball_y', 'ball_z')):
        raise ValueError('Ball integer positions differ at contact')
    if control_words[4295]['link_a6'] != 0x1200 or action_words[4295]['link_a6'] != 0x0f00:
        raise ValueError('Unexpected frame-end possession')
    def distance_squared(row):
        return (row['actor_x'] - row['ball_x']) ** 2 + (row['actor_y'] - row['ball_y']) ** 2
    if distance_squared(gate) <= distance_squared(original_gate):
        raise ValueError('Synthetic candidate is not farther in recorded native XY coordinates')
    rom = ROM.read_bytes(); header = len(rom) % 0x8000
    if header not in (0, 512): raise ValueError('Unexpected ROM header')
    rom = rom[header:]
    for offset, value in {0x206ec:'20b0e8b0054cf7b9',0x239f7:'7bcda400f00464966498',0x2eed5:'8ea600'}.items():
        if rom[offset:offset + len(bytes.fromhex(value))] != bytes.fromhex(value): raise ValueError(f'Unexpected ROM bytes at {offset:x}')
    return {
        'schema':'issd-pass-candidate-priority-inverted/v1','rom_sha256':hashlib.sha256(rom).hexdigest(),
        'state_sha256':prior['state_sha256'],'control_words_sha256':digest(control/'words.jsonl'),
        'control_hooks_sha256':digest(control/'receipt-hooks.jsonl'),
        'synthetic_words_sha256':digest(action/'words.jsonl'),'synthetic_hooks_sha256':digest(action/'receipt-hooks.jsonl'),
        'matching_frame_end_count_before_intervention':len(pre),'control_at_intervention':prior_event,
        'synthetic_before':before,'synthetic_after':after,'original_candidate':original_gate,
        'synthetic_accepted_gate':gate,'synthetic_store_before':store,'synthetic_store_after':linked,
        'synthetic_route':sites,'original_distance_squared_xy':distance_squared(original_gate),
        'synthetic_distance_squared_xy':distance_squared(gate),
        'limitations':[
            'Synthetic intervention moves actor 0x0f00 in an isolated emulator; this is not a natural recording.',
            'The later natural candidate is observed only in the separate control replay, not after the synthetic possession.',
            'One saved state, weather and player order; candidate 0x0f00 uses a different caller from the prior experiment.',
            'Native integer XY distance is not proven to be the original selection metric; browser scaling remains unvalidated.',
            'State equality covers recorded fields only; original ROM and raw captures remain local.',
        ],
    }


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    output=ROOT/'docs/issd-pass-candidate-priority-inverted.json';result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8'))!=result: raise ValueError('Report differs from capture')
    else:
        output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print('OK: earlier synthetic opponent acquired possession before the nearer control teammate')
