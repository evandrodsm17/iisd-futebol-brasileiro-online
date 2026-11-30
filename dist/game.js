import {teamDefendsLeft} from './match-sides.mjs';
import { contextualPassAction } from './contextual-pass.mjs';
import {setupOnlineLobby} from './online-lobby.mjs';
import { resizeField } from './native-field.mjs';
import { BALL_SPRITE_PATH, BALL_SOURCE_SIZE, INDICATOR_ARROW_BLUE_PATH, INDICATOR_ARROW_RED_PATH, drawPlayerIndicator, readIndicatorMode, saveIndicatorMode } from './ball-indicator.mjs';
import { createSimulationClock } from './simulation-clock.mjs';
import { decrementMatchBcd } from './match-clock.mjs';
import { createActionQueue } from './simulation-input.mjs';
import { captureInputFrame, inputAxes } from './input-frame.mjs';
import { dispatchTeamInputs, moveTeamInputs } from './team-inputs.mjs';
import { advanceOnlineBall, resolveOnlineFieldExit } from './online-ball.mjs';
import { resolveOnlineGoalkeeperShot } from './online-goalkeeper.mjs';
import { onlineOutfieldTarget } from './online-team-ai.mjs';
import { beginThrowIn, advanceThrowIn } from './throw-in.mjs';
import { DEFAULT_BINDINGS, CONTROL_LABELS, loadBindings, saveBindings, assignBinding, keyLabel, actionForCode } from './control-bindings.mjs';
import { ACTIONS, ACTION_FRAME, actionFrame, durationInTicks, directionForAction, actionAssetPath, screenDirectionForVector } from './action-visual.mjs';
import { moveFixed } from './fixed-motion.mjs';
import { passDirection } from './pass-direction.mjs';
import { PASS_FRICTION, choosePassTarget, planGroundPass } from './pass-model.mjs';
import { planShot, planCpuShotVertical, advanceShotAirborne } from './shot-model.mjs';
import { goalkeeperHome, goalkeeperShotContact, applyGoalkeeperShotContact, predictGoalkeeperShot, settleHeldGoalkeeperBall, releaseHeldGoalkeeperPass, slowKeeperThrowOnBounce } from './goalkeeper-model.mjs';
import { loadKeeperDive } from './native-keeper-dive.mjs';
import { createPitchView } from './pitch-view.mjs';
import { DRIBBLE, ballFootTarget, settleDribble } from './dribble-contact.mjs';
import { pickupPlayer, applyGroundPickup, collectAirborneThrow, collectAirborneKeeperPass } from './ball-contact.mjs';
import { approachMovement } from './movement-profile.mjs';
import { loadContent } from './editor/content-storage.mjs';
import { applyRomOverrides, loadRomOverrides } from './editor/rom-overrides.mjs';
import { applyTransfers, applyLineups, loadTransfers, loadLineups } from './editor/roster-layout.mjs';
import { customCatalogTeams, customStadiums, validateContentPackage } from './editor/content-model.mjs';
import { loadDynamicLocomotion } from './native-dynamic-locomotion.mjs';
import { loadDescriptorLocomotion } from './native-descriptor-locomotion.mjs';
import { loadRuntimeBody } from './native-runtime-body.mjs';
import { loadIdleRenderer } from './native-idle.mjs';
import { loadGoalkeeperLocomotion } from './native-goalkeeper-locomotion.mjs';
import { loadNativePassBody } from './native-pass-body.mjs';
import { loadNativeShotBody } from './native-shot-body.mjs';
import { loadNativeSlideBody } from './native-slide-body.mjs';
import { loadNativeThrowBody, loadNativeReceiptBody } from './native-throwin-body.mjs';
import { canShowCapturedReceipt, canShowContestedReceipt } from './throwin-receipt-visual.mjs';
import { loadNativeContestedReceiptBody } from './native-contested-receipt-body.mjs';
import { loadNativeFallBody } from './native-fall-body.mjs';
import { beginCapturedTackleFall, isFallen, stopFallenPlayers } from './tackle-reaction.mjs';
import { browserSlidePlayerOverlap } from './native-slide-player-overlap.mjs';
import { resolvePlayerContacts } from './player-contact.mjs';
import { classifyFieldExitWithTime } from './field-events.mjs';
import { canStealBall, resolveActiveSlides, beginSlideFall, SLIDE_WINDOW_TICKS } from './ball-steal.mjs';
import { planRestart, shouldCpuShoot, shouldCpuClear, chooseCpuChallenger, assignmentsAfterPickup, chooseCpuPassReceiver, planCpuKeeperDistribution, matchStarters, chooseControlledNearBall, isHumanControlled } from './match-flow.mjs';
let dynamicLocomotion=null;
let descriptorLocomotion=null;
let runtimeBody=null;
let idleRenderer=null;
let idleRendererFailed=false;
let goalkeeperLocomotion=null;
let keeperDive=null;
loadKeeperDive().then(result=>{keeperDive=result;}).catch(()=>{});
let nativePassBody=null;
let nativeShotBody=null;
let nativeSlideBody=null;
let nativeThrowBody=null;
let nativeReceiptBody=null;
let nativeContestedReceiptBody=null;
loadNativeContestedReceiptBody().then(result=>{nativeContestedReceiptBody=result;}).catch(()=>{});
loadNativeReceiptBody().then(result=>{nativeReceiptBody=result;}).catch(()=>{});
loadNativeThrowBody().then(result=>{nativeThrowBody=result;}).catch(()=>{});
let nativeFallBody=null;
loadNativeFallBody().then(result=>{nativeFallBody=result;}).catch(()=>{});
loadNativeSlideBody().then(result=>{nativeSlideBody=result;}).catch(()=>{});
loadNativePassBody().then(result=>{nativePassBody=result;}).catch(()=>{});
loadNativeShotBody().then(result=>{nativeShotBody=result;}).catch(()=>{});
loadDynamicLocomotion().then(result=>{dynamicLocomotion=result;}).catch(()=>{});
loadDescriptorLocomotion().then(result=>{descriptorLocomotion=result;}).catch(()=>{});
loadRuntimeBody().then(result=>{runtimeBody=result;}).catch(()=>{});
loadIdleRenderer().then(result=>{idleRenderer=result;renderKitPreviews();}).catch(()=>{idleRendererFailed=true;renderKitPreviews();});
loadGoalkeeperLocomotion().then(result=>{goalkeeperLocomotion=result;}).catch(()=>{});
const actionQueue = createActionQueue();
const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
// Physics and camera stay in the same logical coordinates at every resolution.
const W = 1280, H = 720;
function resizeGameBuffer() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  // 3840×2160 is the maximum backing store; retain at least the legacy size.
  const scale = Math.max(1, Math.min(3, rect.width * (window.devicePixelRatio || 1) / W));
  const width = Math.round(W * scale), height = Math.round(H * scale);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
}
new ResizeObserver(resizeGameBuffer).observe(canvas);
window.addEventListener('resize', resizeGameBuffer);
const stadiumImage = new Image();
const ballSprite = new Image();
ballSprite.src = BALL_SPRITE_PATH;
const controlledArrowBlueSprite = new Image();
controlledArrowBlueSprite.src = INDICATOR_ARROW_BLUE_PATH;
const controlledArrowRedSprite = new Image();
controlledArrowRedSprite.src = INDICATOR_ARROW_RED_PATH;
let indicatorMode = readIndicatorMode();
// The USA ROM initialises Open Game with Stadium USA (layout 1).
stadiumImage.src = './assets/issd/stadium/layout-1.png';
let stadiumCrop = { x: 48, y: 80, w: 2688, h: 848 };
let projectionEnabled=true;
const keys = new Set();
let bindings = loadBindings();
const actionImages = new Map();
function getActionImage(kind, dir) { const path = actionAssetPath(kind,dir); if (!path) return null; if(!actionImages.has(path)){const img=new Image();img.src=path;actionImages.set(path,img);}return actionImages.get(path); }
for (const direction of ACTIONS.shot.directions) getActionImage('shot',direction);
function startActionVisual(actor, kind, screenDirection) {delete actor.receiptVisual;const screen=screenDirection ?? actor.facingDirection ?? (actor.team===0?2:6);const request={team:selectedTeamIds[actor.team],kit:selectedKits[actor.team],appearance:actor.roster?.appearance,position:actor.roster?.position,screenDirection:screen,shirtNumber:actor.roster?.shirt_number,palette:rosterTeam(actor.team)?.kit?.[selectedKits[actor.team]]?.sprite_palette};const nativePass=kind==='pass'&&!!nativePassBody?.supports(request),nativeShot=kind==='shot'&&typeof nativeShotBody!=='undefined'&&!!nativeShotBody?.supports(request);actor.actionVisual={kind,dir:directionForAction(kind,screen),screenDirection:screen,started:simulationTick,nativePass,nativeShot,request};}
function startTackleFall(victim) {const screen=victim.facingDirection,request={team:selectedTeamIds[victim.team],kit:selectedKits[victim.team],skin:victim.roster?.appearance?.skin_tone,shirtNumber:victim.roster?.shirt_number,screenDirection:screen,palette:rosterTeam(victim.team)?.kit?.[selectedKits[victim.team]]?.sprite_palette};return beginCapturedTackleFall(victim,simulationTick,nativeFallBody,request,nativeSlideBody?.referenceHeight(screen));}

const blueScore = document.querySelector('#blue-score');
const redScore = document.querySelector('#red-score');
const blueTeamName = document.querySelector('#blue-team-name');
const redTeamName = document.querySelector('#red-team-name');
const teamFlags = [document.querySelector('#blue-team-flag'), document.querySelector('#red-team-flag')];
const clock = document.querySelector('#clock');
const toast = document.querySelector('#goal-toast');
const blueTeamSelect = document.querySelector('#blue-team-select');
const redTeamSelect = document.querySelector('#red-team-select');
const blueKitSelect = document.querySelector('#blue-kit-select');
const redKitSelect = document.querySelector('#red-kit-select');
const stadiumSelect = document.querySelector('#stadium-select');
const matchOptions = document.querySelector('#match-options');
const matchOptionsNotice = document.querySelector('#match-options-notice');
const kitNotice = document.querySelector('#kit-notice');
const lineups = document.querySelector('#lineups');
const catalogStatus = document.querySelector('#catalog-status');
const modeMenu = document.querySelector('#mode-menu');
const modeDescription = document.querySelector('#mode-description');
const modeNotice = document.querySelector('#mode-notice');
const confirmMode = document.querySelector('#confirm-mode');
const startMatch = document.querySelector('#start-match');
const returnMenu = document.querySelector('#return-menu');
const controlsPanel = document.querySelector('#keyboard-controls');
const indicatorSelect = document.querySelector('#player-indicator-mode');
if(indicatorSelect){indicatorSelect.value=indicatorMode;indicatorSelect.addEventListener('change',()=>{indicatorMode=indicatorSelect.value;saveIndicatorMode(indicatorMode);});}
const controlsGrid = document.querySelector('#controls-grid');
const controlsStatus = document.querySelector('#controls-status');
const controlsToggle = document.querySelector('#controls-toggle');
const controlsReset = document.querySelector('#controls-reset');
let waitingForBinding = null;
function updateControlsUI(){if(!controlsGrid)return; controlsGrid.replaceChildren(...Object.entries(CONTROL_LABELS).map(([id,title])=>{const row=document.createElement('div');row.className='control-binding';const label=document.createElement('span');label.textContent=title;const button=document.createElement('button');button.type='button';button.textContent=waitingForBinding===id?'Pressione uma tecla…':keyLabel(bindings[id]);button.addEventListener('click',()=>{waitingForBinding=id;updateControlsUI();controlsStatus.textContent='Pressione a nova tecla ou Esc para cancelar.';});row.append(label,button);return row;}));const note=document.querySelector('.hud-note');if(note)note.textContent='Mover: '+['up','left','down','right'].map(id=>keyLabel(bindings[id])).join('/')+' · Correr: '+keyLabel(bindings.run)+' · Chutar: '+keyLabel(bindings.shot)+' · Chute alto: '+keyLabel(bindings.run)+' + '+keyLabel(bindings.shot)+' · Passe / desarme: '+keyLabel(bindings.pass)+' · Passe enfiado: '+keyLabel(bindings.through)+' (em breve) · Cruzar: '+keyLabel(bindings.cross)+' (em breve) · Desarmar: '+keyLabel(bindings.press)+' · Trocar: '+keyLabel(bindings.switch)+' · Lateral: direção + '+keyLabel(bindings.pass)+' ou '+keyLabel(bindings.shot);}
controlsToggle?.addEventListener('click',()=>{controlsPanel.hidden=!controlsPanel.hidden;if(!controlsPanel.hidden)updateControlsUI();});
controlsReset?.addEventListener('click',()=>{bindings={...DEFAULT_BINDINGS};saveBindings(bindings);waitingForBinding=null;keys.clear();actionQueue.clear();updateControlsUI();controlsStatus.textContent='Controles restaurados.';});
updateControlsUI();

