-- Instrument an isolated replay without writing to ROM or the saved state.
-- The launcher provides the same replay and input setup to the auto probe;
-- a paired neutral run differs only by disabling the P2 action.
local output=assert(os.getenv('ISSD_BALL_WORDS_OUTPUT'))
local out=assert(io.open(output,'w'))
local function u(a)return mainmemory.read_u16_le(a)end
out:write('{"type":"session_start","schema":"issd-directional-b-ball-words/v1"}\n')
assert(event.onframeend(function()
 out:write(string.format('{"type":"frame","frame":%d,"held_p1":%d,"held_p2":%d,"actor":%d,"actor_state":%d,"actor_script":%d,"actor_direction":%d,"link_a4":%d,"link_a6":%d,"ball_type":%d,"x":%d,"x_frac":%d,"y":%d,"y_frac":%d,"z":%d,"z_frac":%d,"vx":%d,"vx_frac":%d,"vy":%d,"vy_frac":%d,"vz":%d,"vz_frac":%d,"gravity":%d}\n',
  emu.framecount(),u(0x20),u(0x22),u(0x1afc),u(0x1932),u(0x191c),u(0x192e),u(0xa4),u(0xa6),u(0x430),
  u(0x408),u(0x406),u(0x40c),u(0x40a),u(0x410),u(0x40e),u(0x424),u(0x422),u(0x428),u(0x426),u(0x436),u(0x434),u(0x458)))
end,'issd-directional-b-ball-words'))
dofile(assert(os.getenv('ISSD_AUTO_PROBE_SCRIPT')))
out:write('{"type":"session_end"}\n');out:close();client.exit()
