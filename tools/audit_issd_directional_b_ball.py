"""Audit observed ball release after B+direction against a neutral replay.

The trace contains integer words only; it does not establish browser scaling,
the configured meaning of B, subpixel velocities, or the general pass physics.
"""
import argparse
import json
from pathlib import Path
from compare_issd_action_trials import load, compare

ROOT = Path(__file__).resolve().parent.parent
DIRECTIONS = ('Up','UpRight','Right','DownRight','Down','DownLeft','Left','UpLeft')

def word_signed(value):
    if not isinstance(value,int) or not 0 <= value <= 0xffff:
        raise ValueError('Invalid native word')
    return value-0x10000 if value & 0x8000 else value

def one_trace(directory):
    found=list(directory.glob('issd-auto-probe-*.jsonl'))
    if len(found)!=1:
        raise ValueError(f'Expected one trace in {directory}')
    return found[0]

def build(analysis=ROOT/'analysis'):
    evidence=json.loads((ROOT/'docs/issd-directional-b-body.json').read_text(encoding='utf8'))
    neutral=load(one_trace(analysis/'bsnes-replay-neutral'))
    if neutral['sha256'] != evidence['neutral_trace_sha256']:
        raise ValueError('Neutral replay does not match the graphics audit')
    cases={}
    for direction in DIRECTIONS:
        trial=load(one_trace(analysis/'normal-pass-b-directions-v2'/direction))
        if trial['sha256'] != evidence['cases'][direction]['trace_sha256']:
            raise ValueError(f'Unexpected action replay: {direction}')
        paired=compare(trial,neutral,0x8000)
        if not all(paired[k] for k in ('baseline_matches_observed_fields','extended_fields_compared','p2_action_input_confirmed','p2_control_neutral_in_action_window')):
            raise ValueError(f'Unverified paired baseline: {direction}')
        for tick in range(480,486):
            if trial['samples'][tick]['input_p2'] != 'B+'+direction:
                raise ValueError(f'Unexpected input: {direction}')
        actor=evidence['actor']
        start=trial['samples'][480]
        if start['link_a6'] != actor:
            raise ValueError(f'Ball not linked to controlled actor: {direction}')
        release=None
        for tick in sorted(set(trial['samples']) & set(neutral['samples'])):
            if tick < 480 or tick > 510:
                continue
            sample,control=trial['samples'][tick],neutral['samples'][tick]
            if sample['link_a6']==0 and control['link_a6']==actor and sample['ball']['type']!=0:
                release=(tick,sample,control)
                break
        if release is None:
            raise ValueError(f'No paired release observed: {direction}')
        tick,sample,control=release
        ball=sample['ball']
        cases[direction]={
            'baseline_samples':paired['before_compared'],
            'action_trace_sha256':trial['sha256'],
            'release_elapsed_from_trigger':tick,
            'first_observed_release_ticks_after_input':tick-480,
            'release_frame':sample['frame'],
            'ball_type':ball['type'],
            'ball_height_integer_signed':word_signed(ball['z']),
            'velocity_integer_words_signed':[word_signed(ball[key]) for key in ('vx','vy','vz')],
            'control_link_a6':control['link_a6'],
            'control_ball_type':control['ball']['type'],
        }
    return {
        'schema':'issd-directional-b-ball-observations/v1',
        'declared_state_sha256':evidence['declared_state_sha256'],
        'neutral_trace_sha256':neutral['sha256'],
        'actor':evidence['actor'],
        'cases':cases,
        'limitations':[
            'One declared saved state, one player and one control configuration; B is not proven to mean a normal pass in every context.',
            'Ball velocities and height contain integer words only; fractional words and launch-instruction timing were not captured.',
            'Signed height is a native representation, not an observed world-to-web scale.',
            'Baseline agreement covers recorded fields only; hidden state and later contacts are not proven equal.',
            'Eight controller inputs do not prove the general selection, power, friction, direction or trajectory rules.',
        ],
    }

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check',action='store_true',help='verify that the committed audit matches the local captures')
    args=parser.parse_args()
    output=ROOT/'docs/issd-directional-b-ball-observations.json'
    result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8')) != result:
            raise ValueError('Committed report differs from the captures')
    else:
        output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print(f"OK: {len(result['cases'])} paired directional releases")
