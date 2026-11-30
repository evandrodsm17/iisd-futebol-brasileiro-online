"""Audit observed type-2/12 landing transitions into type-1 ground motion."""
import argparse
import hashlib
import json
from audit_issd_directional_b_ball_words import ROOT,ANALYSIS,digest,read_words

ROM=ROOT/'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc'
CODE={0x1882a:'18b50e7534950eb5107536302cf02afe660022689183204189b536d01fb534c90060b0189cac1ba901009530226e95839c901b9c0e04a90000951060',
      0x18941:'bd3600f017c90400b012bd6e00890100d00abd30000aa8b973a8d0055636763460',
      0x1956e:'b530da0aaabf7d9583fa85006c0000',0x1927b:'ad4c1e0aa8b9d7a6955460',0x0a6d7:'08000c000600'}

def fixed(row,key):
    value=(row[key]<<16)|row[key+'_frac']
    return value-0x100000000 if value&0x80000000 else value

def build():
    rom=ROM.read_bytes();header=len(rom)%0x8000
    if header not in (0,512):raise ValueError('Unexpected ROM header')
    rom=rom[header:]
    for offset,code in CODE.items():
        expected=bytes.fromhex(code)
        if rom[offset:offset+len(expected)]!=expected:raise ValueError(f'Unexpected ROM bytes at {offset:x}')
    directions=json.loads((ROOT/'docs/issd-directional-b-ball-directions-audit.json').read_text(encoding='utf8'))
    ground=json.loads((ROOT/'docs/issd-directional-b-ground-audit.json').read_text(encoding='utf8'))
    if hashlib.sha256(rom).hexdigest()!=ground['rom_sha256'] or directions['state_sha256']!=ground['state_sha256']:raise ValueError('Incompatible evidence')
    cases={}
    for name in ('UpRight','DownLeft'):
        folder=ANALYSIS/'directional-b-transition'/name;words_path=folder/'words.jsonl';hooks_path=folder/'transition-hooks.jsonl'
        if digest(words_path)!=directions['cases'][name]['action_words_sha256']:raise ValueError(f'Word replay differs: {name}')
        words=read_words(words_path)
        rows=[json.loads(line) for line in hooks_path.read_text(encoding='utf8').splitlines() if line.strip()]
        if rows[0].get('schema')!='issd-directional-b-transition-hooks/v1' or rows[-1].get('type')!='session_end':raise ValueError('Incomplete hook capture')
        rows=[row for row in rows if row.get('type')=='hook']
        frame=directions['cases'][name]['following_frame']['frame'];previous=words[frame-1];after=words[frame]
        if previous['ball_type'] not in (2,12) or after['ball_type']!=1 or previous['link_a6']!=0 or after['link_a6']!=0:raise ValueError('Unexpected type transition')
        events=[event for event in rows if event['frame']==frame-1]
        if [event['site'] for event in events]!=['83882A','838941','83956E','83927B','838863']:raise ValueError('Unexpected transition hook order')
        enter,halve,dispatch,timer,finished=events
        if enter['ball_type']!=previous['ball_type'] or dispatch['ball_type']!=1 or any(row['link_a6']!=0 or row['weather']!=1 for row in events):raise ValueError('Unexpected transition context')
        if fixed(enter,'z')+fixed(enter,'vz')<=0 or fixed(enter,'vz')!=fixed(halve,'vz'):raise ValueError('Expected positive ground crossing')
        reduced=fixed(halve,'vz')//2
        if reduced>=0x6000 or fixed(dispatch,'vz')!=reduced or finished['timer']!=12 or fixed(after,'z')!=0 or fixed(after,'vz')!=0:raise ValueError('Unexpected stop-bounce branch')
        if any(fixed(enter,'v'+axis)!=fixed(after,'v'+axis) for axis in ('x','y')):raise ValueError('Horizontal velocity changed at transition')
        first_ground=ground['cases'][name]['updates'][0]['frame_end']
        if first_ground-frame!=13:raise ValueError('Ground timer does not match observed drag')
        cases[name]={'words_sha256':digest(words_path),'hooks_sha256':digest(hooks_path),'prior_type':previous['ball_type'],
          'parameter':enter['parameter'],'flags':enter['flags'],'hook_frame':frame-1,'frame_end':frame,
          'entry_z_16_16':fixed(enter,'z'),'entry_vz_16_16':fixed(enter,'vz'),
          'halved_vz_16_16':reduced,'ground_timer':finished['timer'],
          'ground_velocity_16_16':{axis:fixed(after,'v'+axis) for axis in ('x','y')},'first_drag_frame_end':first_ground}
    return {'schema':'issd-directional-b-transition-audit/v1','rom_sha256':hashlib.sha256(rom).hexdigest(),
      'state_sha256':ground['state_sha256'],'cases':cases,
      'limitations':['Two directional inputs, one saved state and weather value 1; configured meaning of B is not proven.',
        'Hooks are before instructions in this BizHawk core; the matching frame-end state confirms the observed transition.',
        'The half-velocity threshold is a branch observation; other flags, types, weather and landing velocities are not generalized.',
        'Conversion to browser coordinates and the full pass decision remain unvalidated.',
        'Original ROM and raw capture files remain local.']}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    output=ROOT/'docs/issd-directional-b-transition-audit.json';result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8'))!=result:raise ValueError('Report differs from capture')
    else:output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print(f"OK: {len(result['cases'])} observed transitions into ground motion")
