"""Audit captured contact-to-possession instruction paths in two replays."""
import argparse
import hashlib
import json
from audit_issd_directional_b_ball_words import ROOT, ANALYSIS, digest, read_words

ROM = ROOT / 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc'
CODE = {0x23ce4: '20b0e8b0054cecb9', 0x239ec: 'a90020149e64966498800a',
        0x2eece: 'a2000022c5f8858ea6006b'}
SITES = ['84E8E4', '84BCE7', '84B9EC', '84BA01', '84BA6F', '84BAA8',
         '84BAB7', '84BAFB', '84BB14', '85EECE', '85F8C5', '85EED5', '85EED8']


def build():
    rom = ROM.read_bytes()
    header = len(rom) % 0x8000
    if header not in (0, 512):
        raise ValueError('Unexpected ROM header')
    rom = rom[header:]
    for offset, value in CODE.items():
        if rom[offset:offset + len(bytes.fromhex(value))] != bytes.fromhex(value):
            raise ValueError(f'Unexpected ROM bytes at {offset:x}')
    prior = json.loads((ROOT / 'docs/issd-pass-receipt-gate.json').read_text(encoding='utf8'))
    results = {}
    for direction in ('Left', 'Right'):
        expected = prior['cases'][direction]
        folder = ANALYSIS / 'directional-b-receipt-store' / direction
        words_path, hooks_path = folder / 'words.jsonl', folder / 'receipt-hooks.jsonl'
        if digest(words_path) != expected['words_sha256']:
            raise ValueError(f'Word replay differs: {direction}')
        words = read_words(words_path)
        rows = [json.loads(line) for line in hooks_path.read_text(encoding='utf8').splitlines() if line.strip()]
        if rows[0].get('schema') != 'issd-directional-b-receipt-hooks/v1' or rows[-1].get('type') != 'session_end':
            raise ValueError('Incomplete capture')
        frame, target = expected['link_frame_end'] - 1, expected['target_actor']
        events = [row for row in rows if row.get('type') == 'exec' and row.get('frame') == frame
                  and row.get('d') == target and row.get('site') in SITES]
        if [row['site'] for row in events] != SITES:
            raise ValueError(f'Unexpected contact path: {direction}')
        gate, branch, before, after = events[0], events[1], events[-2], events[-1]
        if gate['stack_word'] != 0xbce6 or gate['carry'] != 0 or branch['carry'] != 0:
            raise ValueError('Unexpected contact gate result or return address')
        if before['x'] != target or before['link_a6'] != 0 or after['link_a6'] != target:
            raise ValueError('Link write did not match')
        if words[frame]['link_a6'] != 0 or words[frame + 1]['link_a6'] != target:
            raise ValueError('Frame-end link does not match')
        results[direction] = {'words_sha256': digest(words_path), 'hooks_sha256': digest(hooks_path),
                              'frame': frame, 'target_actor': target, 'events': events}
    return {'schema': 'issd-pass-receipt-store/v1', 'rom_sha256': hashlib.sha256(rom).hexdigest(),
            'state_sha256': prior['state_sha256'],
            'rom_offsets': {f'{offset:06x}': len(bytes.fromhex(code)) for offset, code in CODE.items()},
            'cases': results,
            'limitations': [
                'Two outcomes from one saved state, player, weather and control configuration.',
                'Hooks capture state before instructions; the next hook and frame end corroborate the write.',
                'The observed route does not establish all team, ball type, height or competing-player cases.',
                'No complete receiver selection rule, browser scale, airborne pass physics or player animation is proven.',
                'The original ROM and raw replay files remain local.',
            ]}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    output = ROOT / 'docs/issd-pass-receipt-store.json'
    result = build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8')) != result:
            raise ValueError('Report differs from local evidence')
    else:
        output.write_text(json.dumps(result, indent=2) + '\n', encoding='utf8')
    print(f"OK: {len(result['cases'])} captured contact-to-link paths")
