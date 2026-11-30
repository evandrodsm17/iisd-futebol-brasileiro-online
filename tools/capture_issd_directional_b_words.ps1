param([Parameter(Mandatory=$true)][ValidateSet('Up','UpRight','Right','DownRight','Down','DownLeft','Left','UpLeft')][string[]]$Directions,
 [ValidateSet('directional-b-words','directional-b-ground','directional-b-transition','directional-b-receipt','directional-b-receipt-route','directional-b-receipt-store','directional-b-priority','directional-b-priority-inverted')][string]$Group='directional-b-words', [switch]$GroundHooks, [switch]$TransitionHooks, [switch]$ReceiptHooks, [switch]$PriorityTest, [switch]$PriorityOpponent)
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskExe = Join-Path $taskRoot 'analysis\movement-progression-probe\bizhawk-2.11\EmuHawk.exe'
$taskLua = Join-Path $taskRoot 'tools\probe_issd_directional_b_ball.lua'
$taskRom = Join-Path $taskRoot 'International Superstar Soccer Deluxe\International Superstar Soccer Deluxe (USA).sfc'
if ($PriorityTest -and (-not $ReceiptHooks -or $Group -ne 'directional-b-priority' -or $Directions.Count -ne 1 -or $Directions[0] -ne 'Left')) { throw 'Teste sintético exige captura isolada Left com ReceiptHooks.' }
if ($PriorityOpponent -and (-not $ReceiptHooks -or $PriorityTest -or $Group -ne 'directional-b-priority-inverted' -or $Directions.Count -ne 1 -or $Directions[0] -ne 'Right')) { throw 'Teste sintético invertido exige captura isolada Right com ReceiptHooks.' }
if ($PriorityTest) { $env:ISSD_RECEIPT_PRIORITY_TEST = '1' } elseif ($PriorityOpponent) { $env:ISSD_RECEIPT_PRIORITY_TEST = '2' } else { Remove-Item Env:ISSD_RECEIPT_PRIORITY_TEST -ErrorAction SilentlyContinue }
foreach ($taskDirection in $Directions) {
 $taskOutput = Join-Path $taskRoot "analysis\$Group\$taskDirection"
 New-Item -ItemType Directory -Force -Path $taskOutput | Out-Null
 $taskWords = Join-Path $taskOutput 'words.jsonl'
 if (Test-Path -LiteralPath $taskWords) { throw "Captura existente preservada: $taskWords" }
 $taskConfig = Join-Path $taskOutput 'config.ini'
 Copy-Item -LiteralPath (Join-Path $taskRoot 'analysis\normal-pass-b-directions-v2\Right\config.ini') -Destination $taskConfig
 $env:ISSD_AUTO_OUTPUT_DIR = $taskOutput
 $env:ISSD_BALL_WORDS_OUTPUT = $taskWords
 if ($GroundHooks) { $env:ISSD_BALL_HOOKS_OUTPUT = Join-Path $taskOutput 'ground-hooks.jsonl' } else { Remove-Item Env:ISSD_BALL_HOOKS_OUTPUT -ErrorAction SilentlyContinue }
 if ($TransitionHooks) { $env:ISSD_BALL_TRANSITION_OUTPUT = Join-Path $taskOutput 'transition-hooks.jsonl' } else { Remove-Item Env:ISSD_BALL_TRANSITION_OUTPUT -ErrorAction SilentlyContinue }
 if ($ReceiptHooks) { $env:ISSD_BALL_RECEIPT_OUTPUT = Join-Path $taskOutput 'receipt-hooks.jsonl' } else { Remove-Item Env:ISSD_BALL_RECEIPT_OUTPUT -ErrorAction SilentlyContinue }
 $env:ISSD_AUTO_PROBE_SCRIPT = Join-Path $taskRoot 'tools\automate_issd_probe.lua'
 $env:ISSD_AUTO_REPLAY_STATE = Join-Path $taskRoot 'analysis\bsnes-shared-state\issd-auto-probe-20261102-211624-trigger.State'
 $env:ISSD_AUTO_SCENARIO = 'two_player_action_observation'
 $env:ISSD_AUTO_P2_BUTTON = 'B'
 $env:ISSD_AUTO_P2_ACTION = '1'
 $env:ISSD_AUTO_P2_ACTION_DIRECTION = $taskDirection
 $env:ISSD_AUTO_ACTION_EVERY_FRAME = '1'
 $taskArgs = @('--config="' + $taskConfig + '"', '--lua="' + $taskLua + '"', '"' + $taskRom + '"')
 $taskProcess = Start-Process -FilePath $taskExe -ArgumentList $taskArgs -WorkingDirectory (Split-Path $taskExe) -WindowStyle Hidden -PassThru
 if (-not $taskProcess.WaitForExit(60000)) { Stop-Process -Id $taskProcess.Id -Force; throw "Replay expirou: $taskDirection" }
 if ($taskProcess.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $taskWords)) { throw "Replay não concluiu: $taskDirection" }
 Write-Output "Captura concluída: $taskDirection"
}
