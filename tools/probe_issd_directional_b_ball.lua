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
client.exit()
