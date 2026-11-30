"""Audit relative ball-to-player motion in the paired B+Right replay."""
import argparse
import json
from pathlib import Path
from audit_issd_directional_b_ball_words import ROOT,ANALYSIS,digest,trace_path

def fixed(row,key):
    value=(row[key]<<16)|row[key+'_fraction']
    return value-0x100000000 if value&0x80000000 else value

def build():
    evidence=json.loads((ROOT/'docs/issd-directional-b-ball-words-audit.json').read_text(encoding='utf8'))
    path=trace_path(ANALYSIS/'directional-b-words/Right')
    if digest(path)!=evidence['action_replay_sha256']:raise ValueError('Unexpected action replay')
    rows=[json.loads(line) for line in path.read_text(encoding='utf8').splitlines() if line.strip()]
    frames={row['frame']:row for row in rows if 'frame' in row and 'actors' in row}
    start=evidence['release_frame'];end=evidence['last_free_flight_frame'];linked=evidence['following_frame']
    recipient=linked['link_a6']
    if not recipient or linked['frame']!=end+1:raise ValueError('Expected a later actor link')
    def relative(frame):
        row=frames[frame];players=[actor for actor in row['actors'] if actor['address']==recipient]
        if len(players)!=1:raise ValueError('Receiver missing')
        return {axis:fixed(players[0],axis)-fixed(row['ball'],axis) for axis in ('x','y')}
    positions=[relative(frame) for frame in range(start,end+1)]
    player_offsets=[]
    for frame in range(start,end+1):
        actors={actor['address']:actor for actor in frames[frame]['actors']}
        source,target=actors[evidence['actor']],actors[recipient]
        if source['team']!=target['team']:raise ValueError('Linked player is not on the same recorded team')
        player_offsets.append({axis:fixed(target,axis)-fixed(source,axis) for axis in ('x','y')})
    if any(offset!=player_offsets[0] for offset in player_offsets):raise ValueError('Players do not keep a stable relative position')
    velocity=evidence['release_velocity_16_16']
    for previous,current in zip(positions,positions[1:]):
        for axis in ('x','y'):
            if previous[axis]-current[axis]!=velocity['v'+axis]:raise ValueError('Relative movement does not match ball velocity')
    if frames[linked['frame']]['link_a6']!=recipient:raise ValueError('Missing following link')
    return {'schema':'issd-pass-reference-observation/v1','trace_sha256':digest(path),'declared_state_sha256':evidence['declared_state_sha256'],
      'input':'B+Right','start_frame':start,'last_free_frame':end,'link_frame':linked['frame'],'linked_actor':recipient,
      'initial_relative_16_16':positions[0],'last_free_relative_16_16':positions[-1],
      'velocity_16_16':{axis:velocity['v'+axis] for axis in ('x','y')},'verified_relative_steps':len(positions)-1,
      'players_same_team':True,'player_relative_position_16_16':player_offsets[0],
      'limitations':['One actor, saved state, configuration and direction. B is not proven to be a normal pass in all contexts.',
       'The later link is observed; this trace does not prove target selection or why the link occurred.',
       'Only movement relative to the linked actor is compared; native-to-web scale and general pass power are not validated.',
       'Ball velocity is sampled at frame end. ROM and raw captures remain local.']}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    output=ROOT/'docs/issd-pass-reference-observation.json';result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8'))!=result:raise ValueError('Report differs from capture')
    else:output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print(f"OK: {result['verified_relative_steps']} relative motion steps")
