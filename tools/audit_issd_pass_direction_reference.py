"""Compare two paired B replays that subsequently link a same-team actor."""
import argparse
import json
from audit_issd_directional_b_ball_words import ROOT,ANALYSIS,digest,trace_path,read_words,fixed as velocity
from audit_issd_pass_reference import fixed as position

def build():
    evidence=json.loads((ROOT/'docs/issd-directional-b-ball-directions-audit.json').read_text(encoding='utf8'))
    results={}
    for direction in ('Up','Right'):
        case=evidence['cases'][direction];folder=ANALYSIS/'directional-b-words'/direction
        words_path=folder/'words.jsonl';trace=trace_path(folder)
        if digest(words_path)!=case['action_words_sha256'] or digest(trace)!=case['action_replay_sha256']:raise ValueError('Unexpected capture')
        words=read_words(words_path)
        raw=[json.loads(line) for line in trace.read_text(encoding='utf8').splitlines() if line.strip()]
        frames={row['frame']:row for row in raw if 'actors' in row};start=case['release_frame'];end=case['following_frame']['frame'];target=case['following_frame']['link_a6']
        if not target or end<=start:raise ValueError('Missing receiver link')
        relative=[];player_offsets=[]
        for frame in range(start,end):
            row=frames[frame];actors={actor['address']:actor for actor in row['actors']};source,receiver=actors[0x1900],actors[target]
            if source['team']!=receiver['team']:raise ValueError('Linked actor is not on same team')
            relative.append({axis:position(receiver,axis)-position(row['ball'],axis) for axis in ('x','y')})
            player_offsets.append({axis:position(receiver,axis)-position(source,axis) for axis in ('x','y')})
        if any(value!=player_offsets[0] for value in player_offsets):raise ValueError('Actors moved relative to each other')
        before_count=after_count=0
        for index,(previous,current) in enumerate(zip(relative,relative[1:])):
            displacement={axis:previous[axis]-current[axis] for axis in ('x','y')}
            frame=start+index
            pre={axis:velocity(words[frame],'v'+axis) for axis in ('x','y')}
            post={axis:velocity(words[frame+1],'v'+axis) for axis in ('x','y')}
            if displacement==pre:before_count+=1
            elif displacement==post:after_count+=1
            else:raise ValueError('Relative motion not explained by observed velocity')
        if frames[end]['link_a6']!=target:raise ValueError('Missing following link')
        results[direction]={'trace_sha256':digest(trace),'words_sha256':digest(words_path),'release_frame':start,'link_frame':end,
          'linked_actor':target,'initial_relative_16_16':relative[0],
          'release_velocity_16_16':case['release_velocity_16_16'],
          'observed_frames_until_link':end-start,'relative_steps_using_previous_velocity':before_count,
          'relative_steps_using_current_velocity':after_count,'players_same_team':True,'player_offset_16_16':player_offsets[0]}
    return {'schema':'issd-pass-direction-reference/v1','state_sha256':evidence['state_sha256'],'cases':results,
      'limitations':['Two inputs from one saved state, player and control configuration; B is not proven to be a normal pass in all contexts.',
       'The later same-team ball link does not prove intentional recipient selection.',
       'One Up replay includes a bounce; frame-end velocities do not prove full contact or trajectory rules.',
       'Native-to-browser scaling and any interpolation between directions remain hypotheses.',
       'Original ROM and raw capture files remain local.']}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    output=ROOT/'docs/issd-pass-direction-reference.json';result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8'))!=result:raise ValueError('Report differs from local evidence')
    else:output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print(f"OK: {len(result['cases'])} same-team linked directional replays")
