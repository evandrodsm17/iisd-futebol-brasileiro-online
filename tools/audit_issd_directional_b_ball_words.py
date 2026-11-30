"""Audit one isolated B+Right replay against its neutral and earlier trace."""
import argparse
import hashlib
import json
from pathlib import Path
from compare_issd_action_trials import load, compare

ROOT=Path(__file__).resolve().parent.parent
ANALYSIS=ROOT/'analysis'

def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def trace_path(folder):
    found=list(folder.glob('issd-auto-probe-*.jsonl'))
    if len(found)!=1:raise ValueError(f'Expected one replay in {folder}')
    return found[0]
def read_words(path):
    rows=[json.loads(line) for line in path.read_text(encoding='utf8').splitlines() if line.strip()]
    if rows[0].get('schema')!='issd-directional-b-ball-words/v1' or rows[-1].get('type')!='session_end':raise ValueError('Incomplete capture')
    frames=[row for row in rows if row.get('type')=='frame']
    if not frames or any(b['frame']!=a['frame']+1 for a,b in zip(frames,frames[1:])):raise ValueError('Frame sequence is incomplete')
    return {row['frame']:row for row in frames}
def fixed(row,key):
    value=(row[key]<<16)|row[key+'_frac']
    return value-0x100000000 if value&0x80000000 else value
def build():
    base=ANALYSIS/'directional-b-words';action_dir=base/'Right';neutral_dir=base/'Neutral'
    action_path=action_dir/'words.jsonl';neutral_path=neutral_dir/'words.jsonl'
    action,neutral=read_words(action_path),read_words(neutral_path)
    replay=load(trace_path(action_dir));control=load(trace_path(neutral_dir))
    comparison=compare(replay,control,0x8000)
    if not all(comparison[key] for key in ('baseline_matches_observed_fields','extended_fields_compared','p2_action_input_confirmed','p2_control_neutral_in_action_window')):raise ValueError('Replay comparison failed')
    original=json.loads((ROOT/'docs/issd-directional-b-ball-observations.json').read_text(encoding='utf8'))
    state=ANALYSIS/'bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State'
    if digest(state)!=original['declared_state_sha256']:raise ValueError('Unexpected saved state')
    target=original['cases']['Right'];release=target['release_frame'];first_input=release-target['first_observed_release_ticks_after_input']
    before=sorted(frame for frame in action.keys() & neutral.keys() if frame<first_input)
    if len(before)<480 or any(action[frame]!=neutral[frame] for frame in before):raise ValueError('Recorded pre-input state differs')
    for frame in range(first_input,first_input+6):
        if action[frame]['held_p2']!=0x8100 or neutral[frame]['held_p2']!=0:raise ValueError('Unexpected input')
    start=action[release]
    if start['actor']!=0x1900 or start['link_a6']!=0 or start['ball_type']!=target['ball_type'] or neutral[release]['link_a6']!=0x1900:raise ValueError('Unexpected release')
    if [start[k]-0x10000 if start[k]&0x8000 else start[k] for k in ('vx','vy','vz')]!=target['velocity_integer_words_signed']:raise ValueError('Earlier release words do not match')
    window=[]
    for frame in range(release,max(action)+1):
        row=action[frame]
        if row['ball_type']!=2 or row['link_a6']!=0:break
        window.append(row)
    if len(window)<2:raise ValueError('No free-flight segment')
    for before_row,after_row in zip(window,window[1:]):
        if any(fixed(before_row,key)!=fixed(after_row,key) for key in ('vx','vy')):raise ValueError('Horizontal velocity changed')
        if fixed(after_row,'vz')!=fixed(before_row,'vz')+after_row['gravity'] or fixed(after_row,'z')!=fixed(before_row,'z')+fixed(after_row,'vz'):raise ValueError('Vertical integration changed')
    endpoint=action[window[-1]['frame']+1]
    return {'schema':'issd-directional-b-ball-words-audit/v1','declared_state_sha256':digest(state),
      'action_words_sha256':digest(action_path),'neutral_words_sha256':digest(neutral_path),
      'action_replay_sha256':replay['sha256'],'neutral_replay_sha256':control['sha256'],
      'matching_pre_input_frames':len(before),'paired_replay_baseline_samples':comparison['before_compared'],
      'controller':2,'input':'B+Right','actor':0x1900,'release_frame':release,
      'release_velocity_16_16':{key:fixed(start,key) for key in ('vx','vy','vz')},
      'release_height_16_16':fixed(start,'z'),'gravity_fraction_word':start['gravity'],
      'free_flight_frames':len(window),'last_free_flight_frame':window[-1]['frame'],
      'free_flight':[{'frame':row['frame'],'z':fixed(row,'z'),'vx':fixed(row,'vx'),'vy':fixed(row,'vy'),'vz':fixed(row,'vz'),'gravity':row['gravity']} for row in window],
      'following_frame':{'frame':endpoint['frame'],'ball_type':endpoint['ball_type'],'link_a6':endpoint['link_a6']},
      'limitations':['One actor, one state and one controller direction; the configured meaning of B is not proven.',
       'Velocity is sampled at frame end, not at the instruction that initializes it.',
       'The traced horizontal velocities are native 16.16 words; camera/world translations and browser scale are not resolved.',
       'The next frame has a new ball link; its cause is not established by this trace.',
       'No free landing, bounce, friction, shot strength, receiver selection or general pass rules are established.',
       'Baseline equality covers recorded fields only; original ROM and raw traces remain local.']}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    output=ROOT/'docs/issd-directional-b-ball-words-audit.json';result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8'))!=result:raise ValueError('Report differs from local evidence')
    else:output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print(f"OK: {result['matching_pre_input_frames']} baseline frames and {result['free_flight_frames']} free-flight frames")
