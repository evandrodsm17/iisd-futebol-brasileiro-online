"""Audit two directional-B replays ending in an opposing player's ball link."""
import argparse
import json
from audit_issd_directional_b_ball_words import ROOT, ANALYSIS, digest, trace_path, read_words, fixed
from audit_issd_pass_reference import fixed as position


def build():
    evidence = json.loads((ROOT / 'docs/issd-directional-b-ball-directions-audit.json').read_text(encoding='utf8'))
    results = {}
    for direction in ('Left', 'UpLeft'):
        case = evidence['cases'][direction]
        folder = ANALYSIS / 'directional-b-words' / direction
        words_path, trace = folder / 'words.jsonl', trace_path(folder)
        if digest(words_path) != case['action_words_sha256'] or digest(trace) != case['action_replay_sha256']:
            raise ValueError(f'Capture hash mismatch: {direction}')
        words = read_words(words_path)
        rows = [json.loads(line) for line in trace.read_text(encoding='utf8').splitlines() if line.strip()]
        frames = {row['frame']: row for row in rows if 'actors' in row}
        start, end = case['release_frame'], case['following_frame']['frame']
        target = case['following_frame']['link_a6']
        initial = frames[start]
        actors = {actor['address']: actor for actor in initial['actors']}
        source, receiver = actors[0x1900], actors[target]
        if not target or source['team'] == receiver['team'] or frames[end]['link_a6'] != target:
            raise ValueError(f'Expected opposing linked actor: {direction}')
        if end - start != 4:
            raise ValueError(f'Unexpected link timing: {direction}')
        offset = {axis: position(receiver, axis) - position(initial['ball'], axis) for axis in ('x', 'y')}
        results[direction] = {
            'trace_sha256': digest(trace), 'words_sha256': digest(words_path),
            'release_frame': start, 'link_frame': end, 'linked_actor': target,
            'source_team': source['team'], 'linked_team': receiver['team'],
            'initial_relative_16_16': offset,
            'release_velocity_16_16': {axis: fixed(words[start], axis) for axis in ('vx', 'vy', 'vz')},
            'ball_samples': [{key: fixed(words[frame], key) for key in ('z', 'vx', 'vy', 'vz')}
                             for frame in range(start, end)],
        }
    for key in ('linked_actor', 'initial_relative_16_16', 'release_velocity_16_16', 'ball_samples'):
        if results['Left'][key] != results['UpLeft'][key]:
            raise ValueError(f'Recorded paired values differ: {key}')
    return {
        'schema': 'issd-pass-opponent-link/v1', 'state_sha256': evidence['state_sha256'],
        'cases': results,
        'limitations': [
            'One saved state, weather, player and control configuration; B is not proven to be a normal pass in every context.',
            'The later opposing link is compatible with interception but the instruction and cause of the link were not captured.',
            'Matching values cover only the listed recorded fields, not the complete emulator state.',
            'No general interception radius, selection priority, input direction mapping, or browser scale is established.',
            'The original ROM and raw captures remain local.',
        ],
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    output = ROOT / 'docs/issd-pass-opponent-link.json'
    result = build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8')) != result:
            raise ValueError('Report differs from local evidence')
    else:
        output.write_text(json.dumps(result, indent=2) + '\n', encoding='utf8')
    print(f"OK: {len(result['cases'])} replays linked an opposing player")
