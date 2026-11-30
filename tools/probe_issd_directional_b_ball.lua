-- Instrument an isolated replay without writing to ROM or the saved state.
-- The launcher provides the same replay and input setup to the auto probe;
-- a paired neutral run differs only by disabling the P2 action.
local output=assert(os.getenv('ISSD_BALL_WORDS_OUTPUT'))
local out=assert(io.open(output,'w'))
local function u(a)return mainmemory.read_u16_le(a)end
local hooksPath=os.getenv('ISSD_BALL_HOOKS_OUTPUT')
local hooks=hooksPath and assert(io.open(hooksPath,'w')) or nil
local transitionPath=os.getenv('ISSD_BALL_TRANSITION_OUTPUT')
local transitions=transitionPath and assert(io.open(transitionPath,'w')) or nil
local receiptPath=os.getenv('ISSD_BALL_RECEIPT_OUTPUT')
local receipt=receiptPath and assert(io.open(receiptPath,'w')) or nil
local injected=false
if receipt then
 local function reg(name)local ok,v=pcall(emu.getregister,name);return ok and type(v)=='number' and v or -1 end
 local priorityMode=os.getenv('ISSD_RECEIPT_PRIORITY_TEST')
 local priorityTest=priorityMode=='1' or priorityMode=='2'
 assert(not priorityMode or priorityTest,'Unknown priority test')
 assert(not priorityTest or os.getenv('ISSD_AUTO_REPLAY_STATE'),'Priority test requires an isolated replay')
 receipt:write('{"type":"session_start","schema":"issd-directional-b-receipt-hooks/v1"}\n')
 local function record(kind,site)
  local frame=emu.framecount();if frame<4275 or frame>4320 then return end
  local d=reg('D');local valid=d>=0x500 and d<=0x1a00 and d%0x100==0
  local stack=reg('S');local returnWord=stack>=0 and stack<0xffff and u(stack+1) or -1
  receipt:write(string.format('{"type":"%s","frame":%d,"site":"%s","pc":%d,"pb":%d,"d":%d,"a":%d,"x":%d,"y":%d,"carry":%d,"stack":%d,"stack_word":%d,"link_a6":%d,"ball_type":%d,"ball_x":%d,"ball_y":%d,"ball_z":%d,"actor_x":%d,"actor_y":%d,"actor_z":%d,"actor_team":%d,"actor_68":%d}\n',
   kind,frame,site,reg('PC'),reg('PB'),d,reg('A'),reg('X'),reg('Y'),reg('Flag C'),stack,returnWord,u(0xa6),u(0x430),u(0x408),u(0x40c),u(0x410),valid and u(d+8) or 0,valid and u(d+12) or 0,valid and u(d+16) or 0,valid and u(d+0x9a) or 0,valid and u(d+0x68) or 0))
 end
 for _,pair in ipairs({{0x84e8b0,'84E8B0'},{0x84e8bd,'84E8BD'},{0x84e8e4,'84E8E4'},{0x84e8e7,'84E8E7'},{0x84e8e9,'84E8E9'},{0x84e902,'84E902'},{0x84e91e,'84E91E'},
  {0x8486ef,'8486EF'},{0x84bce7,'84BCE7'},{0x84b9ec,'84B9EC'},{0x84b9f7,'84B9F7'},{0x84ba01,'84BA01'},{0x84ba6f,'84BA6F'},{0x84baa8,'84BAA8'},{0x84bab7,'84BAB7'},{0x84bafb,'84BAFB'},{0x84bb14,'84BB14'},{0x84bb3b,'84BB3B'},{0x84bb79,'84BB79'},{0x84bb84,'84BB84'},
  {0x85eece,'85EECE'},{0x85eed5,'85EED5'},{0x85eed8,'85EED8'},{0x85f8c5,'85F8C5'},{0x85f11a,'85F11A'},{0x85f192,'85F192'},{0x85f195,'85F195'}}) do
  local address,name=pair[1],pair[2];assert(event.onmemoryexecute(function()
   local actor=priorityMode=='1' and 0x1300 or 0x0f00
   local frame=priorityMode=='1' and 4286 or 4294
   if priorityTest and not injected and name=='84E8B0' and emu.framecount()==frame and reg('D')==actor and u(0xa6)==0 then
    record('intervention_before',name)
    mainmemory.write_u16_le(actor+8,(u(0x408)+10)%0x10000)
    mainmemory.write_u16_le(actor+12,(u(0x40c)+7)%0x10000)
    mainmemory.write_u16_le(actor+16,0)
    injected=true;record('intervention_after',name)
   end
   record('exec',name)
  end,address,'issd-receipt-'..name))
 end
 for _,pair in ipairs({{0x00a6,'a6-low'},{0x7e00a6,'a6-wram-low'}}) do
  local address,name=pair[1],pair[2];assert(event.onmemorywrite(function()record('write',name)end,address,'issd-receipt-'..name,'System Bus'))
 end