// The player sheets are decoded from the local ISS Deluxe ROM extraction.
// Their artwork is shared; their 16-colour OBJ palettes are team/kit-specific.
// Direction used by the Canvas is clockwise: up, up-right, right, down-right,
// down, down-left, left, up-left.  The ROM locomotion pointer tables use a
// different order.  Keep the conversion explicit: the PNG suffix is the ROM
// table index, never the Canvas direction index.
const romSheetIndexByScreenDirection = [6, 7, 0, 1, 2, 3, 4, 5];
const fallbackByRomSheetIndex = ['side', 'diagonaldown', 'down', 'diagonaldown', 'side', 'diagonalup', 'up', 'diagonalup'];
const playerSheetCache = new Map();
// Every catalogue team has an exported OAM sheet for both ROM kit palettes.
// Keep the membership explicit so a missing future export falls back to the
// older generic sheet instead of requesting an invented asset path.
const oamMotionTeams = new Set(Array.from({ length: 36 }, (_, teamId) => teamId));
function playerSheet(team, direction) {
  const selectedId = selectedTeamIds[team];
  const teamId = typeof selectedId === 'number' ? selectedId : 30; // temporary ROM sprite fallback for custom clubs
  const kit = typeof selectedId === 'number' ? selectedKits[team] : 'home';
  const key = `${teamId}/${kit}/${direction.motion ?? direction}/${direction.index ?? direction}`;
  if (!playerSheetCache.has(key)) {
    const image = new Image();
    // There is no validated idle sheet yet. Keep the still fallback isolated
    // from the future $82:D6DB composition instead of requesting an invented
    // asset path.
    const sourceMotion = direction.motion === 'idle' ? 'walking' : (direction.motion ?? direction);
    image.src = oamMotionTeams.has(teamId)
      ? `./assets/issd/oam-teams/${String(teamId).padStart(2, '0')}/${kit}/${sourceMotion}-${direction.index}.png`
      : `./assets/issd/teams/${String(teamId).padStart(2, '0')}/${kit}/issd-player-${direction.fallback}.png`;
    playerSheetCache.set(key, image);
  }
  return playerSheetCache.get(key);
}

const field = { x: 65, y: 52, w: 1150, h: 523, goalW: 62, goalH: 168 };
let fieldMidX = field.x + field.w / 2;
let fieldMidY = field.y + field.h / 2;
let score = [0, 0], elapsed = 0, last = performance.now(), resetAt = 0;
let simulationTick = 0;
function simulationNow() { return simulationTick * (1000 / 60); }
let matchClockBcd = 0x0500, matchClockFrames = 0, matchPeriod = 0, matchFinished = false;
let clockInitialBcdByGameTime = [0x0300, 0x0500, 0x0700];
let extraClockBcdByGameTime = [0x0100, 0x0300, 0x0300];
function fromBcd(byte) { return ((byte >> 4) * 10) + (byte & 0x0f); }
function renderClock() {
  const minutes = fromBcd((matchClockBcd >> 8) & 0xff);
  const seconds = fromBcd(matchClockBcd & 0xff);
  clock.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  document.querySelector('.match-clock span').textContent = ['1º TEMPO', '2º TEMPO', '1ª PRORROGAÇÃO', '2ª PRORROGAÇÃO'][matchPeriod];
}
function initializeMatchClock(extra = false) {
  // CODE_83:B02C clears $00A8, selecting the first (zero) table at A4:A4926F.
  // Regulation uses the first table; extra periods use the nonzero table.
  const setting = selectedMatchSettings.game_time;
  matchClockBcd = clockInitialBcdByGameTime[setting] ?? clockInitialBcdByGameTime[1];
  if (extra) matchClockBcd = extraClockBcdByGameTime[setting] ?? extraClockBcdByGameTime[1];
  matchClockFrames = 0;
  renderClock();
}
function advanceMatchClock(dt) {
  // The ROM's eligible-frame gates are not fully mapped in the browser.
  if (matchClockBcd > 0) {
    matchClockFrames += dt * 60;
    while (matchClockFrames >= 60 && matchClockBcd > 0) {
      matchClockBcd = decrementMatchBcd(matchClockBcd);
      matchClockFrames -= 60;
    }
  }
  if (matchClockBcd === 0 && matchPeriod === 0) {
    startSecondHalf();
    return true;
  }
  if (matchClockBcd === 0 && !matchFinished) {
    if (matchPeriod === 1 && score[0] === score[1]) startExtraPeriod(2);
    else if (matchPeriod === 2) startExtraPeriod(3);
    else finishRegulation();
    return true;
  }
  renderClock();
  return false;
}
function finishRegulation() {
  matchFinished = true;
  players.forEach(p => { p.vx = p.vy = 0; });
  ball.vx = ball.vy = ball.vz = 0;
  actionQueue.clear();
  renderClock();
  const tied = score[0] === score[1];
  document.querySelector('.hud-note').textContent = tied
    ? 'FIM DA PRORROGAÇÃO · EMPATE · DISPUTA DE PÊNALTIS AINDA NÃO DISPONÍVEL'
    : 'FIM DE JOGO · RESULTADO FINAL NO PLACAR · USE SAIR PARA VOLTAR AO MENU';
}
function startExtraPeriod(period) {
  matchPeriod = period;
  field.teamsSwapped = period % 2 === 1;
  [rosterTeam(0), rosterTeam(1)].forEach(applyFormation);
  initializeMatchClock(true);
  reset(period % 2);
  toast.textContent = period === 2 ? '1ª PRORROGAÇÃO' : '2ª PRORROGAÇÃO';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 1100);
}
function startSecondHalf() {
  matchPeriod = 1;
  field.teamsSwapped = true;
  [rosterTeam(0), rosterTeam(1)].forEach(applyFormation);
  initializeMatchClock();
  reset(1);
  toast.textContent = '2º TEMPO';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 1100);
}
const player = { x: 490, y: 370, homeX: 490, homeY: 370, vx: 0, vy: 0, team: 0, controlled: true, number: 10 };
// The ROM models the ball as an independent fixed-point actor.  These Canvas
// values are a navigable placeholder only; they are not yet a recovered ROM
// trajectory, collision or bounce implementation.
const ball = { x: 502, y: 375, z: 0, vx: 0, vy: 0, vz: 0, gravity: .125, owner: player, r: 9 };
// Simulation radii stay in world units. Rendering uses the same source-space
// scale for every actor so a player cannot visually dwarf a goal from the ROM
// stadium scene.
const actorVisual = {
  player: { w: 28, h: 38, offsetX: -14, offsetY: -29, shadowX: 10, shadowY: 4, controlRing: 11 },
  ball: { r: 4.2, patch: 1.3, shadowX: 4.8, shadowY: 2.1 },
};
let humanAssignments = new Map([[0,player]]);
let controlled = player, lastKick = 0, lastTackle = [0,0], lastTouchTeam = 0;
let throwIn = null;
let trackedOwner = null, ownerSince = 0;

// The native match buffer is 256×224. It is presented as a 4:3 image on a
// television, so the reference profile keeps that window centred in the web
// canvas. "widescreen" is deliberately isolated as an enhancement: it must
// never become the source for match rules or camera calibration.
const cameraProfiles = {
  reference: {
    viewport: { x: (W - H * 4 / 3) / 2, y: 0, w: H * 4 / 3, h: H },
    zoom: 1.58,
    followRate: 5.5,
  },
  widescreen: {
    viewport: { x: 0, y: 0, w: W, h: H },
    zoom: 1.58,
    followRate: 5.5,
  },
};
let cameraMode = 'widescreen';
const camera = { x: fieldMidX, y: fieldMidY, zoom: cameraProfiles.reference.zoom };

const base = [
  [205, 190],[285, 480],[390, 250],[390, 520],[520, 330],[640, 200],[670, 510],[790, 310],[850, 480],[1000, 270],[1040, 450],
  [1010, 190],[930, 480],[830, 250],[820, 525],[700, 335],[570, 205],[570, 515],[445, 300],[385, 475],[260, 265],[210, 455]
];
const players = base.map((p, i) => i === 0 ? player : ({ x:p[0], y:p[1], homeX:p[0], homeY:p[1], team:i < 11 ? 0 : 1, number:(i % 11)+1, controlled:false, phase:i*.7 }));
let catalog = null;
let selectedTeamIds = [30, 2]; // Brazil × England: real ROM team IDs.
let contentPackage = null;
const editorAssetUrls = new Map();
function editorAssetUrl(path) { return editorAssetUrls.get(path) || null; }
function customTeam(id) { return typeof id === 'string' && id.startsWith('custom:'); }
function catalogNotice() { return `${catalog.teams.length} equipes · ${catalog.teams.reduce((sum, team) => sum + team.players.length, 0)} atletas · ROM + conteúdo local`; }
async function loadEditorPackage() {
  try {
    const saved = await loadContent();
    if (!saved?.package) return;
    validateContentPackage(saved.package);
    contentPackage = saved.package;
    for (const [path,blob] of Object.entries(saved.images || {})) if (blob instanceof Blob) editorAssetUrls.set(path,URL.createObjectURL(blob));
  } catch(error) { console.warn('Conteúdo local indisponível',error); }
}
let selectedKits = ['home', 'away'];
let selectedStadiumId = 1;
function pitchView(){return createPitchView({enabled:projectionEnabled,layout:selectedStadiumId,field,crop:stadiumCrop,imageReady:stadiumImage.complete&&stadiumImage.naturalWidth>0});}
function worldToScreenVector(actor,x,y){return pitchView().vector(x,y,actor);}
function screenToWorldVector(actor,x,y){return pitchView().input(x,y,actor);}
const selectedMatchSettings = { game_level: 2, game_time: 1, fouls: 0, yellow_cards: 0, offside: 0, overtime: 0, time_of_day: 0, weather: 1, referee: 0 };
let stadiumLayouts = [];
let selectedMode = 'open-game';
let gameStarted = false;
let selectionSide = 0;
let selectedGroup = 5;
let onlineSelectionActive=false,onlineSelectionPrevious=null,onlineRoomState=null;
const flagIds = {
  Italy:'italy', Holland:'holland', England:'england', Norway:'norway', Spain:'spain', Ireland:'ireland', Portugal:'portugal', Denmark:'denmark', Germany:'germany', France:'france', Belgium:'belgium', Sweden:'sweden', Romania:'romania', Bulgaria:'bulgaria', Russia:'russia', Swiss:'swiss', Greece:'greece', Croatia:'croatia', Austria:'austria', Wales:'wales', Scotland:'scotland', 'N.Ireland':'northern-ireland', 'Czech Rep.':'czech-republic', Poland:'poland', Japan:'japan', 'S.Korea':'south-korea', Turkey:'turkey', Nigeria:'nigeria', Cameroon:'cameroon', Morocco:'morocco', Brazil:'brazil', Argentina:'argentina', Columbia:'columbia', Mexico:'mexico', 'U.S.A':'usa', Uruguay:'uruguay',
};
// These role bases are the three lines used by ISSD.  The per-player depth
// and width values come directly from each team's 31-byte formation record.
// The scales are a world projection; camera profiles only decide how much of
// that same world is visible.
const formationRoleDepth = { 1: 26, 5: 20, 2: 0, 6: -6, 3: -28 };
const formationProjection = { depth: 8, width: 6.6 };
const modeDetails = {
  online: ['SALA ONLINE', 'Crie ou entre em uma sala experimental para dois participantes.', true],
  'open-game': ['NOVO JOGO', 'Partida de exibição com seleção de equipes e regras.', true],
  'international-cup': ['COPA DO MUNDO', 'Torneio internacional da ROM. A estrutura de fases será conectada depois da partida-base.', false],
  'world-series': ['LIGA', 'Temporada longa contra as principais seleções. O calendário original ainda está sendo modelado.', false],
  training: ['TREINO', 'Treinos de drible, chute, escanteio e defesa. Rota identificada, conteúdo ainda não iniciado.', false],
  scenario: ['CENÁRIOS', 'Cenários históricos com condição de recuperação. Dados de cada cenário ainda serão extraídos.', false],
  'penalty-kick': ['PÊNALTIS', 'Competição de pênaltis. Rota identificada, regras de goleiro ainda pendentes.', false],
  options: ['OPÇÕES', 'Tempo, nível, faltas e áudio: serão incorporados à configuração de partida.', false],
  editor: ['MODO DE EDIÇÃO', 'Crie e edite clubes, jogadores, uniformes e estádios neste dispositivo.', true],
};

