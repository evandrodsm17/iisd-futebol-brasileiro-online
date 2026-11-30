"""Audit native type-1 ground velocity updates after two directional-B replays."""
import argparse
import hashlib
import json
from pathlib import Path
from audit_issd_directional_b_ball_words import ROOT,ANALYSIS,digest,read_words
from audit_issd_directional_b_ball_directions import reduced

ROM=ROOT/'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc'
CODE={0x19240:'201f94a20004d654101a207b92f618203b93b528152615241522d00874309cac1b9c901b18b50e7534950eb5107536300774347436a9000095106b',
      0x1933b:'6406b524b422205c93a5009524a5029522b528b426205c93a5009528a502952660',
      0x1935c:'85008402a5001028207c93a500d00ea502c900109025c90030b002e60620a59338a90000e5028502a90000e500850060a500d015a502c90010b007e6066400640260c90030b002e60646006602a5008508a502850a4600',
      0x0a6d7:'08000c000600'}

def fixed(row,key):
    value=(row[key]<<16)|row[key+'_frac']
    return value-0x100000000 if value&0x80000000 else value

def build():
    rom=ROM.read_bytes();header=len(rom)%0x8000
    if header not in (0,512):raise ValueError('Unexpected ROM header')
    rom=rom[header:]
    for offset,expected in CODE.items():
        if rom[offset:offset+len(bytes.fromhex(expected))]!=bytes.fromhex(expected):raise ValueError(f'Unexpected ROM bytes at {offset:x}')
    earlier=json.loads((ROOT/'docs/issd-directional-b-ball-directions-audit.json').read_text(encoding='utf8'))
    result={}
    for direction in ('UpRight','DownLeft'):
        folder=ANALYSIS/'directional-b-ground'/direction
        words_path=folder/'words.jsonl';hooks_path=folder/'ground-hooks.jsonl'
        if digest(words_path)!=earlier['cases'][direction]['action_words_sha256']:raise ValueError(f'Replay differs: {direction}')
        words=read_words(words_path)
        events=[json.loads(line) for line in hooks_path.read_text(encoding='utf8').splitlines() if line.strip()]
        if events[0].get('schema')!='issd-directional-b-ground-hooks/v1' or events[-1].get('type')!='session_end':raise ValueError('Incomplete hook capture')
        events=[event for event in events if event.get('type')=='hook'];updates=[]
        for index,event in enumerate(events):
            if event['site']!='83924F':continue
            same=[item for item in events if item['frame']==event['frame']]
            sites=[item['site'] for item in same]
            if sites!=['839240','83927B','83924F','83933B','839264']:raise ValueError(f'Unexpected hook sequence: {direction}')
            before,after=same[2],same[4]
            if before['weather']!=1 or before['timer']!=12 or before['ball_type']!=1 or before['link_a6']!=0:raise ValueError('Unexpected ground state')
            before_v={axis:fixed(before,'v'+axis) for axis in ('x','y')}
            after_v={axis:fixed(after,'v'+axis) for axis in ('x','y')}
            if any(after_v[axis]!=reduced(before_v[axis]) for axis in ('x','y')):raise ValueError('Unexpected drag result')
            following=words[event['frame']+1]
            if any(fixed(following,'v'+axis)!=after_v[axis] for axis in ('x','y')):raise ValueError('Frame-end velocity differs')
            updates.append({'hook_frame':event['frame'],'frame_end':event['frame']+1,'timer':before['timer'],
                            'before':before_v,'after':after_v})
        if not updates or any(b['hook_frame']-a['hook_frame']!=13 for a,b in zip(updates,updates[1:])):raise ValueError('Unexpected update interval')
        result[direction]={'words_sha256':digest(words_path),'hooks_sha256':digest(hooks_path),'updates':updates}
    return {'schema':'issd-directional-b-ground-audit/v1','rom_sha256':hashlib.sha256(rom).hexdigest(),
      'state_sha256':earlier['state_sha256'],'weather':1,'timer_reset':12,'interval_frames':13,
      'rom_offsets':{f'{offset:06x}':len(bytes.fromhex(code)) for offset,code in CODE.items()},'cases':result,
      'limitations':['Two directions, one saved state and weather value 1; B is not proven to be a normal pass in every context.',
       'Hooks occur before instructions in this BizHawk core; matching frame-end values corroborate the observed writes.',
       'Other weather, thresholds, bounce paths, receiver selection and native-to-web scaling remain unvalidated.',
       'The native ground phase begins after airborne motion; browser passes currently start on the ground.',
       'Original ROM and raw capture files remain local.']}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--check',action='store_true');args=parser.parse_args()
    output=ROOT/'docs/issd-directional-b-ground-audit.json';result=build()
    if args.check:
        if json.loads(output.read_text(encoding='utf8'))!=result:raise ValueError('Report differs from capture')
    else:output.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
    print(f"OK: {sum(len(case['updates']) for case in result['cases'].values())} native ground velocity updates")