end
if transitions then
 transitions:write('{"type":"session_start","schema":"issd-directional-b-transition-hooks/v1"}\n')
 for _,pair in ipairs({{0x83882a,'83882A'},{0x838863,'838863'},{0x838866,'838866'},{0x838883,'838883'},{0x838941,'838941'},{0x83956e,'83956E'},{0x839240,'839240'},{0x83927b,'83927B'}}) do
  local address,name=pair[1],pair[2]
  assert(event.onmemoryexecute(function()
   local ballType=u(0x430)
   if (ballType~=1 and ballType~=2 and ballType~=12) or u(0xa6)~=0 then return end
   transitions:write(string.format('{"type":"hook","frame":%d,"site":"%s","ball_type":%d,"link_a6":%d,"weather":%d,"timer":%d,"flags":%d,"parameter":%d,"z":%d,"z_frac":%d,"vz":%d,"vz_frac":%d,"vx":%d,"vx_frac":%d,"vy":%d,"vy_frac":%d,"gravity":%d}\n',
    emu.framecount(),name,ballType,u(0xa6),u(0x1e4c),u(0x454),u(0x46e),u(0x456),u(0x410),u(0x40e),u(0x436),u(0x434),u(0x424),u(0x422),u(0x428),u(0x426),u(0x458)))
  end,address,'issd-directional-b-transition-'..name))
 end
end
if hooks then
 hooks:write('{"type":"session_start","schema":"issd-directional-b-ground-hooks/v1"}\n')
 for _,pair in ipairs({{0x839240,'839240'},{0x83924f,'83924F'},{0x839264,'839264'},{0x83927b,'83927B'},{0x83933b,'83933B'}}) do
  local address,name=pair[1],pair[2]
  assert(event.onmemoryexecute(function()
   if u(0x430)~=1 or u(0xa6)~=0 then return end
   hooks:write(string.format('{"type":"hook","frame":%d,"site":"%s","ball_type":%d,"link_a6":%d,"weather":%d,"timer":%d,"phase":%d,"vx":%d,"vx_frac":%d,"vy":%d,"vy_frac":%d}\n',
    emu.framecount(),name,u(0x430),u(0xa6),u(0x1e4c),u(0x454),u(0x418),u(0x424),u(0x422),u(0x428),u(0x426)))
  end,address,'issd-directional-b-ground-'..name))
 end
end
out:write('{"type":"session_start","schema":"issd-directional-b-ball-words/v1"}\n')
assert(event.onframeend(function()
 out:write(string.format('{"type":"frame","frame":%d,"held_p1":%d,"held_p2":%d,"actor":%d,"actor_state":%d,"actor_script":%d,"actor_direction":%d,"link_a4":%d,"link_a6":%d,"ball_type":%d,"x":%d,"x_frac":%d,"y":%d,"y_frac":%d,"z":%d,"z_frac":%d,"vx":%d,"vx_frac":%d,"vy":%d,"vy_frac":%d,"vz":%d,"vz_frac":%d,"gravity":%d}\n',
  emu.framecount(),u(0x20),u(0x22),u(0x1afc),u(0x1932),u(0x191c),u(0x192e),u(0xa4),u(0xa6),u(0x430),
  u(0x408),u(0x406),u(0x40c),u(0x40a),u(0x410),u(0x40e),u(0x424),u(0x422),u(0x428),u(0x426),u(0x436),u(0x434),u(0x458)))
end,'issd-directional-b-ball-words'))
dofile(assert(os.getenv('ISSD_AUTO_PROBE_SCRIPT')))
out:write('{"type":"session_end"}\n');out:close()
if hooks then hooks:write('{"type":"session_end"}\n');hooks:close() end
if transitions then transitions:write('{"type":"session_end"}\n');transitions:close() end
if receipt then
 if os.getenv('ISSD_RECEIPT_PRIORITY_TEST') then assert(injected,'Priority intervention was not reached') end
 receipt:write('{"type":"session_end"}\n');receipt:close()
end
client.exit()