function optionLabel(team) { return team.custom ? `[PERSONALIZADO] ${team.name}` : `${String(team.id + 1).padStart(2, '0')} · ${team.name}`; }
function applySelectedStadium() {
  const stadium = stadiumLayouts.find(layout => layout.id === selectedStadiumId);
  if (!stadium) return;
  resizeField(field, Number.isInteger(stadium.layout_id) ? stadium.layout_id : selectedStadiumId, [...players, ball, camera]);
  fieldMidX = field.x + field.w / 2;
  fieldMidY = field.y + field.h / 2;
  stadiumCrop = stadium.crop;
  stadiumImage.src = stadium.asset;
  stadiumSelect.value = String(stadium.id);
}
async function loadStadiumLayouts() {
  try {
    const response = await fetch('./data/issd-stadium-layouts.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload.layouts) || payload.layouts.length !== 8) throw new Error('manifesto de estádio inválido');
    stadiumLayouts = payload.layouts;
    if (contentPackage) stadiumLayouts = [...stadiumLayouts,...customStadiums(contentPackage,payload.layouts,editorAssetUrl)];
    stadiumSelect.replaceChildren(...stadiumLayouts.map(layout => new Option(layout.name.toUpperCase(), layout.id, false, layout.id === selectedStadiumId)));
    stadiumSelect.addEventListener('change', () => { selectedStadiumId = stadiumSelect.value.startsWith('custom:') ? stadiumSelect.value : Number(stadiumSelect.value); applySelectedStadium(); });
    applySelectedStadium();
  } catch (error) {
    stadiumSelect.disabled = true;
    console.error('ISSD stadium manifest failed to load', error);
  }
}
const settingLabels = { game_level:'NÍVEL', game_time:'TEMPO', fouls:'FALTAS', yellow_cards:'CARTÕES', offside:'IMPEDIMENTO', overtime:'PRORROGAÇÃO', time_of_day:'HORÁRIO', weather:'CLIMA', referee:'ÁRBITRO' };
function settingEntries(setting,key) { if(key==='fouls')return [[0,'ATIVADAS'],[1,'DESATIVADAS']];return Array.isArray(setting.values) ? setting.values.map(value=>[value,String(value)]) : Object.entries(setting.values); }
async function loadMatchOptions() {
  try {
    const response = await fetch('./data/issd-match-settings.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    matchOptions.replaceChildren(...Object.entries(settingLabels).map(([key,label]) => {
      const select = document.createElement('select'); select.setAttribute('aria-label', label);
      select.replaceChildren(...settingEntries(payload.settings[key],key).map(([value,text]) => new Option(text, value, false, Number(value) === selectedMatchSettings[key])));
      select.addEventListener('change', () => { selectedMatchSettings[key] = Number(select.value); });
      const wrapper = document.createElement('label'); wrapper.append(label, select); return wrapper;
    }));
    matchOptionsNotice.textContent = 'OPÇÕES DA ROM REGISTRADAS — EFEITOS DE REGRAS AINDA DEPENDEM DO MOTOR FIEL.';
  } catch (error) { matchOptions.hidden = true; matchOptionsNotice.textContent = 'OPÇÕES DA ROM INDISPONÍVEIS.'; console.error('ISSD match settings failed to load', error); }
}
function rosterTeam(side) { return catalog?.teams.find(team => team.id === selectedTeamIds[side]) ?? null; }
// Six teams per original catalog page. Labels are UI groupings; only the
// Americas page order has been checked against the supplied reference image.
function teamGroups() {
  const labels = ['EUROPA 1', 'EUROPA 2', 'EUROPA 3', 'EUROPA 4', 'ÁSIA / ÁFRICA', 'AMÉRICAS'];
  const original = catalog.teams.filter(team => !team.custom);
  const groups = labels.map((label, i) => ({label, teams: original.slice(i * 6, i * 6 + 6)}));
  const custom = catalog.teams.filter(team => team.custom);
  for(let i=0;i<custom.length;i+=6) groups.push({label:`CLUBES PERSONALIZADOS ${Math.floor(i/6)+1}`, teams:custom.slice(i,i+6)});
  return groups;
}
function teamFlagUrl(team) {
  if (team.custom) return team.crest ? editorAssetUrl(team.crest) : null;
  return flagIds[team.name] ? `./assets/issd/flags/${flagIds[team.name]}.png` : null;
}
function renderTeamSelection() {
  if (!catalog) return;
  const groups = teamGroups(); selectedGroup = (selectedGroup + groups.length) % groups.length;
  document.querySelector('#group-name').textContent = groups[selectedGroup].label;
  [0,1].forEach(side => {
    document.querySelector(side ? '#select-red' : '#select-blue').setAttribute('aria-pressed', String(side === selectionSide));
    const team = rosterTeam(side), target = document.querySelector(side ? '#chosen-red' : '#chosen-blue');
    target.replaceChildren();
    if (!team) {if(onlineSelectionActive)target.textContent='AGUARDANDO ESCOLHA';return;}
    const flagUrl = teamFlagUrl(team);
    if (flagUrl) { const flag=document.createElement('img'); flag.src=flagUrl; flag.alt=''; target.append(flag); }
    const name=document.createElement('span'); name.textContent=team.name; target.append(name);
  });
  const grid = document.querySelector('#team-grid');
  grid.replaceChildren(...groups[selectedGroup].teams.map(team => {
    const button=document.createElement('button'); button.type='button'; button.className='team-tile';
    button.setAttribute('aria-pressed',String(team.id === selectedTeamIds[selectionSide]));
    const url=teamFlagUrl(team);
    if(url){const img=document.createElement('img');img.src=url;img.alt='';button.append(img);}
    else {const placeholder=document.createElement('span');placeholder.className='flag-placeholder';placeholder.textContent='★';button.append(placeholder);}
    const name=document.createElement('span');name.textContent=team.name;button.append(name);
    button.addEventListener('click',()=>{
      const side=selectionSide,select=side ? redTeamSelect : blueTeamSelect;
      if(onlineSelectionActive){onlineLobby.setSelection(team.id,selectedKits[side]);return;}
      select.value=String(team.id);select.dispatchEvent(new Event('change'));
      if(side===0)selectionSide=1;
      renderTeamSelection();
    });
    return button;
  }));
}
function renderKitPreviews() {
  if (!catalog) return;
  [0,1].forEach(side => {
    const team=rosterTeam(side), prefix=side?'red':'blue';
    const canvas=document.querySelector(`#${prefix}-kit-preview`), status=document.querySelector(`#${prefix}-preview-status`);
    document.querySelector(`#${prefix}-kit-team`).textContent=team?.name ?? '';
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
    const player=team?.players.find(member=>member.position!=='GK');
    let frame=null;
    try { if(idleRenderer && team && player) frame=idleRenderer.frame({team:team.id,kit:selectedKits[side],direction:2,appearance:player.appearance,position:player.position,palette:team.kit?.[selectedKits[side]]?.sprite_palette}); }
    catch(error) { console.warn('Prévia de uniforme indisponível',error); }
    status.textContent=frame?'':(idleRenderer || idleRendererFailed?'Prévia indisponível para esta equipe.':'Carregando prévia local…');
    if(frame){ctx.imageSmoothingEnabled=false;const scale=Math.min(78/frame.width,100/frame.height);ctx.drawImage(frame,(canvas.width-frame.width*scale)/2,canvas.height-frame.height*scale,frame.width*scale,frame.height*scale);}
  });
}
function rgb(hex) { return [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16)); }
function kitDistance(a, b) { return Math.min(...a.shirt.slice(0, 3).map(left => Math.min(...b.shirt.slice(0, 3).map(right => Math.hypot(...rgb(left).map((value, index) => value - rgb(right)[index])))))); }
function suggestKits(teams) {
  const home = teams[0]?.kit?.home, away = teams[1]?.kit?.away;
  if (!home || !away || !teams[1]?.kit?.home) return ['home', 'away'];
  return kitDistance(home, teams[1].kit.home) < kitDistance(home, away) ? ['home', 'away'] : ['home', 'home'];
}
function formationHome(team, side, playerIndex) {
  const direction = teamDefendsLeft(side, field) ? 1 : -1;
  if (playerIndex === 0) return { x: direction > 0 ? field.x + 90 : field.x + field.w - 90, y: fieldMidY, role: 'GK' };
  const slot = team.formation?.outfield_slots?.[playerIndex - 1] ?? catalog?.teams?.[30]?.formation?.outfield_slots?.[playerIndex - 1];
  if (!slot) return { x: fieldMidX, y: fieldMidY, role: 'unknown' };
  const lineDepth = (formationRoleDepth[slot.role_code] ?? 0) + slot.depth;
  return {
    x: fieldMidX - direction * lineDepth * formationProjection.depth,
    y: fieldMidY + slot.width * formationProjection.width,
    role: slot.role_code,
  };
}
function applyFormation(team, side) {
  players.filter(fieldPlayer => fieldPlayer.team === side).forEach((fieldPlayer, index) => {
    const home = formationHome(team, side, index);
    fieldPlayer.homeX = home.x;
    fieldPlayer.homeY = home.y;
    fieldPlayer.formationRole = home.role;
  });
}
function renderLineup(team, side) {
  if (!team) return '';
  const colour = side ? 'VERMELHO' : 'AZUL';
  const kit = team.kit?.[selectedKits[side]];
  const swatches = kit ? `<i class="kit-swatches" aria-label="Cores do uniforme">${[...kit.shirt, ...kit.shorts, ...kit.socks].map(hex => `<b style="background:${hex}"></b>`).join('')}</i>` : '';
  const starters = matchStarters(team);
  return `<article class="lineup"><h3>${team.name}<span>${colour} · ${team.formation.label ?? 'FORM.'}${swatches}</span></h3><ol>${starters.map(member => `<li><b>${String(member.shirt_number).padStart(2, '0')}</b><span title="${member.name.trim()}">${member.name.trim()}</span><em>${member.position}</em></li>`).join('')}</ol></article>`;
}
function applySelectedTeams() {
  if (!catalog) return;
  const teams = [rosterTeam(0), rosterTeam(1)];
  if (teams.some(team => !team)) return;
  const starters = teams.map(matchStarters);
  [blueKitSelect, redKitSelect].forEach((select, side) => {
    const options = Object.keys(teams[side].kit ?? {});
    select.replaceChildren(...options.map(kind => new Option(kind === 'home' ? 'UNIFORME 1 · MANDANTE' : 'UNIFORME 2 · VISITANTE', kind, false, kind === selectedKits[side])));
    select.value = selectedKits[side];
  });
  const distance = kitDistance(teams[0].kit[selectedKits[0]], teams[1].kit[selectedKits[1]]);
  kitNotice.textContent = distance < 80 ? 'UNIFORMES PRÓXIMOS — SUGESTÃO: ALTERE O VISITANTE.' : 'UNIFORMES COM BOA SEPARAÇÃO DE CORES.';
  [blueTeamName.textContent, redTeamName.textContent] = teams.map(team => team.name.toUpperCase());
  teamFlags.forEach((flag, side) => {
    const team = teams[side];
    const flagId = flagIds[team.name];
    const customCrest = team.custom && team.crest ? editorAssetUrl(team.crest) : null;
    flag.src = customCrest || (flagId ? `./assets/issd/flags/${flagId}.png` : './assets/issd/flags/brazil.png');
    flag.alt = customCrest ? `Escudo do clube ${team.name}` : `Identificação da equipe ${team.name}`;
  });
  document.querySelectorAll('.crest').forEach((crest, side) => {
    const kit = teams[side].kit?.[selectedKits[side]];
    if (!kit) return;
    crest.style.color = kit.shirt[0];
    crest.style.backgroundColor = kit.shirt[2];
  });
  players.forEach((fieldPlayer, index) => {
    const side = fieldPlayer.team;
    const sideIndex = index % 11;
    const rosterMember = starters[side][sideIndex];
    fieldPlayer.number = rosterMember.shirt_number;
    fieldPlayer.roster = rosterMember;
    fieldPlayer.kit = teams[side].kit?.[selectedKits[side]] ?? null;
  });
  teams.forEach(applyFormation);
  lineups.innerHTML = teams.map(renderLineup).join('');
  lineups.querySelectorAll('.lineup h3').forEach((heading, side) => {
    const flag = document.createElement('img');
    flag.className = 'lineup-flag';
    flag.src = teamFlags[side].src;
    flag.alt = '';
    heading.prepend(flag);
  });
  renderTeamSelection();
  renderKitPreviews();
  reset();
}
async function loadCatalog() {
  try {
    const response = await fetch('./data/issd-rom-catalog.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    catalog = applyRomOverrides(await response.json(), loadRomOverrides());
    if (!Array.isArray(catalog.teams) || catalog.teams.length !== 36) throw new Error('catálogo inválido');
    if (contentPackage) catalog.teams.push(...customCatalogTeams(contentPackage));
    catalog = applyLineups(applyTransfers(catalog,loadTransfers()),loadLineups());
    [blueTeamSelect, redTeamSelect].forEach((select, side) => {
      select.replaceChildren(...catalog.teams.map(team => new Option(optionLabel(team), String(team.id), false, team.id === selectedTeamIds[side])));
      select.addEventListener('change', () => {
        selectedTeamIds[side] = select.value.startsWith('custom:') ? select.value : Number(select.value);
        if (selectedTeamIds[0] === selectedTeamIds[1]) {
          selectedTeamIds[1 - side] = catalog.teams.find(t => t.id !== selectedTeamIds[side])?.id ?? 30;
          (side ? blueTeamSelect : redTeamSelect).value = selectedTeamIds[1 - side];
        }
        applySelectedTeams();
      });
    });
    [blueKitSelect, redKitSelect].forEach((select, side) => select.addEventListener('change', () => { if(onlineSelectionActive){if(side===onlineRoomState?.seat-1)onlineLobby.setSelection(selectedTeamIds[side],select.value);return;} selectedKits[side] = select.value; applySelectedTeams(); }));
    selectedKits = suggestKits([rosterTeam(0), rosterTeam(1)]);
    catalogStatus.textContent = catalogNotice();
    applySelectedTeams();
    document.querySelector('#next-settings').disabled = false;
    document.querySelector('#next-kits').disabled = false;
    startMatch.disabled = false;
  } catch (error) {
    catalogStatus.textContent = 'Catálogo indisponível. Recarregue a página para tentar novamente.';
    console.error('ISSD catalog failed to load', error);
  }
}
(async () => { await loadEditorPackage(); await Promise.all([loadCatalog(), loadStadiumLayouts()]); })();
loadMatchOptions();
async function loadNativeMatchClock() {
  try {
    const response = await fetch('./data/issd-match-clock.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const tables = (await response.json())?.facts?.initial_countdown_bcd;
    const values = tables?.when_00a8_is_zero;
    const extraValues = tables?.when_00a8_is_nonzero;
    if (!Array.isArray(values) || values.length < 3 || values.slice(0, 3).some(value => !/^[0-9A-F]{4}$/.test(value))) throw new Error('tabela inicial BCD inválida');
    if (!Array.isArray(extraValues) || extraValues.length < 3 || extraValues.slice(0, 3).some(value => !/^[0-9A-F]{4}$/.test(value))) throw new Error('tabela extra BCD inválida');
    clockInitialBcdByGameTime = values.slice(0, 3).map(value => Number.parseInt(value, 16));
    extraClockBcdByGameTime = extraValues.slice(0, 3).map(value => Number.parseInt(value, 16));
  } catch (error) {
    console.warn('ISSD match clock manifest unavailable; using validated first-phase fallback', error);
  }
}
loadNativeMatchClock();

function chooseMode(mode) {
  selectedMode = mode;
  const [label, description, ready] = modeDetails[mode];
  document.querySelectorAll('.mode-choice').forEach(button => button.classList.toggle('selected', button.dataset.mode === mode));
  modeDescription.textContent = description;
  confirmMode.textContent = ready ? `CONFIRMAR ${label}` : `${label} · EM MAPEAMENTO`;
  confirmMode.disabled = !ready;
  modeNotice.textContent = ready
    ? (mode === 'editor' ? 'Abra o editor de conteúdo local.' : mode === 'online' ? 'Salas experimentais; partidas online ainda não estão disponíveis.' : 'Escolha equipes, uniformes e configurações antes de começar.')
    : 'Esta rota pertence ao fluxo original, mas não abre um modo incompleto antes de termos suas regras e dados validados.';
}
function showScreen(screen) {
  const views = { menu: modeMenu, teams: document.querySelector('#setup-teams'), kits: document.querySelector('#setup-kits'),
    settings: document.querySelector('#setup-settings'), online: document.querySelector('#online-lobby'), match: document.querySelector('#match-view') };
  for (const [name, element] of Object.entries(views)) element.hidden = name !== screen;
  document.querySelector('.scoreboard').hidden = screen !== 'match';
  gameStarted = screen === 'match';
  actionQueue.clear();
  keys.clear();
  window.scrollTo(0, 0);
  const target = {menu: '#mode-menu-title', teams: '#team-panel-title', kits: '#setup-kits-title', settings: '#setup-settings-title', online: '#online-title', match: '#game'}[screen];
  const element = document.querySelector(target);
  element.setAttribute('tabindex', '-1');
  element.focus({preventScroll: true});
}
function openGameSetup() {
  if (selectedMode === 'online') { showScreen('online'); onlineLobby.open(); return; }
  if (selectedMode === 'editor') { window.location.href = './editor/index.html'; return; }
  if (selectedMode === 'open-game') showScreen('teams');
}
let onlineTest=null, onlinePrevious=null;
const onlineLobby = setupOnlineLobby(document, () => {restoreOnlineSelection();showScreen('menu');}, WebSocket, window.location, {onStart:startOnlineMovementTest,onStop:stopOnlineMovementTest,onChoose:openOnlineSelection,onRoom:updateOnlineSelection,onLeft:leaveOnlineSelection});
async function openOnlineSelection(room){
  if(!catalog){document.querySelector('#online-status').textContent='Aguarde o carregamento do catálogo de equipes.';return;}
  if(onlineSelectionActive){showScreen('teams');return;}
  try {
    const response=await fetch('./data/issd-rom-catalog.json');if(!response.ok)throw new Error('Catálogo indisponível');
    const base=await response.json();if(!Array.isArray(base.teams)||base.teams.length!==36)throw new Error('Catálogo inválido');
    if(!onlineRoomState||onlineRoomState.code!==room.code)return;
    onlineSelectionPrevious={catalog,selectedTeamIds:[...selectedTeamIds],selectedKits:[...selectedKits],selectedGroup,selectionSide};
    catalog=base;onlineSelectionActive=true;selectedGroup=5;
    document.querySelector('#setup-teams .eyebrow').textContent='ONLINE · ETAPA 1 DE 2';
    document.querySelector('#setup-kits .eyebrow').textContent='ONLINE · ETAPA 2 DE 2';
    document.querySelector('#return-menu').textContent='← SALA';
    document.querySelector('#next-settings').textContent='CONFIRMAR UNIFORME →';
    updateOnlineSelection(onlineRoomState);showScreen('teams');
  } catch(error){document.querySelector('#online-status').textContent='Não foi possível carregar o catálogo de equipes.';console.error(error);}
}
function updateOnlineSelection(room){
  onlineRoomState=room;if(!onlineSelectionActive)return;
  selectionSide=room.seat-1;
  for(let side=0;side<2;side++){
    const participant=room.participants.find(player=>player.seat===side+1);
    selectedTeamIds[side]=participant?.team??null;selectedKits[side]=participant?.kit===1?'away':'home';
    document.querySelector(side?'#select-red':'#select-blue').disabled=side!==selectionSide;
  }
  const complete=selectedTeamIds.every(id=>Number.isInteger(id));
  document.querySelector('#next-kits').disabled=!complete;
  document.querySelector('#next-settings').disabled=!complete;
  if(complete){applySelectedTeams();[blueKitSelect,redKitSelect].forEach((select,side)=>{select.disabled=side!==selectionSide;});}
  else {renderTeamSelection();renderKitPreviews();}
}
function restoreOnlineSelection(){
  if(!onlineSelectionActive)return;
  ({catalog,selectedTeamIds,selectedKits,selectedGroup,selectionSide}=onlineSelectionPrevious);
  onlineSelectionPrevious=null;onlineSelectionActive=false;
  document.querySelector('#setup-teams .eyebrow').textContent='NOVO JOGO · ETAPA 1 DE 3';
  document.querySelector('#setup-kits .eyebrow').textContent='NOVO JOGO · ETAPA 2 DE 3';
  document.querySelector('#return-menu').textContent='← MODOS';document.querySelector('#next-settings').textContent='CONFIGURAÇÕES →';
  [blueKitSelect,redKitSelect,document.querySelector('#select-blue'),document.querySelector('#select-red')].forEach(element=>{element.disabled=false;});
  document.querySelector('#next-kits').disabled=false;document.querySelector('#next-settings').disabled=false;
  applySelectedTeams();
}
function leaveOnlineSelection(){
  const selecting=onlineSelectionActive;restoreOnlineSelection();onlineRoomState=null;
  if(selecting&&( !document.querySelector('#setup-teams').hidden || !document.querySelector('#setup-kits').hidden))showScreen('online');
}

function startOnlineMovementTest({prepared,session,seat,catalog:baseCatalog,layouts}) {
  if(onlineTest)return;restoreOnlineSelection();
  onlinePrevious={catalog,stadiumLayouts,selectedTeamIds:[...selectedTeamIds],selectedKits:[...selectedKits],selectedStadiumId,gameTime:selectedMatchSettings.game_time,projectionEnabled,hud:document.querySelector('.hud-note').textContent};
  catalog=baseCatalog;stadiumLayouts=layouts;
  selectedTeamIds=prepared.teams.map(side=>side.team.id);selectedKits=prepared.teams.map(side=>side.kit);
  selectedStadiumId=prepared.stadium.id;selectedMatchSettings.game_time=prepared.gameTime;projectionEnabled=true;
  humanAssignments=new Map([[0,player]]);
  applySelectedStadium();applySelectedTeams();beginMatch();
  const other=chooseControlledNearBall(players,1,ball,simulationTick);
  if(!other)throw new Error('Não foi possível preparar o segundo jogador.');
  humanAssignments.set(1,other);players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p);
  lastTouchTeam=0;lastKick=-Infinity;
  onlineTest={session,seat};
  const note=document.querySelector('#online-match-note');note.hidden=false;note.textContent='TESTE ONLINE · MOVIMENTAÇÃO, CONDUÇÃO E PASSE EXPERIMENTAIS';
  document.querySelector('.hud-note').textContent='Mover: '+['up','left','down','right'].map(id=>keyLabel(bindings[id])).join('/')+' · Passe / desarme: '+keyLabel(bindings.pass)+' · Trocar: '+keyLabel(bindings.switch)+' · Lateral: direção + '+keyLabel(bindings.pass)+' ou '+keyLabel(bindings.shot)+' · Chute em jogo ainda desativado';
}
function stopOnlineMovementTest(message){
  if(!onlineTest&&!onlinePrevious)return;
  if(onlineTest)onlineTest.session.close();gameStarted=false;
  const note=document.querySelector('#online-match-note');note.hidden=false;note.textContent=message;
}
function leaveOnlineMovementTest(){
  if(!onlinePrevious)return;
  onlineLobby.leave();if(onlineTest)onlineTest.session.close();onlineTest=null;delete window.__onlineTestState;
  ({catalog,stadiumLayouts,selectedTeamIds,selectedKits,selectedStadiumId,projectionEnabled}=onlinePrevious);
  selectedMatchSettings.game_time=onlinePrevious.gameTime;document.querySelector('.hud-note').textContent=onlinePrevious.hud;onlinePrevious=null;
  humanAssignments=new Map([[0,player]]);controlled=player;applySelectedStadium();applySelectedTeams();
  document.querySelector('#online-match-note').hidden=true;
}

function beginMatch() {
  if (!catalog) return;
  actionQueue.clear();
  keys.clear();
  simulationTick = 0;
  elapsed = 0;
  lastKick = -Infinity; lastTackle = [-Infinity,-Infinity];
  showScreen('match');
  // CODE_83:B02C also clears both scores before the kickoff sequence.
  score = [0, 0];
  blueScore.textContent = '0';
  redScore.textContent = '0';
  matchPeriod = 0;
  matchFinished = false;
  updateControlsUI();
  field.teamsSwapped = false;
  [rosterTeam(0), rosterTeam(1)].forEach(applyFormation);
  initializeMatchClock();
  reset();
  toast.textContent = 'KICK OFF';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 700);
}
document.querySelectorAll('.mode-choice').forEach(button => button.addEventListener('click', () => chooseMode(button.dataset.mode)));
confirmMode.addEventListener('click', openGameSetup);
startMatch.addEventListener('click', beginMatch);
returnMenu.addEventListener('click', () => showScreen(onlineSelectionActive?'online':'menu'));
document.querySelector('#next-settings').addEventListener('click', () => { if (catalog) showScreen(onlineSelectionActive?'online':'settings'); });
document.querySelector('#next-kits').addEventListener('click', () => { if (catalog) { renderKitPreviews(); showScreen('kits'); } });
document.querySelector('#kits-back').addEventListener('click', () => showScreen('teams'));
document.querySelector('#back-teams').addEventListener('click', () => showScreen('kits'));
document.querySelector('#previous-group').addEventListener('click', () => { selectedGroup--; renderTeamSelection(); });
document.querySelector('#next-group').addEventListener('click', () => { selectedGroup++; renderTeamSelection(); });
document.querySelector('#select-blue').addEventListener('click', () => { if(onlineSelectionActive&&onlineRoomState?.seat!==1)return;selectionSide=0; renderTeamSelection(); });
document.querySelector('#select-red').addEventListener('click', () => { if(onlineSelectionActive&&onlineRoomState?.seat!==2)return;selectionSide=1; renderTeamSelection(); });
document.querySelector('#match-return-menu').addEventListener('click', () => {leaveOnlineMovementTest();showScreen('menu');});
const pitchProjectionMode=document.querySelector('#pitch-projection-mode');
projectionEnabled=pitchProjectionMode.value==='experimental';
pitchProjectionMode.addEventListener('change',event=>{projectionEnabled=event.target.value==='experimental';});

