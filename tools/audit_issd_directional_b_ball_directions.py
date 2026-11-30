"""Audit eight paired directional-B ball traces including observed impacts."""
import argparse
import json
from pathlib import Path
from compare_issd_action_trials import load,compare
from audit_issd_directional_b_ball_words import ROOT,ANALYSIS,digest,trace_path,read_words,fixed

MASKS={'Up':0x8800,'UpRight':0x8900,'Right':0x8100,'DownRight':0x8500,
       'Down':0x8400,'DownLeft':0x8600,'Left':0x8200,'UpLeft':0x8a00}

def reduced(value):
    sign=-1 if value<0 else 1
    value=abs(value)
    return sign*(value//2+value//4)

def build():
    prior=json.loads((ROOT/'docs/issd-directional-b-ball-observations.json').read_text(encoding='utf8'))
    state=ANALYSIS/'bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State'
    if digest(state)!=prior['declared_state_sha256']:raise ValueError('Unexpected saved state')
    base=ANALYSIS/'directional-b-words';neutral_dir=base/'Neutral';neutral_path=neutral_dir/'words.jsonl'
    neutral=read_words(neutral_path);control=load(trace_path(neutral_dir));results={}
    for direction,mask in MASKS.items():
        folder=base/direction;path=folder/'words.jsonl';rows=read_words(path);replay=load(trace_path(folder));old=prior['cases'][direction]
        paired=compare(replay,control,0x8000)
        if not all(paired[key] for key in ('baseline_matches_observed_fields','extended_fields_compared','p2_action_input_confirmed','p2_control_neutral_in_action_window')):raise ValueError(f'Unverified baseline: {direction}')
        release=old['release_frame'];first_input=release-old['first_observed_release_ticks_after_input']
        baseline=sorted(frame for frame in rows.keys() & neutral.keys() if frame<first_input)
        if len(baseline)<480 or any(rows[frame]!=neutral[frame] for frame in baseline):raise ValueError(f'Word baseline differs: {direction}')
        for frame in range(first_input,first_input+6):
            if rows[frame]['held_p2']!=mask or neutral[frame]['held_p2']!=0:raise ValueError(f'Input mismatch: {direction}')
        start=rows[release]
        signed=lambda value:value-0x10000 if value&0x8000 else value
        if start['actor']!=0x1900 or start['link_a6']!=0 or start['ball_type']!=old['ball_type'] or neutral[release]['link_a6']!=0x1900:raise ValueError(f'Release mismatch: {direction}')
        if [signed(start[k]) for k in ('vx','vy','vz')]!=old['velocity_integer_words_signed']:raise ValueError(f'Prior words differ: {direction}')
        window=[]
        for frame in range(release,max(rows)+1):
            row=rows[frame]
            if row['ball_type']!=start['ball_type'] or row['link_a6']!=0:break
            window.append(row)
        if len(window)<2:raise ValueError(f'No observed trajectory: {direction}')
        transitions=[]
        for previous,current in zip(window,window[1:]):
            oldv={key:fixed(previous,key) for key in ('vx','vy','vz')};newv={key:fixed(current,key) for key in ('vx','vy','vz')}
            oldz,newz=fixed(previous,'z'),fixed(current,'z')
            free=(oldv['vx']==newv['vx'] and oldv['vy']==newv['vy'] and newv['vz']==oldv['vz']+current['gravity'] and newz==oldz+newv['vz'])
            impact=(oldz>=0 and newz==0 and oldv['vz']>0 and newv['vz']==-((oldv['vz']+current['gravity'])//2)
                    and all(newv[key]==reduced(oldv[key]) for key in ('vx','vy')))
            if not free and not impact:raise ValueError(f'Unexplained trajectory at {direction} frame {current["frame"]}')
            transitions.append({'frame':current['frame'],'kind':'airborne' if free else 'impact',
               'before_velocity':oldv,'after_velocity':newv,'before_z':oldz,'after_z':newz,'gravity':current['gravity']})
        endpoint=rows[window[-1]['frame']+1]
        results[direction]={'baseline_frames':len(baseline),'action_words_sha256':digest(path),'action_replay_sha256':replay['sha256'],
          'release_frame':release,'ball_type':start['ball_type'],'release_velocity_16_16':{key:fixed(start,key) for key in ('vx','vy','vz')},
          'release_height_16_16':fixed(start,'z'),'samples':len(window),'impact_count':sum(t['kind']=='impact' for t in transitions),
          'transitions':transitions,'following_frame':{'frame':endpoint['frame'],'ball_type':endpoint['ball_type'],'link_a6':endpoint['link_a6']}}
    return {'schema':'issd-directional-b-ball-directions-audit/v1','state_sha256':digest(state),'neutral_words_sha256':digest(neutral_path),
      'neutral_replay_sha256':control['sha256'],'cases':results,
      'limitations':['One saved state, player, weather and control configuration; B is not proven to mean a normal pass in every context.',
        'Frame-end words, not the instruction that initialized each velocity.',
        'Impact labels are inferred from frame-end changes; no bounce instruction hooks are present in these traces.',
        'Observed impact equations describe only these recorded cases; they do not establish all branches, flags or weather behavior.',
        'Ball type changes and later player links are not proof of their cause.',
        'Native-to-web scale, receiver choice and all general pass rules remain unresolved.',
        'ROM and raw traces remain local; equality covers recorded fields only.']}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    output=ROOT/'docs/issd-directional-b-ball-directions-audit.json';result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8'))!=result:raise ValueError('Report differs from captures')
    else:output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print(f"OK: {len(result['cases'])} paired directions, {sum(x['impact_count'] for x in result['cases'].values())} impact-compatible transitions")