addEventListener('keydown', e => {
  if(waitingForBinding){e.preventDefault();if(e.code==='Escape'){waitingForBinding=null;updateControlsUI();return;}const result=assignBinding(bindings,waitingForBinding,e.code);if(result.ok){bindings=result.bindings;saveBindings(bindings);waitingForBinding=null;keys.clear();actionQueue.clear();}controlsStatus.textContent=result.ok?'Atalho salvo.':result.message;updateControlsUI();return;}
  const tag=e.target?.tagName;
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||tag==='BUTTON'||tag==='A'||e.target?.isContentEditable) return;
  const action=actionForCode(bindings,e.code);
  if(!action)return;
  e.preventDefault();keys.add(e.code);if(gameStarted) actionQueue.push(action,e.repeat);
});
addEventListener('keyup', e => keys.delete(e.code));

function reset(kickoffTeam=0) { throwIn=null;delete ball.pendingSlideFoul; players.forEach(p=>{delete p.actionVisual;delete p.slideUntil;delete p.fallUntil;delete p.footDirection;delete p.keeperDive;delete p.keeperDiveShotAt;delete p.throwVisual;delete p.receiptVisual;}); players.forEach(p=>{p.x=p.homeX ?? 490;p.y=p.homeY ?? fieldMidY;p.vx=p.vy=0;p.facingDirection=teamDefendsLeft(p.team,field)?2:6;}); const kicker=players.find(p=>p.team===kickoffTeam&&p.formationRole!=='GK'&&p.roster?.position!=='GK')??players.find(p=>p.team===kickoffTeam)??player; const foot=ballFootTarget(kicker);kicker.x+=fieldMidX-foot.x;kicker.y+=fieldMidY-foot.y;Object.assign(ball,ballFootTarget(kicker)); ball.z=ball.vx=ball.vy=ball.vz=0;ball.gravity=.125;ball.owner=kicker;ball.keeperHeld=false;ball.keeperThrower=null;ball.passSender=null;ball.actionKind=null;ball.passRolling=false;trackedOwner=null;lastTouchTeam=kicker.team; for(const team of humanAssignments.keys()){const selected=team===kicker.team?kicker:chooseControlledNearBall(players,team,ball,simulationTick);if(selected)humanAssignments.set(team,selected);} controlled=humanAssignments.get(0)??player;players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p); snapCameraToBall(); resetAt=simulationNow()+1000; }
function switchPlayer(team) { if(!humanAssignments.has(team))return; const previous=humanAssignments.get(team),next=(onlineTest||ball.keeperHeld===true)&&ball.owner?.team===team?ball.owner:chooseControlledNearBall(players,team,ball,simulationTick); if(!next)return; if(onlineTest&&previous&&previous!==next)previous.vx=previous.vy=0;humanAssignments.set(team,next);controlled=humanAssignments.get(0);players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p); }
function launchShot(actor,aimAtGoal=false,shotPlan=null) { const direction=teamDefendsLeft(actor.team,field)?1:-1,speed=7+Math.abs(actor.vx)*.35,goalX=direction>0?field.x+field.w:field.x,vertical=shotPlan??planCpuShotVertical(aimAtGoal);lastTouchTeam=actor.team;ball.owner=null;ball.keeperHeld=false;ball.keeperThrower=null;ball.passSender=null;ball.passRolling=false;ball.actionKind='shot';ball.vx=shotPlan?.vx??direction*speed;ball.vy=shotPlan?.vy??(aimAtGoal?Math.max(-2,Math.min(2,(fieldMidY-ball.y)/Math.max(1,Math.abs(goalX-ball.x)/speed))):actor.vy*.42);ball.vz=vertical.vz;ball.gravity=vertical.gravity;lastKick=simulationNow();const shown=worldToScreenVector(actor,ball.vx,ball.vy);startActionVisual(actor,'shot',screenDirectionForVector(shown.x,shown.y,actor.facingDirection,2)); }
function shoot(actor,input) { if(ball.owner !== actor || simulationNow() < resetAt) return;const {x,y}=inputAxes(input);const plan=planShot(actor.team,x,y,input.run,actor.facingDirection),speed=Math.hypot(plan.vx,plan.vy),world=screenToWorldVector(actor,plan.vx/speed,plan.vy/speed);launchShot(actor,false,{...plan,vx:world.x*speed,vy:world.y*speed}); }
function launchPass(actor,direction,speed=2.5) { if(ball.keeperHeld===true&&ball.owner===actor){lastTouchTeam=actor.team;releaseHeldGoalkeeperPass(ball,actor,direction,speed);lastKick=simulationNow();delete actor.keeperDive;delete actor.actionVisual;return;} lastTouchTeam=actor.team;ball.owner=null;ball.keeperHeld=false;ball.keeperThrower=null;ball.passSender=actor;ball.actionKind=null;ball.vx=direction.x*speed;ball.vy=direction.y*speed;ball.vz=0;ball.z=0;ball.passRolling=true;lastKick=simulationNow();const shown=worldToScreenVector(actor,direction.x,direction.y);startActionVisual(actor,'pass',screenDirectionForVector(shown.x,shown.y,actor.facingDirection)); }
function pass(actor,input) { if(ball.owner !== actor || simulationNow() < resetAt) return; const {x:ax,y:ay}=inputAxes(input);const screen=passDirection(ax,ay,actor.facingDirection ?? (actor.team===0?2:6)),direction=screenToWorldVector(actor,screen.x,screen.y),target=choosePassTarget(players.filter(p=>!isFallen(p,simulationTick)),actor,ball,direction),plan=planGroundPass(ball,direction,target,ball.keeperHeld===true?'keeper':'outfield');launchPass(actor,plan.direction,plan.speed); }
function passOrPress(actor,input) { contextualPassAction(actor,ball.owner,input,{pass,press}); }
function press(actor,input) { const now=simulationNow();if(now<resetAt||now-lastTackle[actor.team]<420)return;const {x:ax,y:ay}=inputAxes(input),screen=screenDirectionForVector(ax,ay,actor.facingDirection ?? (actor.team===0?2:6));const opposing=ball.owner&&ball.keeperHeld!==true&&ball.owner.team!==actor.team;const request={team:selectedTeamIds[actor.team],kit:selectedKits[actor.team],appearance:actor.roster?.appearance,position:actor.roster?.position,screenDirection:screen,shirtNumber:actor.roster?.shirt_number,palette:rosterTeam(actor.team)?.kit?.[selectedKits[actor.team]]?.sprite_palette};const slideStarted=!!opposing&&!!nativeSlideBody?.supports(request);if(opposing)actor.slideUntil=simulationTick+SLIDE_WINDOW_TICKS;if(slideStarted)actor.actionVisual={kind:'slide',screenDirection:screen,started:simulationTick,nativeSlide:true,request};const stolen=canStealBall(actor,ball,now,lastTackle[actor.team]);lastTackle[actor.team]=now;if(stolen){if(browserSlidePlayerOverlap(actor,ball.owner))beginSlideFall(ball.owner,simulationTick,startTackleFall);ball.owner=actor;lastTouchTeam=actor.team;ball.vx=ball.vy=ball.vz=0;Object.assign(ball,ballFootTarget(actor));}else if(opposing&&browserSlidePlayerOverlap(actor,ball.owner)){beginSlideFall(ball.owner,simulationTick,startTackleFall);lastTouchTeam=ball.owner.team;ball.pendingSlideFoul={kind:'player',victim:ball.owner,team:ball.owner.team};ball.owner=null;ball.actionKind=null;ball.passRolling=false;} if(stolen||!ball.owner)delete actor.slideUntil; }
function applySlideFoul(result) { if(!result||result.kind!=='player'||!(onlineTest||selectedMatchSettings.fouls===0))return false;const victim=result.victim;restart('FALTA',victim.x,victim.y,victim.team);resetAt=simulationNow()+500;return true; }
function steer(p, tx, ty, running, dt) { if(Math.hypot(tx-p.x,ty-p.y)<2){p.vx=0;p.vy=0;return;}approachMovement(p, tx-p.x, ty-p.y, running, dt);moveFixed(p,p.vx*dt*60,p.vy*dt*60); }
function restart(kind, x, y, team) { throwIn=null;delete ball.pendingSlideFoul;players.forEach(p=>delete p.slideUntil); const eligible=kind==='FALTA'?players.filter(p=>p.team!==team||!isFallen(p,simulationTick)):players;const pool=eligible.some(p=>p.team===team)?eligible:players;const {receiver,direction}=planRestart(pool,team,kind,x,y,field);delete receiver.fallUntil;delete receiver.actionVisual;delete receiver.throwVisual;delete receiver.receiptVisual;delete receiver.footDirection;receiver.x=x;receiver.y=y;receiver.vx=receiver.vy=0;receiver.facingDirection=direction;if(humanAssignments.has(team)){const previous=humanAssignments.get(team);if(onlineTest&&previous&&previous!==receiver)previous.vx=previous.vy=0;humanAssignments.set(team,receiver);controlled=humanAssignments.get(0);players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p);}Object.assign(ball,ballFootTarget(receiver));ball.z=ball.vx=ball.vy=ball.vz=0;ball.owner=receiver;ball.keeperHeld=false;ball.keeperThrower=null;ball.passSender=null;ball.actionKind=null;ball.passRolling=false;trackedOwner=null;lastTouchTeam=team;if(kind==='LATERAL'){throwIn=beginThrowIn(receiver,field,ball);snapCameraToBall();if(onlineTest)document.querySelector('#online-match-note').hidden=true;}toast.textContent=kind;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),700); }
function activeCameraProfile() { return cameraProfiles[cameraMode]; }
function cameraTarget() {
  const { viewport, zoom } = activeCameraProfile();
  const halfW = viewport.w / (2 * zoom), halfH = Math.min(field.h / 2, viewport.h / (2 * zoom));
  const minX = field.x + halfW, maxX = field.x + field.w - halfW;
  // Keep the thrower's head and held ball within the viewport at either line.
  const throwPadding=throwIn?50:0;
  const minY = field.y + halfH - throwPadding, maxY = field.y + field.h - halfH + throwPadding;
  const target=throwIn?throwIn.receiver:(onlineTest?humanAssignments.get(onlineTest.seat-1):ball);
  const point=pitchView().point(target.x,target.y);
  return {
    x: Math.max(minX, Math.min(maxX, point.x)),
    y: Math.max(minY, Math.min(maxY, point.y)),
  };
}
function snapCameraToBall() {
  const profile = activeCameraProfile();
  const target = cameraTarget();
  camera.zoom = profile.zoom;
  camera.x = target.x;
  camera.y = target.y;
}
function updateCamera(dt) {
  const profile = activeCameraProfile();
  const target = cameraTarget();
  camera.zoom = profile.zoom;
  const easing = Math.min(1, dt * profile.followRate);
  camera.x += (target.x - camera.x) * easing;
  camera.y += (target.y - camera.y) * easing;
}
function throwVisualRequest(actor,screenDirection){return {team:selectedTeamIds[actor.team],kit:selectedKits[actor.team],appearance:actor.roster?.appearance,position:actor.roster?.position,screenDirection,shirtNumber:actor.roster?.shirt_number,palette:rosterTeam(actor.team)?.kit?.[selectedKits[actor.team]]?.sprite_palette};}
function startCapturedThrowReceipt(actor,context){
  const request=throwVisualRequest(actor,3);
  if(canShowCapturedReceipt(actor,context,pitchView().active,nativeReceiptBody,request)){actor.receiptVisual={started:simulationTick,request,kind:'teammate'};return;}
  const contested={team:selectedTeamIds[actor.team],kit:selectedKits[actor.team],skin:actor.roster?.appearance?.skin_tone,shirtNumber:actor.roster?.shirt_number,screenDirection:2,palette:rosterTeam(actor.team)?.kit?.[selectedKits[actor.team]]?.sprite_palette};
  if(nativeReceiptBody?.referenceHeight(4)&&canShowContestedReceipt(actor,context,pitchView().active,nativeContestedReceiptBody,contested))actor.receiptVisual={started:simulationTick,request:contested,kind:'contested'};
}
function processThrowIn(inputs) {
  if(!throwIn)return false;
  const state=throwIn,input=inputs.get(state.team);
  if(input?.actions?.includes('reset')&&state.team===0){reset();return true;}
  const wasAiming=state.phase==='aim';
  const released=advanceThrowIn(state,input??{up:false,down:false,left:false,right:false,actions:[]},humanAssignments.has(state.team),ball,screenToWorldVector);
  if(wasAiming&&state.phase==='release')state.receiver.throwVisual={started:simulationTick,request:throwVisualRequest(state.receiver,state.visualDirection)};
  if(released){
    lastKick=simulationNow();lastTouchTeam=state.team;trackedOwner=null;throwIn=null;
    if(onlineTest)document.querySelector('#online-match-note').hidden=false;
  }
  return true;
}
function publishOnlineDebug(tick){
  if(new URLSearchParams(location.search).has('online-debug'))window.__onlineTestState={tick,clockBcd:matchClockBcd,clockFrames:matchClockFrames,period:matchPeriod,finished:matchFinished,teamsSwapped:field.teamsSwapped===true,players:[...humanAssignments.values()].map(p=>({id:players.indexOf(p),team:p.team,x:p.x,y:p.y})),squad:players.map(p=>({team:p.team,x:p.x,y:p.y})),keepers:players.filter(p=>p.roster?.position==='GK'||p.formationRole==='GK').map(p=>({team:p.team,x:p.x,y:p.y})),keeperSave:onlineTest.lastKeeperSave??null,score:[...score],fieldEvent:onlineTest.lastFieldEvent??null,throwIn:throwIn?{team:throwIn.team,phase:throwIn.phase,visualDirection:throwIn.visualDirection,nativeHeldBall:!!nativeHeldThrowBall(),nativeVisual:!!nativeThrowBody&&nativeThrowBody.supports(throwVisualRequest(throwIn.receiver,throwIn.visualDirection))}:null,ball:{x:ball.x,y:ball.y,z:ball.z,vx:ball.vx,vy:ball.vy,vz:ball.vz,owner:ball.owner?.team??null,keeperHeld:!!ball.keeperHeld,actionKind:ball.actionKind??null,passRolling:!!ball.passRolling}};
}
// Freeze the kickoff setup while the existing action lock is active. The
// match clock keeps its previous provisional behaviour in both modes.
function waitForKickoff(dt,onlineTick=null){
  if(simulationNow()>=resetAt)return false;
  if(!onlineTest)elapsed+=dt;
  advanceMatchClock(dt);updateCamera(dt);
  if(onlineTest)publishOnlineDebug(onlineTick);
  return true;
}
function update(dt) {
  if (!gameStarted) return;
  if(onlineTest){
    const session=onlineTest.session;
    if(session.state!=='active'){stopOnlineMovementTest('Conexão interrompida. Volte ao menu para tentar novamente.');return;}
    if(session.canSubmit){const local=captureInputFrame(keys,bindings,actionQueue);local.actions=local.actions.filter(action=>action==='pass'||action==='switch'||action==='shot');const sent=session.submit(local);if(!sent.ok){stopOnlineMovementTest('Não foi possível enviar os comandos.');return;}}
    const pair=session.take();if(!pair)return;
    simulationTick++;elapsed+=dt;
    if(matchFinished){publishOnlineDebug(pair.tick);return;}
    if(waitForKickoff(dt,pair.tick))return;
    if(processThrowIn(pair.inputs)){updateCamera(dt);publishOnlineDebug(pair.tick);return;}
    if(advanceMatchClock(dt)){updateCamera(dt);publishOnlineDebug(pair.tick);return;}
    dispatchTeamInputs(pair.inputs,{reset:()=>{},switchPlayer,getActor:team=>humanAssignments.get(team),shoot,pass:passOrPress,press,canAct:actor=>!isFallen(actor,simulationTick)});
    moveTeamInputs(pair.inputs,team=>humanAssignments.get(team),dt,screenToWorldVector,actor=>!isFallen(actor,simulationTick));
    const humanPlayers=[...humanAssignments.values()];
    // Uncontrolled keepers use the same provisional positioning as local play.
    for(const keeper of players){
      if(humanPlayers.includes(keeper)||isFallen(keeper,simulationTick)||!(keeper.roster?.position==='GK'||keeper.formationRole==='GK'))continue;
      if(ball.owner===keeper){keeper.vx=keeper.vy=0;continue;}
      const target=goalkeeperHome(keeper,ball,field);steer(keeper,target.x,target.y,true,dt);playerDirection(keeper);
    }
    for(const actor of players){
      if(humanPlayers.includes(actor)||isFallen(actor,simulationTick)||actor.roster?.position==='GK'||actor.formationRole==='GK')continue;
      const target=onlineOutfieldTarget(actor,players,ball,field,simulationTick);steer(actor,target.x,target.y,target.running,dt);playerDirection(actor);
    }
    for(const p of players){p.x=Math.max(field.x+15,Math.min(field.x+field.w-15,p.x));p.y=Math.max(field.y+15,Math.min(field.y+field.h-15,p.y));}
    const slideResult=ball.pendingSlideFoul??resolveActiveSlides(players,ball,simulationTick,startTackleFall);delete ball.pendingSlideFoul;if(slideResult){lastTouchTeam=slideResult.team;applySlideFoul(slideResult);}
    resolvePlayerContacts(players,field);
    stopFallenPlayers(players,simulationTick);
    // Facing affects the foot target; update it on fixed ticks, not just on draw.
    humanPlayers.forEach(playerDirection);
    const previousBall={x:ball.x,y:ball.y,z:ball.z};
    const predictedKeeper=keeperDive&&predictGoalkeeperShot(ball,players,field,lastTouchTeam);
    if(predictedKeeper){const k=predictedKeeper.keeper,shown=worldToScreenVector(k,ball.vx,ball.vy),screenDirection=screenDirectionForVector(shown.x,shown.y,k.facingDirection,2),request={team:selectedTeamIds[k.team],skin:k.roster?.appearance?.skin_tone??0,screenDirection};if(k.keeperDiveShotAt!==lastKick&&keeperDive.supports(request)){k.keeperDive={started:simulationTick,request};k.keeperDiveShotAt=lastKick;}}
    const onShotPath=(previous,current,team)=>{
      const save=resolveOnlineGoalkeeperShot(previous,current,players.filter(p=>!isFallen(p,simulationTick)),field,team);
      if(save)onlineTest.lastKeeperSave={team:save.team,kind:save.kind,tick:pair.tick};
      if(save?.kind==='catch'&&humanAssignments.has(save.team)){
        const prior=humanAssignments.get(save.team);if(prior&&prior!==save.keeper)prior.vx=prior.vy=0;
        humanAssignments=assignmentsAfterPickup(humanAssignments,save.keeper);controlled=humanAssignments.get(0);
        players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p);
      }
      return save;
    };
    const previousOwner=ball.owner;
    lastTouchTeam=advanceOnlineBall(ball,players.filter(p=>!isFallen(p,simulationTick)),dt*60,lastTouchTeam,simulationNow()-lastKick,startCapturedThrowReceipt,field,onShotPath);
    if(ball.owner&&ball.owner!==previousOwner&&humanAssignments.has(ball.owner.team)){
      const prior=humanAssignments.get(ball.owner.team);if(prior&&prior!==ball.owner)prior.vx=prior.vy=0;
      humanAssignments=assignmentsAfterPickup(humanAssignments,ball.owner);controlled=humanAssignments.get(0);
      players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p);
    }
    const fieldEvent=resolveOnlineFieldExit(previousBall,ball,field,lastTouchTeam,{goal,restart});
    if(fieldEvent)onlineTest.lastFieldEvent=fieldEvent;
    updateCamera(dt);
    publishOnlineDebug(pair.tick);
    return;
  }
  if(matchFinished)return;
  simulationTick++;
  const input = captureInputFrame(keys,bindings,actionQueue);
  if(waitForKickoff(dt))return;
  const teamInputs=new Map([[0,input]]);
  if(processThrowIn(teamInputs)){updateCamera(dt);return;}
  dispatchTeamInputs(teamInputs,{reset,switchPlayer,getActor:team=>humanAssignments.get(team),shoot,pass:passOrPress,press,canAct:actor=>!isFallen(actor,simulationTick)});
  const humanControlled = new Set(humanAssignments.values());
  const previousBall={x:ball.x,y:ball.y,z:ball.z};
  elapsed += dt;
  // CODE_A4:A49401 advances once per 60 eligible frames. Exact phase gates
  // remain pending; both modes currently pause this clock during throw-ins.
  if(advanceMatchClock(dt)){updateCamera(dt);return;}
  // Walking/running values remain provisional until native units are mapped.
  moveTeamInputs(teamInputs,team=>humanAssignments.get(team),dt,screenToWorldVector,actor=>!isFallen(actor,simulationTick));
  players.forEach(p => { if(isHumanControlled(p,humanControlled)||isFallen(p,simulationTick))return; const own=ball.owner===p;if(p.roster?.position==='GK'||p.formationRole==='GK'){if(own){p.vx=p.vy=0;}else{const target=goalkeeperHome(p,ball,field);steer(p,target.x,target.y,true,dt);}return;} const chaser=players.filter(q=>q.team===p.team&&q.roster?.position!=='GK'&&q.formationRole!=='GK'&&!isFallen(q,simulationTick)).sort((a,b)=>Math.hypot(a.x-ball.x,a.y-ball.y)-Math.hypot(b.x-ball.x,b.y-ball.y))[0]===p; const attacking=ball.owner?.team===p.team; let tx=p.homeX,ty=p.homeY; if(own){tx=teamDefendsLeft(p.team,field)?field.x+field.w-60:field.x+60;ty=fieldMidY;} else if(chaser&&!attacking){tx=ball.x;ty=ball.y;} else if(attacking){tx=p.homeX+(teamDefendsLeft(p.team,field)?35:-35);ty=p.homeY;} steer(p,tx,ty,chaser,dt); });
  players.forEach(p=>{p.x=Math.max(field.x+15,Math.min(field.x+field.w-15,p.x));p.y=Math.max(field.y+15,Math.min(field.y+field.h-15,p.y));});
  const slideResult=ball.pendingSlideFoul??resolveActiveSlides(players,ball,simulationTick,startTackleFall);delete ball.pendingSlideFoul;if(slideResult){lastTouchTeam=slideResult.team;applySlideFoul(slideResult);}
  resolvePlayerContacts(players,field);
  stopFallenPlayers(players,simulationTick);
  if(ball.owner&&shouldCpuShoot(ball.owner,humanControlled,ball,field,simulationNow(),resetAt))launchShot(ball.owner,true);
  else if(ball.owner===trackedOwner&&shouldCpuClear(ball.owner,humanControlled,ball,simulationNow(),ownerSince)){
    const actor=ball.owner,plan=planCpuKeeperDistribution(players.filter(p=>!isFallen(p,simulationTick)),actor,ball,field);
    if(plan)launchPass(actor,plan.direction,plan.speed);else launchShot(actor);
  }
  else if(ball.owner===trackedOwner){const carrier=ball.owner,receiver=chooseCpuPassReceiver(players.filter(p=>!isFallen(p,simulationTick)),carrier,humanControlled,ball,simulationNow(),ownerSince,resetAt,field);if(receiver){const plan=planGroundPass(ball,{x:receiver.x-ball.x,y:receiver.y-ball.y},receiver);launchPass(carrier,plan.direction,plan.speed);}}
  // Temporary possession model.  The recovered collision dispatch will replace
  // this proximity shortcut before the browser mechanics are considered final.
  const frames = dt * 60;
  if(ball.owner) {
    const carrier = ball.owner;
    ball.keeperThrower = null;ball.passSender = null;
    ball.passRolling = false;
    ball.actionKind = null;
    lastTouchTeam = carrier.team;
    if(ball.z < 0) {
      ball.owner = null;
    } else {
      if(!settleHeldGoalkeeperBall(ball)){
        const contact = settleDribble(ball,carrier,frames);
        if(contact.distanceAfter > DRIBBLE.releaseDistance) ball.owner = null;
      }
    }
  } else {
    ball.x += ball.vx * frames;
    ball.y += ball.vy * frames;
  }
  // Only the shot's observed airborne branch uses the ROM update order.
  // Velocity magnitudes, landing and other ball modes remain provisional.
  if(!ball.owner && ball.actionKind==='shot' && (ball.z<0 || ball.vz<0)) {
    Object.assign(ball,advanceShotAirborne(ball,frames));
  } else {
    ball.z += ball.vz * frames;
    if(ball.z<0)ball.vz += ball.gravity * frames;
  }
  if(ball.z >= 0) {
    if(ball.vz > .25 && !(ball.actionKind==='keeper_throw' && ball.vz*.75<=.25)) {
      ball.z = 0;
      ball.vz *= -.75; // placeholder restitution; ROM value is still pending
      slowKeeperThrowOnBounce(ball);
    } else {
      ball.z = ball.vz = 0;
      const speed = Math.hypot(ball.vx, ball.vy);
      const nextSpeed = Math.max(0, speed - (ball.passRolling ? PASS_FRICTION : .03125) * frames); // browser rolling friction / frame
      if(speed) { ball.vx *= nextSpeed / speed; ball.vy *= nextSpeed / speed; }
    }
  }
  const predictedKeeper=keeperDive&&predictGoalkeeperShot(ball,players,field,lastTouchTeam);
  if(predictedKeeper){const k=predictedKeeper.keeper,shown=worldToScreenVector(k,ball.vx,ball.vy),screenDirection=screenDirectionForVector(shown.x,shown.y,k.facingDirection,2),request={team:selectedTeamIds[k.team],skin:k.roster?.appearance?.skin_tone??0,screenDirection};if(k.keeperDiveShotAt!==lastKick&&keeperDive.supports(request)){k.keeperDive={started:simulationTick,request};k.keeperDiveShotAt=lastKick;}}
  const keeperContact=goalkeeperShotContact(previousBall,ball,players,field,lastTouchTeam);
  let boundary=classifyFieldExitWithTime(previousBall,ball,field,lastTouchTeam);
  if(keeperContact&&(!boundary||keeperContact.t<=boundary.time)){
    lastTouchTeam=applyGoalkeeperShotContact(ball,keeperContact);
    if(keeperContact.kind==='catch'&&humanAssignments.has(keeperContact.keeper.team)){
      humanAssignments=assignmentsAfterPickup(humanAssignments,keeperContact.keeper);
      controlled=humanAssignments.get(0);
      players.forEach(p=>{p.controlled=humanAssignments.get(p.team)===p;});
    }
    boundary=classifyFieldExitWithTime(previousBall,ball,field,lastTouchTeam);
  }
  if(boundary&&!ball.owner&&ball.z<0&&ball.actionKind==='keeper_throw'){
    const receiver=collectAirborneKeeperPass(players.filter(p=>!isFallen(p,simulationTick)),ball,lastTouchTeam,simulationNow()-lastKick,previousBall,boundary.time,field);
    if(receiver){lastTouchTeam=receiver.team;humanAssignments=assignmentsAfterPickup(humanAssignments,receiver);controlled=humanAssignments.get(0);players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p);boundary=classifyFieldExitWithTime(previousBall,ball,field,lastTouchTeam);}
  }
  const exit=boundary?.event??null;
  if(exit?.type==='goal')goal(exit.team);
  else if(exit)restart(exit.type==='throw_in'?'LATERAL':exit.type==='corner'?'ESCANTEIO':'TIRO DE META',exit.x,exit.y,exit.team);
  else if(!ball.owner && ball.z < 0 && ball.actionKind==='throw_in'){
    // The ROM can link a receiver while the ball is airborne. Browser scaling,
    // candidate selection, and the visual reaction are still provisional.
    const receiver=collectAirborneThrow(players.filter(p=>!isFallen(p,simulationTick)),ball,lastTouchTeam,simulationNow()-lastKick,startCapturedThrowReceipt);
    if(receiver){lastTouchTeam=receiver.team;humanAssignments=assignmentsAfterPickup(humanAssignments,receiver);controlled=humanAssignments.get(0);players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p);}
  }
  else if(!ball.owner && ball.z < 0 && ball.actionKind==='keeper_throw'){
    const receiver=collectAirborneKeeperPass(players.filter(p=>!isFallen(p,simulationTick)),ball,lastTouchTeam,simulationNow()-lastKick,previousBall,1,field);
    if(receiver){lastTouchTeam=receiver.team;humanAssignments=assignmentsAfterPickup(humanAssignments,receiver);controlled=humanAssignments.get(0);players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p);}
  }
  else if(!ball.owner && ball.z === 0 && ball.vz >= 0){
    // Geometry follows the ROM's common contact branch; coordinate scaling,
    // grounded-only pickup, cooldown, and possession choice remain provisional.
    const receiver=pickupPlayer(players.filter(p=>!isFallen(p,simulationTick)),ball,lastTouchTeam,simulationNow()-lastKick);
    if(applyGroundPickup(ball,receiver))lastTouchTeam=receiver.team;
    humanAssignments=assignmentsAfterPickup(humanAssignments,ball.owner);
    controlled=humanAssignments.get(0);
    players.forEach(p=>p.controlled=humanAssignments.get(p.team)===p);
  }
  if(ball.owner!==trackedOwner){trackedOwner=ball.owner;ownerSince=simulationNow();}
  humanControlled.clear();for(const actor of humanAssignments.values())humanControlled.add(actor);
  const challenger=chooseCpuChallenger(players.filter(p=>!isFallen(p,simulationTick)),humanControlled,ball,simulationNow(),ownerSince);
  if(challenger){ball.owner=trackedOwner=challenger;ownerSince=simulationNow();lastTouchTeam=challenger.team;ball.vx=ball.vy=ball.vz=0;Object.assign(ball,ballFootTarget(challenger));}
  updateCamera(dt);
}
function goal(team) { score[team]++; blueScore.textContent=score[0];redScore.textContent=score[1]; toast.textContent='GOOOL!';toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),1100);reset(1-team); }
function line(x1,y1,x2,y2,w=3) {ctx.lineWidth=w;ctx.strokeStyle='#eff6c9cc';ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
function nativeHeldThrowBall(){
  if(!throwIn||!nativeThrowBody)return null;
  const actor=throwIn.receiver,request=throwVisualRequest(actor,throwIn.visualDirection);
  if(!nativeThrowBody.supports(request))return null;
  const ticks=throwIn.phase==='aim'?0:actor.throwVisual?simulationTick-actor.throwVisual.started:0;
  const ballFrame=nativeThrowBody.heldBall(ticks,request),reference=nativeThrowBody.referenceHeight(request.screenDirection);
  if(!ballFrame||!reference)return null;
  return {actor,frame:ballFrame,point:pitchView().point(actor.x,actor.y),scale:actorVisual.player.h/reference};
}
function drawNativeHeldThrowBall(held){
  const {frame,point,scale}=held;ctx.save();ctx.imageSmoothingEnabled=false;
  ctx.drawImage(frame.canvas,point.x+frame.x*scale,point.y+frame.y*scale,frame.width*scale,frame.height*scale);ctx.restore();
}
function draw() {
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  ctx.clearRect(0,0,W,H);ctx.fillStyle='#062b23';ctx.fillRect(0,0,W,H);
  const viewport = activeCameraProfile().viewport;
  ctx.save();
  ctx.beginPath();
  ctx.rect(viewport.x, viewport.y, viewport.w, viewport.h);
  ctx.clip();
  ctx.translate(viewport.x + viewport.w / 2, viewport.y + viewport.h / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  if(stadiumImage.complete && stadiumImage.naturalWidth) {
    // Crop only the non-transparent source scene, then project it through the
    // active camera profile. The source still comes entirely from ROM tilemaps.
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(stadiumImage, stadiumCrop.x, stadiumCrop.y, stadiumCrop.w, stadiumCrop.h, field.x, field.y, field.w, field.h);
  } else {
    ctx.fillStyle='#197045';ctx.fillRect(field.x,field.y,field.w,field.h);
    for(let i=0;i<10;i++){ctx.fillStyle=i%2?'#237b4a':'#1d7445';ctx.fillRect(field.x+i*field.w/10,field.y,field.w/10,field.h);}
    ctx.strokeStyle='#eff6c9cc';ctx.lineWidth=3;ctx.strokeRect(field.x,field.y,field.w,field.h);line(W/2,field.y,W/2,field.y+field.h);ctx.beginPath();ctx.arc(W/2,fieldMidY,78,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(W/2,fieldMidY,4,0,Math.PI*2);ctx.fillStyle='#eff6c9';ctx.fill();
    [[field.x,1],[field.x+field.w,-1]].forEach(([x,d])=>{ctx.strokeStyle='#ecf1d0bb';ctx.strokeRect(x-(d===1?0:92),fieldMidY-115,92,230);ctx.strokeRect(x-(d===1?0:42),fieldMidY-56,42,112);ctx.strokeStyle='#cfd7c066';ctx.strokeRect(x-(d===1?13:105),fieldMidY-field.goalH/2,18,field.goalH);});
  }
  const held=nativeHeldThrowBall();players.forEach(p=>{if(held?.actor===p&&!held.frame.front)drawNativeHeldThrowBall(held);drawPlayer(p);if(held?.actor===p&&held.frame.front)drawNativeHeldThrowBall(held);}); if(!held)drawBall(); if(gameStarted){const focus=onlineTest?humanAssignments.get(onlineTest.seat-1):controlled;const point=pitchView().point(focus.x,focus.y);drawPlayerIndicator(ctx,{...focus,...point},indicatorMode,controlledArrowBlueSprite,controlledArrowRedSprite);}
  ctx.restore();
}
function playerDirection(p){const wx=p.vx||0,wy=p.vy||0,speed=Math.hypot(wx,wy),shown=worldToScreenVector(p,wx,wy),x=shown.x,y=shown.y;if(!pitchView().active)delete p.footDirection;else if(speed>=.25)p.footDirection=[wx/speed,wy/speed];const motion=speed<.25?'idle':speed<1.85?'walking':'running';let screenIndex;if(speed<.25){screenIndex=p.facingDirection ?? (p.team===0?2:6);}else if(Math.abs(x)>Math.abs(y)*1.6)screenIndex=x>0?2:6;else if(Math.abs(y)>Math.abs(x)*1.6)screenIndex=y<0?0:4;else if(y<0)screenIndex=x>0?1:7;else screenIndex=x>0?3:5;p.facingDirection=screenIndex;const index=romSheetIndexByScreenDirection[screenIndex];return {index,motion,fallback:fallbackByRomSheetIndex[index]};}
// Captured D100 sheets contain unrelated OAM fragments and fixed uniforms.
// Until each pass pose is reconstructed, keep the player's own idle appearance
// facing the pass direction. The narrowly validated native body remains active.
function displayPlayerDirection(p) {
  const direction=playerDirection(p),action=p.actionVisual,screen=action?.screenDirection;
  if(action?.kind!=='pass'||action.nativePass||!Number.isInteger(screen)||screen<0||screen>7)return direction;
  p.facingDirection=screen;
  const index=romSheetIndexByScreenDirection[screen];
  return {index,motion:'idle',fallback:fallbackByRomSheetIndex[index]};
}
// Decoded from $82:CEF8/$82:CF9F. These are SNES frame ticks (60 Hz), not
// presentation rates chosen by the browser.
let locomotionTiming = { walking: Array(10).fill(3), running: [4, 3, 3, 3, 4, 3, 3, 3] };
function nativeLocomotionTiming(payload) {
  const walking = payload?.cycles?.walking?.timing;
  const running = payload?.cycles?.running?.timing;
  if (walking?.kind !== 'constant' || walking.ticks !== 3 || !Array.isArray(running?.ticks)) return null;
  const walkingFrames = payload.cycles.walking.directions?.[0]?.descriptors?.length;
  if (walkingFrames !== 10 || running.ticks.length !== 8 || running.ticks.some(tick => !Number.isInteger(tick) || tick <= 0)) return null;
  return { walking: Array(walkingFrames).fill(walking.ticks), running: [...running.ticks] };
}
async function loadNativeLocomotionTiming() {
  try {
    const response = await fetch('./data/issd-locomotion-scripts.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const timing = nativeLocomotionTiming(await response.json());
    if (!timing) throw new Error('cadência nativa inválida');
    locomotionTiming = timing;
  } catch (error) {
    // The fallback is the same ROM-validated CEF8/CF9F timing above; it keeps
    // offline previews usable without replacing native data with guessed FPS.
    console.warn('ISSD locomotion timing manifest unavailable; using validated fallback', error);
  }
}
loadNativeLocomotionTiming();
function locomotionFrame(motion, seconds, phase = 0) { if(motion === 'idle') return 0; const durations=locomotionTiming[motion],cycle=durations.reduce((sum,value)=>sum+value,0);let tick=(Math.floor((seconds+phase)*60)%cycle+cycle)%cycle;for(let index=0;index<durations.length;index+=1){if(tick<durations[index])return index;tick-=durations[index];}return 0; }
function drawPlayer(p) { const c=p.team?'#d94b3f':'#2787d4',direction=displayPlayerDirection(p),sheet=playerSheet(p.team,direction),visual=actorVisual.player,oam=oamMotionTeams.has(selectedTeamIds[p.team]);ctx.save();const point=pitchView().point(p.x,p.y);ctx.translate(point.x,point.y);ctx.fillStyle='#0005';ctx.beginPath();ctx.ellipse(0,8,visual.shadowX,visual.shadowY,0,0,Math.PI*2);ctx.fill();const active=p.actionVisual;if(active&&(active.nativeFall?simulationTick-active.started>=(nativeFallBody?.duration??0):active.nativeSlide?simulationTick-active.started>=(nativeSlideBody?.duration??0):active.nativePass?simulationTick-active.started>=18:actionFrame(active.kind,simulationTick-active.started)===null))delete p.actionVisual;const action=p.actionVisual,actionImg=action&&action.kind!=='pass'&&!action.nativePass&&p.roster?.position!=='GK'?getActionImage(action.kind,action.dir):null;let drawnAction=false;const receipt=p.receiptVisual;if(receipt&&(!ball.owner||ball.owner!==p||action||simulationTick-receipt.started>=44))delete p.receiptVisual;if(p.receiptVisual&&nativeReceiptBody&&!pitchView().active){try{const receiptRenderer=p.receiptVisual.kind==='contested'?nativeContestedReceiptBody:nativeReceiptBody;const image=receiptRenderer?.frame(simulationTick-p.receiptVisual.started,p.receiptVisual.request),reference=nativeReceiptBody.referenceHeight(p.receiptVisual.kind==='contested'?4:5);if(image&&reference){const size=visual.h/reference;ctx.imageSmoothingEnabled=false;ctx.drawImage(image,-48*size,-60*size,96*size,96*size);drawnAction=true;}}catch(error){console.warn('Falha na composição da recepção',error);delete p.receiptVisual;}}const throwRequest=throwIn?.receiver===p?throwVisualRequest(p,throwIn.visualDirection):p.throwVisual?.request;const throwTick=throwIn?.receiver===p&&throwIn.phase==='aim'?0:p.throwVisual?simulationTick-p.throwVisual.started:0;if(p.throwVisual&&throwTick>=20)delete p.throwVisual;if(!drawnAction&&throwRequest&&throwTick<20&&nativeThrowBody&&nativeThrowBody.supports(throwRequest)){try{const image=nativeThrowBody.frame(throwTick,throwRequest),reference=nativeThrowBody.referenceHeight(throwRequest.screenDirection);if(image&&reference){const size=visual.h/reference;ctx.imageSmoothingEnabled=false;ctx.drawImage(image,-48*size,-60*size,96*size,96*size);drawnAction=true;}}catch(error){console.warn('Falha na composição do lateral',error);}}if(!drawnAction&&p.keeperDive&&typeof keeperDive!=='undefined'&&keeperDive){const t=simulationTick-p.keeperDive.started;if(t>=keeperDive.duration)delete p.keeperDive;else try{const image=keeperDive.frame(t,p.keeperDive.request);if(image){const size=visual.h/48;ctx.imageSmoothingEnabled=false;ctx.drawImage(image,-48*size,-68*size,96*size,96*size);drawnAction=true;}}catch(error){console.warn('Falha no mergulho do goleiro',error);delete p.keeperDive;}}if(!drawnAction&&action?.nativeFall&&nativeFallBody){try{const image=nativeFallBody.frame(simulationTick-action.started,action.request);if(image){const size=visual.h/action.referenceHeight;ctx.imageSmoothingEnabled=false;ctx.drawImage(image,-48*size,-60*size,96*size,96*size);drawnAction=true;}}catch(error){console.warn('Falha na queda nativa',error);delete p.actionVisual;}}if(action?.nativeSlide&&nativeSlideBody){try{const image=nativeSlideBody.frame(simulationTick-action.started,action.request);if(image){const size=visual.h/nativeSlideBody.referenceHeight(action.screenDirection);ctx.imageSmoothingEnabled=false;ctx.drawImage(image,-48*size,-60*size,96*size,96*size);drawnAction=true;}}catch(error){console.warn('Falha no carrinho nativo',error);delete p.actionVisual;}}if(action?.nativeShot&&typeof nativeShotBody!=='undefined'&&nativeShotBody){try{const image=nativeShotBody.frame(simulationTick-action.started,action.request);if(image){const size=visual.h/nativeShotBody.referenceHeight(action.screenDirection);ctx.imageSmoothingEnabled=false;ctx.drawImage(image,-ACTION_FRAME.anchorX*size,-ACTION_FRAME.anchorY*size,ACTION_FRAME.width*size,ACTION_FRAME.height*size);drawnAction=true;}}catch(error){console.warn('Falha no chute nativo',error);action.nativeShot=false;}}if(action?.nativePass&&nativePassBody){try{const image=nativePassBody.frame(simulationTick-action.started,action.request);if(image){const size=visual.h/nativePassBody.referenceHeight(action.screenDirection);ctx.imageSmoothingEnabled=false;ctx.drawImage(image,-ACTION_FRAME.anchorX*size,-ACTION_FRAME.anchorY*size,ACTION_FRAME.width*size,ACTION_FRAME.height*size);drawnAction=true;}}catch(error){console.warn('Falha no passe nativo',error);action.nativePass=false;}}if(!drawnAction&&action&&actionImg?.complete&&actionImg.naturalWidth){const fi=actionFrame(action.kind,simulationTick-action.started),size=visual.h/ACTION_FRAME.height;ctx.imageSmoothingEnabled=false;ctx.drawImage(actionImg,fi*ACTION_FRAME.width,0,ACTION_FRAME.width,ACTION_FRAME.height,-ACTION_FRAME.anchorX*size,-ACTION_FRAME.anchorY*size,ACTION_FRAME.width*size,ACTION_FRAME.height*size);drawnAction=true;}let dynamic=null,frame=0,timingMotion=direction.motion==='idle'?'walking':direction.motion;if(!drawnAction){frame=locomotionFrame(direction.motion,elapsed,p.phase||0);const visualRequest={team:selectedTeamIds[p.team],kit:selectedKits[p.team],motion:direction.motion,direction:direction.index,appearance:p.roster?.appearance,position:p.roster?.position,frame};if(p.roster?.position==='GK'&&direction.motion!=='idle'&&goalkeeperLocomotion)try{dynamic=goalkeeperLocomotion.frame({...visualRequest,ticks:(elapsed+(p.phase||0))*60});}catch(error){console.warn('Falha na animação do goleiro; usando pose parada',error);goalkeeperLocomotion=null;}if(!dynamic&&(direction.motion==='idle'||p.roster?.position==='GK')&&idleRenderer)try{const palette=rosterTeam(p.team)?.kit?.[selectedKits[p.team]]?.sprite_palette;dynamic=idleRenderer.frame({...visualRequest,withBall:ball.owner===p,ticks:simulationTick,palette});}catch(error){console.warn('Falha na pose parada; usando locomoção',error);idleRenderer=null;}if(!dynamic)try{dynamic=descriptorLocomotion?.frame(visualRequest);}catch(error){console.warn('Falha no descritor; usando composição anterior',error);descriptorLocomotion=null;}if(!dynamic)try{dynamic=dynamicLocomotion?.frame(visualRequest);}catch(error){console.warn('Falha na composição dinâmica; usando folha existente',error);dynamicLocomotion=null;}if(!dynamic&&runtimeBody)try{const palette=rosterTeam(p.team)?.kit?.[selectedKits[p.team]]?.sprite_palette;dynamic=runtimeBody.frame({...visualRequest,motion:timingMotion,palette});}catch(error){console.warn('Falha nos dados de locomoção; usando folha existente',error);runtimeBody=null;}}if(!drawnAction&&(dynamic||(sheet.complete&&sheet.naturalWidth))){const frames=locomotionTiming[timingMotion].length,sourceW=dynamic?dynamic.width:(oam?sheet.naturalWidth/frames:48),sourceH=dynamic?dynamic.height:sheet.naturalHeight,targetH=visual.h,targetW=oam?sourceW*targetH/sourceH:visual.w,targetX=oam?-targetW/2:visual.offsetX;ctx.imageSmoothingEnabled=false;ctx.drawImage(dynamic||sheet,dynamic?0:frame*sourceW,0,sourceW,sourceH,targetX,visual.offsetY,targetW,targetH);}else if(!drawnAction){ctx.fillStyle='#f1b37e';ctx.beginPath();ctx.arc(0,-7,4.5,0,Math.PI*2);ctx.fill();ctx.fillStyle=c;ctx.fillRect(-5,-1,10,12);ctx.fillStyle='#e8eff0';ctx.font='700 8px DM Mono';ctx.textAlign='center';ctx.fillText(p.number,0,8);ctx.fillStyle='#142d3c';ctx.fillRect(-4,11,3,6);ctx.fillRect(1,11,3,6);}ctx.restore(); }
function drawBall(){const visual=actorVisual.ball;ctx.save();const point=pitchView().point(ball.x,ball.y);ctx.translate(point.x,point.y);const airborne=Math.min(1,Math.abs(ball.z)/80);ctx.fillStyle=`rgba(0,0,0,${.32-airborne*.15})`;ctx.beginPath();ctx.ellipse(1,6,visual.shadowX-airborne*2,visual.shadowY-airborne*.5,0,0,Math.PI*2);ctx.fill();ctx.translate(0,ball.z);if(ballSprite.complete&&ballSprite.naturalWidth===BALL_SOURCE_SIZE){ctx.imageSmoothingEnabled=false;const size=9.4;ctx.drawImage(ballSprite,-size/2,-size/2,size,size);}else{ctx.fillStyle='#f4f0dc';ctx.beginPath();ctx.arc(0,0,visual.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#243331';ctx.beginPath();ctx.arc(0,0,visual.patch,0,Math.PI*2);ctx.fill();}ctx.restore();}
const simulationClock = createSimulationClock(update);
document.addEventListener('visibilitychange', () => {
  simulationClock.reset();
  actionQueue.clear();
  last = performance.now();
  if (document.hidden) keys.clear();
});
addEventListener('blur', () => { keys.clear(); actionQueue.clear(); });
function frame(now){const dt=(now-last)/1000;last=now;if(!document.hidden)simulationClock.advance(dt);draw();requestAnimationFrame(frame);} requestAnimationFrame(frame);
