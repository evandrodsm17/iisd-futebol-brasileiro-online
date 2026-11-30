# Roteiro de mecânica fiel — ISS Deluxe

Para prioridades e acompanhamento de implementação, consulte o
[checklist de física, eventos e animações](issd-checklist-fisica-animacoes.md).

## Pontos de entrada confirmados

| Sistema | ROM / RAM | Papel |
| --- | --- | --- |
| Filtro de ator por fase | `$7E:00C0` → `$83:CF86` | Gate de 15 entradas; não é a máquina completa de fases |
| Fase secundária | `$83:F375` | Continuação do dispatch de fase |
| Colisão/física | `$83:D77F` | Modos de colisão e bola |
| Sequenciador associado à bola | `$83:D9A5` | Seis estados e temporizadores identificados; associação específica com trave ou rede ainda não comprovada |
| Mergulho GK | `$83:DCAA` | Defesa baixa/alta do goleiro |
| Captura GK | `$83:DDA1` | Segurar e proteger a bola |
| Sequenciador de jogador | `$84:A35F` | Seleção/composição de animação |

## Ordem de reconstrução

1. Registrar fase e registros de bola/jogador ao longo de jogo natural.
2. Substituir posse e bola livre pelo modo de colisão observado.
3. Ligar passe/chute às trajetórias observadas.
4. Integrar goleiro, rede e trave.
5. Tratar faltas, reinícios e cartão pelo dispatch de fase.

Nenhuma etapa promove uma regra do protótipo a comportamento final sem uma
rotina, tabela ou captura correspondente da ROM USA.

O código web atual mantém bola livre, posse por proximidade, atrito, quique e
reinícios apenas para que a tela de partida seja navegável. Eles não são
equivalentes à máquina da ROM e devem ser substituídos — e não ajustados por
sensação — conforme os handlers e registros forem recuperados.

## Melhorias jogáveis provisórias — contato e saídas

O protótipo agora resolve sobreposição entre atletas após seus deslocamentos,
com uma área elíptica de contato em unidades do navegador, redistribuição de
posição dentro dos limites e remoção apenas da velocidade de aproximação.
`dist/player-contact.mjs` usa quatro passagens para lidar com grupos. Raios,
resposta, massa e tratamento de contato são valores provisórios; não se trata
de atrito, disputa corporal, falta ou física de contato da ROM. Em aglomerações
extremas, quatro passagens não garantem ausência absoluta de sobreposição.

`dist/field-events.mjs` classifica a primeira linha cruzada pela trajetória da
bola e distingue lateral, gol, escanteio e tiro de meta pela última equipe a
tocar. Usa o campo lógico do protótipo, raio de bola 4,7 e altura de travessão
24 unidades, ainda sem calibração nativa. Cruzamento simultâneo de duas linhas
é resolvido por ordem determinística, não por regra original comprovada. As
reposições continuam imediatas; posicionamento, cobrança e fases originais
seguem pendentes.

O botão de pressão permite ao jogador controlado tomar posse de uma bola no
chão que pertença ao adversário quando passa pelo teste de contato já adaptado
de `84:E8B0`; o intervalo de 420 ms e a transferência são provisórios. Não há
animação ou máquina de estados de carrinho implementada por essa ação. O teste de contato da bola possui evidência própria,
mas isso não valida a regra de roubo nem os resultados da colisão entre atletas.

Os testes `dist/test-player-contact.mjs`, `dist/test-field-events.mjs` e
`dist/test-ball-steal.mjs` cobrem separação, limites, posse e decisões de
saída. O próximo passo é confrontar contato, carrinho, trajetórias e reinícios
com registros da ROM antes de trocar essas aproximações por suas máquinas.

### Investigação do contato durante carrinho

Na rota `84:A056 → 84:A08D`, a ROM instala `$70=12`, `$72=8` e o script
`82:DB25`. Quando o ator não é o apontado por `$00A6`, o handler decrementa
`$70`; no intervalo resultante de 0 a 7 e com bits `$0420` de `$6E` limpos,
ele chama a verificação `85:F11A`. Há uma chamada anterior a `84:E8B0`: se
ela retorna carry limpo, `85:F125` é executada antes e pode alterar o estado.
Portanto a janela, sozinha, não determina um roubo ou uma falta.

`85:F11A` seleciona a tabela `81:CF6B`, cujas primeiras seis words são
`12,24,8,16,8,16`, e entra na verificação compartilhada `85:FAEA/FAF1`.
Ela aplica condições de fase e flags, testa as três coordenadas do ator e da
bola com offsets e marca `$0400` em `$6E` quando o volume é aceito. Valores
estão em unidades nativas, sem conversão calibrada para o campo web. O modelo
em `dist/native-slide-ball-gate.mjs` cobre a ramificação restrita em que a
verificação anterior retorna carry definido; o outro caminho permanece
explicitamente pendente, porque pode executar `85:F125` antes do teste.

Em replay isolado, oito chamadas ao gate compartilhado rejeitaram a bola fora
do volume, coincidindo com o modelo de aritmética de 16 bits. Uma nona aceitou
o contato e marcou `$0400` após ajuste **sintético** das coordenadas da bola na
RAM, restauradas antes do retorno. Essas chamadas ocorreram sob o script
`$DF7F`, não durante `$DB25`: validam a rotina compartilhada nesses exemplos,
mas ainda não demonstram um carrinho real, o botão de entrada nem seu resultado
físico. Evidência: `docs/issd-slide-ball-gate-probe.json`; tabela e ressalvas:
`dist/data/issd-slide-ball-gate.json`.

Testes adicionais comparam 500 entradas do modelo JavaScript com o modelo
Python existente e verificam as bordas e flags. O código continua fora do
jogo até haver correspondência de unidades e captura da sequência completa de
carrinho, contato e resposta.

### Entradas defensivas em replay controlado

Em cinco execuções isoladas do mesmo estado salvo, com dois jogadores humanos,
o jogador selecionado do P1 era `$0F00` e `$00A6` apontava para `$1900`,
do outro lado. Entre os passos relativos 480 e 485 foi pressionado apenas um
botão do P1; a execução de controle não recebeu botão. Antes disso, os 245
registros comuns observados são iguais nos campos comparados, incluindo
atores, scripts, controles e posição e velocidade da bola. As quatro
comparações confirmaram os seis quadros de entrada e a cobertura prevista.

| Entrada P1 | Estado e script observados no passo 480 | Passo 500 |
| --- | --- | --- |
| Nenhuma | `$0050`, `$DA56` | `$0050`, `$DA56` |
| A (`$0080`) | `$02C8`, `$DF7F` | `$02F8`, `$DB5B` |
| B (`$8000`) | `$02C0`, `$D110` | `$0050`, `$DA56` |
| X (`$0040`) | `$0050`, `$DA56` | `$0050`, `$DA56` |
| Y (`$4000`) | `$0050`, `$DA56` | `$0050`, `$DA56` |

Essas identificações são estados e scripts, não nomes comprovados de
movimentos. Em particular, a entrada A desta situação não iniciou o script
`$DB25` da rota acima; o uso do mesmo `$DF7F` que apareceu na investigação do
gate compartilhado não comprova que houve carrinho ou contato. A igualdade
dos campos registrados tampouco prova igualdade de toda a memória oculta, e os
resultados não generalizam para outras distâncias, direções, configurações de
controle ou condições de posse. O registro resumido, hashes e limitações estão
em `docs/issd-p1-defense-matrix.json`. O estado salvo e as capturas brutas
permanecem locais, fora da distribuição. A reprodução usa
`tools/automate_issd_probe.lua` com `ISSD_AUTO_P1_BUTTON` e o sumarizador
`tools/summarize_issd_p1_defense_matrix.py`.

Próximo passo: rastrear as condições que escolhem `$DF7F` ou `$DB25` e a
sequência de estados após contato real, antes de ligar qualquer entrada ou
consequência ao jogo web.

### Bifurcação das ações defensivas

Três novos replays passivos (A, B e controle) registraram a execução do ator
selecionado em pontos do banco `$84`. Para cada botão, 245 amostras anteriores
coincidiram com os campos ampliados registrados no controle; os seis quadros
do botão também foram conferidos. A execução do frame 4275 mostrou:

- Com A, `84:9FED` encontrou `$6E=$A080`, com bit `$4000` limpo, e passou a
  `84:A124`. Depois de `80:D56D`, `$68=10`, levando a `84:A136` em vez da
  entrada direta `84:A056`. A chamada `80:E450` retornou carry limpo e o
  resultado de `80:E46B` foi não zero; assim foi executado `84:A16E`, que
  preparou estado `$02C8` e script `$DF7F`.
- Com B, `84:9FED` encontrou `$6E=$C080`, com bit `$4000` ativo, e desviou
  para `84:A00C`, que prepara estado `$02C0` e script `$D110`.
- No controle, esses pontos de entrada não ocorreram naquele frame. A
  relação entre botão e bits internos é observada nessa condição específica;
  não é uma tabela universal de comandos.

O hook de `84:A08D` foi chamado no estado `$02C8` com script `$DF7F`, e o
gate de bola `85:FAEA` foi chamado nos frames 4280 a 4287. Portanto `84:A08D`
é compartilhado: sua execução, isoladamente, não prova que o estado é
`$02D0` nem que o script é `$DB25`. O hook do gate registra entrada, não
resultado da colisão. A prova anterior de rejeição natural e contato
sintético continua limitada aos testes documentados acima; ainda não há prova
de transferência de posse ou falta nesta ação. O resumo rastreável, hashes e
valores dos registradores estão em `docs/issd-defense-route-probe.json`;
o observador e a auditoria são `tools/probe_issd_defense_route.lua` e
`tools/audit_issd_defense_route.py`. Capturas brutas e ROM permanecem locais.

Falta provocar ou localizar a rota `$DB25` naturalmente, identificar o papel
de `$68` e dos cálculos `80:E450/80:E46B`, e capturar a resposta completa a
contato sem alterar a RAM. Esses resultados não substituem as aproximações de
colisão e roubo já presentes no navegador.

### Aproximação controlada e contato natural

Novos replays mantiveram o estado inicial e os comandos anteriores, mas
aplicaram um deslocamento ao P1 nos 40 quadros que antecedem a ação A. Para
as direções Right e DownRight houve um controle independente com a mesma
aproximação e sem o botão A. A auditoria encontrou 245 amostras anteriores
iguais nos campos registrados e confirmou os seis quadros da entrada; isso
não compara toda a memória nem prova identidade de estados ocultos.

- **Right:** a ação entrou em `$02C8/$DF7F`. No frame 4280, a chamada passiva
  a `85:FAEA` retornou carry limpo e o bit `$0400` apareceu em `$6E`, sem
  escrita sintética. Na primeira amostra seguinte, o vínculo `$00A6` mudou
  de `$1900` para o ator `$0F00`; no controle equivalente permaneceu `$1900`.
  A sequência prosseguiu por `$02F8/$DB5B`. Isso associa contato aceito e
  mudança de vínculo neste cenário, mas ainda não demonstra qual instrução
  escreveu o vínculo nem estabelece a regra geral de roubo.
- **DownRight:** a ação entrou naturalmente em `$02D0/$DB25`. As oito
  chamadas observadas ao gate nos frames 4280–4287 retornaram carry definido;
  não houve mudança de `$00A6` em relação ao controle nas amostras analisadas.
  Isso confirma a entrada natural e rejeições nesse contexto, não um contato
  aceito ou falta durante `$DB25`.

As direções são nomes de entrada do replay, não nomes de direção interna da
ROM. Os dados pareados, coordenadas, estados, flags, hashes e limitações estão
em `docs/issd-defense-approach-probe.json`; a reprodução usa
`ISSD_AUTO_P1_APPROACH` com `tools/automate_issd_probe.lua`, o observador
passivo `tools/probe_issd_slide_ball_gate.lua` e a auditoria
`tools/audit_issd_defense_approach.py`. Não foram alteradas posições em RAM,
e a ROM e os arquivos brutos permanecem locais. A seleção do jogador pode
mudar durante a partida; a auditoria identifica o ator selecionado antes do
comando, em vez de presumir que ele permaneça selecionado depois.

Próximo passo: rastrear o escritor de `$00A6` e os efeitos sobre o ator e a
bola no caso Right; buscar contato aceito sob `$DB25` em mais geometrias e
comparar falta, queda e recuperação antes de integrar ao navegador.

### Escrita do vínculo após contato aceito

Um novo par de replays passivos reproduziu a aproximação Right com A e o
controle sem A. As 245 amostras anteriores conferidas e os registros dos
hooks anteriores ao comando coincidem entre os dois; as entradas também
foram conferidas. No frame 4280 do caso com A, para o ator `$0F00`:

1. `85:F11A` chamou o gate; ele retornou carry limpo, e em `85:F12A` o bit
   `$0400` de `$6E` já estava ativo. `$00A6` ainda apontava para `$1900`.
2. A execução alcançou `85:F137`, ramo em que a rotina escreve o ator em
   `$0076,x` e prepara `$0078,x` para o ator apontado pelo vínculo anterior.
   Os efeitos e a semântica completa desses campos ainda precisam de captura.
3. O caminho `85:F178 → 85:F18E` chamou `85:F8B9`; dentro dele, em
   `85:F8D9`, `STZ $00A6` limpou o vínculo. No hook seguinte, em `85:F8DC`,
   ele já era zero.
4. Após o retorno, em `85:F192`, `STX $00A6` foi executado com `X=$0F00`;
   o hook em `85:F195` confirmou `$00A6=$0F00`. O controle sem A não
   executou esses pontos na janela equivalente.

O monitor genérico de escrita não capturou essa alteração mesmo com hooks
registrados; por isso a evidência acima vem de hooks de execução antes e
depois das instruções, não de uma suposta captura de escrita. Os dados e
limitações estão em `docs/issd-defense-link-probe.json`, produzidos por
`tools/probe_issd_defense_link.lua` e `tools/audit_issd_defense_link.py`.
Trata-se de uma sequência real sob `$02C8/$DF7F`, não de prova de contato
aceito sob `$02D0/$DB25`, nem de uma regra genérica para todas as disputas.
Seis durações adicionais de aproximação DownRight alcançaram `$DB25`, mas
as chamadas observadas ao gate continuaram rejeitadas; sem controle pareado
essas buscas são exploração, não evidência de regra ou resultado de falta.

Próximo passo: observar os campos e estados do adversário após `85:F137` e
buscar um contato aceito sob `$DB25`; calibrar unidades nativas antes de
usar qualquer consequência como substituição da disputa provisória web.
Uma captura posterior encontrou um gate aceito sob `$DB25` com salto e vínculo
preservado; veja a auditoria em **Gate de bola aceito e salto** abaixo.

### Reação do adversário após o contato observado

No mesmo cenário pareado de `$02C8/$DF7F`, o traço passivo acompanhou o ator
que tinha o vínculo anterior, `$1900`, até o frame 4380. No frame 4280,
`85:F137` atribuiu `$0F00` a `$1900+76`, e `85:F175` alterou `$1900+78` de
`$000C` para `$0002`. Depois da mudança de vínculo para `$0F00`, o adversário
executou `84:A346 → 84:A36D → 80:F005 → 84:A52B`. Os hooks antes/depois e
o controle sem ação estão em `docs/issd-defense-opponent.json`.

| Frames observados | Estado | Script | Descritor inicial |
| --- | --- | --- | --- |
| 4281–4291 | `$0328` | `$DB05` | `$B5A1` |
| 4292–4299 | `$0330` | `$DB15` | `$B5AA` |
| 4300–4315 | `$0360` | `$DDAC` | `$B4F6` |
| 4316–4380 | `$0350` | `$E214` | `$C249`, depois outras poses |

Os rótulos de assets associados aos três primeiros descritores incluem
`KnockedOnButt` e `OnBack`, sugerindo reação de queda. São nomes de fontes
gráficas, não validação das poses OAM ou de toda a animação. No controle sem
ação, o adversário permaneceu no estado `$00B8` durante a janela.

`$00C0` permaneceu zero nas amostras de ambos os replays, e o hook de entrada
de `80:F005` foi observado com `$1E50=0`. Isso **não comprova** a regra de
falta nem sua polaridade, e a reação ainda estava em `$0350` no fim da janela;
não se deve afirmar que se recuperou. A captura não é um contato aceito sob
`$DB25`. O auditor `tools/audit_issd_defense_opponent.py` valida a comparação
com o controle, os hooks e a cadeia observada, enquanto a instrumentação
`tools/probe_issd_defense_opponent.lua` não altera a RAM. Ainda é necessário
capturar os ramos de falta e a saída completa da reação antes de integrar ao
motor web.

#### Saída da reação no replay estendido

Uma observação pareada estendida até o frame 4550 acompanhou a saída desse
mesmo estado: no frame 4435, `84:A6D7` terminou a sequência, alcançou
`84:A6E9` e chamou `84:9FAF`; a partir do frame 4436 o adversário entrou em
`$02F8/$DB5B`. Em 4483, a rotina seguiu para `84:878A` sem o vínculo da
bola e, no frame 4484, o ator apareceu em `$0010/$D320`, uma pose parada.
O vínculo da bola permanecia com `$0F00`. O controle sem a ação não percorreu
essa cadeia. Isto é uma sequência de recuperação observada, não uma prova
de que todas as quedas sigam o mesmo caminho ou duração.

Nessa rota, `84:9FAF` usa a tabela `$82:DB6F`: os três descritores de
recuperação duraram 16 quadros cada, diferentemente dos 5 quadros por pose da
outra rota de `$DB5B` documentada para o carrinho. `docs/issd-defense-recovery.json`
contém os registros e hashes auditados. A fase `$00C0` permaneceu zero na
janela registrada; a decisão de falta e suas alternativas ainda não estão
resolvidas. Nenhuma dessas durações foi integrada à física provisória web.

### Ramificações de falta e árbitro em replays pareados

Foram executados replays isolados com o mesmo estado inicial e aproximação,
cada um acompanhado de controle sem o comando defensivo. Os valores de
`$1E50` (configuração de faltas) e `$1E58` (índice do árbitro) foram
**alterados sinteticamente em RAM após carregar o estado salvo**; a ROM e o
estado salvo original não foram modificados. Os números abaixo não são
traduzidos para ON/OFF ou nomes de árbitro sem prova adicional do menu.

Com `$1E50=0` e índice de árbitro original `$1E58=1`, o contato aceito passou
por `80:F005 → F047 → F04F → F06A`, marcou o bit `$0100` em `$12F6` e
retornou carry limpo. Com `$1E50=1`, a mesma janela seguiu diretamente para
`80:F045`, também com carry limpo, sem esse bit. Em ambos os casos a fase
`$00C0` permaneceu zero até o frame 4550. As amostras registradas antes da
ação coincidiram nos controles; isso não prova igualdade de toda a memória ou
da evolução aleatória depois da ação. Evidência:
`docs/issd-foul-setting-paired.json`.

Com `$1E50=0` e `$1E58=0` sintéticos, o mesmo contato passou por
`80:F047 → F125`, retornou carry definido e o campo `$00BA` passou a `$0003`;
no frame seguinte a fase mudou para `$0004`. A imagem local do frame 4306
mostra a mensagem **FOUL**, enquanto a imagem do controle pareado não a
mostra; a leitura visual foi conferida manualmente, não por reconhecimento
automático de texto. Com índices sintéticos 1 e 2, essa execução específica
retornou carry limpo e não exibiu a mesma mudança de fase na janela. O estado
salvo tinha índice 1 originalmente, portanto o caso de índice 0 não é uma
captura inteiramente natural. Evidência e hashes:
`docs/issd-foul-referee-replay.json`.

Os três controles e suas ações tiveram 245 amostras anteriores coincidentes
nos campos registrados. A alteração de índice revela uma ramificação real,
mas não prova uma tabela geral de rigor dos árbitros, nem o comportamento
de outras direções, configurações, contatos ou do script `$DB25`. O reinício
após a falta, a posição da cobrança e cartões ainda precisam ser observados.
Os auditores são `tools/audit_issd_foul_setting.py` e
`tools/audit_issd_foul_referees.py`; a captura registra explicitamente cada
intervenção sintética. Nenhuma regra nova foi promovida ao motor web.

### Continuação do fluxo jogável

`dist/match-flow.mjs` prepara o cobrador e a direção de reinício para evitar
que a bola seja colocada imediatamente para fora. Em reposições da equipe do
usuário, o controle passa ao cobrador; em tiro de meta é priorizado o goleiro.
Essas são escolhas provisórias da aplicação, não a sequência original de
reposição, e a cobrança continua imediata.

Jogadores controlados pela CPU podem finalizar perto do gol e o goleiro da
CPU pode afastar a bola depois de recebê-la. A CPU também pode tomar uma bola
no chão quando um adversário está próximo, após proteção provisória de um
segundo da nova posse. Distâncias, tempo, velocidade e seleção dessas ações
foram definidos para permitir partidas, não extraídos da ROM. O chute do usuário
conserva os parâmetros anteriores; o chute automático usa trajetória mais baixa
para poder passar sob o travessão provisório. Falta reconstruir a IA, disputa,
faltas, carrinho, cobranças e estados originais. `dist/test-match-flow.mjs`
verifica seleção do cobrador, orientação, disputa, goleiro e uma finalização
automática que chega ao gol.

## Projeção e geometria confirmadas para a próxima telemetria

O capturador passivo passa a registrar `stadium.layout` em `$7E:0086`, o
comprimento/largura nativos em `$7E:12A2/$7E:12A4` e a origem de câmera em
`$7E:13A0/$7E:13B0`. A alteração corrige a leitura anterior de câmera em
`$00A0/$00A2`, que não era a origem de visualização do jogo.

O leitor de recursos do `issd-native` confirma que os oito layouts originais
usam comprimentos `1792, 1856, 1984, 2048, 1920, 1920, 1792, 2176` e larguras
`576, 640, 704, 640, 640, 576, 704, 704`, extraídos da tabela ROM
`$81:EC47`. Esses valores serão usados apenas depois de aparecerem numa nova
telemetria; não serão aplicados retroativamente ao traço que não os registrou.

`tools/extract_issd_stadium_geometry.py` valida essa tabela diretamente na
ROM USA headerless e grava apenas os pares decodificados em
`dist/data/issd-stadium-geometry.json`. A ROM e seus bytes não entram no
repositório nem na distribuição web.

Os oito previews visuais extraídos estão em
`dist/assets/issd/stadium/layout-0.png` até `layout-7.png`, cada um com seu
manifesto de MD5/layout/dimensões. A tela de configuração web já permite
selecioná-los pelos mesmos índices de `StadiumIDs`; para a ROM USA, o estado
inicial é o layout 1.

## Seleção de estádio

O fluxo de configuração da partida usa `RAM_ISSD_MainMenu_SelectedStadium`
em `$7E:1FA2`. Em `CODE_85A4F8`, a ROM aplica `AND #$0007` e copia o valor
para `$7E:0086`, o seletor consumido pelo carregador de recursos em
`CODE_8B8CDE`. Os oito índices válidos e seus nomes estão definidos no
disassembly: `0 Japan`, `1 USA`, `2 Spain`, `3 Italy`, `4 England`,
`5 Germany`, `6 Brazil`, `7 Nigeria`.

A inicialização USA (`CODE_85A3B1`) define `StadiumIDs_USA` (`1`) como
padrão. Por isso o navegador carrega `layout-1.png` como cenário inicial em
vez de `layout-0.png`. A interface de configuração usa somente esses oito
valores e troca o preview/cenário sem inventar um nono estádio.

O manifesto `dist/data/issd-stadium-layouts.json` fornece ao navegador o
nome, arquivo e recorte de cada preview. `tools/build_issd_stadium_layout_manifest.py`
obtém cada recorte pelo limite RGB não-preto da própria extração, que reproduz
o recorte anterior do layout 0; portanto a troca de cenário não reutiliza
coordenadas de outra imagem.

Em fluxos sem escolha manual, `CODE_85C058` também pode produzir `$0086` por
uma tabela de cenário (`DATA_8BFC28`) ou pela rotina `CODE_858419`. Esses
caminhos ficarão separados da futura escolha manual para preservar o
comportamento de cada modo original.

## Opções de partida

`CODE_85:A456` normaliza as opções escolhidas no menu antes de iniciar a
partida. O manifesto `dist/data/issd-match-settings.json` registra as faixas
confirmadas: cinco níveis, três opções de tempo, regras binárias, três horários
e três climas, oito estádios e três árbitros mais a opção aleatória. Ele é um
contrato de armazenamento da ROM, não uma afirmação de que os respectivos
efeitos já foram reproduzidos no navegador.

A tela atual materializa o contrato de armazenamento dessas opções para a
partida web. Somente a seleção de estádio já altera a apresentação; nível,
tempo, regras, horário, clima e árbitro permanecem dados selecionáveis até que
as rotinas que consomem cada campo sejam validadas na ROM. Assim a interface
não antecipa efeitos de mecânica ainda não comprovados.

`tools/extract_issd_match_setting_transfer.py` agora recupera a transferência
inteira de `CODE_85:A456` a partir do disassembly e grava
`dist/data/issd-match-setting-transfer.json`. O registro inclui as doze
transferências reais do trecho: as dez opções da partida, som e o flag de
locução marcado como não usado. Para cada uma, preserva os endereços WRAM de
menu, destino em jogo e linhas-fonte. Isso separa o fato já provado — por
exemplo, estádio termina em `$7E:0086` — do efeito de jogo que ainda requer
análise de cada consumidor.

O índice complementar `dist/data/issd-match-setting-consumers.json`, gerado
por `tools/extract_issd_match_setting_consumers.py`, encontra 136 acessos
explícitos aos dez registros de partida que mantêm símbolos `InGame`.
Ele identifica rotinas e leitura/escrita, sem nomear o resultado de um ramo:
por exemplo, `CurrentOffSideSetting` é lido em `CODE_80:D5DF`, e
`CurrentYellowCardSetting` em `CODE_80:F076`. Este é o ponto de partida
reproduzível para recuperar cada regra; o índice não transforma esses acessos
em uma implementação web prematura.

## Relógio

O código de interface em `CODE_83:C201` usa BCD e consulta
`DATA_81:AC83`; `CODE_A4:9401` só atualiza o contador quando os flags de pausa
não estão ativos e compara contra `60` frames. A porta de elegibilidade faz OR
de `$11FA/$00C0/$00B8/$00B6/$00BA`: qualquer valor não-zero impede tanto o
incremento do contador de frames quanto o tick BCD. Esses campos são
bloqueadores internos observados, não nomes de pausa, reinício ou fase já
resolvidos. O extrator
`tools/extract_issd_match_clock.py` grava os valores e fontes em
`dist/data/issd-match-clock.json`: além dos offsets de exibição, ele recupera
as duas tabelas de contagem inicial de `CODE_A4:A4926F` (`$81:E893` e
`$81:E89B`). `CODE_83:B02C` zera `$00A8` na inicialização e, portanto, prova
que a primeira partida usa a tabela `$81:E893`. A semântica do contador e o
quarto índice das tabelas continuam pendentes. Por isso o relógio simplificado
do navegador não foi substituído até que a transição de fases e as interrupções
sejam validadas em execução.

`CODE_A4:93CC` também foi recuperada: sob `SED`, reduz `$0001` enquanto o byte
BCD inferior é não-zero e reduz `$0041` quando ele é zero (`0500 → 0459`). O
Canvas usa a tabela inicial da primeira etapa (`$00A8 = 0`) e essa transformação
para apresentar a contagem regressiva das três opções de tempo. Ainda não
implementa os bloqueadores internos nem a transição de intervalo/fim ao chegar
em zero; por isso a apresentação congela em `00:00`, sem inventar uma fase.
O caminho nativo de zero em `A4:92CF` limpa `$16D8`, incrementa `$16F8` e muda
um atributo de exibição, mas não escreve diretamente `$00A8`. Logo, a mudança
de etapa precisa ser localizada fora da rotina de relógio antes de ser
implementada.

`A4:9456` separa os índices de fase em dois grupos para a tabela de exibição:
`0/1` usam o índice base de tempo e `2/3` recebem deslocamento de três. Essa
partição é confirmada, mas seus nomes esportivos e o escritor que move o jogo
entre os grupos continuam pendentes.

O navegador implementa a subtração BCD em `dist/match-clock.mjs`, com ajuste
decimal explícito: por exemplo, `05:00 → 04:59` e `04:50 → 04:49`. A antiga
subtração binária gerava bytes inválidos como `$BF`, exibidos como `123`.
O teste `dist/test-match-clock.mjs` verifica as transições e uma contagem
completa de cinco minutos. Isso corrige apenas a exibição e o decremento;
os bloqueios e transições de período continuam pendentes.

O navegador já aplica o trecho de inicialização comprovado: ao começar uma
**nova** partida, zera placares e o progresso exibido do relógio. Isso fica
separado de reinícios dentro da partida, que preservam o tempo. O limite de
duração, intervalos e a transição de fim de período ainda não foram conectados
ao motor web. As capturas posteriores da seção **Fluxo de períodos em partida
aberta** acrescentam observações de execução a esse mapeamento estático.

## Câmera ampla

O código `issd-native` oferece perfis modernos `TACTICAL (80%)` e
`TACTICAL WIDE (67%)`, com projeções `4/5` e `2/3`. Eles estão registrados em
`dist/data/issd-camera-profiles.json` como extensões opt-in, e não como valores
originais da ROM. A projeção de referência continuará dependente da origem de
câmera capturada em `$7E:13A0/$7E:13B0` e do frame correspondente.

### Preparação da falta e seleção de ator — replay pareado

No cenário de contato `$DF7F`, com valores sintéticos `$1E50=0` e
`$1E58=0` aplicados apenas à RAM do replay, o caminho observado no frame 4281
foi `A4:DB90 → A4:DD11 → A4:DD45 → A4:DD6A → A4:DDB7`. O controle
sem a ação não executou esses hooks. O contato havia registrado `$00C4=$0F00`
e `$00C6=$1900`; a chamada `80:E2E1` retornou `$1200` em X e o código o
armazenou em `$11E8`. No frame seguinte `$00C0=$00C2=4`. O slot selecionado
permaneceu `$1200` e a fase 4 permaneceu ativa até o frame 5000, sem uma
entrada deliberada posterior de cobrança. Isso confirma a preparação nesse
cenário, não a execução de uma cobrança nem uma regra universal de escolha.

Estática: `A4:DB90` usa `$00C6` para obter `$00CA/$00CE` quando `$00BC=3`
e despacha a entrada correspondente para `A4:DD11`. Na rota observada,
`A4:DD6A` lê o campo `$88` do ator `$00C4` e passa o valor a `80:E2E1`,
que transforma coordenadas e percorre dez slots de atores, com filtros e
comparações adicionais. Não é correto reduzi-la a uma seleção do atleta
mais próximo sem analisar esses filtros. `A4:DDB7` escreve a fase 4 pelo
caminho `A4:DCA6`. Outra rotina, `A4:DCC8`, também contém escrita de fase e
posicionamento de bola, mas **não foi executada nesta captura**; sua relação
com a retomada observada continua pendente. As coordenadas registradas em
`$00CA/$00CE` não foram diretamente comparadas às coordenadas de tela.

A evidência reproduzível está em `docs/issd-foul-restart-paired.json` e
`tools/audit_issd_foul_restart.py`; o observador é
`tools/probe_issd_defense_opponent.lua`. As capturas locais completas e a ROM
não são distribuídas. Próximo passo: rastrear os estados e comandos do slot
`$1200`, com entrada deliberada e controle pareado, para distinguir a
preparação da execução efetiva e acompanhar bola, relógio e transição de fase.

### Cobrança com entrada controlada — uma falta

Três replays reproduziram a mesma falta da seção anterior, com as mesmas
alterações sintéticas em RAM (`$1E50=0`, `$1E58=0`). No passo relativo 800,
foi enviado ao controle 2 um pulso de seis passos de A, B ou nenhum botão.
As amostras registradas antes do pulso foram idênticas entre os três replays;
no início do pulso o controle 2 apontava para o atleta `$1200`. Essa igualdade
não cobre estados internos que não foram registrados.

Nos dois testes com botão, as amostras do atleta mostraram os estados/scripts
`$0460/$D69A → $0468/$CF9F → $0470/$D1C5`. No frame 4613, a
observação por frame registrou a fase `$00C0` passando de 4 a 0 e o tipo da
bola passando de `$000E` a `$0003` com A ou `$0002` com B. Na amostra desse
frame, os componentes brutos de velocidade `(vx, vy, vz)` eram,
respectivamente, `($FFFB,$FFFF,$FFFB)` e `($FFF8,$FFFF,$FFFE)`.
No controle sem botão a fase 4 permaneceu ativa até o frame 5000. Os valores
são palavras de 16 bits, ainda não convertidas para unidades físicas; esses
resultados não estabelecem, por si só, os rótulos de passe ou chute, nem a
montagem visual completa da animação. O relógio não foi medido neste ensaio.

A sonda registra explicitamente botão, controle, passo e duração via
`ISSD_AUTO_P2_RESTART_BUTTON` e exige replay isolado. Fontes e hashes estão em
`docs/issd-foul-kick-input.json`, auditados por
`tools/audit_issd_foul_kick_input.py`. Próximo passo: correlacionar os scripts
`$CF9F/$D1C5` com descritores e composição gráfica, e medir separadamente
relógio e posições em coordenadas de mundo antes de aplicar a cobrança no jogo
web.

### Relógio e descritores da cobrança A

Em um novo par de replays do mesmo cenário sintético, `$16D0` permaneceu no
valor BCD `$0451` (4:51) durante os frames 4282–4612, com a fase 4 ativa.
Depois da cobrança A, a fase passou a zero no frame 4613 e o relógio caiu para
`$0450` no frame 4668. No controle sem comando, tanto a fase 4 quanto o
valor `$0451` permaneceram até o frame 5000. Essa medida vale para o cenário
observado e não define o comportamento do relógio em todas as interrupções.

Para o jogador `$1200`, uma captura por frame registrou a sequência seguinte
(`script: descritores`, direção interna indicada entre parênteses):

- `$CF9F`: `$A791 → A79A → A7A3 → A7AC` (direção 3).
- `$D1C5`: `$AD4C → AD55 → AD5E → AD67` (direção 3), seguido de
  `$AD3A` quando a direção passou a 4 no frame 4613.

Foram preservadas localmente 36 amostras com OAM, VRAM, CGRAM e imagem;
a sequência e o relógio são auditados por
`tools/audit_issd_foul_kick_graphics_clock.py`, com hashes e limitações em
`docs/issd-foul-kick-graphics-clock.json`. A presença dessas capturas ainda
não valida quais entradas OAM pertencem ao jogador nem o alinhamento da PPU
com o frame lógico. Por isso, estes descritores não são uma spritesheet ou
composição visual validada, e a animação de cobrança ainda não foi aplicada
como definitiva no jogo web.

### Validação visual do corpo na cobrança A

Em replay isolado equivalente ao da captura anterior, os ganchos da lista de
renderização identificaram os slots OAM do ator `$1200`. Para oito quadros
preparados entre 4596 e 4612, as 50 peças do corpo corresponderam à geometria
e ao espelho OAM; as mesmas peças corresponderam à OAM da PPU no frame de
exibição seguinte. Os 2.857 pixels visíveis compostos desses slots também
coincidiram com as respectivas imagens do emulador. Para `$AD4C`, `$AD55`,
`$AD5E` e `$AD67`, os registros de geometria ainda coincidiram com os bytes
da ROM no banco `$88`. Para `$A791`, `$A79A`, `$A7A3` e `$A7AC`, a geometria
foi capturada em WRAM: há correspondência com OAM e imagem, mas não se afirma
que sua extração direta da ROM já esteja validada.

Na mudança para `$AD3A`, direção 4, a geometria preparada no frame 4613
coincidiu com o espelho, mas as seis peças divergiram da amostra seguinte da
PPU. A sincronização desse quadro permanece em aberto; ele não entra nos oito
quadros validados. O cabelo e outros objetos auxiliares também não estão
cobertos. A evidência, hashes e limites constam em
`docs/issd-foul-kick-body-geometry.json`, reproduzidos por
`tools/audit_issd_foul_kick_body_geometry.py`. A ROM, imagens e dumps gráficos
continuam locais. O coletor `capture_issd_slide_replay.lua` agora respeita o
ator solicitado também na captura ao fim do frame.

### Passe no protótipo web — comportamento visual provisório

A partida web já acionava a folha local `$D100` ao executar `pass()`, mas a
primeira tentativa iniciava o download apenas durante o desenho e podia
terminar antes de a imagem ficar disponível. `dist/game.js` havia passado a solicitar
antecipadamente as folhas de ação existentes; a correção abaixo desativou as
folhas provisórias de passe por conterem fragmentos incorretos. O passe agora calcula o setor visual a partir do direcional pressionado ou da
última orientação do jogador; direções de animação ausentes ainda usam o
fallback anterior.

Isso melhora a demonstração web, mas permanece um adaptador experimental:
`$D100` não foi confirmado como passe normal, as folhas possuem composição e
aparência capturadas, o tempo usa multiplicador de prévia, e a física do passe
continua provisória. A sequência `$CF9F → D1C5` validada acima refere-se à
cobrança de falta e não foi atribuída automaticamente ao passe normal.
`node dist/test-gameplay-actions.mjs` e `node dist/test-player-drawing.mjs`
verificam os oito setores e o acionamento na direção do alvo.

### Ação B com posse normal — composição do corpo

Uma nova execução do botão físico B no controle 2 usou o mesmo savestate da
matriz de ações e foi comparada ao replay neutro. As 240 amostras anteriores
nos campos registrados coincidiram e o botão foi confirmado nas três amostras
da janela. Nesse cenário, o ator `$1900` entrou no estado `$0258`, com script
`$82:D01F`; dois descritores de corpo, `$A629` e `$A632`, foram validados
contra a geometria da ROM e contra o espelho OAM e a OAM da PPU. Os 654 pixels
visíveis das peças identificadas coincidiram com as capturas de referência.

Essa observação confirma uma ação sobre a bola em posse normal e diferencia a
sequência observada da folha `$D100` atualmente usada como aproximação do
passe no navegador. **Ainda não confirma que o botão B represente passe** na
configuração capturada, nem autoriza substituir a animação de todas as
direções. A prova cobre dois quadros do corpo e não inclui cabelo, demais
objetos, física ou casos distintos. A auditoria reproduzível está em
`tools/audit_issd_normal_b_body.py`, com hashes e limites em
`docs/issd-normal-b-action-body.json`; ROM e capturas permanecem locais.
Próximo passo: identificar a função esportiva da entrada e o mapeamento
configurado, ampliar direções e compor corpo, cabelo e uniforme antes da
integração dinâmica no jogo.

### B com direções em posse normal

O [manual norte-americano do ISS Deluxe](https://www.scribd.com/document/626704713/International-Superstar-Soccer-Deluxe-28-USA-29)
informa que os botões podem ser reconfigurados. Guias de controle do jogo
[associam B e direcional ao passe na configuração padrão](https://gamefaqs.gamespot.com/snes/588391-international-superstar-soccer-deluxe/faqs/18278).
Essa referência ajuda a formular o experimento, mas não prova qual configuração
estava ativa no savestate, nem que todo caminho de B seja passe.

Quatro replays com o mesmo estado inicial enviaram B + cima, direita, baixo ou
esquerda ao controle 2, comparados ao mesmo controle neutro. Cada um manteve
240 amostras anteriores iguais nos campos registrados, e o botão e a direção
foram conferidos na janela do comando. Foram validadas 19 amostras distintas
do corpo contra espelho OAM, OAM da PPU e pixels visíveis; geometria em ROM
foi conferida para as poses armazenadas no banco `$88`.

Na janela capturada, B + cima passou por `$D16E`, B + direita e B + baixo por
`$D1C5`, e B + esquerda por `$D280 → D290`. Antes dessas rotas, o ator
começou de `$D6DB`; as sequências e direções internas por frame estão em
`docs/issd-directional-b-body.json`. Isso mostra que uma folha única `$D01F`
não representa todas as combinações. Os rótulos de direção da entrada não
são automaticamente as direções de tela ou índices de animação. Os comandos
podem depender de configuração e contexto; cabelo e objetos auxiliares ainda
não foram validados. `tools/audit_issd_directional_b_body.py` reproduz a
conferência; a ROM e as capturas ficam locais. Ainda faltam diagonais, a
associação de cada comando ao passe na configuração efetivamente usada e a
composição por aparência/uniforme para uma troca geral na partida web.

Atualização: o mesmo experimento foi repetido para as quatro diagonais.
A auditoria agora cobre **oito direções de entrada e 37 amostras distintas**
do corpo no total. Neste estado inicial, cima-direita seguiu a rota observada
para cima; baixo-direita, a de direita/baixo; e as duas diagonais à esquerda,
a de esquerda. Essa equivalência é uma observação deste replay, não regra
geral para posição, orientação ou configuração diferentes. As amostras das
outras direções do corpo, variações de jogador e semântica dos caminhos ainda
exigem correlação antes de uma substituição geral no jogo.

`tools/export_issd_normal_b_body_preview.py` executa a auditoria da ação B
sem direcional antes de gerar localmente uma folha PNG transparente com os
dois quadros validados do corpo. A folha demonstra o atleta e uniforme da
captura, não é um renderizador dinâmico nem uma animação completa; ela fica
em `analysis/` e não é distribuída. A seleção automática por equipe, aparência
e direção no jogo web permanece pendente.

### Integração inicial experimental no passe web

A partida carrega `native-pass-body-local.json` quando o arquivo local existe.
Para Inglaterra (id 2), primeiro uniforme, pele 0, cabelo 0, jogador de linha
e direção de tela 2, a ação usa dois quadros montados dos descritores ROM
`$A629/$A632`, com duração observada de 2 e 16 frames na captura de B sem
uma direção pressionada. O exportador `tools/export_issd_pass_body.py` exige
a auditoria pareada e compara cada tile usado com a VRAM capturada antes de
gerar o arquivo local; o JSON contém gráficos derivados da ROM e está no
`.gitignore`. Nos demais casos ou sem arquivo local, mantém-se a folha anterior.

A integração é experimental: a paleta da captura coincide com a da Inglaterra
no primeiro uniforme e pele 0; a associação do cabelo 0 e o uso dessa sequência
para o passe web direcionado são hipóteses ainda não validadas. A captura
original não estabeleceu montagem de cabelo auxiliar nem todos os contextos
ou direções. O renderer só compõe o corpo capturado e não prova equivalência
da física ou do comando da partida web. Teste local: escolha Inglaterra como
primeiro time, primeiro uniforme e um jogador com pele/cabelo 0; direcione o
passe para a direita. A ação mantém a alternativa anterior quando não há dados.

A renderização dos dois quadros extraídos foi comparada pixel a pixel com a
prévia da OAM capturada: zero pixels diferentes. Os testes Node cobrem os
limites de seleção, duração, fallback e o ramo de desenho; a auditoria de
origem é `tools/audit_issd_normal_b_body.py`. Próximo passo: validar a
associação da aparência e o comando direcional, depois substituir também as
outras direções e uniformes com dados efetivamente capturados.

### Direção do passe no protótipo web

O passe web deixou de escolher automaticamente um companheiro à frente para
definir a direção da bola: o vetor agora segue o direcional pressionado no
momento do comando ou, sem direcional, a última orientação do jogador. A
animação recebe a mesma direção. Os testes cobrem as oito direções, entrada
simultânea e orientação preservada. A velocidade e a altura continuam sendo
valores provisórios; essa alteração resolve o controle web, não estabelece a
fórmula ou a assistência de passe originais da ROM.


### Correção visual temporária do passe

As folhas locais provisórias `$D100` contêm fragmentos OAM soltos e aparência
fixa. Elas deixaram de ser desenhadas no passe: fora do contexto limitado da
composição nativa acima, o jogador mantém a pose parada da própria equipe e
aparência, voltada para a direção do passe, inclusive nas diagonais. Esta é
uma reserva visual, **não uma animação de passe original completa**. A
composição nativa já disponível continua sendo usada no caso limitado; a
recuperação dos demais quadros e aparências permanece pendente. Testes cobrem
a preferência pela composição nativa, ausência das folhas defeituosas e as
quatro diagonais.

### Passe composto em seis orientações capturadas

Foram repetidos pares de replays com o jogador orientado antes do comando B,
sempre comparando com controle neutro e confirmando a posse no início. Os
contextos com orientação de tela cima, direita, baixo-direita, baixo,
baixo-esquerda e esquerda produziram dois quadros `$D01F`, de 2 e 16 frames,
sem interrupção no intervalo observado. A geometria da ROM, os tiles da VRAM,
o espelho OAM e a OAM da PPU foram conferidos. Para cada quadro, todos os
pixels visíveis coincidiram com a imagem; nas direções inferiores, os pixels
restantes coincidiram com a composição de todos os objetos da OAM, indicando
sobreposição por outros sprites sem identificar sua natureza. O compositor
web foi comparado diretamente com as peças da PPU: zero diferenças nos 12
quadros. O detalhe de uniforme da direção superior usa uma segunda paleta;
o compositor agora mantém as paletas separadas.

`tools/export_issd_pass_orientations.py` reproduz as verificações e gera
`native-pass-body-local.json` v2, não versionado. Os hashes e a cobertura
estão em `docs/issd-pass-orientations.json`. No jogo web, a seleção segue
limitada à Inglaterra, primeiro uniforme, pele e cabelo de índice 0; a
associação do cabelo e o uso em todos os contextos continuam provisórios.
As diagonais superiores permanecem na pose de reserva: em cima-direita o
atleta perdeu a posse antes da ação e, em cima-esquerda, a sequência foi
interrompida. Esse resultado não comprova regras ou tempos universais da ROM.

### Escala do passe em relação à locomoção

A célula transparente dos quadros de passe mede 96 pixels de altura, enquanto
as células de caminhada capturadas atualmente medem 52. Dimensionar ambas
como se a célula inteira fosse a altura do jogador deixava o passe reduzido.
O renderizador agora consulta a altura da célula de caminhada correspondente
à direção e aplica a mesma escala em pixels nativos, preservando a âncora
observada do passe. A consulta usa o recurso local de locomoção; se ele não
estiver disponível, a composição limitada de passe não é ativada e a reserva
visual permanece. Isso corrige a escala da apresentação web, sem alterar os
quadros ou declarar equivalência física com o jogo original.

### Passe nas duas diagonais superiores

Em replays pareados, variar a duração do movimento antes de B permitiu manter a
posse e completar `$D01F` nas duas diagonais superiores: `UpRight` encerrou o
movimento no passo relativo 355 e `UpLeft` no 335. Cada caso foi comparado a
um controle sem B com a mesma janela; a entrada e os campos anteriores foram
conferidos. Os dois quadros em cada direção foram validados contra geometria,
tiles, OAM e captura, e o compositor web coincidiu pixel a pixel com a OAM.
Os replays anteriores interrompidos não foram descartados nem usados como
prova de duração; esta é uma nova captura em outro contexto.

O exportador aceita `--diagonals analysis/pass-final-diagonals` e agora gera
os oito ciclos locais de passe, com relatório em
`docs/issd-pass-orientations.json`. O jogo usa os oito apenas no contexto
limitado da Inglaterra, primeiro uniforme, pele e cabelo de índice 0. A
aparência e os demais contextos continuam pendentes de validação; os demais
jogadores mantêm a pose de reserva. `ISSD_AUTO_P2_MOVE_END` permite repetir
estas janelas em replay isolado e registra a alteração na telemetria.

### Paletas de equipe e uniforme no passe

A composição experimental do corpo do passe aceita agora as 36 seleções,
os dois uniformes e nos tons de pele 0 e 1, para cabelo de índice 0, em sete
direções de tela. As cores de pele vêm do recurso local de prévia de jogador;
as cores de uniforme vêm da paleta da equipe selecionada e são convertidas
para a representação de 5 bits usada pela PPU. O cache inclui equipe,
uniforme, pele, direção e paleta para evitar reutilizar cores de outro atleta.

A direção para cima continua limitada ao contexto da Inglaterra/primeiro
uniforme/pele 0: nela há uma peça em banco de paleta separado cujo seletor e
tile não foram validados para as demais equipes. Outros cabelos e goleiros
continuam usando a pose de reserva. A geometria, o cabelo 0 e a aplicação
para outras equipes e tons de pele permanecem uma extrapolação de um ator
capturado, não uma validação por equipe no emulador.

Foram exercitadas 1.008 combinações locais de equipe, uniforme, pele e sete
direções, além dos testes automatizados de paletas, cache e seleção. Os 16
quadros da Inglaterra/primeiro uniforme/pele 0 permaneceram idênticos aos
quadros de corpo anteriormente validados contra a PPU. Os dados de imagem
derivados da ROM continuam locais e fora do repositório.

### Detalhe do passe para cima por número e uniforme

`84:E77D` seleciona o tile de detalhe de `$A5BD/$A5C6` usando o campo local
`+$56`; a captura natural registrou variante 18. Em replays isolados, as
variantes 0, 14 e 30 foram escritas sinteticamente nesse campo e registradas
na telemetria. Nos dois descritores, os quatro tiles (incluindo o natural)
coincidiram com os bytes da ROM e da VRAM. Os campos anteriores registrados
nos replays foram iguais; essa comparação não cobre toda a memória. A
correspondência e seus limites estão em `docs/issd-pass-detail-variants.json`,
gerados por `tools/audit_issd_pass_detail_variants.py`.

O exportador local pode receber `--detail-evidence` e gerar os tiles de detalhe
para números de 1 a 20. A seleção no navegador usa o número do jogador, as
cores de uniforme da equipe e a tabela `issd-team-detail-colors.json`. A
animação para cima agora é utilizada para equipes e uniformes cujo seletor
escreve uma cor conhecida; seletores zero não escrevem cor e continuam na
pose de reserva. Números fora de 1–20, cabelos diferentes de 0 e goleiros
permanecem fora desta integração. A associação entre número editado e campo
local é baseada no formato de dados e precisa de captura específica com
edição; as cores de outras equipes seguem a tabela extraída, mas ainda não
foram comparadas individualmente com partidas no emulador.

A verificação incluiu testes de seleção por número e cor, quatro variantes em
VRAM, e comparação dos 16 quadros da Inglaterra com os já validados. O JSON
com os tiles extraídos continua local e fora da distribuição. A reconstrução
de cabelo para as poses de passe permanece a próxima etapa.

### Cabelo no passe para a direita — estilos 1, 2 e 13

O replay do passe foi repetido em três estilos. Como o atleta capturado não
possuía contexto auxiliar de cabelo, um contexto existente foi reassociado a
ele **somente na RAM de cada replay isolado**, com estilo e proprietário
anteriores registrados. A rotina original carregou os tiles correspondentes
às poses `$A629/$A632`; posição e prioridade da peça auxiliar foram obtidas
da lista de desenho e da OAM, sem coordenadas inventadas. Os offsets de origem,
hashes e limites estão em `docs/issd-pass-hair-synthetic.json`.

`tools/audit_issd_pass_hair.py` confirmou os tiles de cabelo da ROM contra a
VRAM e a composição com o corpo contra a captura. O renderer do navegador foi
comparado à composição OAM: zero diferenças nos seis quadros dos três
estilos. `tools/export_issd_pass_hair.py` gera o recurso local ignorado pelo
Git; a ausência do recurso mantém a pose de reserva. Na partida, os estilos
1, 2 e 13 usam essa composição somente ao passar para a direita; outras
direções e cabelos permanecem na reserva. As cores de outras equipes e tons
de pele reutilizam as paletas já disponíveis, mas essa generalização não foi
capturada individualmente no emulador. A captura teve reassociação sintética
do contexto e cobre um ator, uma direção e dois quadros; não comprova todas
as regras de seleção de cabelo em qualquer estado da partida.

### Prioridade nas ações: passe e primeira integração visual do carrinho

Para não ocultar a ação de passe por falta de cabelo validado, estilos 0–13
podem usar o corpo capturado nas direções e uniformes já suportados. Quando
há uma camada de cabelo validada para o estilo e direção, ela continua sendo
composta; nos demais casos o corpo é desenhado sem essa camada. Isso prioriza
a animação, mas a aparência de cabelo nesses casos é provisória. Permanecem
as restrições de detalhe de uniforme para cima, número de camisa e goleiros.

A sequência parcial de corpo `$DB25 → DB5B` já validada no laboratório foi
ligada ao comando defensivo F na partida, apenas para Brasil, primeiro
uniforme, pele 0 e direção de tela direita, quando o adversário tem a bola.
Os quadros vêm do recurso local validado, com escala de locomoção e âncora
própria. A camada de cabelo não foi incorporada. A sequência registrada termina
no limite da captura, portanto não estabelece a duração universal do carrinho.

**Ação visual ainda não significa mecânica original:** o comando continua
usando a interceptação provisória `canStealBall`; esta integração não adiciona
colisão de carrinho, falta, queda ou recuperação de física. Outros uniformes,
equipes e direções continuam sem o carrinho visual até sua composição ser
validada. Os seis quadros locais foram novamente comparados à OAM capturada;
os testes cobrem seleção, duração, âncora e preservação do controle existente.

### Regra de apresentação das próximas ações

Sempre que uma animação de ação for disponibilizada na partida, disponibilizar
uma prévia acessível pelo laboratório, com seleção dos contextos suportados e
indicação clara de recursos provisórios ou ausentes. Passe e chute estão em
`editor/locomotion-lab.html#action-lab`; o carrinho está em `#slide-lab`.
O painel de passe reutiliza o renderer da partida, e o de chute apresenta a
folha experimental usada pela partida; não representa validação adicional.

## Carrinho: direções e uniformes (2026-11-04)

A comparação de oito execuções pareadas da ROM USA registrou seis descritores
por direção, com geometria da ROM e OAM do PPU verificadas. As direções de
exibição, em ordem horária a partir de cima, correspondem aos índices internos
6, 7, 0, 1, 2, 3, 4 e 5. Os detalhes, hashes, quadros e diferenças de pixels
constam em [issd-slide-direction-captures.json](issd-slide-direction-captures.json).
Nos pixels em que a composição do jogador diferiu da captura de tela, o pixel
observado foi igual ao da execução de controle; isso não identifica por si só
qual camada o produziu. O roteiro é reproduzível por
`tools/audit_issd_slide_directions.py` com a ROM e capturas locais.

A versão web e o laboratório agora usam a composição lateral capturada para
ambos os sentidos, com os uniformes das 36 equipes, duas opções de uniforme e
as duas paletas de pele do editor. A geometria e os tiles foram verificados no
ator capturado; a aplicação das demais paletas é uma generalização da tabela de
uniformes, não uma captura individual de cada seleção. A camada de cabelo do
carrinho ainda não foi validada. A física de carrinho e roubo continua
provisória. Nas outras seis direções, uma peça usa uma paleta e um tile de
detalhe adicionais, selecionados por informações do jogador; não foram
habilitadas até que essa composição seja reproduzida e testada para cada caso.

Para reconstruir o recurso local da esquerda, mantendo a ROM fora da
distribuição, execute na raiz do projeto:

```powershell
python tools/export_issd_slide_lab.py analysis/slide-direction-paired/A/Left analysis/slide-direction-control-graphics/Left --rom "International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc" --state analysis/bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State --catalog dist/data/issd-rom-catalog.json --action-input 0x280 --neutral-input 0x200 --output dist/assets/issd/slide-lab-local/left.json
```

O arquivo gerado é ignorado pelo Git, assim como a ROM e as capturas locais.
Caso falte, o jogo continua usando somente o sentido lateral previamente
instalado. Próximo passo: validar a construção dinâmica do tile 23 e da cor da
paleta adicional a partir do número do jogador e do uniforme, incluindo os
casos em que a ROM não escreve uma cor nova; só então habilitar as seis
direções restantes no laboratório e na partida.

### Atualização: detalhe de uniforme por direção

A composição dinâmica agora inclui o tile 23 selecionado pela rotina
`$84:E77D`, com variantes de equipe e número de camisa extraídas localmente da
ROM. A cor do detalhe segue o modelo de `$8B:D151`; quando o seletor não escreve
uma cor, ou quando o tile usa cores além do índice 12, a combinação fica
indisponível até que seu estado seja compreendido. O laboratório permite
escolher o número da camisa. A partida utiliza o número cadastrado no elenco.

As oito direções estão disponíveis para as combinações de uniforme cuja
composição é conhecida. Para o ator capturado (Brasil, uniforme 1, camisa 7),
os 48 quadros são idênticos, pixel a pixel, à composição das capturas
OAM/VRAM/CGRAM. O teste `node tools/test_issd_slide_direction_pixels.mjs`
reproduz a comparação com os recursos locais. A seleção das demais equipes,
números e uniformes é uma generalização das tabelas da ROM; não representa
capturas individuais de todas as combinações. Cabelo permanece pendente.

**Correção de continuidade:** a análise anterior concluiu incorretamente que
as sequências para baixo foram interrompidas. A seleção automática mudou para
outro jogador durante a execução, enquanto o ator original continuou o
carrinho. Ao acompanhar seu endereço `$0F00` nos registros de atores, as seis
poses e suas durações foram recuperadas para as três direções. O teste
`python tools/test_issd_slide_actor_tracking.py` protege contra essa troca.

As direções para baixo, baixo-direita e baixo-esquerda permanecem limitadas a
combinações cujo tile de detalhe usa somente o índice de cor 12 e cuja cor foi
identificada: onze seleções na amostra das 36 equipes, considerando camisa 7; essa limitação foi resolvida conforme a atualização de paleta abaixo.
Para os outros casos, há índices de cor adicionais ou uma ausência de escrita
que ainda precisam ser investigados. Nessas situações a animação não é exibida
como se estivesse validada.
Para gerar as oito direções localmente, a partir das capturas já realizadas:

```powershell
python tools/export_issd_slide_directions.py --rom "International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc" --state analysis/bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State --catalog dist/data/issd-rom-catalog.json --output dist/assets/issd/slide-lab-local/directions.json
```

O arquivo resultante contém gráficos derivados e é ignorado pelo Git. Ausente
esse arquivo, continuam disponíveis as duas direções laterais geradas antes.


### Tile transparente do detalhe do carrinho

A leitura de `$84:E7EF`–`$84:E811` mostra que o ponteiro `$98:F014`
é enviado por DMA como os demais; ele não representa ausência de escrita de
gráficos. Na ROM USA usada aqui, seus 32 bytes são zero: o tile é transparente.
O exportador agora preserva esse caso para Inglaterra, Áustria, República
Tcheca e Uruguai nas direções inferiores. O teste local
`tools/test_issd_slide_transparent_tile.py` compara 960 variantes com a ROM e
os dados gerados; o teste do renderizador confirma que uma cor não escrita não
altera um tile transparente. Isso permite renderizar o Uruguai mesmo com
seletor de cor zero, sem atribuir uma cor fictícia.

O comportamento de não escrever a **cor** em `$8B:D151` é distinto do DMA do
tile e continua dependendo do estado anterior quando há pixels visíveis.
Ainda falta determinar a origem das demais cores usadas por alguns tiles e
validar essas combinações; até lá, continuam bloqueadas. A execução completa de
uma partida por equipe ainda não foi capturada para validar essas variantes.


### Paleta de detalhes das 36 equipes

O fluxo de inicialização `$8B:CFAF` chama `$A4:920B` antes de `$8B:CFBB`.
A primeira rotina usa a tabela de ponteiros `$81:E7D8` e o carregador
`$80:A4EF` para copiar quatro cores da equipe às posições `$CC`–`$CF` do
espelho de paletas do primeiro time; a segunda chama `$8B:D151` para substituir
`$CC` somente quando o seletor do uniforme determina uma escrita. Portanto,
um seletor zero conserva a cor inicialmente carregada para a equipe, nesse
fluxo de inicialização observado. O segundo time usa `$DC`–`$DF`.

A mesma inicialização usa a tabela `$82:8326` para carregar a paleta do
goleiro a partir de `$C1`; sua cor de índice 10 tem o valor BGR555 `$0865`
nas 43 entradas conferidas. A tabela `$81:E7D8` fornece as cores 13, 14 e 15
usadas pelos demais detalhes. O exportador verifica as tabelas da ROM e compara
os índices 10 e 13–15, além da cor 12 resultante para o Brasil, com 264 capturas
CGRAM locais. Os hashes, endereços e limites constam em
[issd-slide-palette-evidence.json](issd-slide-palette-evidence.json).

A composição agora cobre 36 equipes, dois uniformes, oito direções e números de
camisa de 1 a 20. Foram verificados programaticamente 11.520 contextos de
seleção e os 48 quadros do Brasil continuam iguais à captura de referência.
As demais combinações derivam das tabelas e da ordem de inicialização da ROM;
não constituem capturas de partida de cada equipe. Atualizações posteriores de
paleta podem alterar o estado real e continuam sujeitas a investigação. A
camada de cabelo e a mecânica física do carrinho também não foram validadas.

### Contato natural do carrinho com outro jogador

Em dois replays pareados do mesmo estado salvo, foram comparadas 245 amostras
anteriores nos campos registrados. Ambos movimentaram o adversário e fizeram a
mesma aproximação; durante seis quadros, a execução de ação recebeu A com a
mesma direção mantida no controle. Não houve alteração sintética de posições.
O jogador `$0D00` entrou em `$02D0/$DB25`, enquanto `$1900` era o ator ligado
por `$00A6`.

No frame 4280, a verificação direta de bola `$85:FAEA` rejeitou o contato.
Na sequência, `$98:FE8D` comparou o ator com `$1900` e retornou carry limpo,
marcando `$0020` no campo `$6E`. A comparação usou a tabela `$81:D003`
(`12, 8`), o deslocamento do atacante e os valores registrados dos dois
jogadores. O caminho chamou `$80:EED3`; mais adiante no mesmo frame,
`$85:F8D9` limpou `$00A6` enquanto o contexto ativo era `$1900`. Na amostra
seguinte, o adversário estava em `$0328/$DB05` e a bola passou ao tipo 1 e
começou a mover-se. No controle, `$00A6` permaneceu ligado e a bola permaneceu
parada na mesma amostra. Depois, nesse replay, o adversário passou pelos
estados `$0330/$DB15` e `$0360/$DDAC`.

Esses eventos sustentam uma distinção importante: o teste direto da bola pode
falhar e ainda assim ocorrer uma colisão com o jogador ligado à bola. O
experimento não rastreou todas as instruções entre a colisão e a limpeza do
vínculo, nem prova a regra geral, a existência de falta ou a conversão das
coordenadas e velocidades para o navegador. A evidência, parâmetros e hashes
estão em [issd-slide-player-contact.json](issd-slide-player-contact.json); os
coletores são `tools/probe_issd_slide_contact_route.lua` e
`tools/probe_issd_slide_ball_gate.lua`, com auditoria reproduzível em
`tools/audit_issd_slide_player_contact.py`.

O modelo isolado `dist/native-slide-player-overlap.mjs` reproduz a aritmética
de 16 bits, as barreiras de alvo e os limites de `$98:FE8D` para a tabela
observada. `dist/test-native-slide-player-overlap.mjs` o confronta com a
captura e testa os limites. Ele permanece fora da partida até calibrarmos as
unidades e verificarmos as demais condições e consequências. O próximo passo é
rastrear os estados do jogador atingido, o lançamento da bola e as condições
de falta, com outras geometrias e controles pareados.

### Reação de salto com manutenção da bola

Em um novo par de replays sem alteração sintética da memória, o P1 executou
A durante seis quadros e entrou no carrinho `$02D0/$DB25`. Antes do comando,
215 amostras comparadas coincidiram nos campos registrados. O portador da bola
`$1900` recebeu uma reação cujo campo `$78` era 4 e cujo campo `$76` apontava
para o atacante `$0D00`; passou por `$84:A346 → $84:A736 → $84:A744` e entrou
em `$0370/$DF4D`. No controle sem A, ele não percorreu essa reação.

O portador permaneceu nesse estado por 23 quadros observados; sua coordenada
vertical assinada variou de 0 até -14 e retornou, e o vínculo `$00A6`
permaneceu em `$1900` durante a sequência e após a saída observada. Na direção
interna 4, a sequência usou os descritores `$BCD6`, `$BCDF` e `$BCE8`, cujas
fontes na ROM são `$9C:E760`, `$9C:E8E4` e `$9C:EA28`. O disassembly nomeia
esses gráficos como `Side_JumpForward1`, `2` e `3`. O P2 não pressionou botão
na janela observada. Isso confirma um exemplo de reação compatível com salto
durante o carrinho e manutenção do vínculo da bola; não determina todas as
condições que o provocam nem se outros controles podem influenciá-lo.

#### Gate de bola aceito e salto

A auditoria `tools/audit_issd_slide_jump_ball_contact.py` correlaciona o mesmo replay pareado com o registro do gate de bola. No frame 4221, o atacante `$0D00` estava em `$DB25`; `85:FAEA` retornou carry limpo e marcou `$0400` nas flags. No mesmo frame, o portador `$1900` entrou na reação de salto com `$00A6=$1900`. Nas amostras de 420 a 460, o vínculo permaneceu no portador tanto na ação quanto no controle. Foram comparadas 215 amostras anteriores nos campos registrados. Reprodução: `python tools/audit_issd_slide_jump_ball_contact.py analysis/slide-jump-confirmed docs/issd-slide-jump-ball-contact.json`.

Isso demonstra que **um gate aceito não basta, nesse lance, para concluir transferência de posse**. O gate e o salto foram registrados no mesmo frame por observadores separados: isso não prova a ordem exata entre eles nem que o carrinho tenha fisicamente chutado a bola. É um único estado e geometria; as condições gerais de salto, falta, desvio e escala web continuam pendentes. O roubo imediato do protótipo ainda não implementa essa decisão completa, e esta auditoria não altera a partida.

Os dados, trajetória, hashes e ressalvas estão em
[issd-slide-jump-reaction.json](issd-slide-jump-reaction.json), verificados por
`tools/audit_issd_slide_jump_reaction.py`. Ainda falta capturar a composição OAM
dessa reação, suas outras direções e a lógica que escolhe entre saltar, cair
ou perder a bola. Não há alteração da física da partida nesta etapa.

### Prévia visual do salto do portador

O replay pareado foi repetido com captura da OAM, VRAM, CGRAM e tela em cada
quadro da reação lateral do portador `$1900`. Os 23 quadros foram verificados
contra a geometria no banco `$88`, os tiles extraídos da ROM, a OAM do PPU e a
captura de tela. Para cada peça opaca do corpo, a comparação direta com a tela
teve zero divergências. O teste do compositor do navegador compara os 23
quadros com a OAM do PPU, permitindo diferença de até 1 por canal RGB devido
à conversão de cores de 5 bits. A evidência e hashes estão em
[issd-jump-lab-evidence.json](issd-jump-lab-evidence.json).

A sequência observada possui 10 quadros do descritor `$BCD6`, 8 de `$BCDF` e
5 de `$BCE8`; os deslocamentos em relação ao chão foram preservados quadro a
quadro. Ela está acessível em `editor/locomotion-lab.html#jump-lab`, com pausa
e inspeção manual. A prévia mostra somente o corpo do ator e a paleta
capturada, em uma direção lateral; ela não é uma composição dinâmica de todas
as equipes e não inclui uma camada de cabelo validada nem a bola. Ela ainda
não foi ligada à partida.

Para gerar localmente o recurso ignorado pelo Git a partir das capturas:

```powershell
python tools/export_issd_jump_lab.py analysis/slide-jump-graphics/A analysis/slide-jump-graphics/NEUTRAL --rom "International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc" --state analysis/bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State --output dist/assets/issd/slide-lab-local/jump.json --evidence docs/issd-jump-lab-evidence.json
python tools/test_issd_jump_browser_pixels.py analysis/slide-jump-graphics/A --asset dist/assets/issd/slide-lab-local/jump.json --evidence docs/issd-jump-lab-evidence.json
```

Próximo passo: validar as demais direções, paletas e composição do cabelo e
mapear quando a ROM escolhe essa reação ou a queda antes de integrá-la à
máquina de estados da partida.

### Salto dinâmico em quatro direções

Foram capturados e verificados 23 quadros em cada uma de quatro direções de
tela: cima, baixo, baixo-direita e esquerda. Cada replay foi comparado a seu
controle antes da ação. A geometria veio da ROM e as peças, prioridades,
paletas e tiles foram confrontados com a OAM/VRAM/CGRAM do mesmo replay.
Nas capturas para baixo e baixo-direita, 60 pixels em cada sequência coincidem
com outros objetos OAM de índice anterior; a prévia mostra o corpo sem essas
sobreposições. Cima e esquerda tiveram correspondência direta de todos os
pixels candidatos. A fonte exata dos objetos sobrepostos não foi identificada.
Os dados e limites estão em
[issd-jump-direction-evidence.json](issd-jump-direction-evidence.json).

O laboratório usa `dist/native-jump-body.mjs` para compor o corpo com a
paleta da equipe, uniforme, tom de pele e detalhe selecionado pela camisa, a
partir das tabelas da ROM. As 92 imagens do ator capturado coincidiram com as
composições OAM de referência; 11.520 combinações de equipe, uniforme, pele,
camisa e direção passaram pela verificação de disponibilidade. Essas variantes
são uma generalização a partir das tabelas, não capturas de todas as equipes.
As outras quatro direções, a camada de cabelo, a bola e a integração dessa
reação à física da partida continuam pendentes.

Após gerar a prévia lateral descrita acima, gere o recurso dinâmico local com:

```powershell
python tools/export_issd_jump_directions.py --rom "International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc" --state analysis/bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State --output dist/assets/issd/slide-lab-local/jump-directions.json --evidence docs/issd-jump-direction-evidence.json
node tools/test_issd_jump_dynamic_local.mjs
```

As capturas e os gráficos derivados são locais e não são distribuídos. Para
regenerar esse conjunto também é necessário executar os replays presentes em
`analysis/slide-jump-graphics` e `analysis/jump-directions` com o coletor
`tools/capture_issd_slide_replay.lua`; eles não acompanham o repositório.

### Salto de reação nas oito direções

Os quatro sentidos que faltavam foram capturados diretamente em novos replays
pareados. A sequência de 23 quadros está disponível no laboratório para as
oito direções, com equipe, uniforme, pele e número de camisa selecionáveis.
O renderizador monta as variantes usando as tabelas da ROM; os 184 quadros do
ator capturado correspondem às composições OAM/VRAM/CGRAM, e 23.040
combinações passaram pela verificação de disponibilidade. Essas combinações
não são capturas individuais de partida de cada equipe.

A distinção de gatilho importa: a direção lateral inicialmente investigada
foi observada com o atacante em `$02D0/$DB25`, a rota de carrinho. As outras
sete foram capturadas com o atacante em `$02C8` e scripts `$DF7F` ou `$DFAD`,
portanto confirmam as poses da mesma reação em outras ações defensivas, mas
não provam que todas ocorram durante um carrinho. Em cada captura, o portador
manteve `$00A6` durante os 23 quadros. Os gatilhos e hashes de cada caso estão
em [issd-jump-direction-evidence.json](issd-jump-direction-evidence.json).

Alguns pixels do corpo nas capturas ficam encobertos por outros objetos OAM;
essas amostras as diferenças encontradas coincidem em cor e posição com uma
peça OAM anterior. A identidade e a camada completa desses objetos ainda não
foram confirmadas. A prévia representa o corpo sem eles; cabelo e bola não
estão incluídos. A física e as condições de escolha da reação ainda não foram
integradas à partida web. O recurso de gráficos derivados continua local e
ignorado pelo Git.

### Queda após contato confirmado com carrinho

O replay pareado de contato `$02D0/$DB25` foi repetido com captura do jogador
atingido `$1900`, sem alterar a RAM. A sequência visual observada compreende
35 quadros: 11 no estado `$0328/$DB05`, descritor `$B5B3`; 8 no estado
`$0330/$DB15`, descritor `$B5BC`; e 16 no estado `$0360/$DDAC`, descritor
`$B4ED`. O ator entra na recuperação `$02F8/$DB5B` em seguida, que não está
incluída nesta prévia de queda. Os dados da comparação pareada de contato estão
em [issd-slide-player-contact.json](issd-slide-player-contact.json).

A geometria e os tiles de todos os quadros foram confrontados com a ROM e com
OAM, VRAM e CGRAM do PPU. Dos 10.445 pixels candidatos, 21 diferiram da tela e
coincidiram em posição e cor com outros objetos OAM anteriores; a identidade
dessas peças não foi determinada. Os hashes e valores constam em
[issd-fall-lab-evidence.json](issd-fall-lab-evidence.json). O teste do
compositor no navegador confirma os 35 quadros contra a composição do PPU,
com tolerância de até 1 por canal de cor na conversão de 5 bits.

A prévia está em `editor/locomotion-lab.html#fall-lab`, com pausa e seleção de
quadro. Mostra apenas o corpo da vítima capturada, com uma direção e uniforme;
a posição do ator é recentralizada para comparar as poses. O deslocamento sobre
o campo, cabelo, outras direções e uniformes, recuperação e integração com a
física da partida permanecem pendentes. O ciclo de reprodução é somente uma
prévia de laboratório, não uma repetição da queda na partida.

Para reconstruir os gráficos localmente a partir das capturas já realizadas:

```powershell
python tools/export_issd_fall_lab.py analysis/slide-fall-graphics/A analysis/slide-fall-graphics/NEUTRAL --rom "International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc" --state analysis/bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State --output dist/assets/issd/slide-lab-local/fall.json --evidence docs/issd-fall-lab-evidence.json
python tools/test_issd_fall_browser_pixels.py analysis/slide-fall-graphics/A --asset dist/assets/issd/slide-lab-local/fall.json --evidence docs/issd-fall-lab-evidence.json
```

O arquivo gerado e as capturas permanecem locais e são ignorados pelo Git; a
ROM original não é alterada nem incluída na distribuição.

### Queda por equipe e início da recuperação

O corpo da queda capturada agora é composto no laboratório para 36 equipes,
dois uniformes, dois tons de pele e camisas de 1 a 20, usando as tabelas de
paletas e o tile de detalhe da ROM. A direção continua sendo a única observada
nesse contato. Os 35 quadros do ator capturado permanecem pixel a pixel iguais
à composição OAM de referência; 2.880 combinações passaram pela verificação de
disponibilidade. As demais aparências são derivadas das tabelas, não capturas
individuais de partida.

A reprodução dinâmica acrescenta os cinco quadros observados imediatamente
após a queda, no estado `$02F8/$DB5B`, descritor `$B2EC`. Em seguida, nesse
replay, o ator apareceu no estado transitório `$0008` e depois em `$0010` com
o script `$D320`; o vínculo da bola permaneceu zero nas amostras conferidas.
Os cinco quadros foram confrontados com ROM, OAM/VRAM/CGRAM e captura de tela;
o navegador também foi comparado com o PPU com tolerância de 1 por canal RGB.
Veja [issd-fall-recovery-evidence.json](issd-fall-recovery-evidence.json).
Essa sequência é específica do contato registrado e não comprova a duração
ou os estados de todas as recuperações.

No [laboratório](../dist/editor/locomotion-lab.html), a prévia dinâmica tem
40 quadros: 35 da queda e cinco do início da recuperação. A prévia permanece
centralizada e não substitui a trajetória no campo; cabelo, outras direções,
regras de falta e integração com a física ainda estão pendentes. Quando o
recurso dinâmico local não existe, o painel mantém a captura original de
35 quadros.

Para gerar os recursos derivados localmente, depois da captura documentada na
seção anterior:

```powershell
python tools/export_issd_fall_recovery.py analysis/slide-fall-graphics/A analysis/slide-fall-graphics/NEUTRAL --rom "International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc" --state analysis/bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State --output dist/assets/issd/slide-lab-local/fall-recovery.json --evidence docs/issd-fall-recovery-evidence.json
python tools/export_issd_fall_dynamic.py --rom "International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc" --state analysis/bsnes-shared-state/issd-auto-probe-20261102-211624-trigger.State --output dist/assets/issd/slide-lab-local/fall-dynamic.json --evidence docs/issd-fall-lab-evidence.json --recovery-evidence docs/issd-fall-recovery-evidence.json
node tools/test_issd_fall_dynamic_local.mjs
```

Os arquivos com gráficos continuam locais e ignorados pelo Git.

### Queda em três direções capturadas

O laboratório agora oferece as direções de tela baixo-esquerda, direita e
cima-esquerda, com uniformes e aparência derivados das tabelas da ROM. Cada
prévia contém 35 quadros da queda e cinco quadros da continuação observada no
respectivo replay. Foram conferidos 120 quadros de referência e 8.640
combinações de equipe, uniforme, tom de pele, camisa e direção; apenas o ator
original de cada captura foi comparado individualmente com o emulador.

A distinção entre gatilhos foi mantida: a direção baixo-esquerda veio do
contato de carrinho `$02D0/$DB25`; as direções direita e cima-esquerda vieram
de uma ação defensiva `$02C8/$DF7F`. Elas mostram a mesma família de reações
de queda, mas não comprovam essas duas direções durante um carrinho. Após os
35 quadros, a captura direita entra em `$0340/$D94D`, enquanto a cima-esquerda
entra em `$02F8/$DB5B`; por isso o painel as identifica genericamente como
continuação, sem presumir que ambas sejam a mesma recuperação.

Na direção cima-esquerda, 182 pixels candidatos da queda coincidem com peças
OAM anteriores em posição e cor, indicando sobreposição; a identidade dessas
peças ainda não foi determinada. Os demais pixels e os tiles foram verificados,
e a composição do navegador foi comparada com a OAM do PPU. Evidências e
limitações estão em [issd-fall-direction-evidence.json](issd-fall-direction-evidence.json).
Outras direções, cabelo, continuação completa e física permanecem pendentes.

O comando `tools/export_issd_fall_dynamic.py` documentado acima agora usa,
além da captura original, os replays locais `analysis/fall-directions/Right`
e `analysis/fall-directions/UpLeft`. O JSON com gráficos gerado continua local
e ignorado pelo Git.

### Queda em cinco direções capturadas

Dois replays pareados acrescentaram as direções de tela cima-direita e
baixo-direita à prévia de queda. O laboratório oferece agora cinco direções,
cada uma com 35 quadros da queda e cinco da continuação observada, além das
variantes de equipe, uniforme, pele e camisa extraídas das tabelas da ROM.
Os 200 quadros do ator de referência coincidiram com as composições capturadas;
14.400 combinações passaram pela verificação de disponibilidade.

A direção baixo-esquerda continua sendo a única capturada no estado de carrinho
`$02D0/$DB25`. As quatro restantes foram observadas após ações defensivas
`$02C8/$DF7F` ou `$02C8/$DFAD`; elas não demonstram, por si só, o mesmo
resultado contra carrinhos. Nas novas capturas, a continuação observada começa
em `$0340/$D94D` para cima-direita e em `$02F8/$DB5B` para baixo-direita.

Na captura baixo-direita, 1.973 pixels candidatos da queda coincidem em posição
e cor com outros objetos OAM anteriores; a identidade dessas peças ainda não
foi determinada. A geometria, os tiles e a composição do PPU foram conferidos,
mas a prévia do corpo isolado não reproduz essa sobreposição. Para cima-direita,
esse número é 10. Os registros, gatilhos, hashes e limitações estão em
[issd-fall-direction-evidence.json](issd-fall-direction-evidence.json).
Outras direções, a camada de cabelo, as condições completas da reação e sua
integração com a física da partida permanecem pendentes.

O gerador `tools/export_issd_fall_dynamic.py` também requer as capturas locais
`analysis/fall-directions/UpRight` e `analysis/fall-directions/DownRight`. Os
gráficos derivados são gerados localmente e continuam ignorados pelo Git.

### Sexta direção da queda

Um replay pareado acrescentou a direção de tela esquerda à prévia da queda.
O laboratório oferece agora seis direções, cada uma com 35 quadros da queda
e cinco de continuação observada, com as variantes de uniforme derivadas das
tabelas da ROM. Os 240 quadros dos atores de referência coincidiram com suas
composições OAM/VRAM/CGRAM; 17.280 combinações passaram pela verificação de
disponibilidade, sem implicar captura individual de cada equipe.

O novo caso ocorreu após a ação defensiva `$02C8/$DFAD`, não após o estado de
carrinho `$02D0/$DB25`. Após a queda, sua continuação observada começa em
`$0350/$E214`; o painel não presume que seja igual à continuação das demais
capturas. Dos pixels candidatos da queda, 342 coincidem em posição e cor com
outros objetos OAM anteriores, cuja identidade permanece pendente. A evidência
está em [issd-fall-direction-evidence.json](issd-fall-direction-evidence.json).

As direções de tela cima e baixo continuam pendentes de captura verificável,
assim como cabelo, continuação completa e integração da física. O gerador
`tools/export_issd_fall_dynamic.py` usa também o replay local
`analysis/fall-directions/Left`; os gráficos gerados não são distribuídos.

### Busca controlada pelas duas direções restantes

O controle automatizado aceita `ISSD_AUTO_P2_PRE_DIRECTION` e
`ISSD_AUTO_P2_PRE_START` para orientar o jogador 2 antes da ação, em um replay
isolado, sem editar a ROM. A janela termina no passo relativo 420 e não pode
se sobrepor à primeira movimentação; sem essas opções o comportamento anterior
é preservado. A direção e a janela ficam registradas no JSONL da captura.

Foram executadas seis tentativas com o mesmo estado inicial usado nos replays
anteriores: movimentação inicial `Right` até 260, `UpLeft` até 340 ou `UpRight`
até 360, seguida de `Up` ou `Down` entre 416 e 419. Os registros locais estão
em `analysis/fall-p2-pre-search/`. Em `UpRight-360-Down`, o ator `$1900`
entrou no estado `$0328` do passo 425 ao 435, com direção interna 0; nas
outras cinco tentativas esse estado não apareceu para esse ator na janela
420–478. A entrada `Down` foi observada no registro do controle durante a
janela solicitada. Esses dados não constituem uma captura validada das duas
direções de tela ainda faltantes e não alteram as animações do laboratório.

Próximo passo: variar a aproximação e a duração da orientação antes do contato,
registrar uma queda natural com direção interna 6 ou 2 e produzir, para cada
caso, um replay pareado com controle neutro e validação OAM/VRAM/CGRAM antes
de disponibilizar a animação.

### Novas variações do contato e inspeção das capturas

Foram realizados seis replays com as mesmas três movimentações anteriores,
mas com `Up` ou `Down` entre os passos relativos 405 e 419. Nenhum registrou
o estado de queda `$0328` de qualquer ator na janela amostrada 420–478.

Outros oito replays aplicaram `A` junto com cada uma das oito direções do
defensor entre 420 e 425, após a movimentação `UpRight` do jogador 2 até 360.
Os registros confirmam os comandos compostos; somente `A+Right` produziu o
estado `$0328` nessa janela, no ator `$1900`, passos 425–435, direção interna
7, já presente no laboratório. Esses resultados são específicos do estado
inicial e das trajetórias experimentadas; não demonstram que as outras
reações sejam impossíveis no jogo.

A opção `ISSD_AUTO_EARLY_ACTION_DIRECTION` permite repetir essas entradas na
ação inicial; a opção anterior `ISSD_AUTO_P1_ACTION_DIRECTION` se refere à
ação posterior, no passo 480. O utilitário
`python tools/summarize_issd_fall_search.py <pasta>` resume os candidatos e
registra lacunas na amostragem e hashes dos registros, sem afirmar causalidade
ou substituir a validação visual e o controle pareado. As capturas ficam em
`analysis/fall-p2-long-search/` e `analysis/fall-early-action-search/`.
As direções internas 2 e 6 ainda exigem captura verificável.

### Busca por trajetórias verticais e aproximação do defensor

Mais 24 replays isolados ampliaram a busca sem alterar a memória da partida.
Em oito, o jogador 2 se moveu diretamente para cima ou para baixo até os passos
260, 300, 340 ou 380. Duas tentativas para baixo produziram queda na direção
interna 1, já capturada. Nas outras 16 tentativas, o defensor mudou de direção
entre 410 e 419, em todas as oito direções, antes de apertar `A`: oito com o
jogador 2 tendo percorrido `UpRight` até 360 e oito com `Down` até 300. Foram
observadas três quedas de direção 7 no primeiro grupo e duas de direção 1 no
segundo. Todas as janelas 420–478 têm amostras completas e os processos
registraram término da sessão.

O inventário com hashes, quadros e primeiros e últimos registros de cada
candidato está em [issd-fall-search-evidence.json](issd-fall-search-evidence.json).
São observações dos cenários testados, não uma prova sobre outras trajetórias.
As direções internas 2 e 6 continuam pendentes de captura e validação; os novos
resultados não foram apresentados como animações adicionais no laboratório.

### Investigação de goleiros retomada

A captura natural já documenta descritores de mergulho para goleiros e sua
correlação com fontes gráficas da ROM; também foram identificadas famílias de
recursos para bola agarrada e reposição baixa. Detalhes, limites e comandos de
reprodução estão em [issd-animation-inventory.md](issd-animation-inventory.md)
e [issd-goalkeeper-action-evidence.json](issd-goalkeeper-action-evidence.json).
Defesa, retenção e reposição com as mãos ainda não têm validação quadro a
quadro suficiente para serem integradas como mecânica original.

O mapa estático de reposição baixa do goleiro foi recuperado: `$82:E80A`
contém oito índices de direção e três descritores por índice, selecionados
pela rotina `$84:ECEF`. Uma captura separada apresenta nove amostras de um
recurso identificado como bola agarrada, mas há diferença ainda não explicada
entre a pose registrada e o ponteiro no descritor. Ver detalhes e limites em
[issd-animation-inventory.md](issd-animation-inventory.md) e
[issd-goalkeeper-lowthrow-table.json](issd-goalkeeper-lowthrow-table.json).

A análise de `$84:E6C7` mostrou que o descritor pode ser registrado antes
da atualização da pose, condicionada por três testes. A captura antiga
também excluía poses diretas na faixa de ROM; portanto as nove amostras de
`$CC73` não comprovam o gráfico de bola agarrada exibido. O motivo concreto
da divergência permanece pendente de uma captura dos guardas e do desenho.

O novo observador de goleiro registra as entradas em `$84:E6C7`, guardas,
estado da bola e controles sem alterar a memória. Num replay pareado, 381
amostras coincidiram com o controle, mas os scripts de bola agarrada e
lançamento baixo não ocorreram. A evidência e suas limitações estão em
[issd-goalkeeper-transfer-audit.json](issd-goalkeeper-transfer-audit.json) e
[issd-animation-inventory.md](issd-animation-inventory.md).

Uma pose estática de goleiro do script `$E7C7` foi reconstruída e comparada
com ROM, OAM, VRAM, CGRAM e imagem da PPU; os 359 pixels candidatos coincidem.
A prévia local está no laboratório `#goalkeeper-lab`. Trata-se de uma pose,
não da sequência de defesa ou reposição; detalhes e limites estão em
[issd-animation-inventory.md](issd-animation-inventory.md) e
[issd-goalkeeper-catch-pose-audit.json](issd-goalkeeper-catch-pose-audit.json).

Doze replays pareados com o goleiro selecionado identificaram sequências
associadas a `A` e `B` em duas janelas posteriores; `B` apontou para recursos
nomeados `HighThrow`. Uma pose dessa sequência foi validada com 435 pixels e
está no laboratório, mas a animação completa e a física de reposição seguem
pendentes. Ver [issd-goalkeeper-input-audit.json](issd-goalkeeper-input-audit.json)
e [issd-animation-inventory.md](issd-animation-inventory.md).

A prévia de lançamento alto no laboratório agora reproduz cinco poses e 28
quadros observados em um replay. As poses foram verificadas em replays
pareados do mesmo estado; duas têm pixels coincidentes com outro objeto OAM,
cuja identidade ainda não foi confirmada. Outras direções, continuação e
física da bola permanecem pendentes. Veja
[issd-goalkeeper-throw-sequence-audit.json](issd-goalkeeper-throw-sequence-audit.json)
e [issd-animation-inventory.md](issd-animation-inventory.md).

O lançamento alto do goleiro foi ampliado no laboratório para os índices
internos 0, 7 e 1, com cinco poses por sequência e cadências observadas em
replays pareados. A correspondência com a direção da tela, outras aparências,
continuação e física da bola seguem pendentes. Evidências em
[issd-goalkeeper-directed-throw-audit.json](issd-goalkeeper-directed-throw-audit.json).

Dezesseis replays adicionais com trajetórias longas e mudanças de direção não
revelaram outros índices de lançamento além de 0, 1 e 7 neste estado inicial.
A transição posterior ao trecho da primeira prévia foi observada em estado,
mas ainda não validada visualmente. Detalhes em
[issd-goalkeeper-direction-search.json](issd-goalkeeper-direction-search.json)
e [issd-animation-inventory.md](issd-animation-inventory.md).

No replay pareado do lançamento alto na orientação interna 0, foi observada
entrada em `$85:EE38` e `$85:F8B9` antes da mudança do vínculo `$00A6` e dos
campos de velocidade da bola. A marca correspondente aparece no laboratório
para esse replay; unidades, outras orientações e física completa ainda estão
pendentes. Evidência em
[issd-goalkeeper-throw-release-audit.json](issd-goalkeeper-throw-release-audit.json).

Nos replays pareados dos índices internos 7 e 1, o vínculo com o goleiro foi
limpo no sétimo quadro das sequências após entradas em `$85:EE38` e
`$85:F8B9`; os controles neutros mantiveram o vínculo. A marca foi estendida
no laboratório, sem extrapolar unidades ou física. Ver
[issd-goalkeeper-directed-release-audit.json](issd-goalkeeper-directed-release-audit.json).

Os lançamentos de goleiro nas orientações internas 0, 7 e 1 passaram por
`$83:94A4/$83:9E32` com ângulos e parâmetros que coincidem com as tabelas da
ROM. Três vetores observados no quadro seguinte foram registrados, ainda em
unidades não calibradas; o cálculo Mode 7 e as atualizações posteriores seguem
pendentes de validação antes de alterar a física web. Evidência em
[issd-goalkeeper-throw-vector-audit.json](issd-goalkeeper-throw-vector-audit.json).

Os três vetores de lançamento do goleiro agora foram conferidos além da entrada:
produtos Mode 7, correção de sinais e words gravadas na bola coincidem com os
coeficientes da ROM nos replays. A escala web e a física posterior permanecem
pendentes. Ver [issd-goalkeeper-vector-products-audit.json](issd-goalkeeper-vector-products-audit.json).

Após o lançamento alto do goleiro, 143 chamadas da integração horizontal da
bola foram verificadas na entrada e na saída: a soma 16.16 de posição e
velocidade coincidiu em X e Y. Mudanças entre chamadas ainda têm origem
indeterminada, e não há escala validada para a web. Ver
[issd-goalkeeper-ball-integration-audit.json](issd-goalkeeper-ball-integration-audit.json).

A diferença entre integrações de bola após o lançamento foi explicada em 133
intervalos observados por uma translação comum à bola e ao ator em `$83:CFCB`.
Uma função isolada reproduz a soma 16.16 e essa translação, testada com três
capturas; ela ainda não modifica a partida web. Ver
[issd-goalkeeper-world-translation-audit.json](issd-goalkeeper-world-translation-audit.json).

A atualização aérea vertical da bola tipo `$0A` foi verificada em 143 passos
de replays do goleiro: aceleração e soma de altura em 16.16 coincidiram. Uma
função isolada cobre esse ramo; quique, solo e escala web continuam pendentes.
Ver [issd-goalkeeper-vertical-audit.json](issd-goalkeeper-vertical-audit.json).

Um quique natural de bola tipo 2 foi observado em replay longo iniciado pela
reposição do goleiro, após mudança intermediária de estado. A redução vertical,
inversão e redução horizontal desse caso foram reproduzidas em função isolada;
não estão integradas à partida nem generalizadas para outros ramos. Ver
[issd-ball-type2-bounce-audit.json](issd-ball-type2-bounce-audit.json).

Dezesseis replays adicionais variando a direção prévia e o momento do comando
não registraram bola tipo `$0A` no ponto de quique `$83:8883`. Isso é uma
limitação dos cenários testados; outros tipos e outros caminhos foram vistos.
Ver [issd-goalkeeper-landing-search.json](issd-goalkeeper-landing-search.json).

O objetivo da reposição livre inclui voo, quique, desaceleração e parada. A
mudança do tipo interno da bola não prova contato com jogador. Três trajetórias
já capturadas passaram por reinicialização com endereços de outros atores como
argumento, mas a causa ainda não foi estabelecida; ver
[issd-goalkeeper-flight-reinitialization.json](issd-goalkeeper-flight-reinitialization.json).

A recepção alta e a escolha de companheiro no lançamento do goleiro foram
adicionadas à investigação. Uma tabela direcional candidata aponta para
recursos nomeados `CatchBallWithKnee`, mas a associação com domínio no peito
não está comprovada; os seis replays instrumentados não produziram callback
positivo. Ver [issd-player-receive-candidate.json](issd-player-receive-candidate.json).

Observamos os dez companheiros em três reposições e controles pareados. Há
mudanças de estado e aproximação relativa à bola, mas os dados não distinguem
movimento intencional do jogador de deslocamento da bola ou da referência;
a seleção automática do receptor continua pendente. Ver
[issd-goalkeeper-teammates-observation.json](issd-goalkeeper-teammates-observation.json).

Após remover a translação comum, foram comparados os deslocamentos de dez
companheiros em três reposições e controles. Em todos os lances houve troca do
jogador selecionado após a liberação, sem botão pressionado; um caso não
corresponde ao mais próximo por distância horizontal simples. Elegibilidade,
previsão e rotina de seleção seguem pendentes. Ver
[issd-goalkeeper-teammate-motion-audit.json](issd-goalkeeper-teammate-motion-audit.json).
# Controle após recuperação de bola solta — protótipo web

Na versão web, quando um jogador da equipe humana recupera uma bola solta, o controle passa a ele. Isso também permite continuar a jogada quando um companheiro recolhe uma bola após uma reposição; a troca ocorre na recuperação efetiva, não no lançamento. A regra usa a detecção de contato e o intervalo de proteção já existentes. Uma recuperação adversária ou a ausência de contato não altera o jogador controlado.

**Estado da evidência:** esta é uma política provisória de jogabilidade, não uma reprodução comprovada da seleção de jogador da ROM. Observações de lançamento do goleiro mostram mudança automática de controle após a soltura, mas ainda não identificam a regra de escolha nem demonstram que ela dependa da recuperação. Reposição com as mãos, trajetória, domínio no peito e escolha antecipada de recebedor permanecem pendentes de investigação; um tiro de meta não deve ser tratado como posse nas mãos. Fontes: `docs/issd-goalkeeper-transfer-audit.json` e `docs/issd-goalkeeper-teammate-motion-audit.json`.

**Verificação:** `node dist/test-match-flow.mjs` cobre recuperação por companheiro, adversário, ausência de contato e proteção temporária. O teste não valida a fidelidade à ROM.

## Reação experimental ao carrinho na partida web

Ao usar a ação defensiva com animação de carrinho disponível, se a regra provisória de roubo por proximidade entregar a bola ao jogador controlado, o adversário pode reproduzir a queda capturada para a direção de tela 5. A equipe, o uniforme, a pele e o número usam a composição dinâmica local do laboratório. A reação só é ativada quando os dados locais, a combinação e a escala estão disponíveis; goleiros e direções não confirmadas nesse contexto conservam o comportamento anterior. Os arquivos gráficos locais derivados da ROM não são distribuídos.

Durante os 40 quadros disponíveis da captura e sua continuação, o atingido não persegue nem recupera a bola; depois volta ao comportamento normal. Esses 40 quadros são a duração dos dados usados, **não uma duração de incapacidade comprovada na ROM**. O acionamento após roubo também é uma aproximação do protótipo: a lógica original de contato, salto de desvio, falta, lesão e recuperação completa continua pendente. As demais direções de queda observadas em outros contextos não foram automaticamente classificadas como vítimas de carrinho. A CPU ainda não inicia esse carrinho experimental contra o jogador humano.

Fontes: `dist/editor/fall-lab.mjs`, `dist/native-fall-body.mjs` e evidências no inventário `docs/issd-animation-inventory.md`. Testes: `node dist/test-tackle-reaction.mjs`, `node dist/test-ball-steal.mjs`, `node dist/test-native-fall-body.mjs` e `node dist/test-match-flow.mjs`; eles validam integração e limites, não equivalência visual ou física com a ROM.

### Verificação de contato entre os atletas

A reação de queda agora também requer sobreposição entre o jogador do carrinho e o portador, evitando que a proximidade com a bola, isoladamente, derrube um adversário distante. O adaptador `browserSlidePlayerOverlap` usa o modelo de `98:FE8D` e `DATA_81:D003`, testado contra o evento registrado em `docs/issd-slide-player-contact.json`. A conversão do campo web para unidades nativas reaproveita a escala experimental do contato com a bola; deslocamentos e flags nativos são considerados zero por ainda não estarem mapeados para o protótipo. Por isso, o resultado é uma aproximação de geometria, não uma decisão completa de colisão ou falta da ROM. A transferência de posse mantém o critério provisório anterior.

Verificação: `node dist/test-native-slide-player-overlap.mjs` cobre captura e limites nativos e o adaptador; `node dist/test-ball-steal.mjs` verifica que contato com a bola sem proximidade do atleta não dispara queda.

### Continuidade da queda e despacho nativo da reação

O protótipo zera a velocidade residual de um jogador caído após a separação de corpos, evitando que uma colisão durante a queda o faça deslizar ao recuperar o controle. Uma tentativa defensiva só pode iniciar a queda se a própria tentativa atual tiver iniciado um carrinho suportado; uma animação anterior não é suficiente. A duração e as condições da queda continuam provisórias.

Na investigação do salto, `84:A346` bloqueia o despacho quando `$00C0` é diferente de zero e, caso contrário, seleciona uma das entradas de `DATA_84A35F` pelos quatro bits inferiores de `$78` do ator. A entrada 4 passa por `84:A736`: se o ator é o vinculado por `$00A6` e o bit 15 de `$0078` global está ligado, segue para `84:A977`; caso contrário, segue para `84:A744`, que instala o estado `$0370` e a tabela de animação `$82:DF4D`. Os dois campos `$78` não devem ser confundidos. O modelo isolado `dist/native-player-reaction.mjs` reproduz esse trecho para investigação; ele não identifica quem define a reação nem foi ligado ao jogo web. A rota `84:A744` concorda com o replay `docs/issd-slide-jump-reaction.json`, mas o replay disponível não registra todos os campos necessários para validar as demais ramificações dinamicamente.

Fontes: `Routine_Macros_ISSD.asm`, rótulos `CODE_84A346`, `DATA_84A35F`, `CODE_84A736` e `CODE_84A744`; captura `docs/issd-slide-jump-reaction.json`. Testes: `node dist/test-native-player-reaction.mjs`, `node dist/test-tackle-reaction.mjs` e `node dist/test-ball-steal.mjs`.

### Escolha parcial da reação após contato de carrinho

A leitura estática de `84:A0D1` mostra que, após a sobreposição em `98:FE8D`, a rotina chama `80:EED3`. Em `80:EED3`, há saídas antecipadas envolvendo `$68` e o bit `$0100` de `$6C` do alvo, a configuração de faltas e o sinal de `$11F9`; outra saída ocorre se o bit `$4000` de `$60` do atacante estiver desligado. Quando essas barreiras são ultrapassadas, a rotina consulta `DATA_81:957F` e marca `$0200` em `$6E` do alvo. Se `$11F9` não for negativo, a entrada da tabela for 1 e o bit `$0800` de `$60` do alvo estiver desligado, ela grava no alvo a reação 0 quando `$30` do alvo é 1 e, caso contrário, a reação 4; `$76` do alvo recebe o endereço do atacante. A reação 4 é a rota que pode alcançar o salto descrito acima.

Quando a rotina retorna carry ligado, o chamador `84:A0D1` grava no alvo `$78 = $2002` e `$76 = endereço do atacante`. Saídas antecipadas com carry limpo não devem ser confundidas com a escolha de reação 4. O modelo isolado `dist/native-slide-reaction-choice.mjs` recebe o byte da tabela como entrada e reproduz apenas essas decisões e escritas observáveis no disassembly. O cálculo do índice da tabela envolve `80:E8AD`, atributos e outros dados; ainda não foi validado contra captura pareada. Também não está comprovado que toda ocorrência da reação 4 seja uma esquiva de carrinho. Por isso o modelo **não decide o resultado na partida web** e não representa uma regra completa de falta.

No evento pareado descrito em `issd-slide-player-contact.json`, o gate de contato com a bola rejeitou o eixo Y, enquanto houve sobreposição com o portador; o vínculo `$00A6` foi limpo e a bola apareceu livre nos quadros seguintes, com queda do alvo no replay. Para aproximar esse caso, a ação defensiva web agora pode liberar a bola sem transferi-la ao atacante quando a verificação provisória de bola falha, a sobreposição de jogadores é aceita e a reação de queda capturada está disponível e é iniciada. O protótipo preserva a velocidade que a bola já possuía, sem aplicar os valores nativos não calibrados. A ramificação é restrita pela disponibilidade da reação e não marca falta automaticamente; o outro caminho de roubo continua provisório. `node dist/test-ball-steal.mjs` cobre contato com jogador sem roubo de bola e ausência da reação suportada. O evento observado não prova que todo contato sem bola seja falta nem estabelece a direção e força de todos os desvios.

O teste desse caminho web foi ampliado para usar uma bola ainda dentro do raio provisório de posse e a implementação real de início da queda, em vez de depender apenas de uma reação simulada. Também verifica que a vítima caída não recupera imediatamente a bola no passo online seguinte. Na evidência nativa específica, a bola aparece com componentes inteiras `FFFE/0001` depois da perda do vínculo, mas esses words isolados não estabelecem as frações, o referencial ou uma conversão de velocidade web. Não foram usados para inventar uma trajetória. Falta observar, em lances pareados adicionais, o resultado quando o carrinho acerta a bola, a decisão de falta e as velocidades completas antes e depois dos contatos.

Fonte: `Routine_Macros_ISSD.asm`, `CODE_84A0D1` e `CODE_80EED3` a `CODE_80EF7A`; contexto do replay em `docs/issd-slide-jump-reaction.json`. Teste estático de ramos: `node dist/test-native-slide-reaction-choice.mjs`. As entradas e resultados dessa rotina ainda precisam de captura dinâmica antes de aplicação em gameplay.

#### Cálculo estático do índice de `DATA_81:957F`

`80:EED3` usa o byte baixo de `$30` do atacante para indexar `DATA_81:94C5 - 1`. Para valores de 1 a 6, as classes lidas são `0, 0, 0, 1, 1, 2`. Depois troca temporariamente o direct page para o alvo e chama `80:E8AD` com A=2. Essa rotina usa o `$68` do alvo, o lado determinado pelo endereço do ator e a tabela `DATA_81:95EB` para localizar um registro em RAM; retorna uma palavra e deixa X apontando para ela. As leituras longas seguintes são de `X+1` e `X+6` **desse registro**, não necessariamente campos diretamente acessíveis do objeto do atacante.

Com `a = (palavra_retornada >> 4) & 15`, `b = (palavra_em_X+1 >> 4) & 15`, `c = palavra_em_X+6 & 15`, e `classe` da tabela anterior, o índice é `4 * (floor((a + b) / 2) + c + classe) + ($0078_global & 3)`. A tabela `DATA_81:957F` contém 68 bytes no trecho delimitado por `DATA_81:95C3`; seus 68 bytes foram comparados com a ROM local em offset LoROM sem cabeçalho `0x957F` e coincidiram. `dist/native-slide-reaction-choice.mjs` calcula o índice quando recebe esses valores brutos. Ele recusa classes fora de 1 a 6 e índices fora do trecho identificado, sem afirmar o que o processador leria além dele.

Essa etapa é uma reconstrução **estática**. A observação posterior dos operandos está registrada abaixo; ela não identifica o significado dos atributos nem valida a decisão para aplicação geral na partida. Fontes: `CODE_80EED3`, `CODE_80E8AD`, `DATA_8194C5`, `DATA_81957F`, `DATA_8195EB` no `Routine_Macros_ISSD.asm`; verificação de limites e exemplos em `node dist/test-native-slide-reaction-choice.mjs`.

#### Primeira observação dos operandos da reação

Um replay isolado repetiu o lance de salto com hooks passivos em `80:EED3`, no retorno de `80:E8AD`, em `80:EF7A` e em `84:A346`. As 215 amostras comuns anteriores ao comando coincidiram com o controle neutro nos campos registrados; P1 recebeu A por seis quadros e P2 permaneceu sem botão nessa janela. No frame 4221, o atacante era `$0D00` e o portador `$1900`. O retorno de `80:E8AD` registrou `X=$3F24`, palavra `$7577`, palavra em `X+1=$6775` e palavra em `X+6=$0002`; o byte baixo de `$30` do atacante era 5 e `$0078 global=$410B`. O cálculo produz índice **43**, cujo byte na ROM é **1**. Em seguida, `80:EF7A` recebeu A=4 para gravação no alvo; no despacho, o alvo já tinha `$78=4`, `$76=$0D00` e continuava ligado à bola por `$00A6`.

Isso confirma os operandos e a reação gravada **para este lance**, além da compatibilidade do índice reconstruído com o byte lido diretamente da ROM pelo auditor. O hook não registra a instrução de leitura da tabela, portanto o byte é derivado da ROM e do índice, não uma observação direta do barramento. A configuração de falta não foi registrada, mas nesse evento `$68` do alvo era 9, o que evita a saída antecipada dependente dela. Não se conclui a identidade dos atributos, a regra geral de esquiva nem a escala do navegador. A captura completa fica em `analysis/`, ignorada no Git; o resumo sem ROM está em `docs/issd-slide-reaction-choice-observation.json`. Instrumentação: `tools/probe_issd_slide_reaction_choice.lua`; auditoria reproduzível: `tools/audit_issd_slide_reaction_choice.py`; comparação do modelo com os valores capturados: `node dist/test-native-slide-reaction-choice.mjs`.

#### Comparação com reação de queda

Um segundo replay passivo reproduziu o contato com queda, agora com os mesmos hooks. As 245 amostras comuns anteriores ao carrinho coincidiram com o controle neutro nos campos registrados; durante seis quadros P1 recebeu A+direita, enquanto o controle recebeu apenas direita. No frame 4280, os valores do mesmo registro eram novamente `$7577`, `$6775` e `$0002`, com classe do atacante 5. Dessa vez `$0078 global=$1088`, cujos dois bits baixos são 0: o cálculo produz índice **40**, cujo byte na ROM é **0**. No despacho posterior, o alvo apresentava `$78=$2002` e `$76=$0D00`. A captura pareada também confirmou que o vínculo da bola foi limpo na amostra seguinte, enquanto permaneceu no controle.

No salto, os dois bits baixos do campo global eram 3 e o índice era 43, cujo byte é 1; na queda, eram 0 e o índice era 40, cujo byte é 0. Os dois lances têm outras diferenças de entrada e contexto: a comparação **não prova** que mudar esse campo isoladamente provocaria o outro resultado nem identifica sua origem ou significado. As tabelas foram consultadas offline usando operandos capturados, não pelo hook no barramento. A configuração de falta não foi registrada, mas `$68` do alvo era 9 nos dois eventos e contorna a barreira inicial dependente dessa configuração. A escolha geral, as outras barreiras da colisão e a conversão ao campo web seguem pendentes.

`resolveNativeSlideReaction` em `dist/native-slide-reaction-choice.mjs` reúne as saídas antecipadas, o cálculo do índice e a decisão parcial numa chamada que exige os words nativos como entrada. Se a classe do atacante ou o índice estiver fora dos limites estudados, devolve uma rota não resolvida; não substitui dados por atributos ou aleatoriedade do navegador. `node --test dist/test-native-slide-reaction-choice.mjs` confronta o resultado completo com os dois replays de salto e queda e verifica a saída antecipada e a classe não resolvida. O componente permanece isolado da partida até que origem, atualização e conversão de todas as entradas relevantes estejam demonstradas; não decide falta nem posse.

#### Candidato de registro de jogador para a reação

Nos dois replays, as duas leituras sobrepostas do registro retornaram `$7577` e `$6775`. O catálogo preserva os sete bytes brutos de cada atleta; ao comparar os bytes 2–4 com esses words, há um único candidato entre os 720 registros: Inglaterra, slot 9, `T.Keegan`, com bytes `67 56 77 75 67 09 00`. `tools/audit_issd_reaction_catalog_candidate.py` conferiu todos os 720 registros com a tabela da ROM USA e comparou os dois relatórios de reação. A correspondência de três bytes **não prova a identidade do atleta em execução**, nem que todos os registros carregados na RAM permaneçam idênticos aos dados do catálogo.

`candidateSlideReactionRecord` aceita os sete bytes brutos do catálogo e um word de runtime informado separadamente, produzindo os dois words sobrepostos candidatos para o cálculo. O word lido em `X+6` continua necessário e não é derivado dos sete bytes do catálogo. O adaptador é experimental, não consulta atributos convertidos e não é usado pela partida. `node --test dist/test-native-slide-reaction-choice.mjs` verifica a correspondência e entradas inválidas. Reproduzir a auditoria: `python tools/audit_issd_reaction_catalog_candidate.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' dist/data/issd-rom-catalog.json docs/issd-slide-reaction-choice-observation.json docs/issd-slide-reaction-fall-observation.json docs/issd-reaction-catalog-candidate.json`. A análise posterior do carregamento e do índice consta abaixo; as alterações dinâmicas, identidade da equipe e origem do word restante seguem pendentes.

#### Relação com os atributos apresentados pelo editor

#### Auditoria dos atributos do elenco

O usuário definiu que atributos individuais devem influenciar deslocamento, chutes e outras ações. Para estabelecer a origem dos dados, `tools/audit_issd_editor_attributes.mjs` compara os 720 registros do catálogo com a ROM USA e com o ISSD Web Studio na revisão indicada no relatório [issd-editor-attributes-audit.json](issd-editor-attributes-audit.json). A auditoria confirma esta interpretação do editor (bytes contados a partir de zero):

| Byte | Nibble alto | Nibble baixo |
| --- | --- | --- |
| 0 | aceleração | velocidade |
| 1 | potência de chute | curva (catalogada como `technique`) |
| 2 | equilíbrio | inteligência |
| 3 | drible | salto |
| 4 | posição | energia (`stamina` no catálogo) |

O editor apresenta cada habilidade como nibble + 1; posição é outra categoria. Para as nove habilidades acima, a auditoria conferiu o valor extraído e 18 edições de extremos feitas **em memória** no registro de exemplo, verificando a preservação dos demais bits. Nenhuma alteração foi gravada na ROM. Os nomes são interpretações do editor; a tabela não comprova quais rotinas leem cada campo nem sua influência em velocidade, chute ou outras ações.

O catálogo web projeta os valores nativos numa escala de 0 a 99 após limitar o nibble ao intervalo 2–9. Isso perde informação: nesta ROM, cinco jogadores têm nibble 1 em `curl`, indistinguível de 2 após a projeção. Os bytes em `raw.attributes_hex` continuam disponíveis como proveniência. Antes de aplicar atributos à física, é necessário rastrear a cópia ao estado de runtime, as instruções que consomem cada campo e confrontar jogadores ou intervenções controladas em condições iguais. A quantização de atributos alterados pelo usuário também precisa de uma política explícita; não se deve tratá-la como fórmula original.

Reprodução: `node tools/audit_issd_editor_attributes.mjs <pasta-do-web-studio> <rom-usa-sem-cabecalho> docs/issd-editor-attributes-audit.json`. O arquivo gerado contém contagens por nibble e hash da ROM, sem incluí-la. A auditoria da ROM e a edição hipotética são estáticas; não foram medidas velocidades ou trajetórias neste passo.

#### Busca pelos consumidores do registro

A rotina `80:E8AD` seleciona o registro do jogador em RAM e soma ao ponteiro o deslocamento recebido em A antes de carregar um word. A auditoria `tools/audit_issd_attribute_consumers.py` encontrou 17 chamadas textuais diretas `JSL` no disassembly, todas precedidas por um deslocamento imediato: 1, 2, 3, 4 ou 8. Nenhuma dessas chamadas diretas usa deslocamento 0, onde o editor identifica aceleração e velocidade. Como a leitura é de um word, cada chamada também alcança o byte seguinte; essa busca não exclui outras rotinas, acessos indiretos ou cópias intermediárias. Ela não demonstra que os atributos de movimento não sejam usados.

Um falso positivo possível é `83:D155`, que seleciona a área de registros da equipe e altera bits no valor endereçado pela tabela `81:B069`. Os 20 bytes dessa tabela são `7 + 10 × índice`: apontam para o **byte 7 adicional em RAM**, não para o byte 0 do cadastro de sete bytes. Não se deve interpretar suas máscaras `$10` e `$80` como alterações de aceleração sem outra evidência. O significado desse estado adicional permanece pendente.

O relatório [issd-attribute-consumers.json](issd-attribute-consumers.json) lista os chamadores e limites. Reprodução: `python tools/audit_issd_attribute_consumers.py <rom-usa-sem-cabecalho> <Routine_Macros_ISSD.asm> docs/issd-attribute-consumers.json`. A auditoria verifica os opcodes iniciais do seletor e os bytes da tabela na ROM; as chamadas são inventariadas no disassembly, não em execução. O próximo passo é rastrear outras leituras ou cópias do primeiro byte e comparar a movimentação em estados controlados antes de alterar a física web.

#### Cópia do primeiro byte para campos do atleta

A busca por outro caminho encontrou `83:C9D7`: após selecionar o registro e verificar flags, a rotina lê diretamente o primeiro byte em modo de 8 bits. O nibble baixo é colocado em `$62` da página direta do atleta; o alto é subtraído de 9 e colocado em `$66`. Pela interpretação do editor, esses nibbles correspondem a velocidade e aceleração, respectivamente. A rotina também invoca `83:CA8F`, que lê o byte adicional `+8` do registro e pode ajustar ambos os campos. Isso demonstra um caminho estático até campos do atleta, mas ainda não mede a velocidade de deslocamento.

Para o domínio restrito testado — nibble alto de 0 a 9 e byte adicional hipotético `s` igual a 0, 1 ou 2 — o ajuste é `delta = 2*s - 4`: se negativo, `$62 = max(0, nibble_baixo + delta)` e `$66 = min(9, 9 - nibble_alto - delta)`; para `s=2`, não há ajuste. O cálculo ocorre em 8 bits; não extrapolar essas expressões para outros estados ou nibbles sem reproduzir flags e estouros da CPU. A identidade e evolução do byte `+8` continuam em investigação. Os valores de `s` aqui são ensaios matemáticos, não estados capturados.

Um consumidor candidato em `84:88E1` copia o byte baixo de `$66` para `$72` e, em um dos ramos, usa `$62` ao construir o argumento de `80:DDBE`. Essa última rotina usa tabelas e multiplicação do hardware ao preencher outros campos. A relação exata com aceleração, velocidade física, animação, direção e passagem do tempo ainda precisa de rastreamento e comparação no emulador; não se deve aplicar os números diretamente à versão web.

`tools/audit_issd_movement_attributes.py` confronta os trechos principais com os opcodes da ROM, examina os 720 registros e testa 480 combinações sintéticas do domínio acima. O resultado e suas limitações estão em [issd-movement-attributes-static.json](issd-movement-attributes-static.json). Reprodução: `python tools/audit_issd_movement_attributes.py <rom-usa-sem-cabecalho> <Routine_Macros_ISSD.asm> dist/data/issd-rom-catalog.json docs/issd-movement-attributes-static.json`. A auditoria não executa o jogo nem modifica a ROM.

#### Atributos e progressão de movimento

O caminho acima se conecta à rotina `80:DD9F`, anteriormente identificada em [validação de movimento e liberação](issd-ball-release-and-runtime-validation.md). Em modo de 16 bits, ela decrementa o contador do atleta `+$72`; se o resultado for negativo e o nível `+$64` for menor que o limite `+$62`, recarrega `+$72` com o byte baixo de `+$66` e incrementa `+$64`. Nesse caso retorna carry limpo; nos demais retorna carry set, mantendo o contador decrementado. Um chamador em `84:8FD7` soma `$22` ao novo nível e o entrega a `80:DDBE`, cuja projeção foi estudada em [mecânicas estáticas](issd-static-mechanics.md).

Isso fornece uma ligação estática concreta entre os nibbles identificados pelo editor e uma **progressão parametrizada**: `+$62` limita o nível e `+$66` determina a recarga do contador. Sob chamadas sucessivas dessa rotina, começando com contador igual à recarga e sem alcançar o limite, há um incremento a cada `recarga + 1` chamadas. Não confundir chamadas com quadros: condições de entrada, frequência e estado `+8` precisam de observação. Os valores de `+$62` são comparados como word; o carregamento inicial analisado escreve seu byte baixo, portanto é preciso verificar o byte vizinho em runtime. A cadeia não estabelece ainda unidades de velocidade nem autoriza integrar essa fórmula diretamente à web.

O modelo isolado `tools/native_movement_progression.mjs` reproduz `80:DD9F` com words de 16 bits, inclusive sinal do contador, carry, limite e recarga com byte baixo. `node tools/test_native_movement_progression.mjs` confere os opcodes na ROM local quando disponível e testa os ramos, limites e intervalos em chamadas. Não houve captura dinâmica nem mudança na física web nesta etapa.

O mesmo modelo agora permite experimentar a passagem do byte de atributo para os dois bytes baixos calculados por `83:C9D7/CA8F`, restrita aos estados hipotéticos 0–2 já auditados. Por exemplo, byte `$67` e estado 2 produzem limite baixo 7 e recarga baixa 3; isso só pode ser passado como limite word completo quando o byte alto correspondente for conhecido. O teste cobre também os limites inferiores e superiores do ajuste, sem afirmar que o estado hipotético corresponde a uma partida real.

Foi preparada a sonda `tools/probe_issd_movement_progression.lua` para registrar entradas da progressão e da projeção em um replay isolado. A primeira tentativa de iniciar o BizHawk em segundo plano não produziu trace; portanto a sonda e a frequência de chamadas **não foram validadas**. A captura antiga `issd-motion-constraints-20261029-113515.jsonl` usa esquema 1 e não registra `+$62`, `+$64`, `+$66` ou `+$72`, não servindo para essa confirmação. O próximo passo é resolver a inicialização isolada e obter entradas e saídas pareadas por ator e quadro, verificando o byte alto de `+$62`, antes de integrar a física web.

**Atualização — replay isolado:** a inicialização anterior parava em avisos de versão: a configuração e o estado foram feitos no BizHawk 2.11, enquanto o executável disponível era 2.11.1. Foi usada uma cópia separada do [BizHawk 2.11 oficial](https://github.com/TASEmulators/BizHawk/releases/tag/2.11), com o estado original de 2.11 e configuração isolada; ROM e estado não foram alterados. A tentativa intermediária com uma cópia de estado com metadado de versão alterado não carregou e **não** foi usada como evidência.

No replay de 240 passos, com direita no controle 2 e controle 1 neutro, os hooks registraram 510 entradas em `80:DD9F` de quatro atores: 501 retornos pelo caminho de carry e nove incrementos. `tools/audit_issd_movement_progression_trace.py` pareou entrada e saída no mesmo passo e confrontou contador, nível, limite e recarga; todos os pares corresponderam à tradução de `80:DD9F`. O teste `node tools/test_native_movement_progression.mjs` também confronta os 510 pares quando o trace local está presente. Em todas as 510 entradas o byte alto do word `+$62` era zero. Entre chamadas consecutivas observadas de um mesmo ator houve 504 intervalos de um passo e dois de dois passos; isso descreve apenas os intervalos observados, não uma frequência universal. O hook de projeção foi observado duas vezes.

Reprodução da auditoria: `python tools/audit_issd_movement_progression_trace.py analysis/movement-progression-probe/trace-211.jsonl docs/issd-movement-progression-replay.json`. O [relatório](issd-movement-progression-replay.json) contém contagens e hash, sem ROM, estado ou trace. Trata-se de um único cenário e uma direção: ainda não foi comprovado qual ator obedeceu à entrada, nem a distância percorrida por nível, outras condições, a influência direta dos atributos editados ou a escala web. Esses pontos permanecem necessários para integrar a física.

#### Comparação de entradas direcionais

`tools/probe_issd_movement_directions.lua` restaurou o mesmo estado salvo antes de cinco ensaios de 120 passos: controle 1 neutro e controle 2 neutro, direita, esquerda, cima ou baixo. A cada fim de passo, registrou o ator apontado pelos registros dos dois controles, posição nativa, direção, estado e campos de progressão. O auditor `tools/audit_issd_movement_directions.py` conferiu as 1.200 amostras, a sequência de passos e a identidade inicial dos atores.

No ator associado ao controle 2, a referência neutra terminou na mesma posição inicial observada. Entre a primeira e a última amostra, direita teve delta `(8, 0)`, esquerda `(0, -9)`, cima `(0, -15)` e baixo `(8, 0)`, em words nativos com wrap; são resultados deste cenário, não velocidades calibradas. Os estados mudaram nos ensaios direcionais e o campo `+$64` do ator permaneceu zero em todos os 120 passos de cada ensaio. No ensaio para cima houve troca do ator associado ao controle 1. Portanto, esta matriz confirma diferenças observadas entre comandos e a referência, mas **não oferece um trecho comprovado de corrida livre** para ligar nível e distância. O mapeamento completo dos controles e o efeito de estados de reinício também permanecem pendentes.

Reprodução: executar a sonda em BizHawk 2.11/bsnes com `ISSD_MOVE_STATE` apontando ao estado local original e `ISSD_MOVE_OUTPUT` ao trace; em seguida executar `python tools/audit_issd_movement_directions.py <trace> docs/issd-movement-direction-paired.json`. O [relatório](issd-movement-direction-paired.json) inclui estados, direções e trocas sem distribuir ROM ou captura bruta. O próximo experimento deve alcançar ou preparar um estado de deslocamento livre e verificar a progressão do ator controlado, incluindo suas frações de posição e interrupções.

#### Deslocamento fracionário após ação preparatória

A mesma sonda passou a registrar os pares `+$08:$06` e `+$0C:$0A`, além dos pares de velocidade `+$24:$22` e `+$28:$26`. Em cinco replays pareados do estado local `shot-start.State`, foi enviado X ao controle 2 por dois passos e entrada neutra por mais 88; depois, cada ensaio aplicou durante 120 passos uma das quatro direções ou entrada neutra. A preparação é reproduzível e não altera a ROM ou o estado salvo. Neste cenário, o ator selecionado pelo controle 2 permaneceu `$1A00` em todos os ensaios.

O auditor `tools/audit_issd_free_movement.py` compara pares de amostras consecutivas em que esse ator permaneceu com estado `$20` e direção igual. Encontrou 113 pares para direita, 117 para esquerda, 113 para cima e 28 para baixo; `+$64` foi 4 nesses pares. Em cada um dos três primeiros casos, 42 deltas 16.16 coincidiram exatamente com os dois componentes de velocidade observados no fim do quadro. Os demais não devem ser descartados: por exemplo, em 53 pares de cada um desses três casos, a diferença entre delta horizontal e velocidade foi `-65536`, isto é, uma unidade inteira em 16.16. A causa ainda não foi identificada; câmera, outras atualizações e ordem de execução são hipóteses a verificar. Estado `$20` é apenas o filtro observado, sem classificação universal de corrida ou caminhada.

Reprodução: configurar a sonda com `ISSD_MOVE_STATE=<shot-start.State>`, `ISSD_MOVE_OUTPUT=<trace>` e `ISSD_MOVE_PREP_SHOT=1`; depois executar `python tools/audit_issd_free_movement.py <trace> docs/issd-free-movement-paired.json`. O [relatório](issd-free-movement-paired.json) preserva deltas, divergências e hash, sem ROM, estado ou trace. Isso amplia a evidência de movimento fracionário, mas não mede ainda o efeito de alterar atributos: é um único atleta, nível e cenário, sem escala para o navegador. A próxima validação deve rastrear as escritas que produzem os resíduos e comparar o mesmo percurso com atributos diferentes em condições controladas.

#### Referencial e resíduo de deslocamento

A sonda foi ampliada para registrar também `$0098/$009A` e as coordenadas derivadas do atleta. O replay instrumentado repetiu exatamente os 1.200 registros anteriores em todos os campos já existentes. Em todos os **378 pares** selecionados pelo mesmo filtro de estado e direção da auditoria anterior, o resíduo `(delta de posição 16.16 − velocidade 16.16)` foi igual à variação **inversa** do respectivo referencial `$0098/$009A`, convertido em unidades inteiras 16.16. Isso inclui os 53 casos de cada ensaio direita, esquerda e cima cujo resíduo horizontal era `-65536`: em cada um o referencial horizontal avançou uma unidade. A correlação também se manteve nos 28 pares do ensaio baixo e sete neutros.

Esse resultado explica aritmeticamente a diferença observada no referencial desta amostra e é compatível com a transformação de `80:D31A` já descrita em [mecânicas estáticas](issd-static-mechanics.md). É uma **correlação entre snapshots de fim de quadro**, não uma identificação de qual rotina escreveu cada posição nem prova de que a relação vale para todos os estados. A direção, a velocidade em unidades de jogo, a influência de atributos e a escala para a web continuam a exigir comparação controlada.

Reproduzir: `python tools/audit_issd_movement_camera_residuals.py <trace-com-referenciais> <trace-anterior> docs/issd-movement-camera-residuals.json`. A auditoria rejeita divergência em campos previamente registrados e verifica a relação nos 378 pares; o [relatório](issd-movement-camera-residuals.json) guarda contagens e hashes, sem distribuir ROM, estado ou traces.

#### Intervenção controlada nos campos de movimento

No mesmo estado e preparação do experimento anterior, uma varredura de botões encontrou progressão contínua no ator selecionado `$1A00` ao manter `Right+Y` no controle 2. A sonda `tools/probe_issd_movement_attributes.lua` repetiu cinco vezes o mesmo estado e preparação, alterando **somente na RAM do emulador isolado** o byte baixo de `+$62` ou de `+$66` uma vez antes dos 120 passos. O byte vizinho foi preservado. Não houve alteração do cadastro, da ROM ou do estado salvo; os valores são campos efetivos sintéticos, não uma edição de jogador comprovada de ponta a ponta.

| Caso | Limite `+$62` | Recarga baixa `+$66` | Primeiro passo no nível limite | Velocidade horizontal observada no limite, 16.16 |
| --- | ---: | ---: | ---: | ---: |
| Referência | 7 | 2 | 28 | 176128 (2,6875) |
| Limite menor | 3 | 2 | 16 | 159744 (2,4375) |
| Limite maior | 9 | 2 | 34 | 184320 (2,8125) |
| Recarga menor | 7 | 0 | 14 | 176128 (2,6875) |
| Recarga maior | 7 | 8 | 70 | 176128 (2,6875) |

Os cinco ensaios mantiveram o mesmo ator selecionado; todos tiveram seis amostras no estado `$18` e 114 no `$38`. A referência reproduziu 120 amostras de um replay independente com os mesmos controles. Nesse cenário, variar o limite mudou o patamar de velocidade, enquanto variar a recarga mudou o instante em que o mesmo patamar foi alcançado. A comparação de distância corrigida pelo referencial também seguiu a ordem dos limites; esse cálculo depende da correlação de referencial documentada acima.

`python tools/audit_issd_movement_attributes_replay.py <trace-intervencao> <trace-varredura> docs/issd-movement-attribute-intervention.json` verifica preparação, preservação dos campos, ator, referência e resultados; o [relatório](issd-movement-attribute-intervention.json) contém as contagens e hashes. A evidência é de um atleta, uma direção e uma condição, com alteração dos campos efetivos, não dos nibbles originais no cadastro. Ainda é necessário validar a passagem completa de uma edição pelo carregamento, outros movimentos e a escala da física web antes de integrar a mecânica.

#### Inicialização observada a partir do registro

Dois replays automáticos iniciaram o jogo desde os menus em instâncias isoladas do BizHawk 2.11/bsnes. Hooks imediatamente antes da leitura em `83:C9FB` e após o retorno de `83:CA8F`, em `83:CA15`, registraram a inicialização de 22 atletas em cada replay. Em um deles, o primeiro byte do registro em RAM do ator `$1A00` foi alterado uma única vez antes da leitura, de `$77` para `$93`; a ROM permaneceu intacta. Com o byte adicional `+8` igual a 3, a referência produziu `+$62` baixo 7 e `+$66` baixo 2; a variante produziu 3 e 0, respectivamente. Os 21 atletas restantes mantiveram os campos observados iguais entre os replays.

Todas as 44 inicializações seguiram a transformação estática no domínio observado. Os valores do byte adicional foram 1, 2, 3 e 4; para 3 e 4, nesse domínio, o desvio de `83:CA92` preserva os valores iniciais. O modelo isolado `candidateMovementAttributeFields` foi ampliado de 0–2 para 0–4 e é confrontado com os dois traces locais pelo teste `node tools/test_native_movement_progression.mjs`. Em um dos pares, a leitura e o retorno ocorreram em quadros consecutivos; o pareamento usa ator e registro, sem presumir que toda a rotina termina no mesmo quadro.

O auditor `python tools/audit_issd_player_init.py <trace-referencia> <trace-modificado> docs/issd-player-init-replay.json` verifica os pares, o alvo único e os resultados. O [relatório](issd-player-init-replay.json) preserva hashes e valores, sem ROM ou traces. A alteração ocorreu **depois de o registro estar em RAM**, não na ROM ou no editor web; por isso a experiência confirma essa parte do caminho nativo, mas não toda a passagem de uma edição web nem o efeito da variante em uma partida completa. Continuam pendentes a semântica do byte adicional, a calibração para a web e a confirmação em mais jogadores e estados.

#### Geração do estado adicional do elenco

No caminho `83:C593..C639`, com o bit `$0100` de `$7E:DE07` limpo, a ROM usa o word `$78` da página direta e seu complemento de dois como entradas para os dois elencos. Para cada equipe, `83:C5C8` processa quatro nibbles, consulta a tabela de 16 words em `81:AE8F`, efetua rotações e distribui cinco valores de três bits por grupo em `+8` dos registros de dez bytes. A rotina contém ainda uma correção posterior condicionada aos valores de dois registros; o outro ramo, acionado pelo bit `$0100`, segue caminho separado. O significado do valor de entrada e dos estados gerados ainda não foi confirmado, portanto não os chamamos de aleatórios, forma ou condição física.

Um replay automático desde os menus registrou cinco entradas com o bit limpo, 200 atribuições e suas 200 gravações em dois elencos por entrada. `tools/audit_issd_extra_state.py` verifica os opcodes do gerador e da gravação na ROM, reconstrói as 200 saídas a partir da tabela e dos valores de entrada capturados e compara cada atribuição com a leitura no hook seguinte. Para os 22 atletas inicializados posteriormente, o word `+8` coincidiu com a última gravação observada para seu registro: 2 atletas com valor 1, 8 com 2, 10 com 3 e 2 com 4. Essa coincidência não exclui escritas intermediárias nem comprova o ramo alternativo ou a correção em todos os casos.

Reprodução: `python tools/audit_issd_extra_state.py <trace> <rom-usa-sem-cabecalho> docs/issd-roster-extra-state.json`; a captura usa `tools/probe_issd_extra_state.lua` com a navegação automatizada em emulador isolado. O [relatório](issd-roster-extra-state.json) contém hashes e contagens, sem ROM ou trace. O próximo passo é rastrear a origem e o momento de atualização de `$78`, observar o ramo alternativo e determinar como reproduzir e sincronizar esse estado nas partidas local e online; ainda não há valor padrão nativo justificado para a web.

#### Entrada do gerador e alteração controlada

No mesmo roteiro automático, um observador das escritas em `$0078` foi habilitado entre os quadros 1900 e 1948, antes da quinta entrada no gerador. As **79.719 escritas observadas** nessa janela vieram do laço `80:80D4`, identificado pelo PC de retorno `80:80DE` e página direta zero. A auditoria verificou 79.676 pares consecutivos no mesmo quadro contra `novo = anterior + $003A + carry_anterior`, módulo 65536. A última escrita observada, no quadro 1942, tinha acumulador 56981; esse foi o valor de `$78` registrado na entrada do gerador no quadro 1948. Isso liga as observações neste roteiro, sem provar ausência de outras escritas por caminhos não instrumentados. Ver [issd-roster-extra-seed.json](issd-roster-extra-seed.json).

Em mais dois replays isolados, o word foi alterado **somente na RAM do emulador**, imediatamente antes da quinta entrada, para 0 ou 65535. O valor anterior foi restaurado após a geração dos dois elencos. Os quatro valores anteriores observados no gerador coincidiram nos três replays. O valor 0 mudou os estados de 10 dos 22 registros posteriormente inicializados em relação à referência; 65535 mudou 17. Em cada caso, os 40 resultados distribuídos aos elencos corresponderam à tabela e ao cálculo auditados. Essas intervenções demonstram dependência causal nessa entrada específica; não estabelecem a distribuição natural, o significado esportivo dos estados ou a equivalência da partida inteira. Ver [issd-roster-extra-seed-intervention.json](issd-roster-extra-seed-intervention.json).

Reprodução das auditorias: `python tools/audit_issd_extra_seed.py <trace-de-escritas> docs/issd-roster-extra-seed.json` e `python tools/audit_issd_extra_seed_intervention.py <trace-referencia> <trace-zero> <trace-65535> <rom-usa-sem-cabecalho> docs/issd-roster-extra-seed-intervention.json`. A sonda aceita `ISSD_EXTRA_WRITE_WINDOW` e, apenas para intervenção sintética, `ISSD_EXTRA_OVERRIDE`. Como o laço depende do tempo de execução da CPU e do carry, sua sincronização no navegador ainda não foi estabelecida; não há justificativa para gerar valores aleatórios ou assumir um valor fixo como comportamento original.

#### Ramo alternativo com bit `$0100`

Para investigar `83:C579`, um replay isolado repetiu a inicialização anterior e ativou artificialmente o bit `$0100` de `$7E:DE07` imediatamente antes da quinta chamada a `83:C593`, restaurando o word ao retornar. As primeiras 160 gravações das quatro gerações anteriores coincidiram com a referência nos campos registrados. No ramo alternativo, os hooks observaram **40 gravações de byte no mesmo endereço `$7E:3E08`**, todas com valor 4. Os opcodes de `83:C579..C592` confirmam que, nesse trecho e nessa ROM, o laço decrementa Y sem incrementar X. A auditoria comparou também os 22 registros posteriormente inicializados: 21 mantiveram o último valor observado antes da intervenção e o registro `$3E00` passou a ter byte baixo 4.

Isso descreve a execução desta entrada sintética, não uma conclusão sobre intenção do jogo ou defeito. Ainda não identificamos em que situação natural o bit é ativado, nem validamos a entrada vizinha `83:C57E` ou o significado visual dos valores. A captura altera apenas RAM do emulador e restaura o bit; não modifica ROM ou estado salvo. `python tools/audit_issd_extra_flag_branch.py <trace-referencia> <trace-flag> <rom-usa-sem-cabecalho> docs/issd-roster-extra-flag-branch.json` reproduz a auditoria e o [relatório](issd-roster-extra-flag-branch.json) preserva contagens e hashes sem os arquivos brutos.

#### Origem observada do word de sinalizadores

O trecho `85:B947` copia 96 bytes de `7E:1640` para `7E:DDFF`; por alinhamento, o word de origem `7E:1648` é copiado para `7E:DE07`, consultado pelo gerador. O trecho vizinho `85:B931` executa a cópia no sentido inverso. Os opcodes de ambos foram conferidos com a ROM. Em um replay automático, hooks no começo e fim da cópia e callbacks do barramento observaram as transferências dos bytes `1648→DE07` e `1649→DE08` em `85:B954`.

Em uma repetição pareada, o bit `$0100` de `7E:1648` foi ativado **artificialmente na RAM** antes da segunda cópia: o word de destino passou de 0 para `$0100`. Logo após a observação, origem e destino foram restaurados; as 22 inicializações de atletas registradas depois coincidiram com a referência nos campos capturados. A execução de referência registrou o bit limpo nas cinco chamadas ao gerador; ela não identifica a opção ou situação natural que o liga. O experimento confirma a passagem do bit pela cópia, não seu significado esportivo ou a abrangência de outras rotinas capazes de alterar a memória.

`python tools/audit_issd_extra_flag_copy.py <trace-referencia> <trace-intervencao> <rom-usa-sem-cabecalho> docs/issd-roster-extra-flag-copy.json` confere opcodes, endereços, cópia e restauração. A sonda `tools/probe_issd_extra_state.lua` aceita `ISSD_EXTRA_FLAG_WATCH=1` para observar gravações e `ISSD_EXTRA_FORCE_SOURCE=1` exclusivamente para a intervenção isolada. O [relatório](issd-roster-extra-flag-copy.json) não distribui a ROM ou traces. O próximo passo é identificar como `$1648` é definido nos demais fluxos do jogo e correlacionar os estados individuais com telas ou eventos originais.

#### Um caminho que define o bit `$0100`

O disassembly identifica uma escrita concreta em `8B:A1E2..A21B`. **Depois** da chamada a `8B:95DF`, a rotina compara os words `7E:DD00` e `7E:DD02` com a equipe de jogador 1 em `7E:0DA0`. A primeira igualdade soma 1 ao seletor e a segunda soma 2. Se ambas são verdadeiras, grava `7E:1642=6` e `7E:1648=$0160`, que contém o bit `$0100`; nos outros três casos grava `7E:1642=5` e `7E:1648=$00E0`, que não contém esse bit. O word de `$1648` pode posteriormente ser copiado a `$DE07` pelo caminho `85:B947` estudado acima.

`tools/native_mode_flag_selection.mjs` reproduz isoladamente essa decisão **com os valores já obtidos após `8B:95DF`**. `node tools/test_native_mode_flag_selection.mjs` verifica as quatro combinações, limites de words e a sequência de opcodes em offset LoROM `$05A1E2` da ROM USA local. A chamada anterior pode alterar os dados usados, e ainda não identificamos o significado de `DD00/DD02` nem uma sessão natural que percorra essa rotina; por isso não atribuímos o bit a um modo, condição física ou opção visual. Também não se conclui que esta seja a única forma de defini-lo. A implementação permanece fora da partida web.

#### Preparação dos registros comparados

O estudo da chamada anterior esclarece parte da dependência: `8B:95DF` lê o word `7E:DD08` e o grava em `7E:DD00` se o bit `$0040` de `7E:1648` estiver limpo, ou em `7E:DD02` se estiver ligado. Ele também copia o identificador da equipe do jogador 1 para `7E:DDE0` e dois bytes adicionais para `7E:DD06/DD07`. Assim, a decisão seguinte compara um registro recém-preenchido e outro que já existia; as três entradas do modelo anterior não são independentes quando a rotina completa é usada. `nativeModeRecordTransition` reproduz somente essa atualização de registros e a seleção subsequente; os bytes adicionais e demais efeitos da chamada ficam fora do modelo. O mesmo teste confronta os opcodes de `8B:95DF..9611` na ROM local.

Uma origem estática de `DD08` aparece em `8B:9F19..9F83`: após preparar estruturas e chamar `83:AE95`, o trecho percorre 36 entradas, busca cada word de `$1D40` na tabela `81:EBC5` e grava o índice par encontrado a partir de `7E:DD08`. Isso descreve a transformação dos dados, mas não estabelece ainda se o primeiro registro representa campeão, classificação, equipe selecionada ou outra categoria. A associação esportiva exige observar o fluxo concreto e os dados anteriores à transformação.

Um replay automático de partida de exibição em duas pessoas terminou com a condição de experimento acionada e 2.222 amostras do condutor. Os hooks em `8B:95DF`, no seletor e nos retornos não foram acionados nessa janela. `tools/audit_issd_mode_records.py` verifica os arquivos de início/fim da sonda e do condutor; o [relatório](issd-mode-record-route.json) registra a ausência e suas limitações. Isso exclui apenas os pontos instrumentados nesse roteiro, não outros modos ou acessos indiretos. O próximo passo é observar as telas e transições de competição que alimentam `DD08` antes de nomear o estado ou usá-lo na web.

#### Navegação isolada de liga

A navegação automatizada aceita `ISSD_AUTO_MENU_MODE=international` ou `world_series` para tentar esses itens do menu. **Correção da identificação anterior:** a configuração chamada `world_series` no ensaio abaixo enviou as setas tarde demais, após a confirmação de OPEN GAME; a inspeção de novas capturas demonstrou que a opção efetivamente selecionada foi **OPEN GAME → SHORT LEAGUE**, não WORLD SERIES. A configuração histórica permanece no relatório para preservar o que foi executado. Os pulsos de seleção do menu principal foram corrigidos. Para alcançar o fim dentro da janela de observação, `ISSD_AUTO_FAST_COMPETITION=1` **interveio sinteticamente** no emulador: reduziu o relógio e atribuiu placar quando ambos estavam zerados, além de enviar confirmações de menu. As alterações são registradas individualmente no trace, não modificam a ROM e não representam uma sequência de resultados naturais.

O ensaio de 26.000 passos registrou cinco atribuições sintéticas de placar e dez reduções de relógio, cinco em cada índice de fase observado. A captura local do passo 23400 foi inspecionada e mostrava o menu “LEAGUE STANDINGS”. Os hooks de `8B:95DF`, `8B:9F19`, `8B:9F74`, `8B:A1E2` e retornos não dispararam nesse roteiro; isso não exclui outras rotinas de classificação nem outros modos. A associação do sinalizador ao fluxo de competição permanece em aberto.

`python tools/audit_issd_competition_route.py <trace-condutor> <trace-hooks> <captura-passo-23400> docs/issd-competition-route.json` verifica configuração, intervenções, fim da sessão e ausência de hooks. O [relatório](issd-competition-route.json) guarda hashes e dados sintéticos; a captura, os traces e a ROM ficam locais. O nome da tela foi obtido por inspeção visual, não por OCR. Ainda é necessário explorar outro fluxo de competição ou mapear o despachante que usa `8B:A1E2`.

#### Fluxo International confirmado

Após corrigir os pulsos para os passos 1170 e, quando necessário, 1190, uma captura do passo 1200 confirmou visualmente que **INTERNATIONAL** estava selecionado no menu principal. Um replay isolado de 26.000 passos desse caminho também mostrou a tela “TODAY'S GAME” no passo 10200. Foram registradas seis atribuições sintéticas de placar e doze reduções de relógio, igualmente divididas entre os dois índices de fase capturados; confirmações sintéticas foram enviadas pelos dois controles quando o condutor identificou saída de partida. Esses dados não demonstram conclusão da competição nem resultados naturais.

Os hooks de `8B:95DF`, `8B:9F19`, `8B:9F74`, `8B:A1E2` e retornos permaneceram sem ocorrência na janela desse roteiro. `python tools/audit_issd_international_route.py <trace-condutor> <trace-hooks> <captura-menu> <captura-jogo> docs/issd-international-route.json` confere a configuração, o pulso, as intervenções e a sessão concluída; o [relatório](issd-international-route.json) registra hashes e limitações. As telas foram reconhecidas por inspeção visual, não por OCR. Isso elimina somente os pontos instrumentados durante esse trecho, não todo o modo International; a identidade dos registros e a situação natural do bit continuam pendentes.

#### Adaptador experimental para jogadores editados

`dist/native-movement-attributes.mjs` prepara a ligação entre o catálogo usado pela web e o modelo de inicialização. Ele parte do byte original em `raw.attributes_hex`, identifica alterações de velocidade e aceleração comparando os valores atuais à projeção original do catálogo, e troca somente os nibbles explicitamente diferentes. A conversão de valores editados usa a inversa **aproximada e com perda** da escala do projeto, não uma regra original. Valores nativos sem edição dentro do domínio validado são preservados, inclusive os nibbles 0 e 1; o nibble alto acima de 9 é rejeitado. O estado adicional deve ser fornecido explicitamente entre 0 e 4; não é deduzido ou inventado pelo adaptador. Ele devolve `null` quando não há bytes originais e rejeita atributos ou estados inválidos.

`node dist/test-native-movement-attributes.mjs` confere os 720 jogadores nos cinco estados, preservação dos bytes, edição individual e combinada através do caminho real de overrides do editor. Isso prepara dados verificáveis para uma integração futura: **a partida ainda não chama esse adaptador**, e seus perfis de caminhada e corrida continuam provisórios e iguais para todos. Precisamos mapear o estado adicional em runtime, reconciliar a escala editável e calibrar a conversão de unidades antes de atribuir os resultados à física web, tanto local quanto online.

O editor do projeto guarda alterações em escala de 1 a 99 e mantém `raw.attributes_hex` como registro dos bytes originais. Para investigar a possível influência desses valores na reação, `candidateEditedReactionBytes` converte **somente alterações explícitas** de `balance` e `dribbling`, preservando os demais nibbles e bytes. A conversão experimental inverte a quantização do catálogo: `2 + floor((valor * 7 + 49) / 99)`. É uma aproximação própria do projeto, com perda de precisão, não uma fórmula comprovada da ROM: só produz nibbles 2 a 9, enquanto o editor ISSD Web Studio permite 0 a 9. Valores nativos 0 e 1 permanecem intactos quando não são editados, mas não podem ser expressos por essa conversão. Ela não altera a ROM nem é usada na partida; o vínculo de identidade e os demais dados de runtime necessários para a reação continuam pendentes de confirmação.

O teste `node --test dist/test-native-slide-reaction-choice.mjs` verifica limites, preservação dos bytes originais, alterações isoladas e o caminho real de edição e aplicação de overrides no catálogo. Atribuir efeito de jogo a esses valores depende de validação adicional em captura controlada.

O [ISSD Web Studio, revisão `1d013844`](https://github.com/EstebanFuentealba/web-snes-issd-studio/tree/1d013844fe996fe91393328d085a5e39e249f191), lê o nibble alto do byte 2 como `balance` e o nibble alto do byte 3 como `dribbling`; seu editor grava cada um deles sem substituir o nibble vizinho. A auditoria `tools/audit_issd_editor_reaction_stats.mjs` executou a leitura do editor nos 720 registros e conferiu os bytes do catálogo contra a ROM. Os nomes são a interpretação apresentada pelo editor, não uma confirmação independente dos nomes originais no jogo.

No candidato de bytes compatíveis com o replay, o editor apresenta ambos os atributos como `8/10`. Um experimento **somente em memória**, definindo ambos como `1/10` pelo próprio editor e mantendo o word adicional e `$0078` da captura, mudou o índice calculado de 43 para 15 e o byte consultado de 1 para 0. Isso mostra dependência aritmética do modelo em relação aos bytes editados sob essas entradas; **não é um replay alterado e não prova que editar o jogador causaria queda, salto ou falta na partida**. O catálogo web representa os mesmos nibbles em uma escala aproximada de 0–99, enquanto o editor usa 1–10; não se deve inserir diretamente o valor 70 do catálogo no cálculo nativo.

Reprodução com o checkout local do editor: `node tools/audit_issd_editor_reaction_stats.mjs 'C:/Users/evandro.mota/Documents/web-snes-issd-studio-inspect' 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' docs/issd-editor-reaction-stats.json`. O script não escreve na ROM. A integração ao jogo depende de confirmar identidade, modificações no registro em RAM, campo adicional e contexto da reação em execução.

#### Carregamento e índice do registro observado

A leitura estática e os opcodes da ROM confirmam que `83:C69A/C6AE/C6C7` prepara as duas equipes: para cada uma, copia **sete bytes por atleta** de `8A:8000`, com avanço de sete bytes na origem e dez na RAM, para as áreas `7E:3E00` e `7E:3EC8`. Esse é o mesmo arranjo de sete bytes usado pelo catálogo. Outra rotina, no caminho `83:C593 → C600`, escreve em deslocamento `+8` de registros de dez bytes; portanto o valor adicional consultado pela reação é estado de execução, com geração e significado ainda a investigar.

Nos dois relatórios, `80:E8AD` retornou `X=$3F24` com página direta `$1900` e `$68=9`. Usando o desvio `$00C8` para essa página e os 32 possíveis índices de cinco bits lidos da ROM em `81:95EB`, apenas o índice **9** produz esse ponteiro: `$3E5A + $00C8 + 2 = $3F24`. Assim, os dois words observados correspondem à posição `+2` do registro em `$3F22`, e o word adicional fica em `$3F2A` (`+8`). O índice é **inferido do ponteiro e da tabela**: o byte da lista em `$3FAD` e a execução da cópia não foram capturados diretamente. A coincidência reforça a ligação com o slot 9 do catálogo, mas não confirma a equipe em execução nem exclui modificações posteriores na RAM.

Reprodução: `python tools/audit_issd_reaction_record_load.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' 'YFs_InternationalSuperstarSoccerDeluxe_Disassembly/International_Superstar_Soccer_Deluxe/Routine_Macros_ISSD.asm' docs/issd-slide-reaction-choice-observation.json docs/issd-slide-reaction-fall-observation.json docs/issd-reaction-record-load.json`. O próximo passo é capturar a seleção de equipe, o byte da lista e o registro completo antes/depois do carregamento e da alteração em `+8`. Até então o adaptador segue isolado e nenhum atributo editável passa a determinar a reação na partida.

#### Extração parcial do campo adicional

Em `83:C5EC/C600`, a rotina prepara um word de trabalho e extrai cinco valores sucessivos com `AND #$0007`, deslocando o word três bits após cada gravação. Cada valor é escrito no deslocamento `+8` de um registro, com avanço de dez bytes entre registros. Um ajuste posterior pode escrever outro valor em um caso específico. A etapa anterior consulta `81:AE8F` e depende de estado e da página direta; outras rotinas também podem alterar o campo. Assim, esta análise não estabelece o valor do jogador em uma partida nem seu significado esportivo.

`unpackNativeReactionFieldGroup` reproduz somente a extração dos cinco grupos de três bits, sem modelar a geração do word ou o ajuste posterior. `node --test dist/test-native-slide-reaction-choice.mjs` cobre a extração; `python tools/audit_issd_reaction_extra_field.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' 'YFs_InternationalSuperstarSoccerDeluxe_Disassembly/International_Superstar_Soccer_Deluxe/Routine_Macros_ISSD.asm' docs/issd-reaction-extra-field-static.json` confere o trecho e os bytes da ROM. Uma tentativa de replay isolado não iniciou a coleta, portanto não há nova observação dinâmica nesta etapa. A aplicação à partida permanece pendente da captura do estado, da origem do word e da associação ao jogador.

Evidências sem ROM: `docs/issd-slide-reaction-choice-observation.json` e `docs/issd-slide-reaction-fall-observation.json`. A captura de queda é auditável por `tools/audit_issd_slide_reaction_fall.py`; `node dist/test-native-slide-reaction-choice.mjs` confronta os dois eventos com o modelo. Os dados brutos e estados continuam locais em `analysis/`.

#### Origem observada de `$0078` nos dois lances

O laço principal `80:80D4` executa `LDA $78`, `ADC $3A`, `STA $78` e repete; o `ADC` usa o carry de entrada e atualiza o carry para a próxima soma. Dois novos replays isolados registraram as escritas no campo global durante os dois quadros que cercam cada reação. Todas as escritas observadas nessas janelas foram atribuídas ao retorno em `$80:80DE`, com direct page zero. Entre escritas consecutivas no mesmo quadro, o modelo `novo = (anterior + $003A + carry_anterior) & $FFFF` coincidiu em **2.048 pares do salto e 1.223 pares da queda**, incluindo exemplos com carry. A última escrita capturada antes de cada contato deixou `$0078=$410B` e `$0078=$1088`, respectivamente, coincidindo com os valores lidos na reação.

Os replays são compatíveis com seus controles neutros nos campos registrados antes do comando. As palavras `$1FEA/$1FEC`, usadas pelo outro gerador documentado em `issd-cpu-offensive-ai-research.md`, tinham os mesmos valores nos dois contatos; isso não demonstra independência geral entre os mecanismos. O laço mostra que `$0078` evolui enquanto o processador aguarda interrupções, mas ainda não sabemos reproduzir no navegador quantas iterações ocorreriam em cada momento, nem demonstramos causalidade com alteração controlada do campo. Portanto, não se deve substituir a decisão original por uma probabilidade inventada ou afirmar que um replay isolado representa a distribuição dos resultados.

Fontes: `CODE_8080D4` no `Routine_Macros_ISSD.asm`, hooks passivos `tools/probe_issd_reaction_global78.lua` e resumo `docs/issd-reaction-global78-observation.json`. A auditoria `tools/audit_issd_reaction_global78.py` verifica a linha de base, o endereço de escrita, a aritmética e a relação com cada reação. O modelo isolado `nativeIdleGlobal78` e os testes em `dist/test-native-slide-reaction-choice.mjs` cobrem soma e carry. As janelas observadas não provam que esse seja o único local capaz de escrever `$0078` em toda a partida.

### Passe para cima: paleta inicial das equipes

O compositor de passe usa as quatro cores iniciais de detalhe por equipe da tabela `$81:E7D8`, carregadas por `$A4:920B → $80:A4EF`, e a cor 10 da tabela `$82:8326`. Quando `$8B:D151` determina uma cor, ela substitui a cor 12; quando o seletor é zero, preserva-se a cor 12 inicial da equipe. Assim, as nove seleções que antes usavam pose de reserva ao passar para cima podem usar o corpo animado também nessa direção. A mesma composição é usada pela partida e pelo laboratório. Os outros índices de detalhe 13–15 também seguem a paleta inicial da equipe.

As paletas são extraídas da ROM local pelo exportador `tools/export_issd_pass_orientations.py`. Para atualizar um recurso de passe já gerado, use `tools/update_issd_pass_team_palettes.py`; ele confere os hashes da ROM e do recurso. Com o recurso local atualizado, foram verificados 23.040 contextos de disponibilidade (36 equipes, dois uniformes, duas peles, oito direções e 20 números); os 16 quadros anteriormente validados da Inglaterra coincidiram byte a byte com as referências RGBA. `node dist/test-native-pass-body.mjs` testa especificamente a preservação da cor inicial, a substituição com seletor não zero e a reserva quando a paleta inicial falta. A extração completa foi repetida com oito direções validadas.

As cores das demais equipes seguem tabelas e inicialização decodificadas da ROM, mas não foram comparadas individualmente a capturas de partida; alterações posteriores de paleta podem mudar o resultado original. A camada de cabelo continua parcial e o passe dos goleiros ainda não está integrado. A integração posterior do passe da CPU está descrita abaixo. O recurso gráfico derivado permanece local e ignorado pelo Git.

### Passe da CPU no protótipo web

Jogadores de linha controlados pela CPU agora podem passar para um companheiro da mesma equipe. O protótipo aguarda 1.800 ms de posse, procura jogadores de linha entre 60 e 150 unidades do ponto atual da bola, descarta corredores com adversários próximos e prefere avanço em direção ao gol. A CPU dos dois lados usa a mesma regra, mas o atleta controlado pelo usuário nunca passa automaticamente. O chute da CPU em posição de finalização e a saída do goleiro têm prioridade; a bola aérea e o bloqueio de reinício impedem o passe. Jogadores caídos são excluídos da decisão.

O comando libera a bola pelo mesmo fluxo e aciona `startActionVisual(..., 'pass', ...)`, compartilhando o compositor de passe e suas reservas visuais com o usuário. Após a correção descrita abaixo, os passes rolam pelo chão com força ajustada à distância. A recepção e interceptação continuam sujeitas às regras provisórias já existentes, e o jogador de destino pode se mover durante o passe.

Esses limiares, a escolha de destinatário e a velocidade da CPU são **heurísticas do protótipo**, não regras recuperadas da ROM. A IA original, o direcionamento preciso, a recepção em movimento e o comportamento de passe dos goleiros permanecem pendentes. `node dist/test-match-flow.mjs` verifica seleção, barreiras, direção e chegada a um companheiro parado com a física provisória; `node dist/test-player-drawing.mjs` e `node dist/test-pass-direction.mjs` cobrem o passe manual e sua apresentação. Isso não substitui a validação de uma partida completa nem confirma equivalência com o ISSD.

### Direção e desaceleração do passe no protótipo

O passe manual antes usava velocidade fixa de 5,8 unidades por quadro, direção limitada aos oito setores e impulso vertical. Como o atrito era aplicado apenas no chão, a bola atravessava uma distância grande antes de desacelerar. Agora o comando procura um companheiro não caído em até 150 unidades, dentro de um cone na direção pressionada ou da orientação atual, e orienta a bola para sua posição. Sem candidato, mantém a direção solicitada e faz um passe livre. A escolha usa a posição no instante do passe; o destinatário pode se mover e adversários podem interceptar.

Passes do usuário e da CPU agora começam no chão. A força dirigida considera a distância, com limite de 3,6 unidades por quadro, e o atrito exclusivo de passe reduz a velocidade em 0,04 por quadro até parar. A física de chute continua com o tratamento anterior. Esses valores e o auxílio de mira são **ajustes provisórios de jogabilidade**, não constantes confirmadas na ROM. `dist/test-pass-model.mjs` testa seleção direcional, passe livre, alcance e perda de força; `dist/test-match-flow.mjs` testa um passe da CPU até um companheiro parado. A escolha do receptor, a recepção em movimento e a calibração contra capturas do original permanecem pendentes.

#### Bola após B direcional: replays pareados

`tools/audit_issd_directional_b_ball.py` reaproveita as oito capturas gráficas já auditadas em `docs/issd-directional-b-body.json` e as compara ao replay neutro por meio de `compare_issd_action_trials.py`. Em cada direção, 240 amostras anteriores coincidem nos campos registrados; o controle 2 aciona B com o direcional por seis quadros e a bola começa vinculada ao ator `$1900`. Nas oito ações, a primeira amostra observada com vínculo liberado aparece 5 ou 7 quadros após o início da entrada, enquanto a bola permanece vinculada no controle neutro. A altura inteira nativa nessa amostra é `-2` em todos os casos; os tipos são `2` em cinco e `12` em três. Os words inteiros das velocidades variam conforme o caso e constam em `docs/issd-directional-b-ball-observations.json`.

Isso é evidência de que **nessas oito ações de B a bola já estava acima do plano de referência nativo na primeira amostra de soltura**, diferentemente da implementação web de passe sempre no chão. Não confirma, por si só, a configuração de botões do estado salvo nem que B seja o passe normal em todas as situações; tampouco registra as frações de velocidade ou a escala entre coordenadas nativas e web. O instante exato de inicialização, o destino, a força, o atrito e a trajetória completa ainda precisam ser observados antes de substituir a física. Nenhum valor foi promovido ao motor web. Reproduzir e comparar ao relatório versionado: `python tools/audit_issd_directional_b_ball.py --check`. As capturas brutas e a ROM continuam locais.

Uma nova execução isolada em BizHawk 2.11/bsnes repetiu **B + direita** e um controle neutro a partir do mesmo estado salvo, registrando em cada fim de quadro os words inteiros e fracionários da bola. Os 480 quadros anteriores ao comando coincidem nos campos registrados; o replay automático também passou pela comparação existente de entradas e estado. Na primeira amostra sem vínculo, frame 4281, a velocidade nativa 16.16 é `(493824, 86784, -90112)` — ou aproximadamente `(7,5352; 1,3242; -1,375)` — e a gravidade fracionária é `8192/65536`. Isso é uma leitura **ao fim do quadro**, não necessariamente o valor na instrução de inicialização.

Nos 14 quadros observados de bola tipo 2 livre, as duas componentes horizontais permaneceram constantes e as 13 transições verticais coincidiram com `advanceNativeAirborneHeight`; no quadro seguinte, a bola já estava vinculada a outro ator. O trace não determina a causa dessa vinculação e não mostra quique livre ou atrito após o contato. A posição horizontal registrada inclui efeitos de referencial ainda não isolados, e os valores não foram convertidos em velocidade ou força web. A configuração de B e a generalização a outras situações também continuam pendentes. Evidência e hashes: `docs/issd-directional-b-ball-words-audit.json`; auditoria: `python tools/audit_issd_directional_b_ball_words.py --check`; teste: `node --test dist/test-native-directional-b-ball.mjs dist/test-native-ball-fixed.mjs`. A sonda `tools/probe_issd_directional_b_ball.lua` usa o replay automático existente e grava somente em `analysis/`; não altera a ROM ou o estado salvo.

As outras sete direções foram repetidas automaticamente, usando o mesmo estado e controle neutro. Em cada caso, os 480 quadros anteriores coincidiram nos campos registrados, o comando e a liberação foram confrontados com as capturas anteriores, e as velocidades 16.16 completas foram registradas em `docs/issd-directional-b-ball-directions-audit.json`. Os segmentos com o mesmo tipo de bola e vínculo livre têm 4 a 44 amostras; em seis replays o quadro seguinte apresenta novo vínculo, e em dois o tipo muda para 1 sem vínculo. Essas mudanças não identificam, por si, sua causa.

#### Desaceleração no solo após B direcional

Dois desses replays foram repetidos com observadores de execução em `$83:9240`, `$83:927B`, `$83:924F`, `$83:933B` e `$83:9264`. Os registros de bola quadro a quadro coincidem integralmente com as capturas anteriores. Nas duas direções, após a bola ficar livre e mudar para o tipo 1, foram observadas **13 atualizações** de velocidade: nove em uma direção e quatro na outra. No clima registrado `1`, o contador chegou a zero, foi recarregado com `12` e a atualização se repetiu em intervalos observados de 13 quadros. A tabela em `$81:A6D7` e os trechos de código correspondentes foram conferidos na ROM.

Nos valores observados, `$83:933B` reduziu cada componente horizontal para a soma inteira de metade e um quarto do seu módulo, preservando o sinal. Os pares de hooks antes e depois coincidem com as velocidades ao fim do quadro seguinte. `observedDirectionalBGroundDrag` em `dist/native-ball-fixed.mjs` reproduz esse ramo para bola livre de tipo 1, clima 1, contador zero e componentes fora da região próxima de parada; ele rejeita condições ainda não mapeadas. A auditoria é `python tools/audit_issd_directional_b_ground.py --check`, com hashes e valores em `docs/issd-directional-b-ground-audit.json`; o teste é `node --test dist/test-native-directional-b-ground.mjs`.

Esse modelo ainda **não altera o passe web**: nos replays a fase de solo ocorre após voo e quiques, enquanto o passe do protótipo começa no chão. Aplicar diretamente o contador desde a soltura confundiria essas fases. Outros climas, condições próximas da parada, a transição completa entre tipos e a conversão de unidades para a web seguem pendentes. A ROM e os traces brutos continuam locais.

#### Último contato antes da rolagem

Os mesmos dois replays foram repetidos com hooks de transição. Os registros de bola ao fim de cada quadro coincidem integralmente com as capturas anteriores. Nos casos observados, a bola entrou em `$83:882A` com posição vertical `28672/65536` e velocidade vertical `36864/65536`, após a atualização da gravidade. O cruzamento positivo levou a `$83:8941`, que reduziu a velocidade vertical pela metade; o resultado `18432/65536` ficou abaixo do limite `$6000`. A execução seguiu para tipo de bola 1 e `$83:956E`, inicializou o contador em 12 por `$83:927B` e encerrou o quadro com altura e velocidade vertical zeradas. As velocidades horizontais permaneceram iguais nessa transição.

O primeiro ajuste de atrito no solo ocorreu 13 quadros depois. `observedDirectionalBGroundTransition` em `dist/native-ball-fixed.mjs` reproduz **somente os dois conjuntos exatos de entrada registrados**, sem generalizar os demais ramos ou efeitos laterais. `node --test dist/test-native-directional-b-transition.mjs` encadeia a saída observada à primeira redução de velocidade já auditada. Evidências, hashes e limites: `docs/issd-directional-b-transition-audit.json`; reprodução: `python tools/audit_issd_directional_b_transition.py --check`. Os replays usam o mesmo estado e clima, não comprovam a configuração de B para todos os casos e permanecem sem escala validada para a web. A física jogável continua inalterada nesta etapa.

#### Calibração experimental da força do passe web

No replay B+direita, a bola foi vinculada ao ator `$1200`, da mesma equipe que o ator `$1900`, 14 quadros após a primeira amostra de soltura. Nos 13 passos anteriores, o deslocamento horizontal da bola em relação a esse ator coincide exatamente com os words nativos de velocidade registrados; os dois jogadores também mantiveram a mesma posição relativa nos campos capturados. A posição relativa inicial do ator `$1200` à bola era `(6907136, 1270528)` em 16.16, com velocidade de bola `(493824, 86784)` em 16.16. Isso é uma referência observada, mas não prova que o jogo escolheu esse atleta como destinatário ou que o mesmo cálculo vale para outras jogadas. `python tools/audit_issd_pass_reference.py --check` confronta os 13 passos com os arquivos locais; o resultado está em `docs/issd-pass-reference-observation.json`.

A força de passes direcionados de jogadores de linha foi alterada em `dist/pass-model.mjs`: sob a hipótese **não validada** de que as escalas do adaptador de contato web também se aplicam ao deslocamento, o lance corresponde a uma distância de aproximadamente `67,20` unidades web e a uma velocidade de `4,79` unidades por quadro. O protótipo usa essa velocidade como referência e limite para alvos à mesma distância ou mais distantes; para alvos mais próximos, reduz a força proporcionalmente à raiz quadrada da distância. Essa curva e esse limite são políticas web, não fórmulas comprovadas da ROM. O passe livre sem alvo mantém `2,5`, a reposição do goleiro mantém o ajuste anterior, e o atrito no solo continua `0,04` por quadro. Assim, os passes direcionados podem ficar **mais fortes que o limite anterior de 3,6**, e uma bola não recebida pode percorrer mais distância; isso requer avaliação prática e captura adicional.

No teste do cenário equivalente, o protótipo entrega a bola ao companheiro entre os quadros 11 e 15, contra a vinculação observada no quadro 14 do replay nativo. Essa aproximação não valida a escala, seleção automática do alvo, movimentos de outros jogadores, altura, quique ou tempo em outros cenários: a bola do protótipo continua no chão, enquanto a do replay observado estava no ar. A mesma função é usada para passes de linha locais e online; `dist/test-pass-local-parity.mjs` compara as trajetórias nos dois modos para três distâncias e direções. Testes adicionais: `node dist/test-pass-model.mjs`, `node dist/test-match-flow.mjs`, `node --test dist/test-human-actions.mjs dist/test-online-team-ai.mjs dist/test-online-ball.mjs`, e o teste de sincronização online.

Uma comparação posterior acrescentou o replay **B+cima**: a bola foi vinculada a um jogador da mesma equipe 31 quadros após a primeira amostra de soltura, enquanto os dois atores mantiveram a mesma posição relativa nos campos registrados. Para esse caso, 29 deslocamentos relativos coincidem com a velocidade do quadro anterior e um com a do quadro atual, durante uma transição compatível com quique. Sob as mesmas escalas web ainda hipotéticas, a separação inicial equivale a aproximadamente `88,73` unidades web. Com a calibração anterior, a recepção equivalente acontecia no quadro 19; o protótipo agora ajusta a força dessa referência para aproximadamente `3,26` por quadro inicial, chegando perto do quadro 31 no modelo web existente.

Na versão web, verificou-se que esse ajuste podia deixar a bola parar antes de um companheiro parado, escolhido para receber a 150 unidades na direção negativa de Y (aproximadamente `-134,72` unidades percorridas). O cálculo do passe assistido agora verifica o alcance com o atrito e a geometria de contato web atuais e aumenta a força somente quando necessário, sem superar o limite da referência horizontal. O ajuste é uma proteção de jogabilidade, **não uma regra extraída da ROM**, e não garante recepção com jogadores em movimento ou adversários. A reposição do goleiro e o passe sem alvo conservam seus cálculos. `node dist/test-pass-model.mjs` cobre as referências observadas e alvos estacionários próximos do limite de seleção em várias direções.

As capturas pareadas de B+esquerda e B+diagonal superior esquerda mostram outro desfecho: após a soltura no quadro 4283, a bola foi vinculada no quadro 4287 ao ator `$0E00`, da equipe adversária. As posições relativas iniciais e os valores registrados de altura e velocidade coincidem nos dois ensaios; isso não estabelece equivalência entre os comandos em outros estados. O vínculo é **compatível com interceptação**, mas sua causa e a instrução que o efetuou não foram capturadas. O relatório reproduzível `docs/issd-pass-opponent-link.json`, gerado por `python tools/audit_issd_pass_opponent_link.py` e verificável com `--check`, preserva hashes e limites da evidência. A bola capturada estava em trajetória aérea, enquanto o passe web considerado rola no chão: não se deve atribuir à web a mesma física ou raio de interceptação. Um teste em `dist/test-online-ball.mjs` confirma que, no modelo web atual, um adversário entre passador e destinatário pode tomar a bola para qualquer equipe; ele verifica o comportamento existente, não sua fidelidade à ROM.

Dois novos replays isolados, com hashes dos registros por quadro idênticos aos anteriores, adicionam hooks de execução ao contato em `84:E8B0..E8E4`. No caso B+esquerda, o ator adversário `$0E00` passou pelo retorno `84:E8E4` com carry limpo no frame 4286, seguido pelo vínculo no fim do frame 4287. No caso B+direita, o companheiro `$1200` passou pelo mesmo retorno com carry limpo no frame 4294, seguido pelo vínculo no fim do frame 4295. `dist/test-ball-contact.mjs` compara essas duas amostras com o modelo da geometria nativa. A escrita em `$00A6` não foi capturada: os callbacks de escrita no System Bus não dispararam, portanto o gate aceito e o vínculo posterior são correlacionados, sem provar causalidade nem prioridade entre candidatos. A bola estava no ar e a escala web continua incerta. Relatório e condições: `docs/issd-pass-receipt-gate.json`; verificação: `python tools/audit_issd_pass_receipt_gate.py --check`.

**Continuação: caminho da atribuição de posse.** Novas execuções isoladas dos mesmos dois lances repetiram os registros por quadro e revelaram, em ambos, o caminho `84:E8E4` (contato aceito) → `84:BCE7` (retorno com carry limpo) → `84:B9EC` → `84:BA01` → `84:BA6F` → `84:BAA8` → `84:BAB7` → `84:BAFB` → `84:BB14` → `85:EECE` → `85:F8C5` → `85:EED5`. Em `85:EED5`, a instrução `STX $00A6` é observada antes da execução com X igual ao ator e vínculo zero; no hook seguinte, `85:EED8`, o vínculo já contém esse ator. O frame seguinte confirma o mesmo resultado. Isso identifica a escrita nos dois casos e esclarece a limitação da captura anterior: os callbacks de escrita não dispararam, mas os hooks de instrução antes e depois comprovaram a mudança. O endereço de retorno `$BCE6` na pilha e os bytes da ROM também foram verificados. Esses dois exemplos não estabelecem a prioridade geral entre jogadores, todas as condições de recepção ou a conversão para a física web. Relatório reproduzível: `docs/issd-pass-receipt-store.json`; auditoria: `python tools/audit_issd_pass_receipt_store.py --check`. Não houve mudança de mecânica na partida.

**Experimento sintético de candidatos:** no mesmo replay B+esquerda, uma execução isolada alterou somente as posições inteiras X/Y/Z do ator `$1300` em memória, imediatamente antes de sua verificação de contato no frame 4286. Ele foi colocado a `(+10,+7)` unidades inteiras nativas da bola; no controle sem intervenção, o adversário `$0E00` foi avaliado depois a `(-8,-6)`. A posição da bola coincidiu nos hooks, e os quadrados das distâncias XY foram 149 para o candidato sintético e 100 para o candidato do controle. Mesmo mais distante nesse critério, `$1300` passou no gate e foi vinculado primeiro pela escrita `85:EED5`; o controle vinculou `$0E00`. O experimento sugere que, **neste caminho e estado**, o primeiro contato processado pode encerrar a disputa antes do candidato mais próximo, mas o segundo candidato não foi processado após a posse sintética. Um único estado artificial não prova a ordem global, a seleção em outros tipos de bola nem uma métrica geral de distância. A web ainda usa sua política provisória de candidato mais próximo e não foi alterada com base nesse caso isolado. Relatório e hashes: `docs/issd-pass-candidate-priority.json`; conferência: `python tools/audit_issd_pass_candidate_priority.py --check`. Reprodução isolada: `tools/capture_issd_directional_b_words.ps1 -Directions Left -Group directional-b-priority -ReceiptHooks -PriorityTest` (use uma pasta de saída ainda inexistente; o script preserva capturas anteriores). A ROM e os estados originais não são modificados.

**Inversão dos lados:** no replay B+direita, um experimento separado colocou o adversário `$0F00` a `(+10,+7)` da bola imediatamente antes de sua própria verificação no frame 4294. No controle, o companheiro `$1200` foi avaliado depois, a `(+7,+2)`, e recebeu a bola. Com a intervenção, `$0F00` passou no gate e foi vinculado no mesmo frame, embora as distâncias XY inteiras ao quadrado fossem, respectivamente, 149 e 53; o frame seguinte confirmou o vínculo. Diferentemente do primeiro experimento, o candidato antecipado passou por `84:86EF` e `84:B9F7`, seguindo depois para a atribuição comum em `85:EED5`. O candidato posterior só foi observado no controle: sua posição e processamento após a intervenção não foram demonstrados. São duas intervenções sintéticas no mesmo estado salvo, com caminhos de ator distintos; apoiam investigar a ordem de atualização, mas ainda não justificam generalizar uma regra para qualquer disputa ou mudar a política web. A comparação e os limites estão em `docs/issd-pass-candidate-priority-inverted.json`; conferir com `python tools/audit_issd_pass_candidate_priority_inverted.py --check`. Para reproduzir em saída ainda inexistente: `tools/capture_issd_directional_b_words.ps1 -Directions Right -Group directional-b-priority-inverted -ReceiptHooks -PriorityOpponent`.

**Ordem observada das chamadas de contato:** a auditoria dos hooks naturais de `84:E8B0` mostrou que a sequência de atores muda entre quadros. No replay B+direita, de 4282 a 4289, os atores chamados foram, em hexadecimal: `0F,12,13,0E`; `0F,0E,13,12`; `0F,13,12,0E`; `0F,0E,12,13`, com a mesma sequência de quatro ordens repetida nos quatro quadros seguintes. Os identificadores representam as páginas `$0F00`, `$1200`, `$1300` e `$0E00`. O relatório `docs/issd-pass-contact-order.json` também registra o replay B+esquerda, hashes e dados de equipe; verificação: `python tools/audit_issd_pass_contact_order.py --check`. Trata-se **da ordem das chamadas ao gate**, não da ordem completa de atualização dos jogadores: um ator ausente pode ter sido atualizado sem chamar essa rotina. A repetição cobre somente oito quadros de um estado e não demonstra um escalonador geral de quatro quadros. Na web, `closestContactPlayer` continua escolhendo o contato elegível mais próximo; `dist/test-ball-contact.mjs` documenta essa política provisória em ambas as ordens da lista. Não foi aplicada uma ordenação fixa baseada nessa amostra.

Para outras direções com componente negativa no eixo Y do campo, a versão web interpola progressivamente entre essa referência e a referência anterior de `4,79`; o perfil do goleiro continua separado. **A interpolação é uma escolha provisória da web**, não uma fórmula identificada na ROM. Os dois exemplos usam o mesmo estado e configuração, e o replay B+cima inclui um quique enquanto a bola web ainda rola no chão. A correspondência entre controles, escala física, seleção de alvo, outros atletas e outras condições continua pendente. Evidência: `docs/issd-pass-direction-reference.json`; auditoria: `python tools/audit_issd_pass_direction_reference.py --check`; testes: `node dist/test-pass-model.mjs` e `node --test dist/test-pass-local-parity.mjs`.

Nas oito trajetórias, o auditor identifica **seis transições compatíveis com quique**, em quatro entradas direcionais. Nesses casos específicos, a velocidade horizontal após a transição coincide com a soma inteira de metade e um quarto do módulo anterior, restaurando seu sinal; a vertical coincide com a inversão da metade da velocidade anterior acrescida da gravidade. As demais transições registradas coincidem com a integração aérea já reconstruída. A classificação de quique é inferida das mudanças entre quadros, sem hooks da instrução de impacto; valores de clima, flags, outros tipos e regras gerais de passe ainda precisam ser investigados. Também não há escala confirmada para aplicar essas velocidades diretamente ao jogo web. Não houve alteração da física web nesta etapa.

Reproduzir a auditoria: `python tools/audit_issd_directional_b_ball_directions.py --check`; teste da integração aérea: `node --test dist/test-native-directional-b-ball-directions.mjs`. A sonda existente e `tools/capture_issd_directional_b_words.ps1` executam os replays adicionais em instâncias ocultas, recusam sobrescrever as capturas existentes e preservam a ROM e o estado original.

O passe curto web agora registra quem tocou a bola: durante o intervalo provisório de recuperação de 260 ms, apenas o próprio passador fica impedido de recuperá-la; companheiros e adversários podem recebê-la imediatamente. Antes, toda a equipe ficava bloqueada, fazendo passes próximos atravessarem o destinatário. Sem passador conhecido, a política anterior é preservada. Os parâmetros de força, atrito e seleção continuam provisórios e não foram comprovados como valores da ROM. Testes: `node --test dist/test-online-ball.mjs` e `node dist/test-match-flow.mjs`.

O carrinho do protótipo agora verifica as áreas de contato ao longo da janela ativa, em ambos os modos, em vez de verificar somente no momento do comando. A janela provisória de 30 quadros acompanha a duração da animação capturada, mas não foi comprovada como janela original de colisão. A colisão com a bola continua usando a transferência provisória de posse; colisão com o portador sem contato com a bola pode derrubá-lo e liberar a bola. A imobilização provisória dura 40 quadros, duração de uma queda capturada; se a animação não estiver disponível, não se inventa outra pose. Os tempos da simulação não dependem do carregamento dos gráficos, preservando a sincronização entre navegadores. Cada carrinho resolve no máximo um contato; jogadores caídos não iniciam novos contatos.

Para tornar esse caso jogável, contato com o portador sem contato com a bola também marca **FALTA** e prepara uma cobrança no local para a equipe atingida, com passe ou chute após uma pausa de 500 ms. No modo local, o valor de configuração `0` habilita essa política e `1` a desabilita; na sala online experimental ela fica habilitada para ambos, pois a configuração de faltas ainda não é compartilhada pela sala. O cobrador elegível é escolhido pelo protótipo e não precisa ser a vítima caída. Trata-se de uma **aproximação**, não da decisão completa da ROM: árbitro, ângulo, ordem exata dos contatos, cartões, barreira, indicador e animação específica da cobrança permanecem pendentes. Os replays `docs/issd-foul-setting-paired.json` e `docs/issd-foul-referee-replay.json` mostram que a configuração e o árbitro influenciam ao menos um caso, mas não estabelecem que todo contato desse tipo seja falta. Testes: `node dist/test-ball-steal.mjs`, `node dist/test-match-flow.mjs` e os testes online.

### Chute, gol e goleiro: primeira integração jogável

O comando de chute do usuário agora usa as direções pressionadas; sem direção horizontal usa o sentido do ataque. O botão de correr junto do chute seleciona uma trajetória mais alta; sem ele, o chute é baixo. O jogo calcula a animação a partir do vetor do chute. As velocidades e alturas em `dist/shot-model.mjs` são valores provisórios de navegador, não extrações comprovadas da ROM. O chute da CPU mantém sua regra anterior.

O goleiro da CPU permanece próximo da própria linha de fundo e acompanha a posição lateral da bola dentro do espaço lógico do gol. A trajetória de um chute adversário é testada contra o goleiro: no modelo provisório, um chute baixo dentro do alcance pode ser retido, e outro mais alto ou forte pode ser desviado, voltando à disputa. Ao desviar, o último toque passa para a equipe do goleiro para permitir a classificação posterior de escanteio. A retenção atual usa o modelo comum de posse e a saída existente do goleiro; **não representa ainda o estado original de bola nas mãos nem a animação específica de defesa**.

O gol lógico permanece nas duas extremidades do campo existente. Para ser contado, a bola inteira deve ultrapassar a linha e caber entre os limites lógicos e abaixo da altura provisória do travessão. Não há ainda colisão física com poste ou travessão: uma bola que não cabe na abertura segue para a classificação de saída. As dimensões da abertura, projeção do estádio, posição visual das traves, área de alcance e lógica de retenção/desvio ainda precisam ser medidas e comparadas com a ROM; os gráficos atuais do estádio não foram reposicionados nesta etapa. `node dist/test-goalkeeper-model.mjs`, `node dist/test-field-events.mjs` e `node dist/test-match-flow.mjs` verificam direção/altura, movimentação limitada, retenção/desvio, limites de gol e escanteio em cenários sintéticos; não validam fidelidade visual nem uma partida completa.

### Projeção das linhas no estádio exportado

No arquivo local `dist/assets/issd/stadium/layout-1.png`, a medição automatizada das linhas brancas encontrou os cantos `(158,190)`, `(2014,190)`, `(801,833)` e `(2657,833)`, em pixels da imagem de 2816×1280. As laterais seguem `x-y=-32` e `x-y=1824`; as linhas horizontais ficam em `y=190` e `y=833`. Essa evidência confirma que o campo mostrado é um paralelogramo inclinado, enquanto a partida desenha os jogadores e testa saídas em coordenadas retangulares. O descompasso explica por que uma mudança apenas em `field.goalH` não alinha os gols lógicos às traves visíveis.

O relatório com hash, contagem de pixels e limitações está em `docs/issd-stadium-projection-observation.json`; pode ser regenerado com `python tools/audit_issd_stadium_projection.py --image dist/assets/issd/stadium/layout-1.png --output docs/issd-stadium-projection-observation.json`. `dist/stadium-pitch-projection.mjs` e `node dist/test-stadium-pitch-projection.mjs` registram uma transformação afim e sua inversa para esse preview. A transformação **ainda não foi ligada à partida**: antes é necessário calibrar controles e direções de sprites na tela, os outros sete layouts, os pontos exatos das traves, a câmera e o sistema de coordenadas do jogo original. A medição da imagem exportada não comprova a transformação Mode 7 nem os limites de colisão da ROM.

#### Outros estádios e conversão dos controles

Uma revisão do detector também identificou as linhas do Japão (layout 0) e da Itália (layout 3), além dos EUA (layout 1). Os cinco demais foram explicitamente registrados como indeterminados; o algoritmo não encontrou bordas de grama suficientemente consistentes com sua hipótese. As coordenadas, hashes e motivos estão em `docs/issd-stadium-projections-observation.json`, regenerável com `python tools/audit_issd_stadium_projections.py --directory dist/assets/issd/stadium --output docs/issd-stadium-projections-observation.json`.

O módulo de projeção agora também converte entre posição do campo lógico e posição do Canvas, levando em conta o recorte do estádio, e calcula a transformação inversa de uma direção de tela para uma direção do campo. Os testes cobrem cantos, ida e volta e entrada vertical que continua vertical na tela para os três layouts. A prévia em `editor/locomotion-lab.html#pitch-projection-lab` desenha as linhas medidas sobre as imagens; ela não altera a partida. Os pontos laterais mostrados são centros geométricos do campo, não traves capturadas. Ainda faltam calibrar os outros estádios, a posição das traves e confrontar controles e ângulos dos sprites com a partida original antes da integração.

#### Medição por linhas e limitações dos previews

O auditor também procura trios simétricos de linhas diagonais e linhas horizontais cercadas por verde, sem exigir que a grama termine junto às laterais. Esse método mediu os layouts 4, 5, 6 e 7; junto dos três anteriores, há sete projeções disponíveis e visualizáveis no laboratório. `dist/test-stadium-pitch-projection.mjs` confere os cantos e a inversa em todos eles; `dist/editor/test-stadium-projection-lab.mjs` verifica a troca de estádio no painel.

Na etapa acima, o layout 2 ficou indeterminado porque sua imagem local tem perspectiva e estilo diferentes e não satisfez o detector de linhas paralelas a 45 graus; a medição posterior está descrita abaixo. O desenho do layout 6 apresenta regiões e elementos que precisam de inspeção visual adicional; detectar as linhas não valida a integridade dos demais gráficos. Nenhuma dessas medições confirma dimensões nativas da ROM, posições das traves ou a câmera Mode 7, e as projeções ainda não estão ligadas à partida. Relatório reproduzível: `docs/issd-stadium-projections-observation.json`; implementação auxiliar: `tools/audit_issd_stadium_line_votes.py`.

#### Preview com perspectiva e recorte corrigido

O arquivo atual `layout-2.png` mede 2816×1280 e tem limites RGB não pretos `(49,61)–(2816,953)`. O manifesto preservava medidas de uma imagem anterior, 3072×1280, e indicava um recorte que excedia a largura atual. O manifesto foi regenerado a partir dos arquivos presentes, resultando em recorte `(49,61,2767,892)`; `python tools/test_issd_stadium_manifest.py` verifica dimensões e recortes dos oito arquivos. A descrição do manifesto agora diz que a origem dos assets pode variar: a imagem atual não deve ser apresentada como gráfico original da ROM sem comprovação.

Um detector separado ajusta retas às duas laterais e mede as linhas horizontais no preview de perspectiva. Ele estimou os cantos `(233.628,207.5)`, `(1968.567,207.5)`, `(829.392,837)` e `(2667.131,837)`, com 1.765 e 1.730 amostras nas retas. A transformação e sua inversa usam uma homografia para este layout; a conversão de direção no Canvas aceita um ponto de referência, necessário porque a escala varia com a posição. As oito imagens atuais aparecem no laboratório, mas o layout 2 representa estimativas dessa imagem, não dados da ROM. Os testes conferem cantos e ida e volta para os oito layouts, inclusive a direção em um ponto projetado. O relatório completo é produzido por `tools/audit_issd_stadium_projections.py`; o detector é `tools/audit_issd_stadium_perspective.py`. A projeção, traves e câmera permanecem fora da partida até validação em gameplay.

#### Opção experimental na partida

Na configuração anterior à partida, **Alinhamento do campo → Projeção experimental** ativa a projeção medida dos previews internos. O padrão continua **Atual**. O novo adaptador `dist/pitch-view.mjs` projeta a posição de jogador, bola, sombra, indicador e alvo da câmera sem deformar os sprites; a direção do teclado é convertida de volta ao campo lógico, e as animações de movimento, passe e chute seguem a direção projetada na tela. A posse mantém separadamente a orientação no campo usada para posicionar a bola junto aos pés. Regras e colisões continuam em coordenadas lógicas.

Se a imagem não estiver disponível ou o estádio tiver ID personalizado, o adaptador conserva a apresentação anterior. As oito projeções se referem aos arquivos medidos: uma imagem alterada depois da medição pode invalidá-las mesmo tendo as mesmas dimensões. A abertura lógica do gol, a correspondência exata com as traves, a dinâmica Mode 7 e a escala dos sprites não foram validadas com a ROM nem corrigidas nesta etapa. A opção existe para experimentar a integração e não deve ser confundida com fidelidade comprovada. `node dist/test-pitch-view.mjs`, `node dist/test-projection-game-integration.mjs`, `node dist/test-player-drawing.mjs` e `node dist/test-stadium-pitch-projection.mjs` cobrem conversões, direções, desenho e reserva; ainda é necessário verificar a aparência e a jogabilidade em navegador com imagens reais.


#### Posição inicial da bola

O reinício do protótipo posiciona a bola no centro lógico do campo e coloca o cobrador de forma que seu ponto de contato coincida com esse centro. Isso vale tanto para o início quanto para o reinício após gol. Após um gol, a saída agora pertence à equipe que o sofreu; no início de partida permanece a equipe 0. Para cada equipe humana, o controle é atribuído ao cobrador quando aplicável ou ao jogador elegível mais próximo da bola. O placar é mantido e o estado de chute/passe anterior é limpo. `node dist/test-match-flow.mjs` verifica os dois times em partida local e no estado com dois controles humanos. Essa é uma regra funcional do protótipo; a formação e a sequência original de saída permanecem pendentes de validação na ROM.

O bloqueio provisório de um segundo após essa saída impede as ações humanas de pressão, passe e chute até `resetAt`. A preparação também mantém os jogadores e a bola parados durante esse intervalo nos modos local e online, evitando que contatos desloquem a bola antes do reinício; o relógio mantém seu comportamento anterior. Essa espera não estabelece a duração ou as fases originais da ROM, e a cobrança de lateral continua usando seu próprio fluxo. `node --test dist/test-kickoff-wait.mjs` e `node tools/test-online-goal-browser.mjs` verificam o bloqueio e a retomada.

Ao reposicionar o cobrador para lateral, escanteio ou tiro de meta, o protótipo também limpa a direção de condução anterior antes de usar a nova orientação. Isso evita que `ballFootTarget` use um vetor antigo e coloque a bola no lado oposto ao cobrador. `node dist/test-match-flow.mjs` cobre tiros de meta dos dois lados; `node --test dist/test-throw-in.mjs` verifica o fluxo de lateral. Trata-se de uma correção do estado web, sem validar as posições originais de cobrança.


#### Seleção do goleiro na escalação web

A escalação de partida e sua conferência agora usam o mesmo seletor: o primeiro jogador cadastrado como goleiro ocupa o primeiro slot e os dez slots restantes recebem jogadores de linha, incluindo reservas quando necessário. Se não existir goleiro cadastrado, é criado um goleiro temporário para a partida; se faltarem jogadores de linha, são preenchidos com reservas temporários. Isso evita que goleiros adicionais cadastrados em equipes editadas atuem como jogadores de linha. Os 36 elencos originais existentes preservam seus primeiros 11 jogadores na ordem original. Essa é uma regra do protótipo, não uma conclusão sobre seleção automática na ROM.


#### Busca por mergulho do goleiro

A defesa web continua provisória: o goleiro acompanha a bola e o contato produz retenção ou desvio, mas não aciona uma animação de mergulho. A pose `$E7C7` disponível é apenas um quadro capturado; não demonstra um ciclo de defesa e não foi usada como substituta do salto. O observador `tools/capture_issd_goalkeeper_transfers.lua` agora aceita `ISSD_KEEPER_GRAPHICS_FAMILY=dive` para capturar os scripts observados com gráficos nomeados de mergulho: `$E924`, `$E94B`, `$E996`, `$E9CD` e `$EA18`.

Uma partida automática isolada registrou 18.820 amostras de goleiro, sem ocorrência desses cinco scripts e sem capturas gráficas de mergulho. O relatório é `docs/issd-goalkeeper-dive-capture-search.json`. É apenas uma tentativa: não demonstra que os scripts não ocorrem. Falta obter uma situação de chute ao gol que os acione, correlacionar OAM/VRAM e tela por quadro e, então, implementar a reação visual com temporização e física separadamente identificadas.


#### Primeira reação visual de mergulho — replay sintético

Um estado salvo foi carregado em instância isolada e a posição do goleiro e a trajetória da bola foram ajustadas na memória do emulador para provocar a reação, sem alterar a ROM ou sobrescrever o estado salvo. O roteiro nativo percorreu `$E924/$CB42`, `$E94B/$CB4C` e `$E996/$CB56`. Para as três poses, o exportador `tools/export_issd_keeper_dive.py` conferiu ponteiro de pose da ROM, atribuição de peças à OAM, OAM da PPU, tiles da ROM contra VRAM e pixels da captura: 351, 283 e 331 pixels, respectivamente, todos coincidentes. A geometria dos pedaços foi observada na WRAM desse replay, não inferida de uma grade. Evidência em `docs/issd-keeper-dive-evidence.json`.

Os descritores permaneceram ativos 2, 7 e 28 quadros nesse caso, mas no primeiro quadro o ponteiro da pose ainda era antigo. A prévia usa somente o quadro inicial verificado e as duas poses posteriores, com duração 1/7/28; isso não prova a temporização geral do jogo. A orientação capturada está disponível na partida e no laboratório `#goalkeeper-lab`. A partida antecipa visualmente o mergulho em até dez quadros para chutes que alcançariam o goleiro na orientação de tela 6; esse disparo é heurístico, assim como a detecção de defesa já existente. Outras orientações conservam a apresentação anterior. A paleta por equipe é adaptada a partir da prévia do goleiro e não foi comparada visualmente para todas as equipes. A reação visual não altera altura nem deslocamento físico do goleiro e não comprova o comportamento original da IA, captura, rebote ou escanteio.

Para regenerar os dados locais, preservando a ROM fora da distribuição:

```powershell
python tools/export_issd_keeper_dive_directions.py --root analysis --rom 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' --output dist/assets/issd/native-keeper-dive-local.json --report docs/issd-keeper-dive-directions.json
```

Sem os dados locais o jogo preserva a animação anterior. Os scripts `tools/probe_issd_keeper_synthetic_shots.lua` e `tools/replay_issd_keeper_synthetic_shot.lua` são exclusivamente de experimentação e escrevem apenas na memória do emulador isolado.

O teste `tools/test_issd_keeper_dive_pixels.py` também compara a saída real do compositor JavaScript com a OAM e a paleta capturadas: os três quadros conferem, com tolerância de um nível RGB. Isso não valida a substituição de paleta nas demais equipes. Uma busca simétrica no segundo goleiro, com 36 trajetórias sintéticas, não ativou os scripts de mergulho procurados; aquela busca não validou a reação do segundo goleiro.


#### Orientação oposta do mergulho — captura com direção forçada

A ROM também contém as tabelas `$82:E9A6` e `$82:E9F1`; o observador inicial de mergulho não as incluía. Elas foram adicionadas ao conjunto de busca, junto com `$E96F`. Em replay isolado, a direção interna 4 e o bit de orientação do goleiro foram ajustados em memória antes da seleção de quadros. O motor original então produziu `$CB5B/$CB65/$CB6F`. A geometria observada, OAM, tiles e captura foram conferidos pelo exportador, com 352, 292 e 365 pixels candidatos coincidentes. O compositor JavaScript também foi comparado com a OAM da PPU para as três poses.

As duas orientações estão disponíveis no laboratório e na partida para chutes horizontais para esquerda ou direita na tela. A direção 4 foi forçada no teste: não demonstra que o goleiro adversário naturalmente selecionaria essa sequência na mesma situação. A associação à direção de tela, a antecipação do chute, duração de retenção e paletas de outras equipes continuam provisórias; a animação não move o goleiro fisicamente. Chutes diagonais ainda não têm reação visual de mergulho validada. Evidências: `docs/issd-keeper-dive-directions.json`.


#### Duas orientações diagonais de mergulho

Dois replays isolados com direção interna forçada 3 e 7 produziram, respectivamente, `$CBBF/$CBC9/$CBD3` e `$CB10/$CB1A/$CB24`. Para cada sequência, o exportador verificou ponteiros da ROM, OAM e VRAM, e a comparação com a captura confirmou todos os pixels candidatos: 1.189 na primeira e 1.219 na segunda. A saída do compositor JavaScript também coincidiu com a PPU. A direção e o bit de orientação foram ajustados em memória; os scripts e os quadros foram executados pela ROM, sem alteração da ROM ou estado salvo. Em uma captura natural anterior, ambas as direções foram observadas com o mesmo bit de orientação, mas isso não estabelece todos os contextos em que devem ser usadas.

As duas sequências estão no laboratório e são usadas experimentalmente para chutes nas diagonais cima-direita e baixo-esquerda. A associação entre direção de tela e sequência ainda é provisória. A classificação visual da reação usa razão de eixos 2 para reconhecer o vetor diagonal produzido pelo modelo atual de chute, cuja componente vertical é reduzida; essa razão não foi extraída da ROM. A previsão da defesa e a física continuam provisórias, e as diagonais cima-esquerda e baixo-direita ainda não contam com reação visual validada. Relatório: `docs/issd-keeper-dive-directions.json`.


#### Demais diagonais e tile preservado

Replays sintéticos adicionais forçaram as direções internas 1 e 5; seus bits de orientação foram escolhidos conforme amostras naturais dessas direções, embora não necessariamente do mesmo evento de mergulho. Para a direção 1, `$CB74/$CB7E/$CB88` passaram nas verificações de ROM, OAM, VRAM e imagem; os 1.040 pixels candidatos coincidiram. Para a direção 5, `$CBF1/$CBFB/$CC05` produziram 1.061 pixels candidatos coincidentes.

No quadro `$CBFB`, o tile 20 na VRAM não corresponde ao tile 20 decodificado do descritor atual; seus 32 bytes coincidem exatamente com o tile 20 do descritor anterior `$CBF1`, também extraído da ROM. O exportador só usa essa correspondência quando existe a pose anterior e a igualdade com a VRAM é exata; qualquer outro desencontro é rejeitado. Isso reproduz a imagem observada, mas a causa da permanência do tile na VRAM ainda não foi identificada. A saída do compositor JavaScript foi comparada com a PPU em ambas as direções.

As quatro diagonais e as duas direções horizontais agora têm reação visual experimental em partida e prévia no laboratório. A associação entre entrada de tela e pose, os disparos e a física permanecem provisórios. Orientações verticais de tela 0 e 4 ainda não foram adicionadas, e a força ou o alcance da defesa não foram calibrados a partir dessas capturas. Evidência: `docs/issd-keeper-dive-directions.json`.


#### Orientações verticais do mergulho

Dois replays sintéticos com direções internas forçadas 2 e 6 e bit de espelhamento desativado, como observado nessas direções no trace natural, produziram `$CBA6/$CBB0/$CBBA` e `$CB29/$CB33/$CB3D`. Passaram nas verificações de ponteiros da ROM, OAM, VRAM, captura e compositor JavaScript: 1.077 e 1.141 pixels candidatos, respectivamente, sem divergências. As oito orientações estão disponíveis no laboratório e no compositor experimental da partida.

A associação das direções nativas às da tela continua uma hipótese de integração, pois os replays de coleta forçaram a orientação. A previsão do goleiro e a física da defesa continuam heurísticas. No controle web de chute, pressionar somente cima ou baixo ainda introduz um componente horizontal na direção de ataque: assim, a presença das poses verticais não comprova que esse comando irá selecioná-las. Não foi feita alteração nessa mecânica de chute sem evidência adicional. Relatório: `docs/issd-keeper-dive-directions.json`.


#### Orientação do chute sem direcional

O auditor `tools/audit_issd_shot_facing.py` compara oito replays locais: em cada um, o ator `$1900` estava vinculado a `$00A6`, o segundo controle acionou X sem direcional, o ator entrou em `$D007` e houve liberação subsequente da bola. A direção interna observada acompanhou a orientação capturada em cada caso. Por exemplo, na orientação visual registrada como cima, a direção nativa era 6 e os words de velocidade observados na liberação foram `(-4,-4,-7)`; para direita, direção nativa 0 e `(7,0,-7)`. Os eixos e valores são nativos e não equivalem diretamente às velocidades de tela. Um replay por orientação e um estado salvo não provam todos os contextos de comando. Evidência e hashes: `docs/issd-shot-facing-replays.json`.

Na web, quando existe entrada direcional, `planShot` usa seus componentes em vez de adicionar automaticamente o sentido de ataque ao apertar só cima ou baixo. Sem entrada, usa a última orientação visual do jogador; o sentido de ataque é reserva apenas quando essa orientação não está disponível. A escolha visual do chute também usa a mesma classificação de setores usada pela reação experimental do goleiro. Os valores de força, peso do eixo vertical, altura e gravidade continuam provisórios, assim como a conversão de coordenadas e os efeitos de pressionar direcional durante o chute no original. Testes verificam oito orientações, comandos verticais e projeção nos oito layouts.


#### Ordem vertical do chute em voo

Um replay isolado com comando X produziu bola tipo 3. O observador de `$83:941F/$83:942E/$83:882A/$83:8863/$83:8865` foi comparado com um replay anterior da mesma entrada: 325 amostras de campos registrados coincidiram. Na janela próxima à liberação, 61 atualizações aéreas verificadas somaram primeiro `$0458` à velocidade vertical 16.16 e depois somaram a nova velocidade à altura. O word de aceleração observado foi 7168 (`$1C00`), em unidades nativas. O auditor verifica também os opcodes da ROM e rejeita resultados divergentes; evidência e hashes em `docs/issd-shot-airborne-audit.json`. É uma trajetória, um ator, uma condição de campo e uma direção; a verificação cobre somente o voo de tipo 3, não o solo ou o quique.

A versão web agora usa essa ordem ao atualizar a altura de uma bola livre identificada pelo protótipo como chute; outros modos preservam a ordem anterior. A aceleração, velocidade inicial, escala entre unidades, contato com jogadores e solo e restituição do quique continuam provisórios, portanto a ordem comum não torna a trajetória fiel por completo. O teste da partida verifica o primeiro passo aéreo e que o modo de passe preservou seu comportamento. Reproduzir auditoria: `python tools/audit_issd_shot_airborne.py --root analysis/shot-airborne-vertical --baseline analysis/shot-body-replay --rom 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' --output docs/issd-shot-airborne-audit.json`.


#### Dois caminhos de quique após chute

Em replays instrumentados do comando X, uma trajetória diagonal manteve bola livre de tipo 3 nas 64 amostras registradas antes do primeiro impacto. No quadro 4407, com clima 1 e flags 0, `$83:895D` reduziu a velocidade vertical 16.16 à metade, `$83:8883` inverteu seu sinal e `$83:89AF` reduziu as componentes horizontais positivas para a soma de metade e quarto. O parâmetro observado passou de 11 para 7. Os campos registrados coincidiram com um replay anterior da mesma entrada; os dados intermediários não registrados não são comprovados. Evidência: `docs/issd-shot-bounce-audit.json`.

Em outro replay, de chute para a esquerda, a bola foi liberada como tipo 5 e atingiu o solo no quadro 4354. Nesse caso, `$83:8962` aplicou a soma de metade, quarto e oitavo à velocidade vertical; `$83:89CE` e seus auxiliares reduziram as componentes horizontais negativas pela mesma proporção. O parâmetro observado passou de 5 para 3. Evidência: `docs/issd-shot-type5-bounce-audit.json`. As duas auditorias verificam opcodes da ROM, estado dos registros de entrada, contexto e resultado. `tools/audit_issd_shot_bounce.py` reproduz ambas usando `--type 3` ou `--type 5` e os replays locais correspondentes.

`observedType3ShotBounce` e `observedType5ShotBounce` em `dist/native-ball-fixed.mjs` reproduzem apenas os valores exatos capturados, rejeitando outros casos. As duas observações não estabelecem como o navegador deve selecionar o tipo nativo, nem a conversão de velocidade, os limiares ou o comportamento em outros climas e impactos. Por isso, nenhuma delas substitui ainda o quique provisório da partida. Teste: `node dist/test-native-ball-fixed.mjs`.

### Alinhamento do campo e dos goleiros no navegador

O estádio USA apresenta linhas inclinadas no arquivo de imagem, enquanto as coordenadas da simulação permanecem retangulares. Antes, a projeção visual medida era opcional e estava desativada no online: o goleiro podia defender o gol lógico distante da trave desenhada. A apresentação medida de `dist/stadium-pitch-projection.mjs` agora é o padrão para imagens originais dos oito layouts, inclusive no online; a opção retangular anterior permanece disponível no jogo local. Imagens personalizadas ou não carregadas mantêm a apresentação de reserva. A física, os limites e as posições de repouso do goleiro não foram alterados. O jogador e a bola do lateral também usam a posição projetada, preservando sua montagem capturada.

Para o layout USA, o teste `node --test dist/test-goalkeeper-stadium-alignment.mjs` verifica que ambos os goleiros, com a bola no centro, aparecem à frente das linhas laterais medidas e na altura central do campo desenhado. `node dist/test-pitch-view.mjs`, `node dist/test-projection-game-integration.mjs`, `node dist/test-goalkeeper-model.mjs`, `node dist/test-field-events.mjs` e os testes de partida/lateral em dois navegadores verificam conversões e regressões. A medição usa linhas da imagem exportada: os pontos exatos dos postes, a altura da trave, colisões e a câmera Mode 7 ainda não estão validados contra a ROM; o alinhamento é uma correção visual, não prova de fidelidade física.

### Auditoria de geometria do gol — comparação com a ROM USA

`node tools/audit_issd_goal_geometry.mjs` lê a ROM local e confere os 16 words de dimensões em `81:EC47` e os 32 limiares em `81:A833/A843/A853/A863`. Os resultados dos oito índices e das fronteiras imediatas estão em [issd-goal-geometry-audit.json](issd-goal-geometry-audit.json). A ROM não é copiada nem distribuída. Na rotina `83:8BAB..8BC8`, a região central tem largura 96 unidades nativas, com outras duas faixas de 8 unidades. A entrada central leva a verificações adicionais em `83:8D76..8DA0`; não é suficiente para declarar gol nem identifica isoladamente os postes.

Para o estádio de índice 1, H nativa é 640 e a altura lógica do campo web é 523. **Sob a hipótese ainda não validada de escala linear compartilhada**, a faixa central corresponderia a 78,45 unidades web; a largura de abertura `field.goalH` usada pelo navegador é 168, aproximadamente 2,14 vezes esse valor. A comparação revela uma divergência que merece investigação, não estabelece que a faixa central seja a abertura da trave nem autoriza substituí-la. A imagem de estádio local mostra a rede direita incompleta, portanto não é referência suficiente para localizar ambos os postes com precisão.

Verificações executadas: `node tools/audit_issd_goal_geometry.mjs`, `node dist/test-native-goal-bands.mjs`, `node dist/test-field-events.mjs` e `node --test dist/test-goalkeeper-stadium-alignment.mjs`. Os dois últimos verificam coerência do protótipo, não comportamento nativo. Para validar a jogada completa faltam capturas isoladas em torno das duas bordas e do travessão, estados e trajetórias antes/depois de `83:8BC8`, correlação com `83:8D76..8DA0` e o resultado visual/placar. A altura, o rebote e a colisão física dos postes permanecem pendentes; a física do navegador não foi alterada nesta auditoria.

### Sondagem dinâmica isolada das faixas do gol

`tools/probe_issd_goal_boundaries.lua` restaura o mesmo estado de partida a cada cenário e prepara uma bola sintética na RAM do emulador isolado, sem modificar a ROM nem o estado salvo. A entrada usa a inversa de `80:D31A`: `$0C=$2C-$009A` e `$08=$2A+$2C-$0098`; velocidade, gravidade e intervenções do jogo podem alterar a bola antes da comparação. Foram executados 72 cenários (duas extremidades, nove offsets e quatro alturas iniciais), 24 quadros cada, no estádio nativo de índice 1. O traço local `analysis/goal-boundary-probe/trace3.jsonl` não integra a distribuição.

`python tools/audit_issd_goal_boundary_probe.py analysis/goal-boundary-probe/trace3.jsonl docs/issd-goal-boundary-probe.json` verificou 1.728 quadros e 675 entradas em `83:8BAB`. Os valores efetivos de `$2C,x` no momento do callback levaram exatamente ao caminho previsto em todos os casos: 320 entradas para `83:8DDC` (fora), 16 para `83:8BC8` (bordas) e 339 para `83:8D76` (centro). O registrador X era `$0400` e os limites externos eram 264 e 376. Foram observados acessos a `86:D98C` em nove cenários de cada lado, mas a entrada nessa rotina por si só não prova gol. Relatório: [issd-goal-boundary-probe.json](issd-goal-boundary-probe.json).

O primeiro experimento colocou coordenadas de tela diretamente nos campos `$08/$0C`: isso não posicionou `$2A/$2C` nas faixas desejadas; ele foi descartado e corrigido com a transformação acima. A auditoria considera os valores efetivos capturados, pois os offsets iniciais mudam durante a simulação. As capturas são sintéticas e não registram placar, pixels da trave nem o resultado posterior completo. Portanto, não validam postes, travessão, rede, colisão ou gol por si só. A assimetria de cobertura (17 cenários com entrada na rotina de faixa à esquerda e 33 à direita) também impede inferir equivalência entre os dois lados. Próximo passo: preservar velocidade e posição por quadro perto da linha e correlacionar caminhos completos, placar e imagem, incluindo situações de borda e altura, antes de alterar a física web.

### Correlação entre rotina de gol e placar em sondagem isolada

A sondagem foi repetida com `ISSD_GOAL_FOCUSED=1`, `ISSD_GOAL_FRAMES=120` e `ISSD_GOAL_SCREENSHOT_DIR` apontando para uma pasta local. Foram 20 cenários sintéticos, cinco offsets (`-49`, `-48`, `0`, `47`, `48`), duas alturas iniciais (`0`, `-56`) e os dois lados, com 120 quadros cada. Além dos hooks, cada amostra registra `$042A/$042C`, `$0410`, os placares `$0DA2/$0EA2` identificados em `RAM_Map_ISSD.asm` e `$14D6`. `python tools/audit_issd_goal_outcomes.py analysis/goal-outcome-probe/trace.jsonl analysis/goal-outcome-probe docs/issd-goal-outcome-probe.json` confere a integridade, os deltas de placar e a ocorrência anterior da rotina para cada caso.

Em 12 cenários, o placar mudou de `0–0` para `0–1` na esquerda ou `1–0` na direita, e `86:D98C` foi observada no mesmo quadro amostrado. Nos cenários centrais com altura inicial zero, o callback ocorreu com `$2C=319`, altura zero, e `$2A=-7` à esquerda ou `$2A=1860` (`W+4`) à direita. Isso é compatível com os limites do helper `83:8D61`, mas os callbacks não estabelecem sozinhos toda a ordem de escrita do placar. Em cenários iniciados a `-56`, a altura efetiva no callback era `-55`; os valores de entrada não devem ser confundidos com os do evento.

As imagens locais `goal-05-040.png` e `goal-15-040.png` exibem, respectivamente, as mensagens “GOAL” e “OWN GOAL”; seus hashes estão no relatório, enquanto as imagens e a ROM permanecem locais. O placar gráfico pode ser atualizado em momento diferente da amostra dos words internos. Estes casos foram injetados na RAM de um único estado, portanto demonstram correlação para essas condições, não todas as regras. Os oito casos sem mudança de placar não provam colisão com a trave: alguns sequer atingiram o caminho desejado. Ainda falta medir e validar impactos físicos dos postes e do travessão, geometria e simulações naturais antes de substituir a física do navegador.

### Resposta de velocidade na região lateral do gol

O observador `tools/probe_issd_goal_boundaries.lua` aceita `ISSD_GOAL_EDGE=1` e `ISSD_GOAL_FRAMES=32`. Com o mesmo estado de partida isolado, foram executados 96 cenários sintéticos: dois lados, oito offsets iniciais e seis alturas iniciais. A captura acrescenta hooks em `83:8BF8`, `83:8C3B`, `83:9073`, `83:90CB` e `83:A90E`, com os dois words de cada componente de velocidade e a direção. O traço local não acompanha a distribuição.

A auditoria `python tools/audit_issd_goal_edge_velocity.py analysis/goal-edge-probe/trace.jsonl docs/issd-goal-edge-velocity.json` verificou 3.072 quadros, 30 entradas em `83:8BF8` e 30 pares em cada um dos dois trechos de velocidade. Nas 30 ocorrências observadas, na extremidade direita, o word combinado `$0428:$0426` passou de `-373` para `+93` (valor inteiro com fração de 16 bits): inversão e divisão por quatro com truncamento, compatíveis com `83:9073..839089` para a direção observada. O componente `$0424:$0422` permaneceu em `-129953` nas 30 amostras, conforme a guarda de `83:90CB` para o word alto `-2`. Os pares são leituras anteriores às instruções dos hooks no mesmo quadro; a comparação encontra os próximos hooks consecutivos. `python tools/test_issd_goal_edge_velocity.py` verifica limites e arredondamento da tradução isolada, inclusive ramos não exercidos pela captura.

A amostra dinâmica repetiu somente uma combinação efetiva de velocidade/direção, não observou `83:8D23` e não prova que a resposta seja contato com um poste. O desenho da trave, o som e os estados posteriores precisam ser correlacionados; tampouco há evidência suficiente para copiar esses valores diretamente para a física web. Ver [issd-goal-edge-velocity.json](issd-goal-edge-velocity.json).

**Observação do usuário:** durante a investigação, o usuário relatou ter ouvido o som característico de bola atingindo a trave ou o travessão. Isso fornece uma indicação adicional de contato com a estrutura em alguma execução; não foi informado o identificador do cenário, quadro ou lado, e não há gravação de áudio correlacionada ao traço. Portanto, ainda não é possível associar o som especificamente aos 30 pares de velocidade acima nem distinguir poste de travessão. A próxima captura deve registrar áudio, quadro, parâmetros e callbacks juntos, preservando essa observação para confronto.

### Correlação preliminar com a fila de áudio

A sonda de borda foi repetida com hooks adicionais em `83:A000`, `A4:9AF2` e `80:BF05`, registrando o acumulador antes da execução. No disassembly, `80:BF05` coloca o byte em uma fila em `$7E:E680`; `80:BE95` retira dados dessa fila e escreve na porta zero da APU. A fila registra comandos, não uma gravação do som emitido. Já `83:A000` encaminha a `A4:9AF2`, que escolhe dados por tabela e prepara outro efeito: não foi demonstrado que seja áudio e seu argumento não deve ser chamado de código de som.

Nos 96 casos sintéticos (3.072 quadros), foram observados 30 eventos `83:8BF8` e 12 eventos `86:D98C`. Nos quadros destes 12 últimos, a fila recebeu os bytes `$09` e `$4C` 12 vezes cada, coerente com as duas chamadas no caminho `83:8DA0` antes de `86:D98C`. Não foi registrado `80:BF05` no quadro dos 30 eventos de borda nem nos quatro quadros seguintes. A chamada `83:A000` ocorreu seis vezes com argumento `$09`, em casos posteriores ao gol, sem vínculo comprovado com a batida na trave. Auditoria reproduzível: `python tools/audit_issd_goal_audio_queue.py analysis/goal-audio-probe/trace.jsonl docs/issd-goal-audio-queue-probe.json`; a ROM, o estado e o traço ficam locais.

Isso não contradiz o som relatado pelo usuário: as situações observadas são sintéticas, o enquadramento dos eventos de borda ficou fora da tela e algumas chamadas possuem guardas relativas à posição. Tampouco exclui áudio fora da janela de quatro quadros ou um caminho diferente. A próxima captura deve levar a câmera até o impacto, acompanhar a fila e o resultado da APU em uma janela maior e gravar áudio junto da imagem; até lá, não há identificação comprovada do som de poste/travessão.

### Tentativa de enquadramento da borda direita

Uma nova sonda isolada restaura o estado para cada uma de quatro combinações e mantém uma bola sintética a 180 unidades nativas da linha direita por 150 quadros antes de cada lançamento. O objetivo era deixar a câmera acompanhar a jogada. O resultado não alcançou esse objetivo: a imagem local `analysis/goal-visible-probe/goal-02-004.png` mostra outra região do campo; os 107 callbacks `83:8BF8`, em três cenários, tinham `$0408` entre 1595 e 1778. Não há indicação de que esses callbacks sejam impactos independentes: a rotina pode ser chamada repetidamente enquanto a bola permanece na região.

A captura registra 160 quadros após os pré-aquecimentos e nenhuma chamada observada a `80:BF05` no mesmo quadro ou nos quatro seguintes aos callbacks de borda. As condições são as desta tentativa e não excluem o som de trave relatado pelo usuário. As imagens, o estado, a ROM e o traço são mantidos locais. Reproduzir a auditoria: `python tools/audit_issd_goal_camera_attempt.py analysis/goal-visible-probe/trace.jsonl analysis/goal-visible-probe/goal-02-004.png docs/issd-goal-camera-attempt.json`. A opção `ISSD_GOAL_CAMERA_WARMUP=1` no script de sondagem reproduz a tentativa, mas não garante alinhamento da câmera. Relatório: [issd-goal-camera-attempt.json](issd-goal-camera-attempt.json).

Para concluir a correlação com áudio e imagem é necessário identificar os alvos reais da câmera e obter um estado em que a bola e a trave estejam visíveis, preservando os parâmetros e os comandos da APU. Não se deve interpretar as repetições como confirmação de colisões ou alterar a física web a partir delas.

### Investigação do enquadramento e da posição da bola

`tools/probe_issd_camera_writes.lua` observa em um emulador isolado as escritas em `$0098/$009A`, `$13A0/$13B0` e `$0408/$040C`. A captura local `analysis/camera-target-probe/trace-inject.jsonl` tem 90 quadros de linha de base e 90 de tentativa de reposicionamento. Os três primeiros quadros da segunda fase registram uma leitura imediatamente após a escrita sintética: a inversa de `80:D31A` realmente colocou a bola nas coordenadas nativas solicitadas `(1676,320)` naquele instante. Nas amostras ao final desses quadros, `$042A` voltou a valores próximos de `122`, e o objetivo não foi preservado.

Nos 180 quadros observados, `$13A0 - $0098 = 176` e `$13B0 - $009A = 208`, em aritmética de 16 bits. Isso é uma relação observada no estado e não demonstra que os dois primeiros words sejam, isoladamente, os alvos da câmera. Os callbacks registraram PCs retornados `83:CFC4` e `83:CFCB` nas escritas em `$0098/$009A`; o trecho `83:CFBD..CFE5` subtrai os deslocamentos globais e os aplica à bola e aos atores. Os PCs registrados pelos callbacks para `$0408/$040C` incluem `83:8A08/83:8A18` e `83:CFE1/83:CFD7`, em ambas as fases. Os callbacks capturam somente os endereços registrados, e sua temporização não identifica por si só todos os escritores; não é possível atribuir ainda a restauração da bola a uma instrução específica.

Reprodução: `python tools/audit_issd_camera_writes.py analysis/camera-target-probe/trace-inject.jsonl docs/issd-camera-target-observation.json`. A ferramenta valida as três escritas imediatas, as 180 amostras e relata os PCs, sem distribuir estado ou ROM. A próxima investigação deve identificar o estado de posse e os pontos do ciclo que precedem a integração da bola; uma captura com a bola efetivamente livre e a câmera na extremidade é necessária para correlacionar imagem e som do contato. Relatório: [issd-camera-target-observation.json](issd-camera-target-observation.json).

### Delimitação da mudança após a escrita sintética

Uma segunda observação do mesmo estado incluiu hooks de entrada em `83:89E3`, `83:89FB`, `83:8A65`, `83:8D08`, `83:CFBD`, `83:CFCB` e `80:D31A`, além das escritas no System Bus nos bytes vizinhos de `$0408/$040C` e seus aliases `$7E:xxxx`. Nos três primeiros quadros de injeção, a leitura imediata de `$0408` foi 1641, 1640 e 1639; na entrada seguinte observada em `83:89E3`, era respectivamente 101, 100 e 99. Em cada um desses três pares, o valor coincidia com o snapshot `$19E0`, mas não houve callback de escrita nos endereços monitorados entre os dois registros. A igualdade com o snapshot é correlação, não prova de que uma rotina o tenha restaurado.

A auditoria `python tools/audit_issd_ball_injection_order.py analysis/camera-target-probe/trace-cpu.jsonl docs/issd-ball-injection-order-observation.json` confirma os três pares e os 180 quadros. Os callbacks são limitados ao System Bus, aos endereços selecionados e à temporização do BizHawk; acesso por outro alias, cópia interna do core e limites da instrumentação permanecem hipóteses. É incorreto concluir que `83:8A65` foi responsável apenas pela semelhança com `$19E0`. A próxima verificação deve comparar a mesma injeção logo após carregar o estado e após um quadro, usando observadores de entrada de quadro e de memória do core, antes de alterar novamente a câmera. Relatório: [issd-ball-injection-order-observation.json](issd-ball-injection-order-observation.json).

### Momento da injeção e reposicionamento observado

`tools/probe_issd_injection_timing.lua` comparou quatro replays isolados do mesmo estado: injeção antes do avanço ou no callback de início de quadro, cada uma logo após carregar o estado ou após dois quadros normais. Nos dois casos imediatamente após carregar, `$0408` ainda tinha o valor injetado em `83:89E3`, e `$042A` terminou o quadro em `1676`. Nos dois casos após dois quadros, a entrada em `83:89E3` já mostrava a posição anterior, embora a injeção também tivesse sido lida corretamente no instante da escrita. O callback de início de quadro não resolveu a diferença.

Antes da injeção, o estado imediato apresentava `$00A6=0` e `$0430=3`; após dois quadros, apresentava `$00A6=$0500` e `$0430=14`. A presença do goleiro como portador e a mudança do tipo da bola são correlações relevantes, mas ainda não foram isoladas causalmente. Hooks em `80:D31A` ocorreram nos casos imediatos e não nos tardios no primeiro quadro observado. A instrução que substitui a posição nos casos tardios ainda não foi identificada.

Uma terceira fase de `tools/probe_issd_camera_writes.lua`, ativada por `ISSD_CAMERA_FRESH=1`, restaura o estado e começa a injeção imediatamente. Das 90 amostras finais de quadro, 80 apresentaram `$042A=1676`; apesar disso, a imagem local `fresh-3.png` não mostra a trave direita. Logo, manter a bola distante nesse ensaio não demonstrou que a câmera a acompanha. A imagem e o estado continuam locais.

`python tools/audit_issd_injection_timing.py analysis/ball-timing-probe/trace-fields.jsonl analysis/camera-target-probe/trace-fresh.jsonl analysis/camera-target-probe/fresh-3.png docs/issd-injection-timing-observation.json` valida os quatro casos, os quadros e as leituras; também foi executada a compilação sintática do auditor. Os resultados ainda não estabelecem o alvo da câmera nem permitem identificar o som de trave. Próximo passo: isolar o efeito da posse e rastrear a seleção da câmera sem supor que seja a bola. Relatório: [issd-injection-timing-observation.json](issd-injection-timing-observation.json).

### Alvo da câmera e resposta de borda em cena enquadrada

A rotina `8B:81BA..825A` consulta condições de fase, `$00A4/$00A6` e outros estados; no caminho observado, usa o ator indicado por `$00A6` quando presente e, no caminho alternativo aplicável, `$0400` para a bola. `tools/probe_issd_camera_target.lua` observou a entrada em `8B:825A` em dois replays do mesmo estado: em 60 amostras de linha de base, com `$00A6=$0500`, X foi `$0500`; em 60 amostras com bola sintética livre e `$00A4/$00A6=0`, X foi `$0400`. Isso confirma a seleção nesses contextos, não todas as condições de câmera da ROM. Um replay estendido manteve a bola distante e mostrou que o deslocamento da câmera ocorreu gradualmente.

Com `ISSD_GOAL_CAMERA_LONG=1`, a sonda de gol mantém a bola sintética perto da extremidade direita por 2.100 quadros antes de um único ensaio de borda. As imagens locais `goal-01-004.png` e `goal-01-008.png` mostram trave e bola na cena; no quinto quadro, a bola entrou em `83:8BAB → 83:8BC8 → 83:8BF8`. No caminho seguinte, os hooks `83:90B3` e `83:A900` registraram a componente `$0424:$0422` antes e depois da sub-rotina: `257634 → -128817` em inteiro fixo 16.16, isto é, inversão e divisão por dois neste caso. Sub-rotinas posteriores modificaram novamente a velocidade. Não foi observada chamada `80:BF05` durante os 40 quadros deste ensaio; isso não identifica nem descarta o som relatado pelo usuário em outra situação.

`python tools/audit_issd_camera_goal_edge.py analysis/camera-selection-probe/trace.jsonl analysis/goal-camera-long-detail/trace.jsonl analysis/goal-camera-long-detail/goal-01-004.png analysis/goal-camera-long-detail/goal-01-008.png docs/issd-camera-goal-edge-observation.json` valida as 120 seleções, a sequência de hooks, a inversão e os hashes das imagens. A cena é sintética: a presença visual da trave e a resposta de borda no mesmo ensaio ainda não medem o ponto de contato pixel a pixel, e nenhuma gravação PCM foi obtida. Não se pode aplicar diretamente a resposta à física web sem mapear unidades, outras velocidades e a decisão entre poste, rede e demais limites. Relatório: [issd-camera-goal-edge-observation.json](issd-camera-goal-edge-observation.json).

Em uma comparação adicional, restaurar isoladamente `$1B90` ao valor observado no estado recém-carregado não impediu a mudança da posição da bola depois de dois quadros, tanto para injeção antes do avanço quanto no início do quadro. Isso descarta apenas a suficiência dessa alteração isolada no estado sintético; a origem completa da mudança continua pendente.

### Bola alta, resposta de borda e comando de áudio `$2C`

A matriz `ISSD_GOAL_MATRIX=1` prepara a câmera na extremidade direita por 2.100 quadros, salva um estado **temporário local** e o restaura para cada uma de 25 combinações de cinco offsets e cinco alturas iniciais. `ISSD_GOAL_MATRIX_REUSE=1` permite repetir a instrumentação a partir desse estado; nem ele nem a ROM são distribuídos. A captura detalhada monitora `83:8AFF`, `83:8B47`, `83:8B75`, `80:BF05` e as sub-rotinas de resposta.

Nos três casos centrais iniciados nas alturas `0`, `-55` e `-56`, o placar passou de `0–0` a `1–0` e foi observado `86:D98C`. Nos dois casos centrais iniciados a `-63` e `-64`, não houve gol nos 40 quadros; no terceiro quadro, com `$2A=1855` (campo de largura 1856) e `$2C=320`, o fluxo observado foi `83:8AFF → 83:8B47 → 83:8B75 → 80:BF05 → 83:8B85 → 83:8D08 → 83:8C51 → 83:90B3 → 83:A900`. A fila da APU recebeu `$2C`; a velocidade `$0424:$0422` passou de `259438` a `-129719` em inteiro fixo 16.16 entre a entrada de `83:90B3` e a entrada de `83:A900`, exatamente inversão e metade nesse valor observado. As imagens locais dos quadros 1 e 4 incluem a trave e a jogada.

O disassembly em `83:8B47..8B75` limita esse caminho central a alturas nativas `[-64,-56)` e proximidade da linha, sujeito aos demais desvios, velocidade e estado. A matriz mostra uma distinção reproduzível entre gols e resposta alta com um comando de áudio, **compatível com a hipótese de travessão e com o relato do usuário**. Não foi gravado o áudio PCM nem verificado o ponto de contato em pixels; portanto não identifica definitivamente o som ou a estrutura em todas as situações. Alturas informadas na preparação não substituem as alturas efetivas nos hooks, e outros lados, velocidades, unidades e situações naturais ainda precisam ser validados antes de aplicar a física ao navegador.

`python tools/audit_issd_high_ball_goal.py analysis/goal-camera-matrix-detail/trace.jsonl analysis/goal-camera-matrix-detail/goal-14-001.png analysis/goal-camera-matrix-detail/goal-14-004.png docs/issd-high-ball-goal-observation.json` verifica as 25 combinações, os três gols centrais, as duas respostas altas, `$2C`, a inversão e os hashes das imagens locais. Relatório: [issd-high-ball-goal-observation.json](issd-high-ball-goal-observation.json).

### Bola alta em três velocidades e tentativa na extremidade esquerda

A sonda `ISSD_GOAL_VARIATION=1` experimentou velocidades horizontais iniciais de 2, 4 e 6 unidades por quadro, nas alturas iniciais `-56`, `-63` e `-64`, usando offset central. Na direita, o estado de câmera já preparado foi restaurado em cada um dos nove casos. Os três iniciados a `-56` marcaram gol; os seis iniciados a `-63/-64` passaram por `83:8B75`, colocaram `$2C` na fila da APU e não marcaram gol nos 40 quadros observados.

Nos seis casos altos à direita, os pares efetivos de velocidade `$0424:$0422` na entrada de `83:8C51` e na entrada posterior de `83:A900` foram, em inteiro fixo 16.16: `126562 → -65536`, `259438 → -129719` e `391412 → -195706` para as velocidades iniciais 2, 4 e 6, respectivamente; os mesmos pares ocorreram nas duas alturas iniciais. Para o valor menor, `83:8C51` seguiu a guarda do word alto menor que 2 e atribuiu velocidade mínima; para os outros, o trecho `83:90B3` inverteu e dividiu por dois. Os resultados se referem aos valores **efetivos nos hooks**, não necessariamente aos da injeção.

Uma câmera independente foi preparada para a esquerda, também com nove casos. Nesse estado, a posição inicial injetada não permaneceu até o primeiro quadro: a bola apareceu em `$2A≥32`, e os casos não acionaram `83:8B75`. Portanto, **não há comparação válida do lado esquerdo** e a ausência do som ou do gol não é evidência sobre a física. A hipótese de travessão continua compatível com a resposta e o relato auditivo do usuário, mas a identificação do áudio PCM, o contato visual exato e a conversão para unidades web seguem pendentes.

`python tools/audit_issd_high_ball_speeds.py analysis/goal-velocity-right/trace.jsonl analysis/goal-velocity-left/trace.jsonl docs/issd-high-ball-speed-observation.json` valida os 18 cenários, as seis respostas direitas e o limite da tentativa esquerda; `python tools/test_issd_goal_edge_velocity.py` cobre as guardas e o arredondamento da tradução isolada. Os estados temporários, imagens e ROM continuam locais. Relatório: [issd-high-ball-speed-observation.json](issd-high-ball-speed-observation.json).

### Bola alta nas duas extremidades

A tentativa inconclusiva da esquerda foi repetida com `ISSD_GOAL_VARIATION_FRESH=1`: cada ensaio restaura o estado inicial original imediatamente antes da injeção, sem usar o estado da câmera que já havia mudado a posse. O replay foi comparado com os nove casos previamente capturados à direita. Foram 18 casos de 40 quadros: dois lados, três velocidades horizontais iniciais (2, 4, 6) e três alturas iniciais (-56, -63, -64), sempre com offset central. Os três casos de cada lado iniciados em `-56` marcaram gol; os seis de cada lado iniciados em `-63/-64` acionaram `83:8B75`, colocaram `$2C` na fila da APU e não marcaram gol na janela observada. As imagens dos dois lados são locais.

Na esquerda, os valores efetivos `$0424:$0422` observados antes de `83:8C51` e depois na entrada de `83:A900` foram `-129207 → 64603`, `-261025 → 130512` e `-392470 → 196235` em inteiro fixo 16.16, para as velocidades iniciais 2, 4 e 6, nas duas alturas altas. Na direita foram `126562 → -65536`, `259438 → -129719` e `391412 → -195706`. No caso mais lento à esquerda, o word alto negativo é `-2`; a rotina toma a magnitude de 2 antes da comparação e segue o ramo de inversão e divisão. À direita, o word alto positivo é `1`, acionando o ramo de velocidade mínima. Isso é uma consequência das operações e dos valores capturados, não evidência de que os dois gols tenham regras diferentes em qualquer condição.

`python tools/audit_issd_high_ball_both_goals.py analysis/goal-velocity-right/trace.jsonl analysis/goal-velocity-left-fresh/trace.jsonl analysis/goal-velocity-left-fresh/goal-05-004.png docs/issd-high-ball-both-goals.json` verifica os 18 casos, seis gols, 12 respostas e os comandos `$2C`. A evidência reforça a hipótese de travessão nos contextos sintéticos, mas ainda não identifica o PCM ouvido nem mede o contato físico e a conversão das unidades para a web. Relatório: [issd-high-ball-both-goals.json](issd-high-ball-both-goals.json).

**Confirmação do usuário:** o usuário identificou o som ouvido como impacto no **travessão**. Essa identificação, combinada com os ensaios sintéticos de bola alta nos dois lados, fortalece a associação do caminho `83:8B47 → 83:8B75` e do comando `$2C` com o travessão. A confirmação é auditiva e não foi vinculada a um arquivo PCM ou quadro específico; os ensaios registraram o comando, mas não gravaram o áudio. A conversão para coordenadas e velocidade web, o ponto visual de contato e outras condições de jogo continuam a validar antes da aplicação.

### Modelo isolado do candidato de travessão

`dist/native-crossbar.mjs` traduz o ramo central `83:8AFF / 83:8B47..8B75` em words nativos: seleção pela faixa central por estádio, altura `[$FFC0,$FFC8)`, limites imediatamente adjacentes às linhas e a guarda do comando `$2C` (`$24,x != 0` e `$00BA == 0`). Essa função identifica apenas o ramo estudado; os demais caminhos de borda, rede e saídas não são decisões de gol deduzidas por ela.

A função `nativeCrossbarHorizontalResponse` traduz isoladamente `83:8C51..8C78 / 83:90B3..90C2`, preservando a comparação do word alto, o sinal do outro componente e a inversão/deslocamento do valor 16.16. O contrato exige o estado **após `83:8D08`** e não inclui efeitos das rotinas anteriores ou posteriores. `node --test dist/test-native-crossbar.mjs` verifica limites, arredondamento e velocidade mínima; quando os traços locais estão presentes, compara o modelo com pares de hooks dos dois gols e com os desvios `83:8B47` da matriz de 25 casos. `node dist/test-native-goal-bands.mjs` também confirma os limiares contra a ROM local.

Este módulo não está ligado à partida web: a transformação nativa para as unidades da bola web, a altura do travessão e os limites visuais ainda não foram validados. A identificação auditiva do usuário foi registrada acima; os testes de replay observam o código de áudio, não PCM. Nenhuma regra de colisão do protótipo foi alterada nesta etapa.

### Altura nativa e deslocamento vertical observado na imagem

A matriz de chutes enquadrados permite comparar imagens com a mesma posição horizontal da bola e alturas diferentes. Nos casos 11, 12 e 13, as amostras de estado do terceiro quadro possuem os mesmos `$0408/$040C` e `$042A/$042C`; as alturas são 0, -55 e -56. Na captura de imagem solicitada no quarto passo, as duas maiores regiões de diferença entre cada par exibem deslocamentos verticais de 55 e 56 pixels, respectivamente, na imagem SNES de 256×224. Ao transladar as regiões superiores por esses valores, 30 de 30 e 28 de 28 pixels alterados coincidem com a região inferior correspondente. A correspondência temporal com o terceiro quadro é observada **nestes dois pares**; não prova uma latência geral do pipeline.

Isso fornece evidência de aproximadamente um pixel da imagem nativa por unidade de altura nesses casos sintéticos, sem depender da imagem de estádio exportada. Não estabelece que um pixel nativo equivalha a uma unidade do mundo web: a escala dos atletas, o recorte, a proporção de tela, a câmera e a projeção do navegador ainda precisam ser associados. Tampouco mede a altura física do travessão ou o raio de colisão. Portanto, o modelo isolado de travessão ainda não foi conectado à partida.

Reproduzir: `python tools/audit_issd_ball_height_pixels.py analysis/goal-camera-matrix-detail/trace.jsonl analysis/goal-camera-matrix-detail docs/issd-ball-height-pixels.json`. O auditor exige Pillow, compara os valores registrados e as duas maiores regiões conectadas de diferença em cada par, e guarda hashes; imagens, estado e ROM permanecem locais. Relatório: [issd-ball-height-pixels.json](issd-ball-height-pixels.json).

### Diagnóstico de escala nativa e altura do chute web

`node tools/audit_issd_native_web_scale.mjs` lê o recurso local de locomoção, os parâmetros atuais do renderizador e as funções reais do chute web. As oito células capturadas de caminhada e as oito de corrida têm altura 52; o corpo de referência e ações nativas são dimensionados com `actorVisual.player.h=38`, resultando em `38/52 ≈ 0,73077` unidade de desenho web por pixel da célula capturada. O resultado inclui transparência da célula e não prova que todas as reservas visuais usem a mesma geometria.

**Se** o deslocamento de um pixel nativo por unidade de altura observado na seção anterior for convertido pela mesma proporção, os valores nativos 56 e 64 corresponderiam a aproximadamente 40,92 e 46,77 unidades de altura web. Essa hipótese é apenas um diagnóstico visual: a observação por pixels cobriu as alturas 55 e 56, e a extrapolação até 64 e a equivalência com unidades físicas permanecem não validadas. Para comparação, o chute alto web atual, integrado livremente em ciclos fixos com `vz=-2,8` e gravidade `0,14`, atinge pico aproximado de 26,6 unidades no quadro 19 e retornaria ao solo no quadro 39 sem colisões. Portanto, sob essa hipótese, a trajetória livre atual não alcançaria a faixa candidata; isso não descreve toda jogada com quique ou outras interações.

As razões de campo web/nativo do estádio índice 1 também são distintas nos eixos: `1150/1856` e `523/640`. São escolhas de escala do protótipo, não comprovação do Mode 7. Nenhuma dessas razões autoriza alterar por si só a física, altura da trave ou abertura do gol. O relatório [issd-native-web-scale-diagnostic.json](issd-native-web-scale-diagnostic.json) inclui parâmetros, hash do recurso e limitações; a ROM permanece local. O modelo nativo de travessão continua isolado até comparar trajetória, dimensão da bola e geometria do gol em estados e capturas compatíveis.

### Subida observada da bola nativa até o pico

`tools/audit_issd_natural_shot_peak.py` amplia a auditoria do replay de uma ação com botão X e bola nativa tipo 3: verifica novamente a ROM e os campos comparados com o replay de referência, e acompanha 64 atualizações consecutivas registradas desde o primeiro passo aéreo até o pico. A velocidade vertical inicial observada foi `-7,0` unidades nativas por atualização e a aceleração foi `7168/65536 = 0,109375`; a maior altura observada foi `220,5` unidades nos quadros 4342 e 4343. O quadro 4280 não possui os hooks, mas os valores antes/depois das atualizações registradas permanecem consecutivos; o auditor não interpola uma atualização para esse quadro.

Os 64 conjuntos de valores estão em [issd-natural-shot-peak.json](issd-natural-shot-peak.json), e `node dist/test-native-shot-peak.mjs` compara cada um deles com `advanceNativeAirborneHeight`, a implementação isolada em ponto fixo. Também foi executado `node dist/test-native-ball-fixed.mjs`. O relatório anterior da subida tinha validado somente uma janela de 61 atualizações; esta auditoria estende essa janela até o pico, sem concluir que a sequência posterior inteira ou o contato com o solo sejam idênticos.

A relação visual hipotética `38/52` aplicada ao pico produziria aproximadamente `161,13` unidades web, mas **não é uma calibração de física**. O replay representa uma ação X, com um atleta, direção, condição e tipo de bola; não foi demonstrado que seja o mesmo comando ou a mesma força do chute alto web. O pico web livre de aproximadamente `26,6` registrado na seção anterior, portanto, revela uma diferença a investigar, não um multiplicador que possa ser aplicado indiscriminadamente. A mudança de direção vertical posterior no mesmo trace também deve ser investigada separadamente antes de atribuí-la a quique, contato ou outra ação.

Reprodução: `python tools/audit_issd_natural_shot_peak.py --root analysis/shot-airborne-vertical --baseline analysis/shot-body-replay --rom 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' --output docs/issd-natural-shot-peak.json`. As capturas e a ROM permanecem locais.

### Contexto da ação X e contador de carga

Foram repetidos dois replays isolados do mesmo estado e do ator `$1900`, com botão X e preparações de direção diferentes. Cada novo replay teve **325 amostras comparáveis** iguais aos respectivos replays de referência nos campos registrados. `tools/probe_issd_shot_charge.lua` observou a entrada das rotinas de liberação e a atualização do contador `+$82`.

No caso preparado para a direita, a rotina chegou a `85:F871` com X=3, Y=11, contador zero e botão X ainda pressionado; no trecho `85:F694`, o bit `$0800` em `+$6E` estava limpo. Esse é o caminho de parâmetro fixo 11 do tipo 3, coerente com a trajetória alta posteriormente auditada. No caso preparado para a esquerda, o bit `$0800` estava ligado, o contador subiu de 0 a 5 com máscara `$0040` e parou ao soltar X; a rotina chegou a `85:F89B` com X=5, Y=5 após a liberação do botão. Os dois contextos diferem em flags, tempo e caminho, além da preparação de direção: **não se pode atribuir a diferença somente à direção** nem concluir uma regra universal do botão.

`dist/native-action-charge.mjs` traduz isoladamente `80:DA68..DA7B` sobre words de entrada: incrementa enquanto o botão mascarado está ativo e o contador é menor que 11; caso contrário, limpa a máscara e conserva o contador. `node --test dist/test-native-action-charge.mjs` cobre os limites e, quando o trace local está disponível, compara a sequência observada de X. A frequência de chamada, o remapeamento de controles, os demais ramos e a relação com o comando web ainda não estão completos; o módulo não altera a jogabilidade.

`python tools/audit_issd_shot_release_context.py analysis analysis/shot-body-replay/issd-auto-probe-20261105-141300.jsonl analysis/shot-facing-Left/issd-auto-probe-20261105-142106.jsonl docs/issd-shot-release-context.json` confere os replays e hooks; relatório: [issd-shot-release-context.json](issd-shot-release-context.json). Capturas, estado salvo e ROM permanecem locais.

### Duração de X no caminho de bola tipo 5

Para comparar a duração sem depender de partidas diferentes, `tools/probe_issd_shot_charge.lua` salvou um estado local imediatamente antes da ação observada do ator `$1900`, com posse e direção nativa 4. `tools/probe_issd_shot_hold_durations.lua` restaurou esse mesmo estado para cada ensaio e manteve X por 1, 3, 6, 10, 15 ou 20 quadros, seguido de entrada neutra. Os seis casos produziram bola tipo 5. As velocidades abaixo são amostras 16.16 **ao final do quadro da liberação**, em unidades nativas; não são necessariamente os valores na instrução exata de inicialização.

| Quadros de X enviados | Contador observado na liberação | Velocidade vertical observada | X ainda pressionado na liberação |
|---:|---:|---:|:---:|
| 1 | 0 | -0,25 | Não |
| 3 | 2 | -0,50 | Não |
| 6 | 5 | -1,50 | Não |
| 10 | 9 | -2,25 | Não |
| 15 | 11 | -2,50 | Não |
| 20 | 11 | -2,50 | Sim |

Nesse contexto, as componentes horizontais amostradas na liberação permaneceram `-7,8125` e `-0,2734375`; as alturas variaram conforme o contador. O caso de 20 quadros liberou a bola no passo 16 mesmo com o botão mantido, depois de o contador atingir 11. Isso é uma observação desse caminho e estado, não prova de que todo chute no ISSD carregue da mesma forma, de que 11 ciclos correspondam a 11 quadros em qualquer contexto ou de que o botão X nativo corresponda diretamente à tecla X web. A relação entre o contador e valores intermediários não foi interpolada.

`python tools/audit_issd_shot_hold_durations.py analysis/shot-hold-duration/trace-fixed.jsonl analysis/shot-charge-seed/shot-start.State docs/issd-shot-hold-durations.json` valida os seis casos e o hash do estado; `node --test dist/test-native-action-charge.mjs` verifica a regra isolada de contagem. A ROM, o estado salvo e o trace ficam locais. O motor web permanece inalterado até mapear os demais contextos, o controle e a conversão de unidades. Relatório: [issd-shot-hold-durations.json](issd-shot-hold-durations.json).

### Tabela nativa de velocidade vertical da bola tipo 5

A varredura `ISSD_HOLD_SWEEP=1` repetiu a ação anterior com 15 durações, cobrindo todos os parâmetros observados de 0 a 11. O disassembly explica a origem: o despacho `83:956E` encaminha a bola tipo 5 a `83:96E7`, que chama `83:9702`. Essa rotina usa `$0456` como índice de 12 words em `81:A24B` (parte inteira de `$0436`) e `81:A263` (parte fracionária de `$0434`). A auditoria confirmou os 24 words na ROM USA e comparou os 15 lançamentos; nas condições capturadas, os valores no fim do quadro da liberação coincidiram com as tabelas.

| Parâmetro nativo | Velocidade vertical inicial 16.16 |
|---:|---:|
| 0, 1 | -0,25 |
| 2 | -0,50 |
| 3 | -0,75 |
| 4 | -1,25 |
| 5 | -1,50 |
| 6 | -1,75 |
| 7, 8 | -2,00 |
| 9, 10 | -2,25 |
| 11 | -2,50 |

`dist/native-shot-type5.mjs` disponibiliza apenas essa consulta por parâmetro nativo, retornando os dois words, sem supor qual comando web a seleciona ou como converter suas unidades. `node --test dist/test-native-shot-type5.mjs` testa os 12 valores, rejeita parâmetros inválidos e, quando presentes localmente, confere a ROM e os 15 lançamentos. A auditoria reproduzível é `python tools/audit_issd_type5_vertical_table.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-hold-full/trace.jsonl analysis/shot-charge-seed/shot-start.State 'YFs_InternationalSuperstarSoccerDeluxe_Disassembly/International_Superstar_Soccer_Deluxe/Routine_Macros_ISSD.asm' docs/issd-type5-vertical-table.json`.

A tabela é uma parte da inicialização tipo 5, não a física completa ou uma regra universal de X: direção, outras flags, aceleração, quique, origem do parâmetro em outros contextos e escala web continuam a ser validados. À época dessa análise a implementação estava isolada; posteriormente houve a integração provisória descrita abaixo. A ROM, o estado salvo e os traces não são distribuídos. Relatório: [issd-type5-vertical-table.json](issd-type5-vertical-table.json).

### Campos auxiliares da inicialização tipo 5

No mesmo caminho, `83:96D8` extrai o nibble inferior de `$12DC` e o limita a 9. `83:96E7` usa esse índice na tabela de dez words em `81:A293`; depois `83:9702` troca o índice pelo parâmetro `$0456`. A rotina compartilhada `83:9686` grava em `$0458` o word correspondente de `81:A27B` e em `$0454` a soma dos words de `81:A293` e `81:A233`. Os endereços são offsets `0x00A293`, `0x00A27B` e `0x00A233` na ROM USA sem cabeçalho. Os dois últimos usam índice de 0 a 11; nenhuma extrapolação para índices maiores foi feita.

`nativeType5AuxiliaryFields` em `dist/native-shot-type5.mjs` reproduz esses cálculos de words, inclusive o limite do nibble. O teste `node --test dist/test-native-shot-type5.mjs` compara 192 combinações diretamente às três tabelas da ROM local quando disponível e testa entradas inválidas. Esta verificação confirma a transcrição da lógica e das tabelas, mas não prova uma relação direta com velocidade horizontal. A investigação posterior identificou o uso de `$0458` como aceleração vertical e integrou-o provisoriamente à partida, conforme descrito nas seções seguintes; a função de `$0454`, a seleção da direção e a conversão para unidades web continuam pendentes.

### Aceleração vertical observada no tipo 5

Na rotina `83:941F`, quando a posição ou a velocidade vertical é diferente de zero, o caminho `83:942E` soma `$0458` à parte fracionária de `$0434/$0436` e propaga o carry. Portanto, nesse caminho, `$0458` atua como aceleração vertical 16.16. A tabela de inicialização `81:A27B` fornece `0x1000` para parâmetros 0–5, `0x1C00` para 6–7 e `0x2000` para 8–11. Isso explica a aceleração, não a velocidade horizontal; a função esportiva de `$0454` permanece pendente.

`tools/audit_issd_type5_acceleration.py` confronta a tabela e o trecho do disassembly com os 15 ensaios locais anteriores. Entre pares consecutivos de quadros com bola tipo 5 livre e velocidade vertical negativa em ambos, encontrou **182 incrementos** iguais ao valor da tabela e **196 pares sem mudança**, cobrindo os 12 parâmetros. Os quadros inalterados são relatados, sem atribuir uma causa ou supor que a rotina rode em todo quadro. As amostras são valores ao fim de cada quadro; não comprovam altura, pouso, quique, outras direções ou conversão para a web. Reproduzir: `python tools/audit_issd_type5_acceleration.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-hold-full/trace.jsonl 'YFs_InternationalSuperstarSoccerDeluxe_Disassembly/International_Superstar_Soccer_Deluxe/Routine_Macros_ISSD.asm' docs/issd-type5-acceleration-observation.json`. A ROM e o trace continuam locais.

### Aplicação provisória à partida web

O chute controlado pelo usuário em `dist/shot-model.mjs` agora obtém velocidade vertical inicial e aceleração das tabelas nativas tipo 5. Como a web ainda oferece apenas chute baixo e chute alto, usa provisoriamente os parâmetros nativos 2 e 11, respectivamente; essa escolha não está comprovada como equivalência dos controles originais. Ambos os valores verticais são multiplicados por `2.8/2.5`, escolhido para preservar a velocidade inicial do chute alto existente no navegador, não como medição de escala. O resultado é baixo `vz=-0.56`, gravidade `0.07`, e alto `vz=-2.8`, gravidade `0.14`, por passo do protótipo. A ordem de atualização aérea já usada pelo jogo foi mantida.

Essa integração aplica dados da ROM, mas **não comprova fidelidade da trajetória**: parâmetros de controle, escala, avanço temporal, movimento horizontal, contato e quique ainda precisam de calibração. Inicialmente a CPU manteve sua trajetória anterior; a integração posterior está descrita abaixo. Os testes `node dist/test-goalkeeper-model.mjs`, `node dist/test-human-actions.mjs`, `node dist/test-projection-game-integration.mjs` e `node dist/test-match-flow.mjs` cobrem os valores do chute, sua direção, integração do comando e comportamento relacionado do goleiro.

### Velocidade horizontal na varredura de carga

Na mesma varredura de 15 lançamentos tipo 5, os quatro words da velocidade horizontal no fim do quadro de liberação foram iguais em todos os ensaios: `$0424/$0422 = FFF8:3000` e `$0428/$0426 = FFFF:BA00`, ou `-7,8125` e `-0,2734375` em 16.16. A auditoria `tools/audit_issd_type5_vertical_table.py` agora verifica e registra esses words, e `node --test dist/test-native-shot-type5.mjs` também compara as 15 observações locais. Isso sugere que variar a carga nesse estado específico não mudou o vetor horizontal inicial; não demonstra uma regra geral nem determina sua escala web, evolução posterior ou relação com outras direções. A velocidade horizontal da partida não foi modificada com base nesse único cenário.

O teste anterior da sala online foi repetido após gerar a identidade atualizada e passou, assim como os 11 testes da suíte do servidor. A falha ocorria quando o servidor calculava a identidade do código alterado e o teste de interface ainda importava a identidade anterior. O comando `npm run test:server` agora executa `build:identity` automaticamente antes dos testes para evitar esse desencontro.

### Evolução horizontal nas capturas tipo 5

`tools/audit_issd_type5_horizontal_flight.py` examina pares consecutivos após a liberação nos 15 ensaios locais, enquanto a bola está livre e permanece tipo 5. Foram 453 pares sem mudança nas componentes horizontais e dois com mudança. Nos dois, as componentes passaram de `FFF8:3000 / FFFF:BA00` para `FFF9:2A00 / FFFF:C2C0`; a velocidade vertical também passou de positiva para negativa no mesmo intervalo. O resultado é compatível com os registros de redução em um quique tipo 5 descritos acima, mas estes quadros não registram altura nem hook de impacto: não identificam por si só o ponto ou a causa exata da mudança.

A partida web já mantém o vetor horizontal durante o voo livre; o teste de integração em `dist/test-goalkeeper-model.mjs` agora verifica cinco passos consecutivos. A redução horizontal no impacto ainda não foi aplicada, pois a regra depende de tipo, clima e flags, que o protótipo ainda não associa com fidelidade. Reprodução: `python tools/audit_issd_type5_horizontal_flight.py analysis/shot-hold-full/trace.jsonl docs/issd-type5-horizontal-flight.json`. A conclusão limita-se a um estado salvo, uma direção e uma condição de campo; o trace permanece local.

### Modelo vertical compartilhado com a CPU

Os chutes da CPU agora usam a mesma consulta de velocidade vertical e aceleração tipo 5 que os chutes do usuário. Enquanto não há mapeamento das decisões e cargas originais da CPU, o protótipo escolhe provisoriamente o parâmetro 4 para finalizações direcionadas ao gol e 11 para afastamentos. A escolha de direção e a velocidade horizontal existentes da CPU foram preservadas. Para a finalização, o parâmetro 4 também mantém a trajetória abaixo do travessão provisório no cenário de regressão existente; isso não valida a decisão da ROM nem a escala de campo. `node dist/test-match-flow.mjs` verifica a aplicação e o gol nesse cenário; `node dist/test-goalkeeper-model.mjs` verifica os dois planos e o compartilhamento da trajetória alta. A conversão de unidades, a escolha da força, o quique e as demais condições seguem pendentes de calibração.

### Bola verticalmente parada

O modelo isolado `advanceNativeAirborneHeight` foi corrigido para respeitar a guarda de `83:941F`: quando os quatro words da altura e velocidade vertical são zero, a rotina não soma `$0458`. Antes, o modelo aplicava aceleração também nesse caso. `node dist/test-native-ball-fixed.mjs` cobre a condição parada e a validação das entradas; `node dist/test-native-shot-peak.mjs` continua conferindo 64 atualizações da captura de chute e `node --test dist/test-native-throwin-flight.mjs` verifica a trajetória nativa de lateral. Essa correção é do modelo de investigação e não altera por si só a física da partida web; o tratamento de solo, posse e quique continua separado.

### Recuperação no quadro inicial do quique web

No protótipo, o impacto fixa `z=0` e inverte a velocidade vertical; nesse mesmo quadro, a bola pode já estar subindo (`vz<0`). Antes, a recuperação local tratava esse estado como bola no chão. No lateral online, além da recuperação, ele também recebia atrito de rolagem. A recuperação terrestre local agora aguarda `vz>=0`, e o lateral online não aplica atrito nem recuperação terrestre no quadro em que o quique começa. A recepção aérea anteriormente disponível continua ativa para `z<0`.

Essa é uma correção de consistência do protótipo, não uma regra de contato validada na ROM. `node dist/test-match-flow.mjs` cobre o caso local e a recuperação parada; `node --test dist/test-online-ball.mjs` cobre o impacto, manutenção da velocidade horizontal, recepção aérea e recuperação após o repouso. As alturas, restituição e elegibilidade completas de recepção ainda requerem comparação com a referência.

### Ordem entre defesa e saída no mesmo quadro

A classificação de saída web agora também disponibiliza o instante interpolado de cruzamento, entre zero e um passo da simulação. Na partida local, esse instante é comparado ao do contato estimado com o goleiro: se a linha for cruzada primeiro, o evento de saída ou gol é mantido; se o goleiro tocar primeiro, aplica-se a defesa e a trajetória resultante é reclassificada. Em empate, permanece a prioridade anterior do goleiro. O teste `node dist/test-goalkeeper-model.mjs` verifica ambas as ordens nos dois lados; `node dist/test-field-events.mjs` e `node --test dist/test-online-ball.mjs` cobrem a classificação já existente.

Essa mudança evita um goleiro anular uma saída ocorrida antes do contato na geometria provisória. Não valida a posição real das traves, o volume de defesa nem a precedência dos eventos na ROM; esses parâmetros e a sincronização completa do goleiro online continuam pendentes.

### Saída antes de recepção no online

No teste online, o movimento de uma bola livre é seguido por uma tentativa de recepção na posição final do passo. Antes, uma bola que cruzava a linha nesse intervalo podia ser recebida fora de campo antes da classificação da saída, inclusive perdendo o último toque correto. Agora `advanceOnlineBall` recebe o campo da partida e verifica o cruzamento antes da recepção final, tanto para bola no chão quanto para lateral em voo; a classificação e o reinício continuam sendo executados pelo fluxo principal. Os testes em `node --test dist/test-online-ball.mjs` cobrem os dois casos e preservam recepções dentro do campo.

O contato do jogador continua sendo amostrado no fim do passo, não por uma colisão contínua ao longo da trajetória. Portanto, essa ordem corrige a inconsistência para a recepção final fora do campo, mas não determina quando um possível contato intermediário aconteceria nem comprova a regra da ROM.

### Último toque na recuperação pelo chão

Nos fluxos local e online, a recuperação de uma bola livre pelo chão agora atualiza `lastTouchTeam` no mesmo passo em que atribui o novo portador. Antes, o valor era atualizado apenas no passo seguinte. Isso mantém coerentes a posse e a equipe registrada ao retomar a simulação; na saída ocorrida antes da recepção no online continua valendo o último toque anterior, conforme a seção acima. `node dist/test-match-flow.mjs` e `node --test dist/test-online-ball.mjs` verificam os dois fluxos. A escolha do jogador e o contato continuam provisórios e não são apresentados como a regra completa da ROM.

### Seleção de alvo do passe no teste online

Em uma etapa anterior do online experimental, somente os dois atletas controlados participavam da disputa e o filtro de passe excluía os demais. Essa restrição foi substituída pela participação provisória dos companheiros descrita na seção **Companheiros na partida multiplayer**, mais adiante. A assistência atual continua sendo uma adaptação da versão web e não estabelece a regra de passe da ROM.

### Troca de atleta com posse no online

Como apenas um atleta por equipe é movimentado no teste online, trocar para um companheiro enquanto o portador mantinha a posse podia deixar a bola vinculada a um atleta inativo. Nesse modo, a troca agora mantém ou retorna o controle ao portador da própria equipe; com bola livre ou posse adversária, continua selecionando o atleta elegível mais próximo. `node dist/test-match-flow.mjs` cobre os dois times e as duas situações. A partida local mantém sua regra anterior. Essa restrição é específica do experimento online, não uma conclusão sobre a seleção de jogadores da ROM; deve ser revista quando todo o elenco participar da simulação.

Quando a troca efetivamente altera o atleta ativo no online, o protótipo agora zera a velocidade do atleta que ficará inativo. O mesmo ocorre quando um reinício seleciona outro cobrador; antes, o atleta parado podia conservar a velocidade antiga e retomá-la ao ser selecionado novamente. Uma tentativa de troca que mantém o portador não altera sua velocidade. `node dist/test-match-flow.mjs` verifica os dois times e o reinício com troca de cobrador. Essa é uma medida para o experimento com elenco inativo; não descreve a desaceleração ou a seleção original da ROM.

### Relógio no teste online

O teste online passa a usar o mesmo decremento BCD da partida local, avançando após cada quadro de comandos confirmado pelos dois participantes. Durante a preparação e a execução do lateral, o relógio fica pausado como já ocorria no fluxo local. `npm run test:online-browser` verifica que o relógio avança e que sua contagem acompanha os quadros sincronizados nos dois navegadores. O tempo inicial continua vindo da configuração da sala.

As condições de pausa originais ainda não foram mapeadas integralmente. Ao chegar a zero, o relógio para, mas não há transição de tempo ou fim de partida; o teste online continua experimental. Essa integração não determina a máquina de fases da ROM.

### Despacho relacionado à reinicialização do relógio

Uma auditoria estática identificou que o seletor 9 da tabela `A4:D809`, acessada pelo despacho `A4:D804`, aponta para `A4:D898`. Esse caminho chama `A4:9231`, que inicializa os words dos relógios usando `A4:926F`, e **depois** executa `INC $A8` em endereçamento de página direta. A seleção de tabela em `A4:926F` lê `$00A8`: com valor zero usa `81:E893`; caso contrário, `81:E89B`. Na ROM USA, as quatro words BCD dessas tabelas são, respectivamente, `0300/0500/0700/4500` e `0100/0300/0300/1500`.

O fluxo e os bytes foram conferidos por `python tools/audit_issd_period_dispatch.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' 'YFs_InternationalSuperstarSoccerDeluxe_Disassembly/International_Superstar_Soccer_Deluxe/Routine_Macros_ISSD.asm' docs/issd-period-dispatch-static.json`. Esta é evidência estática: `INC $A8` depende do registrador de página direta, e ainda não há captura demonstrando que o relógio em zero selecione a entrada 9, nem que ela represente intervalo ou fim de partida. A ordem de leitura anterior ao incremento também impede presumir qual tabela corresponde a uma fase específica sem observar o estado anterior. Não foi introduzida uma transição automática na web; o próximo passo é capturar o seletor, a página direta, `$00A8`, os relógios e o estado antes/depois desse caminho durante uma partida ou replay reproduzível. A ROM permanece local.
### Navegação prolongada do International

Uma execução isolada de 50.000 passos, com relógio e placar alterados artificialmente, chegou visualmente à tela **Tournament Table** no passo 49.800. Foram registradas 18 intervenções no relógio e nove no placar; elas não comprovam resultados naturais nem a conclusão de toda a competição. Nenhum dos pontos instrumentados em `8B:A0B2`, `8B:95DF`, `8B:9F19`, `8B:9F74`, `8B:9F83` e `8B:A1E2` e seus pontos posteriores foi observado nesta execução. O ponto `8B:A0CB` foi adicionado ao instrumento depois da captura e ainda precisa ser observado em outra sessão. A ausência desses eventos não demonstra que sejam inalcançáveis em outras rotas.

Em uma verificação separada, a imagem no passo 1.198 mostrou **WORLD SERIES** selecionado no menu principal. Isso confirma a posição do cursor, mas não comprova a navegação posterior nem o comportamento desse modo. Para o próximo passo, capturar as transições a partir dessas telas e observar os despachantes apropriados antes de associar uma regra esportiva ou alterar a partida web.

O resultado auditável está em `docs/issd-international-extended.json`. Reprodução: `python tools/audit_issd_international_extended.py analysis/movement-progression-probe/international-extended/issd-auto-probe-20261112-163815.jsonl analysis/movement-progression-probe/international-extended/mode-hooks.jsonl analysis/movement-progression-probe/international-extended/issd-auto-probe-20261112-163815-49800.png docs/issd-international-extended.json`. A imagem foi examinada visualmente; o auditor não reconhece seu conteúdo. ROM, capturas e registros brutos permanecem locais.

### World Series: despachante e ordenação observados

Em outra execução isolada, a imagem do passo 1.200 mostrou **WORLD SERIES**, a do passo 4.200 mostrou uma partida e a do passo 6.000 mostrou a tela **PASSWORD!!**. O ensaio durou 16.000 passos e alterou artificialmente relógio, placar e entradas de menu: foram sete intervenções no relógio e quatro no placar, que não devem ser tratadas como partidas ou resultados naturais comprovados.

O ponto `8B:A0B2` foi observado nesse percurso; a tabela do menu `8C:BECE` do disassembly aponta World Series para `8C:C203`, cujo primeiro ponteiro é essa rotina. O ponto posterior `8B:A0CB` também foi observado. Os registros desses dois pontos eliminam assinaturas repetidas, portanto suas contagens não representam todas as chamadas. A rotina pode mudar `$1642` entre as observações; não se deve inferir a entrada da tabela apenas pelo valor final.

A rotina `8B:9F19` foi observada seis vezes, com 36 passagens pelo ponto `8B:9F74` em cada uma. Em cada execução, os valores de `Y` formaram uma permutação dos offsets pares `0..70`; o disassembly mostra que `TYA` é gravado em `$7E:DD08,x`. Antes disso, a rotina deriva uma chave de `$7E:DC26,x`, acrescenta um bit para o índice `$19A6` e chama `83:AE95`. A interpretação esportiva dos campos, a direção da ordenação, desempates e atualização dos resultados ainda exigem validação; não foram incorporados como regras ao jogo web.

Reprodução: `python tools/audit_issd_world_series_route.py analysis/movement-progression-probe/world-extended docs/issd-world-series-route.json`. O relatório guarda as permutações e hashes; as telas foram inspecionadas visualmente, não reconhecidas automaticamente. ROM e capturas continuam locais. Próximo passo: instrumentar a produção de `$7E:DC26` e a comparação em `83:AE95`, com cenários controlados e resultados conhecidos.

#### Chave de ordenação observada

Uma segunda execução isolada do World Series registrou os 36 words de `$7E:DC26` e `$19A6` antes de cada chamada observada de `8B:9F19`. Nas duas chamadas capturadas, a ordem gravada em `$7E:DD08` correspondeu a chaves **decrescentes**, calculadas a partir de cada word `v` e do offset par `i`: `((v & $003F) << 1) | ((v & $3F00) << 1) | (i == $19A6 ? 1 : 0)`. Essa fórmula descreve as operações de `8B:9F19`; a comparação em `83:AF1F` e as passagens seguintes em `83:AEF3` trocam entradas quando a chave anterior é menor. Na captura, os únicos words foram `$0001` e `$0100`; a entrada selecionada teve chave `$0201` e ficou à frente de entradas com chave `$0200`. Esses dados confirmam a ordem neste cenário, não todos os critérios esportivos nem a ordem entre chaves iguais.

O disassembly também mostra `8B:9B06` incrementando o byte alto de um word de `$7E:DC26,x` e `8B:9B12` incrementando o word; os chamadores `8B:9B19` e `8B:9B34` invocam essas operações para duas entradas. A associação exata a vitória, derrota, empate ou pontuação permanece pendente de ensaios controlados, inclusive para limites e possíveis carries entre bytes. O teste usou alterações sintéticas de relógio e placar, e não demonstra resultados produzidos naturalmente.

Auditoria: `python tools/audit_issd_world_series_sort_keys.py analysis/movement-progression-probe/world-ranking-input/mode-hooks.jsonl docs/issd-world-series-sort-keys.json`; teste da fórmula: `python tools/test_issd_world_series_sort_keys.py`. Os registros brutos e a ROM não são distribuídos.

#### Atualização dos registros após dois resultados controlados

Duas novas execuções isoladas do World Series inverteram o placar artificial: mandante 1 a 0 e visitante 1 a 0. Em ambas, o relógio também foi acelerado por escrita sintética. Na atualização observada em `8B:9B0D`, os registros das equipes envolvidas começaram em zero: o vencedor recebeu `$0100` e o perdedor `$0001`. Ao inverter o placar, os mesmos incrementos foram atribuídos às equipes opostas. As gravações foram verificadas antes e depois da instrução; outras partidas da rodada também podem ser simuladas pelo jogo, portanto o auditor identifica as duas equipes pelo índice, não pela posição no log.

Isso é consistente com o caminho estático `8B:9B34`: `85:DAD6` compara placares e devolve um sinalizador, e os ramos chamam `8B:9B06` para incrementar o byte alto e `8B:9B12` para incrementar o word da outra equipe. `85:DAD6` também possui ramos para sinalizadores e empate; estes não foram estabelecidos pelos dois ensaios. Os valores observados sustentam a associação dos campos a resultados de vencedor e perdedor neste cenário, mas não comprovam regras completas para empate, disputa especial, limites ou outros modos. A ROM e os registros brutos permanecem locais.

Reprodução: `python tools/audit_issd_world_series_results.py analysis/movement-progression-probe/world-result-home analysis/movement-progression-probe/world-result-away docs/issd-world-series-results.json`. O próximo passo é observar um empate e as condições de desempate antes de integrar classificação à versão web.

#### Empate no World Series: percurso até os pênaltis

Uma execução isolada iniciou a partida com o placar alterado artificialmente para 1 a 1 e acelerou o relógio sempre que o controle experimental identificou jogo ativo. As intervenções registraram, em ordem, os índices de período `0`, `1`, `2` e `3`; antes das reduções, os relógios eram respectivamente `1105`, `1280`, `768` e `768`. Após esses períodos, a imagem do passo 9.000 mostrou visualmente a tela de cobrança de pênalti entre Argentina e França. Isso evidencia uma rota de empate até essa tela sob essas condições, sem estabelecer tempos naturais nem todas as transições e regras dos pênaltis.

A execução terminou no limite de 10.000 passos, antes de observar o desfecho da disputa. Não houve chamadas capturadas nos pontos de atualização dos registros de equipe ou na entrada da rotina de ordenação nessa execução; a ausência observada não é prova para outras rotas. O desfecho de uma execução posterior está documentado abaixo. O auditor confere o registro e o hash da imagem, mas a identificação da cena foi visual: `python tools/audit_issd_world_series_draw.py analysis/movement-progression-probe/world-result-draw docs/issd-world-series-draw.json`. ROM e capturas brutas permanecem locais.

#### Desfecho observado da disputa de pênaltis

Uma execução posterior, igualmente iniciada com empate artificial e relógio acelerado, avançou a disputa com comandos automáticos e chegou à atualização dos registros. No quadro 19.918, a rotina `85:DAD6` observou placar de campo 1 a 1 e os bytes `$7E:D442/$7E:D443` com valores 8 e 7. Na atualização do quadro 20.011, esses valores permaneciam 8 a 7; o placar armazenado era `$0081` a `$0001`, com o bit `$80` marcado no primeiro lado. Os registros das equipes partiram de zero: o primeiro lado recebeu `$0100` e o segundo `$0001`. Isso confirma, para essa execução, a passagem do vencedor da disputa ao mesmo tipo de atualização observado para um vencedor sem empate.

O disassembly identifica `8C:9CD2` como uma rotina que incrementa um dos bytes de `$7E:D442` e `8C:9D18` como uma rotina de verificação; entretanto, `8C:9D83` também testa um incremento temporário e restaura os valores. Por isso, uma chamada ao verificador ou ao ponto de decisão isoladamente não prova que houve gol ou que a disputa acabou. A captura envolve placar, relógio e comandos sintéticos; não comprova o comportamento de todas as cobranças, resultados ou regras de duração. A mecânica de cobrança web ainda exige investigação própria.

Auditoria: `python tools/audit_issd_world_series_penalties.py analysis/movement-progression-probe/world-penalty-observe docs/issd-world-series-penalties.json`. A ROM e os rastros brutos permanecem locais.

#### Decisão de encerramento da disputa

Em `8C:9D18`, a ROM consulta duas tabelas de cinco bytes: `81:DDCE` contém `05 05 05 03 02` e `81:DDD3` contém `05 05 03 02 01`; na ROM USA sem cabeçalho elas começam no offset de arquivo `$00DDCE`. Para `$1704 < 5`, seleciona a tabela pelo campo `$1440` (`0` ou `2`), compara o limite com a diferença absoluta entre os contadores e, no lado `0` com diferença negativa, reduz o limite em um. Quando a diferença atinge ou supera o limite, segue para `8C:9D56`, que seleciona o lado com maior contador (em igualdade, o primeiro lado). Para `$1704 >= 5`, só segue à seleção quando `$1440 != 0` e os contadores diferem.

O modelo experimental `tools/native_penalty_decision.mjs` traduz apenas essa decisão de baixo nível, aceita contadores de `0..127` e campos nativos validados, e ainda não integra a partida web. Ele não determina quando uma cobrança termina nem se os valores de entrada são reais ou temporários. Na captura sintética anterior, as **55 verificações** coincidiram com a entrada ou não no ramo `8C:9D56`; algumas são testes hipotéticos com incremento temporário e não representam gols confirmados. A auditoria também confere as tabelas na ROM: `python tools/audit_issd_penalty_decision.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-observe/mode-hooks.jsonl docs/issd-penalty-decision.json`. Os exemplos e a comparação com a captura são executados por `node --test tools/test_native_penalty_decision.mjs`; a comparação local é pulada quando o rastro não estiver disponível.

Continuam pendentes a associação comprovada dos campos nativos às cobranças efetivamente concluídas, o controle de direção e força, as defesas e a integração visual e online da disputa. ROM e rastros não são distribuídos.

#### Geometria de gol na cena de pênalti

No caminho `8C:8D79..8DA1`, após verificações anteriores, o código examina os words da página direta do objeto em `+08`, `+0C` e `+10`. A rotina só prossegue com o teste quando `+0C < $005C`; para acessar `8C:8DA1`, exige `+$08 >= $0018` e `< $00E0`, `+$0C < $0060`, e que `+$10` seja não negativo ou, quando negativo, tenha representação unsigned `>= $FFB8`. Nesse ramo chama `8C:9CD2`, que incrementa um contador da disputa. Um sinalizador `$0800` em `$14AA` desvia anteriormente desse caminho. As unidades e a origem desses campos ainda não foram convertidas para o campo da versão web; a verificação não substitui a lógica de defesa nem todos os resultados possíveis.

Uma execução automatizada com empate e relógio alterados registrou 20 passagens por `8C:8DC1`: **17** tinham valores aos quais o modelo se aplica, com **15** entradas no ramo de incremento e **duas** sem ele; as **três** restantes apresentavam `+$0C = $0068` e chegaram por outra rota, permanecendo fora do modelo. A comparação correlaciona eventos no mesmo quadro e página direta. Ela não comprova as fronteiras sem amostras nelas; os testes dessas fronteiras verificam a tradução das instruções. O resultado está em `docs/issd-penalty-goal-geometry.json` e a tradução experimental em `tools/native_penalty_goal_geometry.mjs`, ainda fora da partida.

Reprodução: `python tools/audit_issd_penalty_goal_geometry.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-crossing/mode-hooks.jsonl docs/issd-penalty-goal-geometry.json` e `node --test tools/test_native_penalty_goal_geometry.mjs`. A auditoria confere os bytes da ROM no offset `$060D79`; ROM e captura bruta permanecem locais. Investigar os outros caminhos e a conversão de coordenadas antes de aplicar a regra na web.

#### Resolução adiada de cobranças

Na rota `8C:8D63`, o bit `$0800` de `$14AA` encaminha o objeto para `8C:8E3D`. A partir de `8C:8E58`, três rotinas atualizam o estado antes dos testes: se `(+08 | +0C) & $FF00` não for zero, o word `+24` é decrementado e, se ficar negativo, a execução segue para `8C:8E6F`; caso contrário, o mesmo destino é alcançado quando o OR dos words `+28`, `+29`, `+32`, `+33` e `+10` é zero. Nesse destino, a ROM limpa o bit `$0800` e salta para `8C:8DC1`. Os words em offsets consecutivos se sobrepõem; seus significados individuais ainda não foram determinados.

Uma repetição da disputa sintética confirmou essa rota nos mesmos três quadros 11.263, 16.304 e 19.370 que estavam fora do modelo geométrico anterior. Em cada caso, os cinco words testados estavam em zero na finalização, o bit `$0800` foi limpo e os contadores da disputa não mudaram entre a finalização e `8C:8DC1`. Essa captura isoladamente não comprovou a origem do bit; a investigação posterior desses três lances está registrada abaixo. O caminho alternativo de temporizador negativo foi traduzido a partir das instruções, mas não observado nesses três casos.

O módulo experimental `tools/native_penalty_deferred.mjs` modela somente os testes **após** as três atualizações, sem substituir essas rotinas nem integrar a partida. Reproduzir: `python tools/audit_issd_penalty_deferred.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-deferred/mode-hooks.jsonl docs/issd-penalty-deferred.json` e `node --test tools/test_native_penalty_deferred.mjs`. A auditoria confere os bytes no offset `$060E58`; ROM e rastros brutos permanecem locais.

#### Contato anterior à resolução adiada

Uma repetição instrumentada da mesma disputa sintética observou três cadeias completas: entrada em `8C:94FC` após a chamada de comparação de objetos `8C:A375`, entrada em `8C:950A` no quadro seguinte, início da rota adiada de dois a quatro quadros depois e finalização sem alteração dos contadores. O ponteiro `+36` do objeto de `8C:950A` identificou a página direta observada em `8C:94FC`; o ponteiro `+36` desta, por sua vez, identificou a página direta da rota adiada. Em `8C:950A`, caso o bit `$0020` não esteja ligado, as instruções ativam `$0800` e limpam `$0100` em `$14AA` antes de chamar `8C:A500`.

As três imagens capturadas no evento mostram o goleiro diante do gol com os braços erguidos. Junto à cadeia de contato e aos contadores preservados, isso sustenta a interpretação de **defesas do goleiro nesses três lances observados**. A identificação visual não mapeia todos os objetos nem comprova que qualquer passagem pela mesma rotina seja uma defesa; tabelas de contato, animações, defesas com rebote e controles ainda precisam ser investigados antes de sua integração na web. A execução usou placar, relógio e comandos sintéticos.

Auditoria: `python tools/audit_issd_penalty_contact.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-contact docs/issd-penalty-contact.json`. O auditor confere os bytes de `8C:950A` no offset `$06150A`, a sequência de objetos e os hashes das imagens; a identificação do goleiro foi visual. ROM, imagens e rastro bruto permanecem locais.

#### Comparação de áreas de contato no pênalti

O caminho de contato chama `8C:A375` com dois objetos e um ponteiro selecionado pela tabela `8C:BC6C`. Essa tabela contém 16 ponteiros para dados entre `81:DE13` e `81:DE85` (offsets de arquivo `$063C6C` e `$00DE13` na ROM USA sem cabeçalho). Cada entrada inicia com um ponteiro de término e a rotina percorre registros de quatro bytes; a interpretação dos registros depende das operações de 8 bits da ROM. Antes de testar as áreas, calcula uma diferença no eixo `+0C`, soma `$170A`, toma o valor absoluto em byte e exige resultado menor que 12. As diferenças nos campos `+08` e `+10` são comparadas aos limites dos registros; o bit `$10` no byte `+30` seleciona a comparação espelhada do primeiro eixo. O cálculo preserva estouro de byte e não deve ser convertido diretamente em distâncias do campo web.

Em nova disputa sintética, a instrumentação registrou todos os retornos positivos e uma a cada 60 comparações negativas. O modelo experimental `tools/native_penalty_hitbox.mjs` coincidiu com **três contatos e cinco comparações negativas amostradas**; não há garantia de cobertura de todas as poses, espelhamentos ou limites. A captura anterior associa os três contatos às reações observadas do goleiro, mas o significado exato de cada objeto, ponteiro e animação ainda precisa ser mapeado. O modelo recebe os bytes das áreas por parâmetro e permanece fora da partida web.

Auditoria: `python tools/audit_issd_penalty_hitboxes.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-hitboxes/mode-hooks.jsonl docs/issd-penalty-hitboxes.json`. Testes: `node --test tools/test_native_penalty_hitbox.mjs`; a comparação com a captura é pulada quando ROM ou rastro local estiverem ausentes. A auditoria confere o início da rotina e a tabela de ponteiros na ROM; os dados das áreas são lidos localmente. A ROM e os rastros brutos não são distribuídos.

#### Seleção da tabela de contato

Em `8C:94C6`, a rotina troca a página direta para o objeto apontado por `+36`, lê o word `+14` desse objeto como deslocamento em bytes e consulta `8C:BC6C,x`; o ponteiro obtido é passado em `Y` para `8C:A375`. A auditoria verifica as instruções no offset de ROM `$0614CF` e os 16 ponteiros no offset `$063C6C`. Em uma repetição sintética, os oito testes de contato registrados corresponderam aos ponteiros selecionados: os deslocamentos observados foram `$08`, `$14`, `$16` e `$1C`; os três contatos usaram `$16`. Os testes negativos são amostrados, portanto essas contagens não representam todas as comparações executadas.

Quinze entradas possuem quatro ou oito bytes entre o ponteiro de dados e o término; a entrada `$1E`, em `81:DE85`, possui **sete** bytes até `81:DE8E`. Como a rotina avança em blocos de quatro e essa entrada não apareceu nessa amostra, foi realizado o ensaio sintético descrito abaixo. Permanecem pendentes o significado do campo `+14` e a associação das entradas às animações e comandos do goleiro.

Reprodução: `python tools/audit_issd_penalty_selector.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-selector/mode-hooks.jsonl docs/issd-penalty-selector.json`. A saída registra somente ponteiros, tamanhos e observações; ROM e rastro bruto permanecem locais.

#### Leitura da entrada `$1E`

Em um ensaio separado, o seletor foi alterado artificialmente para `$1E` imediatamente antes da consulta à tabela e restaurado antes de executar a comparação. O registro da sessão contabilizou **129 escritas e 129 restaurações**; a ROM permaneceu intacta. Com término declarado em `81:DE8E`, o percurso dos inícios de registro passa por `81:DE87` e `81:DE8B`. O segundo registro pode ler seu quarto byte em `81:DE8E`, início dos dados seguintes: os bytes lidos pelo modelo são `04 DE 04 F8` e `E2 05 F8 00`.

Oito execuções atingiram a instrução `SBC $0003,Y` em `8C:A3B1` com `Y=$DE8B` e registrador de banco de dados `B=$81`. A leitura observada em `81:DE8E` foi `$00`; a leitura de controle em `00:DE8E` foi `$65`, evidenciando a importância do banco correto. A subtração observada preservou o acumulador nessas oito execuções. Isso confirma essa leitura na rota normal sob intervenção sintética; uma observação posterior da seleção natural está descrita abaixo. Essa captura não comprova todas as possibilidades da rota espelhada.

`readNativePenaltyRectangles` em `tools/native_penalty_hitbox.mjs` reproduz o percurso pelos inícios dos registros e exige que o byte adjacente exista, sem completar dados por suposição. A auditoria reproduzível é `python tools/audit_issd_penalty_unaligned_table.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-selector-30d docs/issd-penalty-unaligned-table.json`; os testes estão em `node --test tools/test_native_penalty_hitbox.mjs`. Essa ferramenta permanece experimental e a ROM e os rastros permanecem locais.

#### Seleção natural de `$1E` durante a animação

Uma nova disputa com placar e relógio alterados artificialmente, mas **sem forçar o seletor**, registrou duas mudanças de `$1C` para `$1E` enquanto o estado de animação estava em `8C:9196`. Nos dois casos, `8C:952D` leu `$1E` de `81:DEBF`, dentro da sequência `DATA_81DEBB`, e gravou o valor em `+14`; no estado seguinte, o seletor mudou para `$0E`. Em cada caso, quatro comparações de contato usaram naturalmente o ponteiro `81:DE85` e retornaram sem contato. As imagens capturadas mostram o goleiro em movimento diante do gol. Não se deve interpretar essa amostra como todas as direções, nem como prova de que `$1E` por si só significa defesa.

O caminho `8C:952D` lê a sequência indiretamente e `8C:9531` grava valores menores que `$7F` em `+14`; alguns chamadores entram diretamente em `8C:9531`, sem executar a leitura anterior. O instrumento diferencia esses caminhos para não atribuir uma origem incorreta aos valores. Reprodução: `python tools/audit_issd_penalty_pose_selector.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-pose-selector-v2 docs/issd-penalty-pose-selector.json`. A auditoria verifica bytes, endereços, sequência e oito consultas; as imagens foram examinadas visualmente. A associação completa entre pose, direção, contato e controles segue pendente. ROM, imagens e rastros permanecem locais.

#### Sequência observada de seletores

Nos dois lances acima, as mudanças de `+14` foram iguais: `$1C → $1E → $0E → $10 → $0A`, nos quadros relativos `0, 3, 7, 11, 26`, respectivamente. Esses intervalos descrevem **mudanças do seletor da área de contato**, não a duração validada dos sprites exibidos; o tempo final de `$0A` também não foi estabelecido. Os dois primeiros valores foram lidos da sequência em `81:DEBB`, e os três seguintes da sequência em `81:DEC2`. Os estados registrados foram `8C:9196` para os dois primeiros, `8C:91AC` para o terceiro e `8C:91D2` para os dois últimos.

O disassembly associa esse caminho a `8C:915E` e `8C:91AC`, que configuram dados em `82:EDDE/82:EDE6` e `82:EDE2/82:EE06`, respectivamente, por meio de `8C:A68F`. A presença desses ponteiros e os bytes dessas tabelas foram verificados, mas a correspondência de cada entrada com pixels, quadros exibidos e direções ainda precisa de captura gráfica específica. Não se deve usar a sequência de áreas como spritesheet ou generalizá-la a outras defesas.

Auditoria reproduzível: `python tools/audit_issd_penalty_pose_timing.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-pose-selector-v2/mode-hooks.jsonl docs/issd-penalty-pose-timing.json`. A execução tem placar e relógio sintéticos; a seleção observada não foi forçada. ROM e rastro bruto permanecem locais.

#### Captura gráfica da sequência de pênalti

Uma nova execução isolada registrou OAM, VRAM, CGRAM e imagem exibida em dois quadros posteriores a cada uma das cinco mudanças de seletor `$1C → $1E → $0E → $10 → $0A`. Para a segunda amostra de cada mudança, uma análise exploratória selecionou entradas OAM pela combinação de propriedades `$3A` e região da cena; as composições resultantes são visualmente compatíveis com o goleiro. A comparação com a imagem exibida encontrou, respectivamente, **340/354**, **366/442**, **349/380**, **371/402** e **367/367** pixels RGB iguais. Outros objetos, prioridade, temporização e composição podem explicar diferenças, mas não foram discriminados automaticamente.

Essa seleção inicial era uma hipótese específica da cena. A investigação posterior da lista de desenho e a prévia local estão registradas abaixo; duração e outras direções continuam pendentes. Placar, relógio e comandos foram sintéticos; os seletores não foram forçados. As capturas brutas e a ROM permanecem locais.

O instrumento é `tools/capture_issd_penalty_graphics.lua`, iniciado em instância isolada antes do fluxo experimental. Auditoria: `python tools/audit_issd_penalty_keeper_graphics.py analysis/movement-progression-probe/world-penalty-graphics docs/issd-penalty-keeper-graphics.json`. O relatório preserva os slots candidatos, contagens e hashes, não os gráficos.

#### Cinco poses locais no laboratório

Uma repetição registrou também a lista de desenho em `80:95E3`. Para cada uma das cinco capturas, o intervalo de pilha associado ao contexto `0C00` no quadro anterior apontou para as partes OAM usadas na composição; o caminho estático `8C:A6CE` copia campos do objeto de animação para esse contexto. As partes reproduzidas coincidiram com a imagem exibida ou com pixels de outros sprites sobrepostos: as diferenças foram, respectivamente, 14, 76, 31, 31 e zero pixels, todas com correspondência em outros sprites. Essa comparação sustenta a montagem observada, mas não prova automaticamente prioridade ou a ausência de detalhes encobertos.

O exportador `tools/export_issd_penalty_keeper_preview.py` usa esses intervalos efetivamente registrados e cria uma imagem transparente local de cinco poses, mantendo a posição relativa dos pixels da captura. Ela aparece na seção **Goleiro · Pênaltis** do laboratório, com seleção manual de pose: não se apresenta como animação completa nem define uma cadência. A amostra cobre uma aparência, uma direção e instantes selecionados; personalização, quadros intermediários, tempos e outras direções seguem pendentes. A prévia não foi integrada à partida.

Reprodução: `python tools/export_issd_penalty_keeper_preview.py analysis/movement-progression-probe/world-penalty-graphics-draw dist/assets/issd/penalty-keeper-preview-local.png docs/issd-penalty-keeper-preview.json`. O PNG gerado é ignorado pelo Git; ROM, capturas e dados gráficos brutos permanecem locais. A prévia foi testada no navegador sem interface visível, incluindo o estado em que o arquivo local está ausente.

O laboratório também permite reproduzir uma vez essas cinco amostras usando os intervalos observados entre mudanças dos seletores (`0, 3, 7, 11, 26` quadros a 60 Hz), mantendo a última pose ao terminar. Essa reprodução é uma aproximação visual para inspeção: os intervalos pertencem aos seletores de colisão e não validam a cadência completa das imagens. A seleção manual continua disponível.

#### Trecho contínuo capturado

Uma execução posterior registrou **40 quadros consecutivos** a partir da primeira mudança observada de seletor, incluindo OAM, VRAM, CGRAM, captura de tela e lista de desenho. O exportador identificou as partes do contexto `0C00` pela lista e conferiu os pixels contra a tela ou contra outros sprites sobrepostos. Em 35 quadros, a lista correspondente usada é a do quadro anterior; em cinco, foi necessário usar a de dois quadros antes para encontrar propriedades compatíveis. Essa escolha é baseada nas propriedades capturadas e continua sujeita à validação da sincronização e prioridade da PPU.

O laboratório prioriza agora esse trecho contínuo, reproduzido uma vez a aproximadamente 60 quadros por segundo, com seleção manual de quadros. Caso o arquivo contínuo local esteja ausente, mantém a amostra anterior de cinco poses. São capturas de uma aparência e direção, com placar, relógio e comandos sintéticos; não comprovam toda a ação nem outras variações. A prévia não foi integrada à partida.

Reprodução: `python tools/export_issd_penalty_keeper_continuous.py analysis/movement-progression-probe/world-penalty-graphics-full dist/assets/issd/penalty-keeper-continuous-local.png docs/issd-penalty-keeper-continuous.json`. O PNG extraído é ignorado pelo Git; a ROM e os dados brutos permanecem locais.

#### Ensaios de direção na disputa

Duas execuções isoladas enviaram `Left` ou `Right` aos **dois controles** durante a cena de pênaltis; placar e relógio também foram alterados artificialmente. No segundo lance observado, a primeira registrou `$1708 = 4` com mudanças de seletor `6 → 8 → 10`, enquanto a segunda registrou `$1708 = 2` com `6 → 26 → 12`. As imagens locais dos trechos mostram poses distintas do goleiro. Como os dois controles receberam a direção, a experiência ainda não separa o efeito do comando do cobrador daquele do goleiro e não estabelece uma correspondência geral entre botão e direção.

Foram capturados 40 quadros para cada trecho, e a primeira tentativa de extração encontrou divergências de sincronização em algumas amostras. A investigação posterior e as prévias locais estão descritas abaixo. A auditoria é `python tools/audit_issd_penalty_direction_inputs.py analysis/movement-progression-probe/world-penalty-input-Left-v3 analysis/movement-progression-probe/world-penalty-input-Right-v3 analysis/movement-progression-probe/world-penalty-graphics-Left analysis/movement-progression-probe/world-penalty-graphics-Right docs/issd-penalty-direction-inputs.json`. Imagens e registros brutos permanecem locais.

#### Prévias dos ensaios direcionais

Ao comparar as listas de desenho anteriores e os pixels das capturas, foi possível exportar **39 quadros** do ensaio `Left` e **40 quadros** do ensaio `Right`. O primeiro quadro de `Left` foi omitido por não ter uma associação segura. Nos demais, o exportador selecionou a lista pela compatibilidade de propriedades e de pixels: em `Left`, usou 36 listas do quadro anterior e três de dois quadros antes; em `Right`, 38 e duas, respectivamente. Pixels divergentes foram comparados com os de outros sprites; isso não comprova toda a prioridade da PPU nem elimina a necessidade de validar a sincronização.

As prévias aparecem no laboratório como **Comando esquerda** e **Comando direita**, com os dois controles acionados no ensaio. Esses nomes identificam a entrada experimental, não estabelecem uma direção universal para o goleiro. As sequências não estão aplicadas à partida. Reproduzir: `python tools/export_issd_penalty_keeper_continuous.py analysis/movement-progression-probe/world-penalty-graphics-Left dist/assets/issd/penalty-keeper-left-local.png docs/issd-penalty-keeper-left.json` e o comando equivalente com `Right`, `penalty-keeper-right-local.png` e `issd-penalty-keeper-right.json`. Os PNGs extraídos são ignorados pelo Git; a ROM e as capturas brutas permanecem locais.

#### Direção isolada por controle

Em duas repetições isoladas, `Left` foi enviado somente ao primeiro controle ou somente ao segundo durante a cena de pênaltis. No mesmo segundo lance, a primeira execução registrou `$1708 = 4` e seletores `6 → 8 → 10`; a segunda registrou `$1708 = 2` e `6 → 26 → 12`. Os dois controles ainda receberam pulsos do botão de ação; apenas a direção foi isolada. Para essa situação, o resultado com direção apenas no primeiro controle coincide com o ensaio anterior que enviou `Left` aos dois. Não é suficiente para atribuir papéis universais de cobrador e goleiro nem prever outras direções ou cobranças.

O instrumento opcional `ISSD_AUTO_PENALTY_CONTROLLER` aceita `p1`, `p2` ou `both` em ensaios isolados, preservando `both` como padrão. Reprodução: `python tools/audit_issd_penalty_isolated_inputs.py analysis/movement-progression-probe/world-penalty-isolate-p1 analysis/movement-progression-probe/world-penalty-isolate-p2 docs/issd-penalty-isolated-inputs.json`. Placar e relógio foram sintéticos; os seletores não foram forçados. A sequência continua sem aplicação à partida até resolver a captura gráfica e testar outros controles e lances.

#### Decodificação inicial da direção

O trecho `8C:9E2B` lê o byte alto de `$141A`, aplica a máscara `$0B` e procura o valor, do fim para o início, na tabela `81:DDD8` (`01 09 08 0A 02`); quando não encontra, retorna o índice `2`. Uma captura isolada com `Right` no primeiro controle confirmou **quatro chamadas** desse decodificador. O modelo `tools/native_penalty_direction.mjs` traduz somente esse índice inicial e expõe separadamente o estado do bit `$0080` do word de entrada.

O resultado inicial **não é necessariamente a direção final**: em `8C:A0A3`, a rotina `8C:A249` pode alterar `$1708` antes de um ajuste posterior condicionado pelo bit `$0080`. Os papéis dos controles e a correspondência dos índices com direções visuais ainda não foram estabelecidos universalmente. Em duas repetições adicionais com `Right` isolado no primeiro ou segundo controle, o mesmo segundo lance registrou `$1708 = 2` e seletores `6 → 26 → 12` em ambos; isso não demonstra que os controles sejam intercambiáveis em outras situações.

Auditorias: `python tools/audit_issd_penalty_direction_decode.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-direction-decode docs/issd-penalty-direction-decode.json` e `python tools/audit_issd_penalty_isolated_right.py analysis/movement-progression-probe/world-penalty-isolate-right-p1 analysis/movement-progression-probe/world-penalty-isolate-right-p2 docs/issd-penalty-isolated-right.json`. Testes: `node --test tools/test_native_penalty_direction.mjs`. As execuções usaram placar, relógio e comandos sintéticos; ROM e rastros brutos permanecem locais.

#### Alteração posterior pela rotina da CPU

Uma execução isolada instrumentou a chamada de `8C:A249` em `8C:A0AF`, seu retorno em `8C:A0B2` e a gravação em `8C:A2CB`. Das **cinco chamadas** observadas, quatro mantiveram `$1708` e uma o alterou de `2` para `0`; nessa última, o valor acumulado antes da gravação era `0`. Isso confirma que a saída inicial de `8C:9E2B` não deve ser tratada como direção final em todos os casos.

No disassembly, `8C:A249` consulta o modo de controle, o nível e outros valores; alguns ramos usam funções pseudoaleatórias e registros anteriores antes de eventualmente gravar `$1708`. A captura não demonstra a probabilidade da alteração nem identifica com segurança o papel humano ou automático em todos os lances. A comparação termina antes do ajuste posterior condicionado pelo bit `$0080`; portanto não é uma medição da direção visual final. O ensaio usou placar, relógio e comandos sintéticos.

Auditoria: `python tools/audit_issd_penalty_cpu_direction.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-cpu-direction docs/issd-penalty-cpu-direction.json`. A ferramenta confere os bytes da chamada e da gravação e os eventos pareados. A lógica permanece fora da partida web até serem validados os demais ramos e a associação com controles e animações; ROM e rastros brutos continuam locais.

#### Sorteio e consulta ao histórico

No trecho `8C:A295..A2CE`, depois das verificações anteriores de controle e nível, a ROM obtém um valor `0..7`; o valor `7` encerra o caminho, assim como um resultado cujo valor após `AND $0003` seja maior que o nível. Caso prossiga, outro valor é combinado com uma máscara e usado como índice em uma área de histórico a partir de `$1760` ou `$1780`, conforme o lado. Valores de histórico menores que `10` podem ser gravados em `$1708`, subtraindo `5` dos valores de `5` a `9`; valores maiores ou iguais a `10` não são usados nesse caminho.

Na repetição instrumentada foram observados **quatro sorteios de entrada**: três prosseguiram para uma consulta ao histórico e um foi interrompido. Das três consultas, duas encontraram `$FFFF` e não gravaram direção; a terceira encontrou `5` e gravou `0`. A máscara observada foi `$000F` em todos os casos. Isso descreve os eventos capturados, não estabelece uma distribuição de probabilidades nem cobre as verificações anteriores ou a direção visual posterior.

O modelo experimental `tools/native_penalty_cpu_history.mjs` recebe os valores pseudoaleatórios e o histórico por parâmetro e cobre apenas esse trecho, sem gerar sorteios ou decidir quando a CPU deve agir. Reprodução: `python tools/audit_issd_penalty_cpu_history.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-cpu-branches docs/issd-penalty-cpu-history.json` e `node --test tools/test_native_penalty_cpu_history.mjs`. Placar, relógio e comandos do ensaio foram sintéticos; ROM e rastros permanecem locais.

#### Gravação e consulta dos registros

`8C:A227` grava o word `$1706` em uma posição da área iniciada em `$1760` ou `$1780`, escolhida pelo lado `$1440` e pelo cursor correspondente em `$1758/$175A`. Depois soma dois ao cursor e aplica a máscara `$001F`, formando um ciclo de 16 posições de dois bytes por lado. O modelo experimental `nativePenaltyHistoryWrite` reproduz essa operação sem alterar a lista recebida; o teste de retorno ao início do ciclo verifica a tradução estática, pois a captura não percorreu as 16 posições.

Uma execução isolada registrou **oito gravações**, todas acompanhadas pela atualização esperada do cursor. Em um lance, o valor `5` foi gravado em `$1764` no quadro 10.252 e a rotina da CPU leu esse mesmo valor no quadro 10.253. Logo, nesse caso específico, a consulta pôde incluir o registro recém-gravado; não se deve presumir que a seleção use apenas cobranças anteriores. O significado esportivo exato de `$1706` e a regra completa de decisão ainda exigem validação.

Reprodução: `python tools/audit_issd_penalty_history_write.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-history-write docs/issd-penalty-history-write.json` e `node --test tools/test_native_penalty_cpu_history.mjs`. O ensaio usou placar, relógio e comandos sintéticos; ROM e rastros brutos permanecem locais.

#### Origem do índice da cobrança

Em `8C:9E44`, a ROM lê o byte `$140D`, aplica a máscara `$0B` e procura o resultado na tabela de cinco bytes `81:DDD8` (`01 09 08 0A 02`); se não encontrar correspondência, usa o índice `2`. Em `8C:9F1C..9F66`, grava esse índice em `$1706` e, quando o bit `$0010` de `$14AA` está desligado, soma `5`. Os offsets correspondentes no arquivo LoROM sem cabeçalho são `$061E44`, `$061F1C` e `$00DDD8`. Essa condição é independente do bit `$0080` da palavra de entrada usado em outra rotina; não se deve confundir os dois.

Na disputa automatizada com placar, relógio e comandos sintéticos, as **oito** leituras, gravações intermediárias e gravações finais coincidiram com essa regra. Os oito valores foram registrados no histórico no mesmo quadro; ambos os estados do bit `$0010` ocorreram. O resultado identifica a origem do número, mas não estabelece por si só sua correspondência com a direção visual ou a física da bola. A tradução `tools/native_penalty_shot_direction.mjs` é experimental e ainda não altera a jogabilidade web.

Reprodução: `python tools/audit_issd_penalty_shot_direction.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-shot-direction docs/issd-penalty-shot-direction.json` e `node --test tools/test_native_penalty_shot_direction.mjs`. Próximo passo: correlacionar entradas e índice com velocidades e trajetória observadas, incluindo diferentes direções e os dois lados. A ROM e os rastros brutos permanecem locais.

#### Vetor inicial e deslocamento da bola na disputa

O trecho `8C:9EF6..9F72` também inicializa três componentes do objeto da bola: `$28` recebe um word de `8C:BD95`, `$32` recebe um de `8C:BD8B`, e `$2B` recebe um de `8C:BDA9` ou `8C:BD9F`, conforme o bit `$0010` de `$14AA`. Os endereços dos dados no arquivo LoROM sem cabeçalho são `$063D95`, `$063D8B`, `$063DA9` e `$063D9F`. O deslocamento em bytes nas tabelas é `2 × índice-base + tabela[$174E]`, sendo a tabela `8C:BD7C` composta por `$28, $00, $50`. Os valores negativos são estendidos para o byte seguinte. Essas leituras precedem o acréscimo opcional de cinco ao índice armazenado em `$1706`.

Em `8C:9F73`, cada componente é somado à coordenada correspondente do objeto, respectivamente `$07`, `$0B` e `$0F`, incluindo o byte superior. Em `8C:9FB9` o terceiro componente recebe o incremento em `$172E/$1730`, inicialmente `$0020/$0000`; a rotina também contém tratamento posterior de contato com o solo. Não foi estabelecida aqui a correspondência completa desses eixos com a imagem nem a física de todos os contatos.

A captura sintética confirmou **oito vetores iniciais**, com índices, variantes e ambos os estados do bit `$0010`. Exemplo observado no quadro 8.332: índice `5`, variante `0`, componentes `440, -425, -745`; no quadro seguinte ao início do movimento, os três words inferiores de posição mudaram exatamente por esses valores. Em **699 de 725** pares consecutivos com vetor não nulo, as três somas dos words inferiores coincidiram; os demais pares não são explicados por essa verificação isolada e não devem ser descartados como erro de captura. Os dados incluem apenas uma disputa automatizada e não validam todas as variantes ou ações de goleiro.

O modelo experimental `tools/native_penalty_shot_vector.mjs` lê os valores da ROM local, sem distribuí-la, e não altera a partida web. Auditoria: `python tools/audit_issd_penalty_shot_vector.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-shot-vector docs/issd-penalty-shot-vector.json`; testes: `node --test tools/test_native_penalty_shot_vector.mjs`. Próximo passo: investigar os pares divergentes e validar orientação, gravidade, colisões e variantes antes de incorporar essa física à web.

#### Investigação das diferenças no deslocamento vertical

Os **26 pares restantes** da captura anterior têm deslocamento horizontal igual ao previsto. Em 19 deles, o word inferior da posição vertical após o movimento é reduzido ao seu byte menos significativo, e a velocidade seguinte corresponde à inversão da metade inteira da velocidade após somar `$20`. Esse padrão coincide com `8C:9FB9..9FF8`: após somar `$172E/$1730` ao componente vertical, a rotina testa `$10`; no ramo positivo não nulo, zera o word `$10` e usa a divisão por dois em `80:8B4C` antes de inverter o resultado. A comparação numérica confirma os 19 exemplos capturados; como o ponto exato desse ramo não foi instrumentado, não é prova independente de sua execução em cada exemplo.

Nos outros sete pares, a posição e a velocidade verticais seguintes são zero. Isso é compatível com `8C:A056..A078`, que zera esses campos quando os valores absolutos de velocidade e posição ficam abaixo de `$40` e `$02`, respectivamente. Os campos de posição usados nessa condição não foram todos registrados na captura; portanto, essa associação ainda é uma hipótese apoiada na rotina e no padrão, não uma validação completa da condição. A rotina é chamada, por exemplo, em `8C:8E25` após `8C:9FA7`.

`tools/native_penalty_bounce.mjs` reproduz somente o resultado observado do quique para velocidade não negativa, gravidade `$20` e contato já identificado; não decide quando ocorre o contato nem modela o fim do movimento. A auditoria estendida confere os bytes das rotinas e classifica os 725 pares sem distribuir ROM ou rastros brutos. Teste: `node --test tools/test_native_penalty_bounce.mjs`. Continua pendente validar os eixos, o disparo dos ramos, outras condições e a correspondência com a física da partida web.

#### Confirmação dos ramos de contato e parada

Uma nova execução sintética observou diretamente `8C:9FD2`, imediatamente antes de zerar o word de altura após contato, e `8C:A070`, imediatamente antes de zerar o movimento vertical ao parar. A auditoria relacionou cada evento ao mesmo objeto, lado, rodada e quadro da observação de movimento: **19 de 19** padrões de quique passaram pelo ramo de contato, e **sete de sete** padrões de parada passaram pelo ramo de parada. Nos 19 contatos, a altura já era positiva no formato interno e o componente vertical já incluía o incremento `$20`; nos sete eventos de parada, a altura era `-1` e o valor absoluto da velocidade estava abaixo de `$40`, satisfazendo os testes da rotina. Isso confirma os ramos para esses casos, superando a hipótese anterior baseada somente nos valores registrados entre quadros.

Reprodução: `python tools/audit_issd_penalty_ground_contact.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-ground-contact docs/issd-penalty-ground-contact.json`. A execução usou placar, relógio e comandos sintéticos e observa uma cena específica de disputa de pênaltis; não prova que a partida regular utiliza a mesma rotina nem cobre todos os estados. Próximo passo: identificar a relação dos eixos com a tela e verificar a física e o tratamento de colisões da bola durante a partida regular antes de compartilhar essa lógica com a web.

#### Seleção da redução vertical na partida regular

Na partida regular, `83:8941..898C` usa uma rotina diferente da cena de pênaltis. Para a velocidade vertical 16.16 recebida pela rotina, o ramo de redução para metade é usado se o word inteiro for zero ou pelo menos `$0004`, se o bit `$0001` das flags estiver ligado, ou se a entrada do tipo de bola na tabela `81:A873` for zero. Se o word inteiro estiver entre 1 e 3, a flag estiver desligada e a entrada da tabela for diferente de zero, o ramo soma metade, quarto e oitavo da velocidade, com as divisões inteiras realizadas separadamente. A inversão de sinal acontece posteriormente em outra rotina; essa seleção isolada não cobre o contato, a resposta horizontal nem a parada.

Os dois registros de chute da partida já auditados exercitam ambos os ramos: tipo 3 com word inteiro `7` segue para metade; tipo 5 com word inteiro `2`, flag zero e entrada de tabela `1` segue para sete oitavos. `tools/native_regular_bounce_branch.mjs` traduz essa seleção e redução em unidades nativas, lendo a tabela da ROM local; o teste confere os bytes da rotina e compara as saídas com as duas capturas. As demais combinações foram verificadas pela tradução estática e testes sintéticos, não por novas capturas. Teste: `node --test tools/test_native_regular_bounce_branch.mjs`.

Essa diferença confirma que não se deve aplicar automaticamente à partida regular a redução por metade observada na disputa de pênaltis. O protótipo web continua com sua física provisória enquanto não forem validados seleção de tipo, conversão de escala, demais condições de impacto e efeito horizontal. A ROM permanece local.

#### Escolha do tipo de bola no caminho de chute `85:F694`

No caminho específico iniciado em `85:F694`, após a chamada a `80:E3CE`, o jogo testa `$0800` no word `+$6E` do ator. Com esse bit desligado, prepara tipo `3` e parâmetro `11`, seguindo para `85:F871`. Com o bit ligado, chama `80:E7B0` e testa o bit baixo do word `+$40` **após** essa chamada: bit ligado seleciona tipo `6`; bit desligado, tipo `5`. Ambos passam o contador `+$82` como parâmetro e seguem para `85:F89B`. As rotinas de liberação guardam o tipo em `$0000/$12F4`; quando a inicialização prossegue, `83:94EB` copia `$0000` para `$0430/$0476`, campos do tipo da bola. O parâmetro ainda é tratado pela inicialização posterior; o valor passado em Y não deve ser confundido automaticamente com o valor final para qualquer entrada.

Uma auditoria dos dois replays já existentes confirmou o caminho de tipo 3 com parâmetro 11 e, no outro ensaio, o caminho de tipo 5 com parâmetro 5. No primeiro quadro disponível após cada liberação, a bola estava livre com o tipo correspondente. O ramo de tipo 6 foi identificado estaticamente e **não foi observado** nesses ensaios; o word `+$40` após a chamada auxiliar não foi registrado diretamente, embora o caminho tipo 5 observado implique que seu bit testado estava limpo. Os dois testes usam o mesmo estado salvo e não estabelecem como os controles web, a direção ou atributos determinam esses estados.

`tools/native_shot_release_branch.mjs` traduz somente essa escolha, recebendo os valores já lidos após as chamadas auxiliares; ele não determina quando entrar no caminho, não simula as auxiliares e não altera o jogo web. Reprodução: `python tools/audit_issd_shot_type_selection.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis docs/issd-shot-type-selection.json` e `node --test tools/test_native_shot_release_branch.mjs`. A ROM e as capturas brutas permanecem locais.

#### Preparação da flag e valor da auxiliar no chute capturado

Uma nova execução isolada restaurou o mesmo estado anterior ao chute e repetiu seis durações de X. Em todos os casos, `80:E770` leu `+$2A = 647` no ator, `$12F2 = 928` e o bit baixo de `+$6E` ligado; a execução passou por `80:E788`, que liga `$0800`. A rotina primeiro limpa esse bit, subtrai `$12F2` de `+$2A` em 16 bits e testa o sinal do resultado; o bit baixo de `+$6E` inverte qual sinal seleciona o ramo. É importante reproduzir o teste de sinal do processador após a subtração com volta em 16 bits, inclusive em casos extremos, em vez de substituí-lo sem validação por uma comparação genérica de inteiros.

Nos seis ensaios, a flag `$0800` estava ligada na entrada de `85:F694`; após a auxiliar `80:E7B0`, o valor lido de `+$40` foi `0`, e a liberação selecionou tipo `5` com o contador de cada ensaio como parâmetro. A bola foi então observada livre com tipo `5`. Isso confirma diretamente o valor auxiliar antes apenas inferido para esse estado. A inicialização do estádio documentada em `tools/extract_issd_motion_integration.py` deriva `$12F2` de metade de `$12A2`, porém a interpretação visual completa de `+$2A` e o efeito de alterar posições e lados ainda não foram validados por esta captura.

O modelo experimental `tools/native_shot_field_side.mjs` reproduz apenas a operação da flag; `tools/audit_issd_shot_release_detail.py` confere os bytes da ROM e seis trajetos de execução, identificados em `docs/issd-shot-release-detail.json`. Reprodução: `python tools/audit_issd_shot_release_detail.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-release-detail/trace.jsonl docs/issd-shot-release-detail.json` e `node --test tools/test_native_shot_field_side.mjs tools/test_native_shot_release_branch.mjs`. Os seis ensaios partem do mesmo estado e não cobrem o ramo que limpa a flag ou o tipo 6. ROM, estado salvo e rastros brutos permanecem locais.

#### Ramos opostos em experimentos sintéticos

Para verificar os ramos ainda não observados, `tools/probe_issd_shot_synthetic_branches.lua` restaurou três vezes o mesmo estado anterior ao chute, com X mantido por seis quadros. O controle, sem intervenção, selecionou e liberou bola tipo `5`, parâmetro `5`. Nos outros dois casos houve **alterações explícitas apenas na RAM do emulador isolado**:

- Ao substituir `+$2A` do ator de `647` para `992`, com `$12F2 = 928`, `80:E770` seguiu pelo ramo `80:E781`, deixou a flag `$0800` desligada e a liberação selecionou tipo `3`, parâmetro `11`; a bola foi observada livre com tipo `3`.
- Ao substituir o valor de `+$40` após `80:E7B0` de `0` para `1`, a liberação seguiu pelo ramo de tipo `6`, parâmetro `5`; a bola foi observada livre com tipo `6`.

Esses experimentos confirmam a execução das ramificações sob as condições impostas, não demonstram que tais estados modificados ocorram naturalmente nem determinam como controles, movimentos e atributos os produzem. A ROM não foi modificada. `python tools/audit_issd_shot_synthetic_branches.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-synthetic-branches/trace.jsonl docs/issd-shot-synthetic-branches.json` confere as instruções, intervenções e resultados; `node --test tools/test_native_shot_field_side.mjs` compara os modelos com os três casos. Próximo passo: capturar naturalmente o ramo de tipo 6 e relacionar a posição e a orientação registradas à simulação web antes de usar essa seleção no jogo.

#### Tipo 6 observado com comandos direcionais

`tools/probe_issd_shot_direction_sweep.lua` restaurou o mesmo estado local anterior ao chute para **18 ensaios sem alteração de RAM**: nove entradas direcionais, incluindo neutro, com X mantido por seis quadros; em metade dos ensaios, a direção também foi solta ao fim desse período e, na outra metade, continuou pressionada durante a liberação. Todos os ensaios passaram pelo caminho com flag `$0800` ligada e liberaram bola livre com parâmetro `5`.

Quando a direção foi solta com X, os nove ensaios produziram tipo `5`. Quando permaneceu pressionada, **direita, cima-direita e baixo-direita** produziram naturalmente tipo `6`; as outras seis entradas produziram tipo `5`. Nos três casos de tipo 6, o valor de `+$40` gravado por `80:E833` e lido após a auxiliar era ímpar; o teste em `85:F6BE` selecionou o caminho esperado. Isso confirma a ocorrência natural desse ramo nesse estado e controle nativo, mas não estabelece uma regra universal por direção: orientação, posição, equipe, contexto de entrada e duração podem mudar a resposta. Em especial, não equivale automaticamente às teclas do navegador.

Auditoria: `python tools/audit_issd_shot_direction_sweep.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-direction-sweep-extended/trace.jsonl docs/issd-shot-direction-sweep.json`. Os 18 resultados também são conferidos por `node --test tools/test_native_shot_release_branch.mjs`. Próximo passo: testar outros estados e orientações e identificar a correspondência entre os comandos nativos e o estado da partida web antes de aplicar essa decisão. A ROM, o estado salvo e o rastro bruto permanecem locais.

#### Inicialização vertical do chute tipo 6

Na partida regular, a tabela de despachos `83:957D` direciona o tipo `6` para `83:95D0`. Depois de limitar o parâmetro `$0456` a `11`, essa rotina lê os words de velocidade vertical em `81:9EBF` e `81:9ED7`, e a aceleração vertical em `81:9EEF`, gravando-os respectivamente em `$0436/$0434` e `$0458`. Os offsets das tabelas na ROM sem cabeçalho são `$009EBF`, `$009ED7` e `$009EEF`; a rotina está em `$0195D0`.

Em três liberações naturais de tipo 6, com entradas direita e diagonais para a direita, os hooks na entrada e saída da inicialização confirmaram parâmetro `5`, velocidade inicial `$FFFB:4000` (**-4,75** em 16.16) e aceleração `$2400` (**0,140625** por atualização em unidades nativas). No ensaio de controle tipo 5 com parâmetro 5, a amostra ao fim do quadro da liberação registrou `$FFFE:8000` (**-1,5**) e aceleração `$1000` (**0,0625**). Os pontos de medição são diferentes, portanto a comparação demonstra os valores registrados, não uma calibração completa de trajetória, escala ou altura máxima.

`tools/native_shot_type6.mjs` lê as três tabelas da ROM local e reproduz a inicialização; os três valores observados foram comparados com a rotina e as tabelas. Os outros parâmetros são tradução estática ainda sem captura. Reprodução: `python tools/audit_issd_shot_type6_init.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-type6-init/trace.jsonl docs/issd-shot-type6-init.json` e `node --test tools/test_native_shot_type6.mjs`. Essa lógica ainda não altera o chute web: faltam a conversão de unidades, outros estados/direções e a validação do movimento completo. ROM, estado salvo e rastro bruto permanecem locais.

#### Voo do chute tipo 6 antes do primeiro impacto

Três replays naturais do mesmo estado, usando direita e as duas diagonais para a direita, acompanharam as instruções `83:941F`, `83:942E`, `83:882A`, `83:8863` e `83:8865` enquanto a bola estava livre e era do tipo `6`. Antes do primeiro impacto, foram verificadas **198 atualizações aéreas**, 66 por ensaio. Em cada uma, a ROM somou a aceleração à velocidade vertical e depois somou a nova velocidade à altura, em 16.16. A menor altura observada foi `-77,859375` unidades nativas nos três ensaios; esse sinal segue a convenção interna e não é uma altura convertida para a tela web.

O teste `node --test tools/test_native_shot_type6_flight.mjs` confronta as 198 amostras tanto com `advanceNativeAirborneHeight` quanto com a ordem de cálculo já utilizada por `advanceShotAirborne` na web, usando diretamente as unidades nativas na comparação. Essa equivalência cobre **somente a ordem da atualização aérea**; ela não valida a escala web, a escolha do tipo 6 no navegador, o quique, as colisões ou a duração total da trajetória. Não houve alteração da física da partida web nesta etapa.

Reprodução da auditoria: `python tools/audit_issd_shot_type6_flight.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-type6-flight/trace.jsonl docs/issd-shot-type6-flight.json`. Os três ensaios compartilham o mesmo jogador, estado e parâmetro, e usam comandos direcionais nativos; ROM, estado salvo e rastro bruto permanecem locais. Próximo passo: auditar o primeiro impacto tipo 6 e comparar a conversão de posição e tempo com a partida web antes de utilizar a seleção e a inicialização do tipo 6.

#### Primeiro quique do chute tipo 6

Em três novas execuções naturais do mesmo estado e das mesmas direções, foi instrumentado o primeiro impacto da bola tipo `6`: parâmetro `5`, clima `1` e flags iniciais `0`. A velocidade vertical de entrada na rotina de redução foi `$0004:AC00` em 16.16. Como o word inteiro era pelo menos `4`, `83:8941` selecionou o ramo de metade `83:895D`; em seguida `83:8883` inverteu o sinal. Para os vetores horizontais capturados, o ramo `83:89AF` reduziu o módulo de cada componente à soma de sua metade e seu quarto. A altura foi zerada, o parâmetro passou de `5` para `3` e a flag de quique passou a `1`. Os três casos usaram a mesma componente X negativa e três valores de Y, incluindo zero.

`observedType6ShotBounce` em `dist/native-ball-fixed.mjs` reproduz somente esses três estados exatos e rejeita outros valores; ele não altera a simulação da partida. A auditoria verifica as instruções da ROM, a ordem dos hooks e os valores antes e depois do impacto: `python tools/audit_issd_shot_type6_bounce.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-type6-bounce/trace.jsonl docs/issd-shot-type6-bounce.json`. Teste: `node --test tools/test_native_shot_type6_bounce.mjs`.

Os dados não estabelecem a restituição para outras cargas, climas, impactos subsequentes ou a escala do navegador. O ramo difere do quique tipo 5 observado anteriormente, que naquele impacto tomou o caminho de sete oitavos. Próximo passo: calibrar a passagem de coordenadas e tempo entre ROM e navegador e verificar cenários adicionais antes de incorporar qualquer um desses resultados à física jogável. A ROM, o estado salvo e os rastros brutos permanecem locais.

#### Comparação de tempo e altura com a web

Os três voos tipo 6 acima contêm 66 atualizações aéreas cada. Entre as atualizações consecutivas registradas, houve 55 ou 56 intervalos de um quadro e 9 ou 10 intervalos de dois quadros; do primeiro passo observado até o primeiro impacto transcorreram 75 ou 76 quadros do emulador. Esses intervalos descrevem os hooks capturados: ainda não foi identificada a causa dos quadros sem atualização, nem demonstrada uma cadência universal. A simulação web, por sua vez, usa passos fixos de 60 por segundo.

O diagnóstico foi atualizado para o código web atual: o chute alto planejado tem `vz=-2,8`, gravidade aproximada de `0,14`, pico livre aproximado de `26,6` no passo 19 e retorno ao solo no passo 39. Uma **projeção visual condicional**, que aplica a escala de célula `38/52` ao pico nativo tipo 6 de `77,859375`, resulta em aproximadamente `56,90` unidades web. A equivalência de altura nativa a pixel foi observada apenas em duas alturas de uma cena sintética, e a escala de célula não prova uma conversão física; além disso, ainda não se demonstrou que esse chute nativo e o chute alto web correspondem à mesma entrada ou força. Portanto esses números **não autorizam um multiplicador de velocidade ou altura**.

`node tools/audit_issd_native_web_scale.mjs` atualiza o diagnóstico anterior; `node tools/audit_issd_type6_web_comparison.mjs` produz `docs/issd-type6-web-comparison.json`; e `node --test tools/test_issd_type6_web_comparison.mjs` verifica a contagem dos intervalos e os parâmetros atuais do protótipo. O próximo passo é investigar os quadros nativos sem atualização e obter uma correspondência de entrada e escala validada, incluindo câmera e posição da bola, antes de recalibrar o jogo.

#### Quadros sem atualização durante o voo

Uma nova repetição dos três voos tipo 6 registrou o indicador `emu.islagged` do BizHawk ao fim de cada quadro, além dos hooks da bola. Nos **28 quadros sem atualização** entre o primeiro passo aéreo e o primeiro impacto — nove, dez e nove, respectivamente — o emulador indicou `lagged=true`, e os campos registrados de altura, velocidade vertical, tipo e posse permaneceram iguais aos do quadro anterior. Nas 198 atualizações observadas, o indicador correspondente foi `false`. A auditoria também confere o alinhamento entre o quadro registrado pelo hook e o quadro posterior a `frameadvance`.

Essa associação esclarece a captura, mas o indicador de lag, por si só, não demonstra a causa interna da ausência de atualização nem uma regra universal para a velocidade do jogo original. Os três ensaios compartilham estado inicial e parâmetro; não se deve introduzir pausas periódicas na simulação web com base neles. Reprodução: `python tools/audit_issd_type6_cadence.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/shot-type6-cadence/trace.jsonl docs/issd-shot-type6-cadence.json` e `node --test tools/test_issd_type6_cadence.mjs`. ROM, estado salvo e rastro bruto permanecem locais.

#### Chute no teste multiplayer

O teste online agora transmite o comando de chute em jogo aberto. A simulação da bola aplica a mesma ordem de voo já usada no modo local e a restituição provisória existente, sem considerar a bola como rolando ou disponível para posse terrestre enquanto sobe, inclusive no primeiro quadro após o quique. As saídas de campo continuam sendo verificadas antes da recuperação. Isso corrige a ausência de altura no teste online, mas não incorpora o tipo 6 nem valida a escala, restituição ou física completa contra a ROM.

`node --test dist/test-online-ball.mjs dist/test-throwin-receipt-integration.mjs` cobre voo, quique, recuperação e limites; `node tools/test-online-shot-browser.mjs` confirma a mesma bola aérea em dois navegadores, e os testes de movimento/passe e lateral online verificam regressões. A participação posterior dos companheiros é descrita na seção **Companheiros na partida multiplayer**; a ação completa dos goleiros continua pendente. Controles e limitações para jogadores estão em `docs/como-jogar-multiplayer.md`.

#### Goleiros no teste multiplayer

Goleiros não controlados agora usam o posicionamento provisório já empregado na partida local. Para chutes, o caminho da bola é comparado com o contato estimado do goleiro e com o instante da saída de campo: um contato anterior ou simultâneo à linha aplica a defesa; uma saída anterior mantém o evento de gol ou reinício. A defesa pode segurar ou desviar conforme o modelo local. Ao segurar, o controle da equipe passa para o goleiro, permitindo passar ou chutar; uma bola desviada continua sua trajetória aérea antes de se tornar recuperável no chão. A animação de mergulho é solicitada quando a composição de goleiro estiver disponível para a direção e aparência.

Os critérios de posicionamento, contato, defesa e rebote são aproximações web existentes, **não uma reconstrução validada da IA ou da física dos goleiros da ROM**. A reposição com as mãos e a disputa completa continuam pendentes. `node --test dist/test-online-goalkeeper.mjs dist/test-online-ball.mjs` verifica a ordem entre defesa e linha, posse e rebote. `node tools/test-online-shot-browser.mjs` exercita em dois navegadores o chute, a defesa segurada, a transferência de controle e o passe seguinte, verificando a sincronização.

#### Fluxo de períodos em partida aberta

Três replays isolados do mesmo estado de partida aberta foram usados para observar a transição quando o relógio chega a zero. Em todos, o relógio foi **alterado artificialmente** para um segundo ao iniciar cada período; no cenário de vantagem, o placar também foi alterado de `0–0` para `1–0`. Nos cenários empatados o placar permaneceu `0–0`. Pulsos automáticos de A navegaram as telas fora do campo; portanto as capturas não provam os tempos de espera nem quais confirmações seriam necessárias sem esses comandos.

Nos três cenários, a fase `$00A8 = 0` terminou em uma tela de estatísticas e depois em um menu de preparação da equipe. Após a continuação, o jogo inicializou o relógio em `05:00`, incrementou a fase para `1` e voltou ao campo com a posse pertencendo ao outro registro de equipe. A tela de estatísticas da fase seguinte apresentou as equipes em ordem invertida; isso indica uma troca na apresentação, mas a geometria completa e as regras de inversão de lado ainda precisam ser verificadas antes de aplicar a troca na web.

Com o placar sintético `1–0`, após o fim da fase `1` foi observada a tela de estatísticas e, em seguida, o menu principal. Com `0–0`, o jogo voltou ao campo nas fases `2` e `3`, ambas inicializadas em `03:00`; depois da fase `3`, a captura visual mostrou a tela de escolha da ordem de jogadores para pênaltis. Nos quatro períodos observados, os registros de equipe da posse inicial alternaram entre `$0E00` e `$0D00`. O mesmo trajeto empatado ocorreu ao testar os valores `1` e `0` em `$1E64`, mas esses dois ensaios de uma única configuração não estabelecem a semântica geral da opção de prorrogação.

`python tools/audit_issd_open_match_periods.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis docs/issd-open-match-periods.json` confere os bytes, as intervenções, os estados, as chamadas da rotina e os hashes das capturas; `node --test tools/test_issd_open_match_periods.mjs` verifica os registros gerados. As telas foram examinadas visualmente; ROM, estado salvo e imagens brutas permanecem locais. A transição web descrita adiante é provisória; a configuração de empate, o comportamento sem aceleração e sem pulsos automáticos e o fluxo completo de pênaltis ainda precisam de validação.

#### Companheiros na partida multiplayer

Os jogadores de linha não controlados agora usam no online a política provisória de formação e perseguição da bola já utilizada no jogo local. Os jogadores participam da resolução de contato, podem recuperar a bola e ser escolhidos como alvo de passe. Quando um companheiro recupera a posse, o controle da equipe passa para ele; o atleta anteriormente controlado deixa de receber os comandos. Goleiros continuam usando o tratamento próprio descrito acima.

A política é uma aproximação de jogabilidade, **não a IA original validada da ROM**; faltas, ações aéreas completas e demais regras ainda precisam de trabalho. `node --test dist/test-online-team-ai.mjs dist/test-human-actions.mjs dist/test-player-contact.mjs` verifica posicionamento, escolha de passe, recuperação e contato. `node tools/test-online-browser.mjs` exercita os dois navegadores, compara o estado de toda a equipe no mesmo quadro de simulação e confirma passe recebido com transferência de controle. Os testes de goleiro e lateral online também são executados como regressão.

#### Posições e troca de lados entre períodos

Uma captura adicional de partida aberta empatada, usando o mesmo estado salvo e relógios acelerados, registrou as posições dos 22 jogadores no início de cada período. Nas transições da fase `1` para `2` e de `2` para `3`, todas as coordenadas longitudinais observadas obedeceram a `x_novo = $0740 - x_anterior`. Os dois goleiros alternaram entre `x = $0010` e `x = $0730`. Dezoito atletas também satisfizeram `y_novo = $0280 - y_anterior`; quatro posições centrais não satisfizeram essa relação. Não há evidência suficiente para generalizar a regra vertical ou atribuir a diferença definitivamente à saída de bola. A primeira amostra da fase 0 ocorreu durante a partida e não foi utilizada nesta comparação.

As posições e exceções auditadas estão em `docs/issd-period-formations.json`. A captura usou pulsos automáticos de confirmação nos menus; não houve intervenção no placar ou nas opções, mas os relógios foram acelerados. Portanto, é evidência de um estado salvo e uma formação, não uma validação de todas as condições do jogo. A ROM, o estado salvo e o registro bruto continuam locais.

No navegador, `dist/match-sides.mjs` prepara a identificação do lado defendido e a reflexão longitudinal. Gols, reinícios pela linha de fundo, posição e contato dos goleiros e movimentação ofensiva da CPU online já aceitam o marcador `teamsSwapped`. A troca no intervalo foi ativada posteriormente, conforme descrito na seção de segundo tempo; detalhes de posicionamento nativo e reinícios continuam em investigação.

Reprodução da auditoria, com os arquivos locais de captura disponíveis: `python tools/audit_issd_period_formations.py <rom> analysis/open-period-v4-draw/trace.jsonl docs/issd-period-formations.json`. Os testes de `dist/test-match-sides.mjs` verificam as 44 posições capturadas e a atribuição de lados, gols, goleiros e alvo ofensivo com os lados invertidos.

Continuação: a seleção de chute da CPU, a escolha de passe, o alvo ofensivo da CPU local e o lançamento de chute agora também consultam o lado defendido. Os testes cobrem a direção do passe e a função real de lançamento com e sem inversão. São regras provisórias do protótipo web, não táticas extraídas da ROM. A transição automática foi adicionada posteriormente, como descrito na seção de segundo tempo.

A formação do protótipo web também foi preparada para refletir a posição longitudinal quando os lados forem invertidos, mantendo a coordenada lateral e o papel do atleta. A orientação inicial na saída passa a acompanhar o lado defendido, inclusive após um gol. Essa manutenção da coordenada lateral é apenas uma convenção provisória da formação web: a captura da ROM mostrou exceções e ainda não estabelece uma regra geral de posicionamento vertical. A transição automática de período foi adicionada posteriormente, ainda sem o fluxo completo de telas da ROM.

#### Segundo tempo no protótipo web

O primeiro tempo agora passa automaticamente ao segundo quando o relógio provisório chega a zero: o placar é preservado, os lados e formações são invertidos, o relógio reinicia conforme o tempo configurado e a equipe 1 executa a saída. O mesmo passo de simulação aplica a transição nos dois navegadores online; `tools/test-online-halftime-browser.mjs` verifica os dois clientes com o relógio artificialmente reduzido a um segundo. O teste altera o código apenas nas respostas servidas aos navegadores de teste, sem alterar dados da ROM.

Essa transição é uma solução jogável provisória. A ROM exibiu estatísticas e um menu de preparação entre os tempos; essas telas ainda não foram integradas. O fim do segundo tempo e a prorrogação foram tratados posteriormente; disputa de pênaltis e as regras completas de posicionamento e relógio continuam pendentes. A escolha da equipe 1 para a segunda saída alterna com a equipe 0 usada inicialmente pelo protótipo; a identidade das equipes da captura nativa exige cuidado ao comparar partidas diferentes.

#### Encerramento do tempo regulamentar na web

Quando o relógio provisório do segundo tempo chega a zero com vencedor, a partida para, preserva o placar e mostra o resultado. A prorrogação para partidas empatadas foi adicionada posteriormente, conforme descrito abaixo. No online, os clientes continuam trocando quadros para manter a sessão ativa, mas os comandos recebidos não alteram jogadores nem bola. O teste `node tools/test-online-fulltime-browser.mjs` acelera o relógio apenas nas respostas dos navegadores de teste e verifica o encerramento sincronizado, placar e imobilidade. Isso é um encerramento provisório do protótipo, não a reprodução das telas e decisões completas observadas na ROM.

#### Prorrogação no protótipo web

No fluxo de partida aberta, o empate ao fim do segundo tempo agora inicia dois períodos adicionais, alternando os lados e a equipe responsável pela saída. As durações vêm da tabela BCD `$81:E89B` disponível em `dist/data/issd-match-clock.json`: `01:00`, `03:00` e `03:00` para as três configurações de duração. A interface mostra o período atual. O placar é preservado entre as etapas; ao fim da segunda prorrogação, um empate informa que a disputa de pênaltis ainda não está disponível.

A decisão de entrar na prorrogação segue o percurso observado na captura de partida aberta empatada, inclusive nos dois valores experimentados para `$1E64`; a semântica geral da opção de prorrogação permanece não confirmada e não foi generalizada. A captura não demonstrou todas as condições de vitória durante a prorrogação, portanto completar ambos os períodos quando houver gol é uma política provisória da web. As telas intermediárias e os pênaltis também permanecem pendentes. `node --test dist/test-match-sides.mjs` verifica as transições e `node tools/test-online-fulltime-browser.mjs` percorre os quatro períodos em dois navegadores usando relógios reduzidos apenas durante o teste.

#### Consultas preliminares e resultados observados nos pênaltis

Uma nova auditoria do rastro já capturado separou, **nesse ensaio**, as consultas com página direta `$1500` das 20 consultas posteriores à execução dos lances, com outras páginas diretas. As 20 consultas posteriores alternaram os campos nativos de lado `0` e `2` e percorreram dez índices de rodada; os contadores passaram de `0–0` para `8–7`. Em 15 dessas consultas houve, no mesmo quadro, uma chamada à rotina de incremento partindo dos contadores anteriores; em cinco não houve incremento. Somente a última consulta posterior entrou no ramo de vencedor. Em contraste, seis entradas no mesmo ramo ocorreram nas consultas com página direta `$1500`, antes do fim observado da disputa. Isso reforça que detectar esse ramo isoladamente encerraria incorretamente uma disputa.

A correlação usa ordem, valores e quadros dos hooks de **uma única execução** com placar e relógio sintéticos e comandos automáticos. Os valores da página direta identificam essas amostras e não constituem um classificador geral de consultas; o instante exato de conclusão, os controles e o tratamento de todos os resultados seguem pendentes. O teste `node --test tools/test_native_penalty_decision.mjs` compara o modelo existente às 20 consultas posteriores, sem transformar consultas hipotéticas em gols. Reprodução: `python tools/audit_issd_penalty_attempt_sequence.py analysis/movement-progression-probe/world-penalty-observe/mode-hooks.jsonl docs/issd-penalty-attempt-sequence.json`. A ROM e o rastro bruto permanecem locais.

#### Caminho observado de resolução até a decisão

A leitura estática da ROM USA confirma que `8C:8DC1` aplica flags e chama `8C:9CE5`, que pode seguir para `8C:9D18`; `8C:9D83`, por sua vez, salva os contadores, consulta a decisão e os restaura ao retornar. Na captura instrumentada de pênaltis, as **20** passagens por `8C:8DC1` foram seguidas, no mesmo quadro e com a mesma página direta, lado, rodada e contadores, por uma consulta de `8C:9D18`. Em 15 passagens havia o ramo de gol e o incremento no mesmo quadro. Em três, a etapa diferida `8C:8E6F` ocorreu antes da passagem por `8C:8DC1`; na última delas a consulta posterior entrou no ramo de vencedor.

Isso identifica um caminho concreto para decidir depois da resolução observada, inclusive após essas três reações do goleiro. Não prova que todo chute ou defesa passe por ele, nem estabelece a equivalência das coordenadas da cena com as do jogo web. A verificação cruza a ROM local com os hooks de uma execução sintética; os dados de origem e a ROM permanecem locais. Reproduzir: `python tools/audit_issd_penalty_resolution_path.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-contact/mode-hooks.jsonl docs/issd-penalty-resolution-path.json`. `node --test tools/test_native_penalty_decision.mjs` compara as 20 observações ao modelo de decisão e à auditoria anterior.

#### Rotas sem incremento observadas na disputa

O cruzamento das auditorias de geometria, resolução e contato classificou os cinco resultados sem incremento dessa mesma sequência sintética: três passaram pela resolução diferida após contato identificado visualmente como defesa; uma amostra ultrapassou o limite do word nativo `+08` (`$FFFF`) e outra falhou no teste do word `+10` (`$FF90`). São descrições das comparações feitas pela rotina, sem atribuir ainda esquerda, direita ou altura em unidades da versão web. No último dos três contatos diferidos, a verificação posterior entrou no ramo de vencedor.

`nativePenaltyGoalGeometryReason` expõe agora qual comparação nativa falhou e mantém o retorno anterior de `nativePenaltyGoalGeometry`; o caminho diferido continua explicitamente fora desse modelo geométrico. Isso serve à análise e aos testes, não altera a partida web. `node --test tools/test_native_penalty_goal_geometry.mjs tools/test_native_penalty_deferred.mjs tools/test_native_penalty_decision.mjs` verifica as rotas e os limites. A junção reproduzível é `python tools/audit_issd_penalty_miss_paths.py docs/issd-penalty-goal-geometry.json docs/issd-penalty-resolution-path.json docs/issd-penalty-contact.json docs/issd-penalty-miss-paths.json`. A classificação cobre somente a execução e as repetições instrumentadas desses lances; não prova todas as formas de defesa ou erro.

#### Comando, vetor e resolução no mesmo ensaio

A auditoria `docs/issd-penalty-shot-chain.json` conecta oito cobranças de uma mesma execução instrumentada: word de entrada, índice calculado, tabela e vetor inicial lidos da ROM, quadro de resolução, posição nativa e placar. Seis seguiram pelo ramo de incremento e duas pela resolução diferida. Por exemplo, no quadro 8.332 o word `$0100`, variante `0` e flags `$1284` levaram ao índice `5` e ao vetor nativo `(440, -425, -745)`; a resolução ocorreu no quadro 8.366. No quadro 10.252, a mesma combinação inicial terminou pela rota diferida no quadro 10.316, após contato observado: o vetor inicial sozinho não determina se haverá gol.

A auditoria valida os bytes da ROM USA, associa as ocorrências por quadro, objeto, lado e rodada e verifica os vetores nas tabelas. É uma execução sintética com comandos automáticos, não um mapeamento universal de botões para direções visuais nem uma física de pênaltis pronta para a web. Os dados da ROM e o rastro permanecem locais. Reproduzir: `python tools/audit_issd_penalty_shot_chain.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-shot-vector/mode-hooks.jsonl docs/issd-penalty-shot-chain.json`. Teste: `node --test tools/test_native_penalty_shot_vector.mjs`.

#### Bola de pênalti: posição horizontal na captura de tela

Três gravações isoladas da cena de pênaltis, com placar e relógio sintéticos, foram confrontadas com a lista de desenho, os dados OAM/VRAM/CGRAM e as capturas de tela. A auditoria selecionou os quadros em que havia, no mesmo número de quadro, posição interna do objeto `$0700` e uma única parte OAM `8×8` associada a ele na lista do quadro anterior; a parte também precisou ter os 32 pixels opacos coincidentes com a imagem. Nas sete amostras selecionadas, o centro horizontal dessa parte (`x OAM + 4`) coincidiu com `+08` do objeto em seis. Na outra, o centro ficou dois pixels à direita. Há exemplos capturados com posições internas `69`, `128` e `186`.

Essa é uma correspondência experimental para **essa parte gráfica e essas amostras**, não uma conversão geral nem prova da causa da diferença de dois pixels: a sincronização das listas, a amostragem do objeto e o movimento ainda devem ser examinados. A posição vertical da tela também depende de outros fatores e segue sem calibração. O objeto `$0700` aparece no contexto de resolução dos pênaltis em cada gravação, mas a identificação e a prioridade dos sprites não devem ser generalizadas para outros objetos ou poses. Nenhuma física foi alterada na web.

Reprodução: `python tools/audit_issd_penalty_ball_screen_x.py analysis/movement-progression-probe docs/issd-penalty-ball-screen-x.json`; os arquivos brutos e imagens permanecem locais. `node --test tools/test_penalty_screen_x.mjs tools/test_native_penalty_shot_vector.mjs` verifica o relatório e os vetores. O resultado registra também as amostras disponíveis que passaram pelo filtro, o desvio individual e os hashes das imagens, sem distribuir seus pixels.

#### Projeção vertical da bola na cena de pênaltis

A rotina geral de desenho `80:9539`, conferida no offset `$001539` da ROM USA, prepara as bases de uma parte usando aritmética de 16 bits: `x8 = +08 - 4` e `y8 = +0C + +10 - 4`; também prepara bases deslocadas por mais quatro unidades para outra dimensão de parte. A montagem posterior soma deslocamentos do descritor e aplica condições de visibilidade. A função experimental `tools/native_oam_projection.mjs` reproduz somente essas bases, sem presumir a posição final do sprite.

Uma nova execução isolada de partida empatada, com relógio e placar sintéticos, registrou `+08`, `+0C` e `+10` do objeto em cada chamada da lista de desenho, além de 40 quadros de OAM/VRAM/CGRAM e capturas de tela. Em 20 quadros havia uma parte de bola `8×8` com seus 32 pixels opacos coincidentes com a imagem. Para cada um deles, a lista de dois quadros antes forneceu `x OAM = x8` e `y OAM = y8 - 3`, em aritmética de byte. As listas de um, três e quatro quadros antes também foram examinadas e apresentaram outros desvios; todos os candidatos compatíveis constam no relatório.

Esse resultado sugeria uma sincronização de dois quadros e um deslocamento adicional para **essa parte e essa execução**; a seção seguinte investiga a origem no descritor em novas capturas. Ainda não é uma conversão universal para todas as animações, tamanhos ou partidas. Não foi aplicado ao jogo web. Reprodução da auditoria da captura local: `python tools/audit_issd_penalty_ball_projection_y.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/penalty-projection-y-v2 docs/issd-penalty-ball-projection-y.json`. Testes: `node --test tools/test_native_oam_projection.mjs tools/test_penalty_screen_x.mjs`. A ROM, os registros brutos e as imagens permanecem locais.

#### Deslocamento do descritor em duas entradas direcionais

Duas novas reproduções isoladas da disputa, com placar e relógio sintéticos, enviaram respectivamente `Left` e `Right` aos dois controles. A instrumentação leu os deslocamentos do descritor durante a rotina de desenho normal: para a parte `8×8` da bola, observou `$0000` em X e `$FFFD` (−3) em Y. A ROM foi conferida nos offsets `$001896` e `$001924`, correspondentes aos caminhos que somam deslocamentos às bases preparadas por `80:9539`. O modelo experimental `nativeOamProjectionPart` traduz essa soma para os caminhos não espelhados de 8 e 16 unidades, sem substituir recorte ou prioridade.

Nas partes de 8 unidades, a comparação com a lista de desenho de dois quadros antes reproduziu ambas as coordenadas OAM em **28 de 28** imagens selecionadas no ensaio `Left` e **29 de 29** no ensaio `Right`; cada parte passou também pela comparação dos 32 pixels opacos com a tela. Uma candidata de quatro quadros antes também coincidiu em cada ensaio, logo a coincidência não prova a sincronização em todos os quadros. A entrada foi enviada aos dois controles: os rótulos dos ensaios não estabelecem isoladamente qual controle ou direção visual gerou cada resultado. Outros tamanhos, caminhos espelhados e o comportamento completo da PPU permanecem pendentes, e o modelo não foi aplicado à partida web.

Reprodução: `python tools/audit_issd_penalty_directional_projection.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/penalty-projection-Left-v3 analysis/movement-progression-probe/penalty-projection-Right-v3 docs/issd-penalty-directional-projection.json`; testes: `node --test tools/test_native_oam_projection.mjs tools/test_penalty_screen_x.mjs`. ROM, capturas de tela e registros brutos permanecem locais.

#### Projeção da bola de 16×16 na cena de pênaltis

As mesmas duas reproduções direcionais permitiram examinar a parte maior da bola, usando o caminho normal de `80:9924`. Para o trecho selecionado, o descritor apresentou deslocamentos `$0000` em X e `$FFFC` (−4) em Y. Nas **seis imagens** selecionadas da reprodução `Left` e nas **cinco** da reprodução `Right`, as coordenadas calculadas com esses valores e a lista de desenho de dois quadros antes coincidiram com OAM; os **68 pixels opacos** de cada parte coincidiram com a respectiva imagem. Os três tiles observados foram `$40`, `$42` e `$44`.

O filtro exige uma candidata de dois quadros antes, parte `16×16`, os tiles e a correspondência integral dos pixels; o relatório também guarda outras defasagens candidatas nos mesmos quadros. As entradas direcionais foram enviadas aos dois controles, e as gravações usaram placar e relógio sintéticos. O resultado valida essas amostras do caminho normal; não cobre partes espelhadas, outras aparências ou prioridade geral da PPU e ainda não altera a versão web.

Reprodução: `python tools/audit_issd_penalty_large_ball_projection.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/penalty-projection-Left-v3 analysis/movement-progression-probe/penalty-projection-Right-v3 docs/issd-penalty-large-ball-projection.json`. Teste: `node --test tools/test_native_oam_projection.mjs`. ROM, imagens e registros brutos permanecem locais.

#### Prévia local da trajetória da bola de pênalti

O laboratório de animação agora inclui uma prévia da trajetória da bola junto às prévias do goleiro; ela foi posteriormente ampliada para mostrar os dois juntos, como descrito adiante. As duas amostras reproduzem as posições OAM e os pixels efetivamente verificados nos ensaios direcionais; cada uma contém 39 quadros validados de um trecho de 40. O primeiro quadro, sem associação segura, fica vazio e recebe um aviso, sem interpolação. A seleção identifica o comando aplicado aos dois controles, não uma direção universal da cobrança. A prévia é uma inspeção da captura, não uma simulação jogável de pênalti.

O exportador confere hashes, os 32 ou 68 pixels opacos com a imagem correspondente e as posições OAM antes de gerar os arquivos locais: `python tools/export_issd_penalty_ball_preview.py docs/issd-penalty-directional-projection.json docs/issd-penalty-large-ball-projection.json analysis/movement-progression-probe dist/assets/issd`. O PNG e o JSON gerados são ignorados pelo Git e precisam ser regenerados onde as capturas locais existirem; a ROM original permanece inalterada e fora da distribuição. `node tools/test-penalty-ball-lab-browser.mjs` verifica as duas amostras, os quadros indisponíveis, reprodução e ausência dos arquivos locais.

#### Quadros intermediários da bola de pênalti

A análise dos quadros ausentes identificou uma terceira imagem da bola, com tiles `$46`, `$47` e `$48` e **52 pixels opacos**. Foram validadas cinco amostras em cada reprodução direcional: todas coincidem com a captura de tela e com as coordenadas do descritor `8×8` na lista de desenho de dois quadros antes. Esses dez quadros foram incorporados à prévia local, que agora apresenta 39 dos 40 quadros em cada direção; o primeiro continua pendente, pois o registro anterior necessário não está disponível.

O auditor dos tamanhos maiores aceita agora `--profile intermediate` para reproduzir essa verificação; seu perfil padrão continua reproduzindo o relatório `16×16` anterior sem alterações. Com os arquivos locais, executar `python tools/audit_issd_penalty_large_ball_projection.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/penalty-projection-Left-v3 analysis/movement-progression-probe/penalty-projection-Right-v3 docs/issd-penalty-intermediate-ball-projection.json --profile intermediate` e depois o exportador da prévia descrito acima. Os testes verificam os pixels exibidos no laboratório e a projeção. Como antes, são amostras sintéticas de uma cena, sem validação de todas as direções e eventos da partida.

#### Bola e goleiro sincronizados no laboratório

A prévia **Pênalti · bola e goleiro capturados** combina agora as duas camadas do mesmo quadro e da mesma gravação. As posições respeitam as coordenadas OAM observadas; o controle **Goleiro** permite ocultar a camada para examinar somente a bola. O trecho tem 40 quadros, com 39 quadros validados da bola em cada amostra; o goleiro tem 39 quadros na captura `Left` e 40 na `Right`. Os quadros sem associação segura não são preenchidos por estimativa.

O exportador do goleiro reutiliza a auditoria de pixels e checa que ambas as camadas pertencem ao mesmo registro gráfico. As posições são capturadas, mas a prioridade completa entre sprites e cenário não foi reconstruída: a prévia exibe o goleiro inteiro e pode diferir da imagem original onde havia sobreposição. A partida de pênaltis continua não integrada à web.

Para regenerar a camada local do goleiro, executar `python tools/export_issd_penalty_scene_preview.py analysis/movement-progression-probe dist/assets/issd`, além do exportador da bola descrito na seção anterior. Os dois PNGs e o manifesto gerados são ignorados pelo Git; ROM e capturas originais continuam locais. `node tools/test-penalty-ball-lab-browser.mjs` verifica a reprodução das duas camadas, a opção de ocultar o goleiro e o funcionamento sem os arquivos opcionais.

#### Contagem da disputa preparada para a web

`dist/penalty-shootout.mjs` reúne a tradução já auditada de `8C:9D18` e um adaptador de contagem para duas equipes. O adaptador recebe **somente resultados de cobranças concluídas**, alterna o cobrador, registra o placar e consulta a decisão nativa após cada resultado. A equipe que inicia é um parâmetro do protótipo; sua correspondência com a seleção de cobradores e os campos internos da ROM ainda precisa ser validada. O módulo não interpreta consultas hipotéticas como cobranças e não detecta sozinho gol, defesa ou fim de animação.

O teste `node --test dist/test-penalty-shootout.mjs tools/test_native_penalty_decision.mjs` percorre todos os placares alcançáveis nas primeiras cinco cobranças de cada lado e compara a decisão com a quantidade de cobranças restantes; também verifica alternância, morte súbita, vencedor antecipado, estado imutável e a sequência capturada de 20 cobranças terminada em `8–7`. Essa correspondência dos cálculos não prova que o mapeamento entre equipes, controles e eventos da cena original seja completo. A contagem está preparada, mas a disputa de pênaltis **ainda não está ligada ao fluxo da partida**: faltam a cena, a cobrança, a defesa e a identificação segura de cada resultado no jogo web.

#### Ciclo preparado de cada cobrança

`dist/penalty-session.mjs` acrescenta ao placar um ciclo determinístico do protótipo: preparação (`aim`), cobrança iniciada (`flight`), resultado recebido (`result`) e continuidade ou encerramento (`finished`). O placar só muda quando o chamador entrega explicitamente o resultado de uma cobrança em andamento; eventos duplicados, com identificador de cobrança incorreto, fora de ordem, de outra equipe ou anteriores ao lançamento são rejeitados ao aplicar a transição ao estado atual. A continuidade após o resultado é separada para permitir futuramente a apresentação da cena antes da próxima cobrança.

A tradução dos words e índices nativos foi compartilhada em `dist/penalty-direction.mjs`, preservando os modelos de investigação em `tools`. Eles recebem valores nativos: a associação com botões do navegador e direções de tela ainda não foi comprovada. `node --test dist/test-penalty-session.mjs dist/test-penalty-shootout.mjs tools/test_native_penalty_direction.mjs tools/test_native_penalty_shot_direction.mjs tools/test_native_penalty_shot_vector.mjs` verifica as transições, a rejeição de eventos inválidos e a reprodução dos índices e resultados das oito cobranças de `docs/issd-penalty-shot-chain.json`, inclusive as duas resoluções diferidas. O modelo não determina o contato, a defesa nem o término do chute; o fluxo visual e a disputa em partida continuam pendentes.

#### Passo livre da bola na cena de pênaltis

`dist/penalty-free-flight.mjs` traduz o passo livre de `8C:9F73` e a soma vertical de `8C:9FB9` em aritmética de 24 bits: primeiro soma cada velocidade à posição correspondente e depois soma a gravidade à velocidade vertical. A gravidade é recebida por parâmetro; na execução analisada seu valor observado foi `$20`. A função não decide contato com goleiro ou chão, quique, parada ou fim da cobrança.

A auditoria `docs/issd-penalty-free-flight.json` seleciona pares consecutivos antes da resolução das oito cobranças capturadas. **284 pares** satisfizeram as somas dos words inferiores de posição, a manutenção das velocidades horizontais e a soma da gravidade na velocidade vertical de 24 bits. Outros **oito pares divergentes foram mantidos no relatório como excluídos**, sem presumir sua causa. Como o instrumento não registrou os bytes superiores das posições nesses pares, eles não foram validados contra a captura; o teste exercita diferentes valores artificiais desses bytes apenas para conferir a aritmética modular.

Reprodução: `python tools/audit_issd_penalty_free_flight.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-shot-vector/mode-hooks.jsonl docs/issd-penalty-free-flight.json`. `node --test dist/test-penalty-free-flight.mjs dist/test-penalty-session.mjs tools/test_native_penalty_bounce.mjs tools/test_native_penalty_shot_vector.mjs` verifica o passo e as amostras. Esse componente ainda não está conectado à cena web: o tratamento dos pares divergentes, colisões, controles e conversão de unidades continua necessário. ROM e registro bruto permanecem locais.

#### Atrito, quique e contato nos oito pares divergentes

A auditoria `docs/issd-penalty-flight-differences.json` correlaciona os oito pares excluídos da amostra de trajetória livre com uma repetição instrumentada que possui o mesmo registro de comandos. Dois pares apresentaram alteração horizontal de oito unidades compatível com `8C:9FF9`; quatro apresentaram essa alteração e também passaram pelo hook de contato com o chão `8C:9FD2` na repetição. Os outros dois coincidiram com a cadeia de contato de objetos: o objeto selecionado no quadro anterior apontava para a bola, e a ação de contato apontava para esse objeto intermediário. A associação dos dois últimos não modela por si só o resultado completo da defesa.

`dist/penalty-ground-motion.mjs` traduz o passo observado de atrito e quique em aritmética de 24 bits, com as decisões de aplicar atrito em cada eixo e de reconhecer o contato fornecidas explicitamente pelo chamador. A função não detecta essas condições nem resolve contato com o goleiro; no ramo de quique, limita-se ao domínio não negativo observado. A auditoria infere a aplicação de atrito pelos valores anteriores e posteriores, pois seus ramos específicos não foram instrumentados. Os bytes superiores das posições continuam não registrados, e essa física pertence à cena de pênaltis, não necessariamente à partida regular.

Reprodução: `python tools/audit_issd_penalty_flight_differences.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-shot-vector analysis/movement-progression-probe/world-penalty-ground-contact docs/issd-penalty-free-flight.json docs/issd-penalty-flight-differences.json`. `node --test dist/test-penalty-ground-motion.mjs dist/test-penalty-free-flight.mjs tools/test_native_penalty_bounce.mjs` verifica os seis pares de atrito/quique e mantém os dois contatos fora do modelo. A ROM e os rastros brutos permanecem locais; a disputa ainda não está conectada à partida web.

#### Condições nativas de atrito, quique e parada

Uma nova reprodução isolada instrumentou os oito quadros divergentes anteriores, registrando posições e velocidades completas de 24 bits antes e depois de `8C:9FA7`. Após o deslocamento, a rotina examina o word de altura `+10`: se negativo, não chama o atrito; se não negativo, `8C:9FF9` testa os words de posição `+0C` e `+08` para aplicar ou não o atrito em cada componente horizontal. Depois da gravidade, uma altura positiva não nula entra no ramo de quique. A rotina de parada `8C:A056` é chamada por scripts específicos, incluindo `8C:8E25` e `8C:8E58`, portanto sua execução continua explícita no modelo.

`advanceNativePenaltyMotion` traduz essas condições usando o estado completo e exige que o chamador informe se a rotina de parada foi chamada. Na captura, os **oito** estados de saída de movimento, incluindo **quatro** quiques, coincidiram com o modelo; em **dois** quadros, o estado após a chamada de parada também coincidiu. Nos dois quadros com contato entre objetos, o passo individual de movimento foi confirmado antes da alteração externa: o modelo não reproduz nem detecta essa colisão. O quique continua limitado ao domínio não negativo observado.

A captura usou partida e relógio sintéticos e instrumentou apenas os oito quadros selecionados. Reproduzir a auditoria com `python tools/audit_issd_penalty_ground_gates.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/penalty-ground-gates docs/issd-penalty-ground-gates.json`; testes: `node --test dist/test-penalty-ground-motion.mjs dist/test-penalty-free-flight.mjs`. ROM e rastros brutos continuam locais. Essa tradução ainda não foi ligada à cena web nem prova que a física da partida regular seja a mesma.

#### Resposta nativa ao contato na cena de pênaltis

A rotina `8C:A500`, chamada no caminho de contato `8C:950A`, usa o objeto ligado ao contato para selecionar o alvo e outro objeto indicado por `$1702` como fonte de movimento. No trecho auditado, ela reposiciona o word vertical do alvo para o word do objeto ligado mais quatro, preserva o byte fracionário, zera a velocidade `+32` de 24 bits e soma à velocidade `+28` do alvo a velocidade correspondente da fonte. Para `+2B`, subtrai a velocidade da fonte, executa uma rotação do word inferior e a inversão descrita pelas instruções de 65C816.

Uma captura isolada registrou a entrada e a saída da rotina nos dois contatos anteriormente identificados. Ambos usaram os mesmos valores numéricos de movimento, embora os endereços dos objetos auxiliares fossem trocados: a velocidade `+2B` do alvo era `23`, a da fonte `160`, e a saída foi `325`; `+28` passou de `440` para `952`, `+32` ficou zero e a posição capturada passou de `27688` para `27176`. A saída confirma que, nesse caso, não basta substituir as operações nativas por uma divisão e inversão genéricas. O bit de carry produzido por `ROR` permanece relevante para o `ADC` posterior; os casos artificiais de fronteira no teste verificam a tradução das instruções, não são capturas adicionais.

`dist/penalty-contact-response.mjs` reproduz esse trecho em palavras nativas, recebendo os objetos já selecionados; não detecta colisão, não seleciona os objetos e não cobre todas as reações ou rebotes. Reproduzir: `python tools/audit_issd_penalty_contact_response.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/penalty-contact-response docs/issd-penalty-flight-differences.json docs/issd-penalty-contact-response.json`. Testes: `node --test dist/test-penalty-contact-response.mjs dist/test-penalty-ground-motion.mjs`. A execução usou relógio, placar e comandos sintéticos; ROM e rastros permanecem locais. O modelo ainda não foi conectado à partida web.

#### Comparação de contato preparada para a cena web

`dist/penalty-hitbox.mjs` compartilha com as ferramentas de investigação a tradução da comparação de áreas `8C:A375`, preservando aritmética de bytes, espelhamento e leitura de registros de quatro bytes. A seleção recebe o deslocamento nativo do descritor; não atribui nome de animação nem direção de tela ao valor. A função separada `nativePenaltyContactDisposition` traduz os testes estáticos de `8C:94C6`: as flags `$0060` bloqueiam o caminho; após uma comparação positiva, quando `$0100` está ligado, apenas os índices nativos `1`, `2` e `3` selecionam a reação. Seleção de contato não significa, por si só, que uma defesa terminou.

O exportador `tools/export_issd_penalty_hitbox_tables.py` confere os bytes e extrai localmente as 16 tabelas da ROM USA. A última entrada mantém o byte adjacente lido pelo laço original quando o limite não é múltiplo de quatro. O teste com o arquivo local reproduz os **oito** contatos e não contatos amostrados na auditoria de seletores; testes de fronteira e das flags verificam a tradução estática. São dados de uma execução sintética, sem cobertura completa de poses e controles; detecção de objetos, conversão de coordenadas, animação e integração ao jogo continuam pendentes.

Para gerar o arquivo local ignorado pelo Git: `python tools/export_issd_penalty_hitbox_tables.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' docs/issd-penalty-selector.json dist/assets/issd/penalty-hitbox-tables-local.json docs/issd-penalty-hitbox-local-export.json`. Testes: `node --test dist/test-penalty-hitbox.mjs tools/test_native_penalty_hitbox.mjs dist/test-penalty-contact-response.mjs`. A ROM original permanece inalterada e fora da distribuição.

#### Sequência de seleção e resposta de contato

`dist/penalty-contact-sequence.mjs` conecta as traduções já auditadas: consulta a tabela pelo seletor nativo, compara as áreas e aplica os bloqueios de `8C:94C6`. Uma comparação selecionada cria uma ação pendente; a resposta de `8C:950A` é aplicada separadamente em um quadro posterior, usando os objetos e flags fornecidos pelo chamador. Se o bit `$0020` estiver ligado no momento da ação, ela é cancelada; caso contrário, a rotina liga `$0800`, limpa `$0100` e aplica o modelo de `8C:A500`. O intervalo entre seleção e ação é uma regra do adaptador web baseada nesses exemplos, não uma prova de duração universal na ROM. A função não marca gol, defesa concluída nem resultado da cobrança.

A auditoria cruzou os hooks de comparação e seleção de uma disputa sintética com a captura separada da resposta dos mesmos dois lances: em ambos, a seleção ocorreu um quadro antes da ação; os seletores, objetos ligados, flags e valores de resposta coincidiram. `node --test dist/test-penalty-contact-sequence.mjs dist/test-penalty-hitbox.mjs dist/test-penalty-contact-response.mjs` verifica também bloqueios, comparação negativa e cancelamento. A verificação dos dois casos capturados requer as tabelas locais geradas pelo exportador descrito acima; sem elas, somente esse teste é pulado.

Reprodução: `python tools/audit_issd_penalty_contact_chain.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-shot-vector/mode-hooks.jsonl docs/issd-penalty-contact-response.json analysis/movement-progression-probe/penalty-contact-response/response.jsonl dist/assets/issd/penalty-hitbox-tables-local.json docs/issd-penalty-contact-chain.json`. O modelo ainda depende da identificação dos objetos e de coordenadas nativas; não está conectado à cena da partida web. ROM, tabelas extraídas e rastros permanecem locais.

#### Resolução diferida após o contato

`dist/penalty-deferred.mjs` compartilha a tradução de `8C:8E62..8E87` com as ferramentas de investigação. O ciclo `advanceSelectedPenaltyDeferred` acrescenta essa verificação à ação de contato preparada para a web: recebe o estado nativo **depois** das rotinas anteriores de movimento e parada, mantém o temporizador entre verificações e só libera a etapa seguinte quando ocorre o término pelo temporizador ou pela condição dos campos zerados. Ao liberar, limpa `$0800`; isso não registra gol, defesa nem resultado da cobrança. A escolha de executar a rotina e a atualização física anterior continuam a cargo da cena, ainda não integrada.

Uma nova reprodução sintética instrumentou os valores imediatamente anteriores às verificações em dois contatos já analisados. Foram **39 verificações consecutivas por contato**; em ambos, o temporizador terminou e a flag foi limpa sem mudança nos contadores. Os testes também confrontam três finalizações anteriormente capturadas pela condição de campos zerados. A sequência completa de detecção, ação e espera é verificada com `node --test dist/test-penalty-contact-sequence.mjs tools/test_native_penalty_deferred.mjs dist/test-penalty-session.mjs`; a parte que usa as tabelas extraídas localmente é pulada caso elas não existam.

Reprodução da auditoria: `python tools/audit_issd_penalty_deferred_checks.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/penalty-deferred-checks docs/issd-penalty-contact-chain.json docs/issd-penalty-deferred-checks.json`. O ensaio cobre dois contatos e não estabelece todas as formas de conclusão ou a conversão para a tela. ROM e rastros permanecem locais.

#### Da resolução nativa ao placar preparado

`dist/penalty-resolution.mjs` conecta a geometria nativa de `8C:8D79` e a espera de contato ao ciclo e à contagem preparados da disputa. Quando o teste geométrico ainda não é aplicável, mantém a cobrança em andamento sem alterar o placar. Quando a passagem direta é resolvida, registra gol apenas no ramo correspondente; quando uma resolução diferida previamente identificada chega ao fim, registra a cobrança sem incremento de gol. O adaptador exige equipe, identificador e tempo compatíveis com a cobrança em andamento para rejeitar eventos antigos. A decisão de qual objeto e qual rota usar ainda pertence à cena chamadora.

Uma auditoria ligou as **oito cobranças** de `docs/issd-penalty-shot-chain.json` aos eventos de resolução e aos dois conjuntos de verificações diferidas. O teste `node --test dist/test-penalty-resolution.mjs dist/test-penalty-contact-sequence.mjs dist/test-penalty-session.mjs tools/test_native_penalty_goal_geometry.mjs` reproduz essa sequência até o placar capturado de `2–4`; inclui também verificações de espera, saída da área e eventos atrasados. A parte que compara os dois contatos exige as tabelas locais de áreas e é pulada se elas não estiverem disponíveis.

A auditoria pode ser reproduzida com `python tools/audit_issd_penalty_native_outcomes.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' analysis/movement-progression-probe/world-penalty-shot-vector/mode-hooks.jsonl docs/issd-penalty-shot-chain.json docs/issd-penalty-deferred-checks.json docs/issd-penalty-native-outcomes.json`. Ela cobre uma disputa sintética e um replay instrumentado; não prova todas as rotas de pênalti, nem mapeia as coordenadas e os comandos para a interface de jogo. A disputa ainda não está conectada à partida web. ROM e registros brutos permanecem locais.

#### Prévia do placar capturado no laboratório

A sequência de oito cobranças pode ser percorrida no laboratório de animação, na seção de goleiros. A prévia utiliza `dist/penalty-capture-replay.mjs` para aplicar a sessão de pênaltis e a resolução nativa aos dados observados, inclusive as 39 verificações em cada um dos dois contatos diferidos. O placar vai de 1–0 a 2–4; a interface não apresenta esses contatos como defesas confirmadas nem como animação correspondente. Os dados compactos de `dist/data/issd-penalty-replay.json` são gerados por `python tools/build_penalty_replay.py` a partir dos relatórios `issd-penalty-native-outcomes.json`, `issd-penalty-deferred-checks.json` e `issd-penalty-contact-chain.json`. A captura foi sintética e não substitui uma cobrança interativa. `node --test dist/test-penalty-capture-replay.mjs dist/test-penalty-resolution.mjs` verifica o placar, as esperas e a rejeição de dados inconsistentes. A cena jogável, os controles e a conversão de coordenadas permanecem pendentes.

#### Projeção da bola de pênalti no navegador

A rotina não espelhada de projeção `80:9539`, `80:9896` e `80:9924` foi disponibilizada ao navegador em `dist/native-oam-projection.mjs`; as ferramentas usam a mesma implementação. Na prévia **Pênalti · bola e goleiro capturados**, a opção **Projeção calculada** destaca a posição calculada a partir dos dados internos e do descritor do quadro correspondente. A identificação da captura é conferida por hash, e nenhuma caixa é desenhada se a posição ou o tamanho não coincidir com a imagem validada. Os 78 quadros estão confrontados com suas coordenadas OAM por `node --test dist/test-penalty-projection-samples.mjs tools/test_native_oam_projection.mjs`.

`python tools/build_penalty_projection_samples.py` produz `dist/data/issd-penalty-projection-samples.json` a partir dos três relatórios de projeção auditados e dos índices das capturas locais, após conferir seus hashes. Os dados não incluem a ROM nem imagens. Essas amostras usam a lista de desenho de dois quadros antes; a defasagem, caminhos espelhados, recorte e prioridade não estão generalizados. A projeção não fornece controle, física completa nem cena de pênaltis jogável.

#### Do voo da bola à posição exibida no pênalti

A auditoria `tools/audit_issd_penalty_motion_projection.py` associou as capturas gráficas direcionais aos hooks de movimento do mesmo objeto `$0700`. Nas duas gravações sintéticas, a amostra do movimento no quadro seguinte ao da lista de desenho tem os bytes de posição correspondentes ao objeto daquela lista. Dos 78 quadros de imagem validados, **74** também coincidem com um passo de voo livre (`8C:9F73` e `8C:9FB9`) seguido da projeção OAM não espelhada (`80:9539`, `80:9896` e `80:9924`). Em quatro pares houve divergência de posição ou de velocidade: eles foram excluídos do cálculo de voo, sem atribuir a divergência a uma causa. A defasagem observada é restrita às capturas e não estabelece uma regra universal de sincronização.

`dist/penalty-motion-projection.mjs` encadeia as funções de movimento e projeção já auditadas. O laboratório mostra quando esse cálculo coincide com a imagem do quadro selecionado; os quadros excluídos não são interpolados. Os hooks capturaram apenas os 16 bits inferiores das posições, portanto a validação da projeção compara somente os bytes OAM e não recupera os bytes superiores desconhecidos. `docs/issd-penalty-motion-projection.json` registra amostras e hashes; sua cópia compacta em `dist/data` alimenta a prévia. Reproduzir com `python tools/audit_issd_penalty_motion_projection.py` e testar com `node --test dist/test-penalty-motion-projection.mjs dist/test-penalty-projection-samples.mjs dist/test-penalty-free-flight.mjs`. As capturas brutas, a ROM e suas imagens continuam locais. Colisões, goleiro, controles e a ligação à cena jogável ainda precisam de validação.

#### Pares de movimento antes excluídos: gol e quique

A auditoria `tools/audit_issd_penalty_motion_exceptions.py` associou os quatro pares excluídos da seção anterior aos eventos das mesmas gravações. Em cada direção, um par tem a atualização de placar no mesmo quadro e, no hook seguinte, as duas velocidades horizontais estão zeradas; a posição e a velocidade vertical coincidem com o passo de voo. A coincidência temporal não prova isoladamente qual rotina zerou as velocidades. O outro par tem um evento de contato com o chão: a altura é reduzida à fração e a velocidade vertical resultante corresponde a `-floor((velocidade + gravidade)/2)`, com velocidades horizontais nulas nas duas amostras.

`dist/penalty-motion-projection.mjs` agora oferece também a projeção do quique **somente com velocidades horizontais nulas**, domínio destes exemplos; a escolha do ramo continua responsabilidade do chamador. A prévia identifica os quadros de gol e quique da captura, sem chamá-los de voo livre. A auditoria gera `docs/issd-penalty-motion-exceptions.json` e a cópia compacta usada pelo navegador. Reproduzir: `python tools/audit_issd_penalty_motion_exceptions.py`; testar: `node --test dist/test-penalty-motion-exceptions.mjs dist/test-penalty-motion-projection.mjs dist/test-penalty-ground-motion.mjs`. A imagem e as palavras inferiores das posições foram verificadas; os bytes superiores não capturados e a seleção geral dos ramos ainda não foram estabelecidos. Os dois ensaios usaram placar e relógio sintéticos e os dois controles direcionados.

#### Placar associado à cena capturada de pênalti

A auditoria `tools/audit_issd_penalty_scene_score.py` vinculou os três lançamentos anteriores à cena de cada uma das duas capturas direcionais aos respectivos eventos de resolução e contadores. A captura `Left` registra `0–0`, `0–1`, `1–1`; a `Right` registra `1–0`, `1–1`, `2–1`. O lance sem gol em `Left` é apresentado somente como resultado observado, sem classificá-lo como defesa ou erro específico. O terceiro lance de cada captura coincide com o registro de gol associado ao quadro da bola.

`dist/penalty-scene-score.mjs` reconstrói a sequência com o modelo de disputa; os gols diretos passam pela verificação nativa de posição e o resultado sem gol é fornecido pela observação registrada. A prévia **Pênalti · bola e goleiro capturados** mostra o placar antes ou depois do gol com base na associação da imagem da bola à lista de desenho de dois quadros antes. Isso não comprova que o placar original aparece no mesmo quadro da imagem. Foram mantidos os hashes para associar cada sequência à captura correta; os dados e limitações estão em `docs/issd-penalty-scene-score.json` e na cópia compacta em `dist/data`. Reproduzir: `python tools/audit_issd_penalty_scene_score.py`; testar: `node --test dist/test-penalty-scene-score.mjs dist/test-penalty-motion-exceptions.mjs dist/test-penalty-session.mjs`. As duas gravações usaram relógio e placar de partida sintéticos e comandos direcionais em ambos os controles. A cena interativa, os controles e o tempo visual do placar seguem pendentes.

#### Continuação após a resolução do pênalti

A rotina `8C:8DF1..8E24` foi conferida nos bytes do offset `$060DF1` da ROM USA. Ela encaminha o objeto para `8C:8E30` se a flag `$0800` estiver ligada ou se os words `+10` e `+2B` forem ambos zero. Caso contrário, escolhe `8C:8E25`; nesse caminho, se a flag `$0020` estiver ligada, as escritas sobrepostas em `+28/+29` e `+32/+33` zeram os três bytes das duas velocidades horizontais. Isso explica o comportamento compatível com a parada vista depois de gols, mas a decisão usa a flag e os campos fornecidos à rotina, não apenas o fato de ter havido gol.

`dist/penalty-post-crossing.mjs` traduz essa decisão de forma isolada: recebe o estado no ponto de entrada e não decide gol, contato ou alterações de flag. `tools/audit_issd_penalty_post_crossing.py` confronta 13 registros de gol em três execuções sintéticas com o movimento do quadro seguinte e confere os bytes da ROM. Os 13 registros têm velocidade horizontal nula no hook seguinte e são compatíveis com a regra ao usar a flag desse hook; a entrada `8C:8DF1` não foi instrumentada, e as execuções contêm cenários repetidos. A prévia das duas cenas no laboratório também mostra essa compatibilidade, sem afirmar que a flag de entrada foi observada diretamente. Os demais resultados, a ordem completa entre objetos e a integração à disputa jogável seguem pendentes.

Reprodução: `python tools/audit_issd_penalty_post_crossing.py` e `python tools/audit_issd_penalty_motion_exceptions.py`; testes: `node --test dist/test-penalty-post-crossing.mjs dist/test-penalty-motion-exceptions.mjs dist/test-penalty-resolution.mjs`. Relatório: `docs/issd-penalty-post-crossing.json`. ROM e registros brutos permanecem locais.

#### Trajetória contínua nos trechos de pênalti

`dist/penalty-motion-replay.mjs` encadeia a partir de um único estado inicial o movimento dos 39 quadros disponíveis em cada uma das duas capturas direcionais: voo livre, continuação após o registro de gol e quique. A cada passo são conferidos os words inferiores de posição, as velocidades completas e a projeção OAM contra a amostra seguinte; a reprodução é rejeitada se houver lacuna, divergência ou captura com hash diferente. O primeiro dos 40 quadros não possui associação validada e permanece ausente.

A opção **Trajetória contínua calculada** na prévia de pênalti desenha os pixels capturados da bola nas posições calculadas por essa sequência. Ela usa os ramos observados no registro e, após o gol, a flag observada no hook seguinte; não determina automaticamente colisões, entradas ou o momento de escolher cada ramo. As imagens são os quadros capturados, não uma nova animação de jogadores. Os bytes superiores das posições iniciais não foram registrados: a comparação é limitada aos words inferiores e às coordenadas OAM em byte. As capturas possuem intervenções sintéticas de placar e relógio, e ambos os controles receberam direção. Testes: `node --test dist/test-penalty-motion-replay.mjs dist/test-penalty-motion-projection.mjs dist/test-penalty-motion-exceptions.mjs dist/test-penalty-post-crossing.mjs`. A disputa jogável e seus controles permanecem pendentes.

#### Do vetor inicial ao trecho contínuo

A auditoria `tools/audit_issd_penalty_launch_replay.py` associou o comando nativo e a variante do terceiro chute em cada gravação direcional ao vetor inicial lido das tabelas da ROM USA (`$63D7C`, `$63D8B`, `$63D95`, `$63D9F` e `$63DA9`; decodificação em `$00DDD8`). A gravação `Left` usa o word `$0200`, índice 9 e vetor `(-440, -425, -745)`; a `Right` usa `$0100`, índice 5 e `(440, -425, -745)`. Em ambos, a gravidade observada é `$20`. O modelo alcança o início do trecho visual após dez e onze atualizações, respectivamente, conferindo cada hook intermediário antes de continuar pelos 39 quadros da seção anterior sem reiniciar o estado.

A opção de trajetória contínua do laboratório passa agora a iniciar pelo vetor observado, com checagem de direção e compatibilidade de hash. Os quadros anteriores ao trecho continuam sem imagem correspondente e não são apresentados como animação capturada. Os eventos de gol e quique ainda são fornecidos pelas gravações, e o mapeamento de botões do navegador para words nativos não foi estabelecido. As capturas têm placar e relógio sintéticos e comandos nos dois controles. Os hooks só registraram os words inferiores das posições; o relatório não recupera seus bytes superiores. Reproduzir: `python tools/audit_issd_penalty_launch_replay.py`; testes: `node --test dist/test-penalty-motion-replay.mjs dist/test-penalty-motion-exceptions.mjs tools/test_native_penalty_shot_vector.mjs`. Dados auditados em `docs/issd-penalty-launch-replay.json`; ROM, imagens e registros brutos permanecem locais.

#### Vetores iniciais selecionáveis no navegador

`tools/extract_issd_penalty_vectors.py` valida o hash da ROM USA e extrai localmente as três variantes, cinco posições da tabela e as duas opções do bit `$0010` para `dist/assets/issd/penalty-shot-vectors-local.json`. O manifesto fica ignorado pelo Git, assim como a ROM. `dist/penalty-shot-vector.mjs` recebe esses dados e aplica a decodificação de `dist/penalty-direction.mjs`, produzindo o vetor e o índice; não associa os words a botões do navegador ou direções visuais, e não escolhe variante, colisão ou resultado. Quando as tabelas locais estão disponíveis, a prévia contínua também compara seus vetores com os das capturas antes de habilitar a reprodução.

O laboratório oferece seleção de word interno, variante e flag para inspecionar os valores calculados. Reproduzir a extração com `python tools/extract_issd_penalty_vectors.py 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' dist/assets/issd/penalty-shot-vectors-local.json`. `node --test dist/test-penalty-shot-vector.mjs tools/test_native_penalty_shot_vector.mjs dist/test-penalty-motion-replay.mjs` compara as três variantes, cinco estados de flags e 256 valores do byte de entrada com a leitura direta da ROM; o teste da ROM é pulado quando os arquivos locais não existem. Os valores de tabelas não comprovam por si a trajetória inteira nem a relação com controles visuais; a disputa interativa permanece pendente.

#### Proteção da captura de comandos de pênalti

Uma tentativa isolada em BizHawk 2.11.1 mostrou que os valores `mode1=6`, `mode2=12` e `phase=9` não identificam a disputa por si só: a tela de configuração de controles produziu **46 amostras** com essa combinação, sem qualquer chamada ao decodificador de chute `8C:9E44`. A execução foi encerrada sem atribuir essas amostras a uma cobrança. As primeiras tentativas também usaram uma configuração de núcleo diferente da usada nas capturas históricas; uma repetição com confirmações sintéticas adicionais igualmente alcançou a tela de configuração. Nenhuma dessas tentativas estabelece os controles de pênalti.

`tools/automate_issd_probe.lua` agora aceita também `Up` e `Down` e só ativa o direcionamento experimental depois de observar a execução de `8C:9E44` dentro do contexto de fase; ao sair desse contexto, desarma a indicação. Isso deixa deliberadamente o primeiro chute sem a direção experimental. A execução negativa com o novo bloqueio registrou as 46 amostras ambíguas sem enviar `Up` nem registrar o decodificador. O relatório `docs/issd-penalty-scene-gate.json` também documenta uma captura positiva **histórica**, anterior à mudança, que executou o decodificador antes das amostras de direção; ela não testa diretamente o novo bloqueio em uma disputa real. Falta uma nova captura positiva e o mapeamento de controles. A rotina não foi aplicada ao jogo web.

Reprodução da auditoria local: `python tools/audit_issd_penalty_scene_gate.py`. O caso negativo usa relógio e placar sintéticos e registra apenas amostras periódicas; capturas brutas e ROM permanecem locais. Os ensaios interrompidos não são usados para inferir comportamento dos jogadores ou do goleiro.

#### Direção para cima em controles isolados

Duas execuções ocultas em BizHawk 2.11.1 com núcleo BSNESv115+ alcançaram a disputa e confirmaram o novo bloqueio experimental: o decodificador `8C:9E44` foi observado no quadro 8332 antes do envio contínuo de `Up` ao controle escolhido. O primeiro chute antecede a ativação do bloqueio. Cada execução registrou quatro chutes; os respectivos words, índices e vetores foram confrontados com as tabelas da ROM USA em `docs/issd-penalty-isolated-up.json`.

No terceiro chute observado, a execução com `Up` no controle 1 registrou o word `$0800`; com `Up` apenas no controle 2 registrou `$0000`. Ambos decodificaram o índice 7 e o mesmo vetor nativo `(0, -385, -850)`. Isso descreve esse lance e não determina o papel universal de cada controle, o efeito de outras direções ou a correspondência visual do chute. As amostras periódicas não comprovam o estado dos botões em todos os quadros, e os dois ensaios usaram placar e relógio sintéticos, confirmações de menu e pulsos periódicos de `A` durante a partida para sair de interrupções. A opção `ISSD_AUTO_FAST_UNSTICK=1` registra essa intervenção explicitamente e permanece desativada por padrão.

Uma execução com Snes9x chegou visualmente à tela de pênaltis, mas não registrou os hooks necessários para a comparação; ela não foi usada como prova de direção. As duas execuções aceitas usaram o núcleo da captura histórica e foram encerradas após o ensaio. Reproduzir a auditoria local: `python tools/audit_issd_penalty_isolated_up.py`; testes: `node --test tools/test_penalty_isolated_up.mjs tools/test_native_penalty_shot_direction.mjs dist/test-penalty-shot-vector.mjs` e `python tools/test_issd_auto_probe.py`. ROM, imagens e registros brutos permanecem locais.

#### Direções horizontais em controles isolados

Quatro execuções ocultas, com o bloqueio pelo decodificador, testaram `Left` e `Right` separadamente em cada controle. Em cada execução foram registradas quatro cobranças; o primeiro chute antecede o bloqueio. No terceiro chute, com o lado nativo 0 cobrando, `Left` no controle 1 produziu word `$0200`, índice 9 e vetor `(-440, -425, -745)`; `Right` produziu `$0100`, índice 5 e `(440, -425, -745)`. Com a mesma direção aplicada apenas ao controle 2, o word do terceiro chute foi `$0000` e o vetor `(0, -385, -850)`. O ensaio de `Up` no controle 1, descrito na seção anterior, registrou `$0800` e o mesmo vetor central nesse lance.

`dist/penalty-observed-input.mjs` disponibiliza somente esses três comandos individuais e a entrada neutra observada, sem combinar botões nem escolher automaticamente o controle. As opções correspondentes do laboratório usam essa função e são identificadas como observações limitadas. As capturas não estabelecem o papel dos controles em todos os lances, a relação universal com a imagem ou a seleção da variante; também não comprovam o momento exato de todas as teclas, pois o driver amostra a cada dez quadros. Placar e relógio foram sintéticos, houve confirmações de menu e pulsos de `A` durante a partida; esses fatos e todos os chutes constam em `docs/issd-penalty-isolated-horizontal.json`.

Reprodução local: `python tools/audit_issd_penalty_isolated_horizontal.py`. Testes: `node --test tools/test_penalty_observed_input.mjs tools/test_penalty_isolated_up.mjs dist/test-penalty-shot-vector.mjs`. ROM, imagens e registros brutos permanecem locais. A função ainda não está conectada à disputa jogável.

#### Retomada isolada e oito direções da cobrança

A automação pode salvar um estado local após observar o primeiro decodificador de pênalti, usando `ISSD_AUTO_PENALTY_STATE_OUTPUT`; ela registra o quadro salvo e não altera a ROM. `tools/automate_issd_penalty_replay.lua` carrega esse estado em outra instância, segura uma direção no controle escolhido, envia pulsos periódicos de `A` aos dois controles e registra os words mantidos a cada quadro. O estado e as capturas ficam em `analysis/`, fora do Git. A geração do estado usou relógio e placar sintéticos, confirmações de menu e `A` periódico durante a partida.

De um mesmo estado salvo, nove ensaios com o controle 1 (neutro e oito direções) e um com `Left` no controle 2 alcançaram o mesmo chute do lado nativo 0, rodada 1, no quadro 9292. O driver registrou os controles após o avanço desse quadro, enquanto o hook de chute executou dentro dele. As correspondências observadas, com a variante 0, são:

| Direção no controle 1 | Word de chute | Índice | Vetor inicial nativo |
| --- | --- | --- | --- |
| Neutro | `$0000` | 7 | `(0, -385, -850)` |
| Esquerda | `$0200` | 9 | `(-440, -425, -745)` |
| Direita | `$0100` | 5 | `(440, -425, -745)` |
| Cima | `$0800` | 7 | `(0, -385, -850)` |
| Baixo | `$0400` | 7 | `(0, -385, -850)` |
| Cima + esquerda | `$0A00` | 8 | `(-265, -400, -825)` |
| Cima + direita | `$0900` | 6 | `(265, -400, -825)` |
| Baixo + esquerda | `$0600` | 9 | `(-440, -425, -745)` |
| Baixo + direita | `$0500` | 5 | `(440, -425, -745)` |

Com `Left` apenas no controle 2, esse chute teve word `$0000` e vetor central. As entradas e os vetores constam em `docs/issd-penalty-direction-replay.json`, com hashes dos rastros e do estado; `tools/audit_issd_penalty_direction_replay.py` confere os valores da ROM e os registros dos dois controles no quadro do chute. O mapeamento parcial em `dist/penalty-observed-input.mjs` e as opções do laboratório foram ampliados para as oito direções. Isso **não estabelece** a direção visual, o comportamento do goleiro, a escolha de controles em outras situações ou outras variantes; o estado salvo contém o histórico de uma única disputa sintética. Reprodução da auditoria local: `python tools/audit_issd_penalty_direction_replay.py`; testes: `node --test tools/test_penalty_observed_input.mjs dist/test-penalty-shot-vector.mjs dist/test-penalty-motion-replay.mjs`. A disputa interativa na web segue pendente.

#### Direção associada ao goleiro em ensaio sintético

O modo WORLD SERIES usado para gerar o estado não permitiu confirmar normalmente a opção de dois jogadores no menu. Para isolar uma hipótese, `tools/automate_issd_penalty_replay.lua` oferece a intervenção opcional `ISSD_PENALTY_REPLAY_PLAYERS_OVERRIDE=4`: após carregar o estado local, escreve `4` em `$11E6` e registra no log o valor anterior `0`, o novo valor e a natureza sintética da alteração. Isso **não garante** que os demais campos de uma partida naturalmente configurada para dois humanos tenham sido inicializados corretamente. O script também permite até duas janelas explícitas de oito quadros para a ação `A` do controle 2, registradas separadamente; fora delas, o controle 1 continua recebendo pulsos periódicos de `A`.

Em três repetições do mesmo estado, com ação do controle 2 nas janelas 955 e 1455 e direção neutra, esquerda ou direita, o chute do lado nativo 0 na rodada 1 ocorreu no quadro 9772 com word `$0000`. O decodificador associado ao goleiro ocorreu no quadro 9787: neutro + ação produziu word `$0080`, base 2 e índice final 7; esquerda + ação, `$0280`, base 4 e índice 9; direita + ação, `$0180`, base 0 e índice 5. A rotina intermediária `8C:A249` preservou a base nesses três exemplos. Os seletores registrados foram `28→20→22` no caso neutro e `28→30→14→16→10` em ambos os casos horizontais; eles são valores internos e não comprovam por si a aparência gráfica ou o resultado de defesa. O driver registrou as teclas no quadro seguinte ao hook.

Os bytes de `8C:A0A3` e `8C:A0D5` foram conferidos na ROM USA. `dist/penalty-keeper-direction.mjs` traduz apenas a adição de 5 quando o bit `$0080` está ligado, recebendo explicitamente o resultado da rotina intermediária; não inventa a decisão da CPU, a direção de tela ou a animação completa. O laboratório mostra os três índices sob a condição observada de a rotina intermediária preservar a base. O relatório `docs/issd-penalty-keeper-synthetic-input.json` registra os três ensaios e seus limites. Reproduzir: `python tools/audit_issd_penalty_keeper_synthetic_input.py`; testes: `node --test dist/test-penalty-keeper-direction.mjs tools/test_native_penalty_direction.mjs`. Estado salvo, ROM, imagens e registros brutos permanecem locais. A reprodução natural com dois humanos, outras direções e a integração ao jogo web seguem pendentes.

#### Movimento gráfico do goleiro nos comandos sintéticos

Duas repetições do estado local usaram `tools/capture_issd_penalty_keeper_replay.lua` para registrar os gráficos quando, no chute do lado 0 e rodada 1, o seletor associado ao goleiro percorreu `28→30→14→16→10`. A configuração de jogadores foi alterada sinteticamente de 0 para 4 após carregar o estado; `A` foi aplicado em duas janelas ao controle 2, junto com `Left` ou `Right`, e houve pulsos periódicos no controle 1. Isso não substitui uma partida naturalmente configurada com dois humanos.

O exportador `tools/export_issd_penalty_keeper_synthetic.py` usou a lista de desenho, OAM, VRAM, CGRAM e capturas da mesma execução. Em cada direção, **39 dos 40 quadros** tiveram peças identificadas e pixels coincidentes com a imagem ou explicados pela sobreposição de outro sprite. O primeiro quadro não teve associação segura e não é exibido. As peças da captura `Right` apresentaram espelhamento horizontal; o compositor aplica o atributo observado, sem inventar uma pose. Sobreposição explicada não comprova toda a prioridade da PPU, e os trechos não comprovam animação completa, outras aparências ou defesa bem-sucedida.

A seção **Pênaltis · movimento do goleiro em ensaio sintético** do laboratório permite alternar os dois trechos, reproduzi-los e examinar cada quadro. Imagens e manifesto gerados em `dist/assets/issd/penalty-keeper-synthetic-*-local.png` e `penalty-keeper-synthetic-local.json` são ignorados pelo Git, assim como a ROM e os arquivos brutos. O relatório versionado `docs/issd-penalty-keeper-synthetic-visual.json` mantém hashes e evidências sem conter os pixels. Para regenerar: `python tools/export_issd_penalty_keeper_synthetic.py analysis/movement-progression-probe dist/assets/issd docs/issd-penalty-keeper-synthetic-visual.json`. Teste visual automatizado: `node tools/test-penalty-keeper-synthetic-browser.mjs`. A aplicação à partida, a confirmação natural com dois humanos e a continuação completa seguem pendentes.

#### Prévia interativa do voo livre do pênalti

`dist/penalty-free-flight-preview.mjs` combina as entradas observadas, os vetores extraídos localmente, um passo de voo nativo e a projeção OAM para produzir um diagrama no laboratório. O estado inicial (`x=$008000`, `y=$009400`, `z=0`), a variante 0, as flags `$1284` e a gravidade `$20` vêm das duas cobranças sintéticas descritas acima; os bytes superiores das posições não foram capturados e o diagrama usa zero como aproximação inicial. O cálculo para na primeira entrada no teste geométrico, em contato com o chão ainda não processado ou no limite de quadros. Ele não calcula colisão com goleiro ou objetos, gol, defesa, placar nem a escolha das condições de uma cobrança geral.

Nas duas direções horizontais usadas como referência, o cálculo de voo livre chegou após **34 passos** aos mesmos words registrados no cruzamento: `(69, 91, $FFE3)` e `(186, 91, $FFE3)`. As demais opções usam os vetores correspondentes das tabelas locais, porém suas trajetórias completas não foram validadas visualmente. A seção **Pênalti · trajetória interativa de voo livre** permite escolher entre as oito entradas ou, com o diagrama focado, usar as setas e `A`; o ponto e a linha são uma visualização do cálculo, não sprites do jogo. A associação dos comandos foi observada em um contexto específico e permanece parcial. O modelo não está conectado à partida.

Testes: `node --test dist/test-penalty-free-flight-preview.mjs dist/test-penalty-motion-replay.mjs` e `node tools/test-penalty-free-flight-browser.mjs`, incluindo controles e ausência das tabelas locais. A ROM e `dist/assets/issd/penalty-shot-vectors-local.json` permanecem fora do Git.

#### Matriz sintética de contato entre chute e goleiro

Nove repetições do mesmo estado local combinaram chute do controle 1 à esquerda, ao centro ou à direita com reação do controle 2 à esquerda, ao centro ou à direita. As direções foram aplicadas a partir do passo 1420; houve duas janelas de `A` no controle 2 e `A` periódico no controle 1. Após carregar o estado, `$11E6` foi alterado sinteticamente de 0 para 4; o restante da inicialização de uma partida natural de dois jogadores não foi comprovado. Os botões foram registrados após o avanço do quadro seguinte ao hook de direção.

No lance do lado nativo 0, rodada 1, as três combinações de mesma direção produziram uma comparação de áreas positiva, seleção de contato e resolução diferida sem incremento no placar. As outras seis seguiram pelo ramo de gol, incrementando o placar observado de `1–0` para `2–0`. Esses são **resultados das nove capturas**, não uma regra de que direções iguais sempre defendem: não foram cobertas outras alturas, posições, atributos, tempos, equipes, comportamento de CPU ou estados naturais de dois humanos. O contato e a ausência de incremento não identificam, por si, o tipo de defesa ou a continuação visual completa.

`tools/audit_issd_penalty_contact_grid.py` associa cada word e amostra de controle ao chute, às chamadas de colisão, ao evento posterior e ao placar, conferindo as três áreas com os bytes e as tabelas da ROM USA. `dist/penalty-contact-observed.mjs` oferece somente consulta aos nove casos registrados; se as tabelas locais estiverem disponíveis, também verifica os três contatos com `dist/penalty-contact-sequence.mjs`. A seção **Pênaltis · comparação de contato capturado** do laboratório permite examinar a matriz. Sem as tabelas locais, o resultado gravado continua visível, identificado como não conferido no navegador. Não há ligação dessa matriz como predição da partida web.

Reprodução: `python tools/audit_issd_penalty_contact_grid.py`; testes: `node --test dist/test-penalty-contact-observed.mjs dist/test-penalty-contact-sequence.mjs` e `node tools/test-penalty-contact-browser.mjs`. Relatório: `docs/issd-penalty-contact-grid.json`; cópia compacta em `dist/data/issd-penalty-contact-grid.json`. ROM, tabelas extraídas, estado salvo e registros brutos permanecem locais.

#### Sequência de verificações de contato na cobrança

A opção `ISSD_PENALTY_COLLISION_ALL=1` de `tools/probe_issd_mode_records.lua` registra todas as chamadas de comparação de áreas, incluindo as negativas; por padrão continua o registro reduzido anterior. Seis repetições da matriz sintética anterior registraram **81 chamadas** para o par de objetos observado: 78 negativas e três positivas. As sequências contêm, respectivamente, 9, 12 e 14 verificações nos três casos com contato e 18, 10 e 18 nos três casos sem contato. Lacunas de quadros não foram interpretadas como verificações negativas.

`tools/audit_issd_penalty_contact_timeline.py` confronta cada chamada com a rotina e as áreas da ROM USA e gera `docs/issd-penalty-contact-timeline.json` e sua cópia compacta em `dist/data`. `dist/penalty-contact-timeline.mjs` permite percorrer somente as chamadas registradas e, quando as tabelas extraídas localmente estão disponíveis, recalcula cada resultado no navegador. O controle **Verificação registrada** foi adicionado à comparação no laboratório; três das nove combinações ainda não têm sequência completa e são identificadas como não capturadas. Uma chamada positiva não determina sozinha defesa, resultado final ou comportamento em outra situação.

As seis execuções usam o mesmo estado sintético, a alteração de `$11E6` de 0 para 4 e os comandos programados da matriz; não comprovam configuração natural de dois humanos, coordenadas de tela ou a escolha das caixas em uma partida arbitrária. Reprodução: `python tools/audit_issd_penalty_contact_timeline.py`; testes: `node --test dist/test-penalty-contact-timeline.mjs dist/test-penalty-contact-observed.mjs` e `node tools/test-penalty-contact-browser.mjs`. ROM, áreas extraídas, estado salvo e rastros brutos permanecem locais. A detecção ainda não está ligada à disputa jogável.

#### Voo calculado até as verificações de contato

A auditoria da sequência de contato foi ampliada para acompanhar o objeto da bola `$0700` desde o vetor inicial de cada uma das seis cobranças. Nos **81 testes de área**, o passo de voo calculado reproduziu os words inferiores de posição registrados no hook seguinte, e os bytes de posição coincidiram com a bola usada pela comparação. As velocidades completas também coincidiram nos hooks examinados. Essa relação de quadros foi observada nessas capturas; não estabelece sincronização universal nem o comportamento depois da resposta ao contato.

`dist/penalty-contact-timeline.mjs` agora inicia no vetor observado, avança o voo até cada chamada registrada e confere os words inferiores antes de testar a área com as tabelas locais. Ele interrompe a sequência após um contato e não cria verificações nos quadros em que não houve chamada registrada. O laboratório mostra um diagrama das coordenadas internas: amarelo para a bola calculada e azul para a posição registrada do objeto do goleiro. O diagrama não usa a câmera ou os sprites da partida e não representa uma caixa visual de colisão. Os bytes superiores das posições iniciais não foram registrados; apenas os words inferiores e os bytes das chamadas foram confrontados.

As seis sequências continuam pertencendo ao mesmo estado sintético com `$11E6` alterado de 0 para 4. O cálculo usa a posição e o seletor do goleiro **registrados**, portanto ainda não seleciona movimento de goleiro nem determina colisões em cobranças arbitrárias. Reprodução: `python tools/audit_issd_penalty_contact_timeline.py`; testes: `node --test dist/test-penalty-contact-timeline.mjs` e `node tools/test-penalty-contact-browser.mjs`. A física e a disputa interativas ainda não foram ligadas à partida web.

### Pênaltis: rotina de movimento do objeto do goleiro

A instrumentação do objeto associado ao goleiro identificou a inicialização em `8C:A0A3` e o movimento em `8C:A125–A1B5`, incluindo a parada em `8C:A056`. Na ROM USA sem cabeçalho, as tabelas de velocidade vertical, velocidade horizontal e impulso de salto ficam respectivamente em `0x63E03`, `0x63E0D` e `0x63E21`; a auditoria confere também os bytes das duas rotinas. Nas três direções ensaiadas, a velocidade horizontal inicial é -512, 0 ou 512, e o impulso armazenado é -512, -768 ou -512. Esses valores pertencem à representação interna e não equivalem diretamente a pixels da tela.

O modelo `dist/penalty-keeper-motion.mjs` reproduz a atualização de posição, gravidade, desaceleração e parada dessa rotina. Em três repetições instrumentadas, suas saídas coincidem com **107 chamadas** observadas, incluindo os três sentidos. A auditoria `python tools/audit_issd_penalty_keeper_motion.py` verifica as instruções e tabelas da ROM e gera `docs/issd-penalty-keeper-motion.json` e a versão compacta em `dist/data`; `node --test dist/test-penalty-keeper-motion.mjs` confronta o modelo JavaScript com os registros.

As repetições partem do mesmo estado sintético com `$11E6` alterado de 0 para 4. Cada chamada foi validada individualmente: as condições do objeto associado e o instante em que o roteiro aplica o impulso de salto ainda são entradas externas, e a relação completa com a animação e as colisões permanece pendente. O modelo ainda não controla o goleiro na partida web; não comprova comportamento em todas as situações nem uma partida natural com dois jogadores. A ROM, o estado salvo e os rastros brutos permanecem locais.

Nas três combinações em que chutador e goleiro escolheram a mesma direção, foi possível relacionar duas execuções independentes do mesmo cenário sintético: o resultado da chamada de movimento no quadro de contato corresponde à posição usada pela verificação de contato registrada. São **26 verificações** calculadas assim (8 à esquerda, 5 ao centro e 13 à direita); as demais 55 das seis sequências continuam usando posições registradas, inclusive quadros anteriores ao início do movimento e combinações sem captura correspondente. O laboratório informa a origem da posição em cada quadro e conserva o registro se os dados de movimento não estiverem disponíveis. A comparação exige coincidência exata dos bytes de posição; ela não determina quando aplicar o impulso nem estende o comportamento a cobranças arbitrárias. Testes: `node --test dist/test-penalty-contact-timeline.mjs dist/test-penalty-keeper-motion.mjs` e `node tools/test-penalty-contact-browser.mjs`.

A comparação foi posteriormente ampliada às três sequências com direções diferentes para chute e goleiro. Outras 31 posições calculadas coincidem com seus registros: 11 em esquerda/centro, 9 em centro/esquerda e 11 em direita/centro. Assim, das 81 verificações das seis sequências, **57 usam posição calculada e 24 usam posição registrada**. Cada posição calculada precisa coincidir exatamente com a captura daquela verificação; uma divergência interrompe a comparação, sem fabricar um resultado. As três combinações sem sequência completa continuam indisponíveis e essa coincidência não generaliza o movimento para outros lances.

As 24 posições restantes ocorrem depois da inicialização registrada e antes da primeira chamada de movimento observada. Em todas elas, a posição registrada na verificação coincide com a posição inicial da captura independente do goleiro. O laboratório agora distingue essa situação como **posição inicial confirmada**; ela continua sendo uma comparação de registros, não um cálculo do movimento entre quadros. Caso uma posição não coincida, o laboratório conserva a posição registrada sem classificá-la como inicial. A auditoria de movimento passou a registrar também o quadro da inicialização; os intervalos sem chamadas permanecem não observados.

### Continuidade do salto do goleiro

Comparando a saída de cada chamada com a entrada da seguinte, nas duas capturas laterais a única mudança externa encontrada foi na velocidade vertical: de zero para o impulso armazenado (`-512`) entre os quadros 9798 e 9799. Na captura central, a primeira chamada registrada ocorre no quadro 9795 e já recebe o impulso armazenado (`-768`); os registros disponíveis não mostram a instrução que o aplicou. Esses números de quadro são específicos do estado salvo e do roteiro sintético, não são temporizações gerais do jogo.

`dist/penalty-keeper-replay.mjs` permite agora calcular continuamente as três sequências a partir do estado inicial, desde que o chamador forneça explicitamente os quadros de impulso observados e os estados do objeto associado. As 107 chamadas coincidem integralmente com as entradas e saídas capturadas; o teste também rejeita impulso ausente, atrasado, duplicado e lacuna de quadro. Reprodução: `node --test dist/test-penalty-keeper-replay.mjs dist/test-penalty-keeper-motion.mjs`. A tentativa de registrar a instrução de escrita em uma execução isolada não produziu uma captura completa; a origem do comando de salto e o acionamento automático para outros lances permanecem pendentes. Não se deve usar esses quadros fixos como lógica da partida web.

A auditoria `python tools/audit_issd_penalty_keeper_motion.py` também registra os impulsos como diferenças **observadas** entre estados consecutivos e rejeita mudanças inesperadas. O comparador de contato do laboratório calcula a sequência inteira do goleiro a partir do estado inicial e desses impulsos, conferindo os estados intermediários antes de usar as 57 posições relacionadas aos contatos. Os quadros do impulso e as condições do objeto associado ainda vêm das capturas; trata-se de uma reprodução verificável, não de uma decisão dinâmica do goleiro. Os demais contatos mantêm as posições registradas. Testes adicionais: `node --test dist/test-penalty-contact-timeline.mjs` e `node tools/test-penalty-contact-browser.mjs`.

### Condição da ROM para aplicar o impulso do goleiro

O desassemblador identifica a rotina de estado `8C:944C`; seus bytes foram conferidos na ROM USA sem cabeçalho no offset `0x6144C`. Enquanto o bit `$0008` das flags do objeto ligado estiver ativo, o estado permanece aguardando e segue para a atualização de movimento. Quando esse bit não está ativo, a rotina verifica o bit `$0008` do próprio goleiro: se estiver ativo, copia os três bytes de `+20` para a velocidade vertical `+2B` e limpa os dois bytes inferiores de `+20`. Em seguida define o próximo estado como `8C:946C`. Esse tratamento preserva o byte superior do impulso armazenado, como fazem as instruções originais.

Nas duas capturas laterais, o bit `$0008` do objeto ligado estava ativo na atualização anterior ao salto e deixou de estar ativo na atualização com o impulso; na central, a primeira atualização registrada já o apresenta desligado. `dist/penalty-keeper-jump.mjs` traduz a condição e `replayPenaltyKeeperWithGate` a usa com as flags registradas para reproduzir continuamente as 107 atualizações, sem informar o quadro de salto ao modelo. A comparação de contato do laboratório passou a usar essa reprodução. A rotina é consistente com os estados registrados, mas sua execução não foi capturada diretamente: a origem e o momento da mudança de flags continuam pendentes, assim como a aplicação à partida web.

Auditoria: `python tools/audit_issd_penalty_keeper_jump.py` e `python tools/audit_issd_penalty_keeper_motion.py`; relatório: `docs/issd-penalty-keeper-jump.json`. Testes: `node --test dist/test-penalty-keeper-jump.mjs dist/test-penalty-keeper-replay.mjs dist/test-penalty-keeper-motion.mjs dist/test-penalty-contact-timeline.mjs` e `node tools/test-penalty-contact-browser.mjs`. As três capturas usam o mesmo cenário sintético; ROM, estado e rastros brutos permanecem locais.

### Animação lateral e liberação do salto

Na rotina de animação lateral `8C:91AC` (offset `0x611AC` na ROM USA sem cabeçalho), o código chama a atualização do seletor e depois ativa `$2000` e limpa `$0008` nas flags do próprio objeto animado. Nas duas repetições laterais, o hook do seletor registrou a mudança `30 → 14` durante esse estado, no mesmo quadro em que o objeto de movimento passou a receber o impulso. O ponteiro do objeto de movimento aponta para o objeto animado; as flags observadas mudaram de `26 → 8210` à esquerda e `10 → 8194` à direita, exatamente as transformações da rotina. Aplicar essas flags à condição `8C:944C` reproduz o impulso e a limpeza parcial observados.

`dist/penalty-keeper-dive-flags.mjs` traduz somente essas operações de bits, e `tools/audit_issd_penalty_keeper_dive_flags.py` confere os bytes da ROM, o seletor, os objetos ligados e os estados ao redor da transição. Os hooks registram o seletor antes das escritas e os estados antes/depois, mas não interceptaram individualmente as escritas: a ligação é uma forte correlação com o código, não uma captura direta de cada instrução. O instante em que a animação entra em `8C:91AC` ainda precisa ser reconstruído; a direção central usa outro caminho. São duas repetições do mesmo cenário sintético e a lógica ainda não está ligada à partida web. Relatório: `docs/issd-penalty-keeper-dive-flags.json`; testes: `node --test dist/test-penalty-keeper-dive-flags.mjs dist/test-penalty-keeper-jump.mjs dist/test-penalty-keeper-replay.mjs`.

### Entrada no estado de animação lateral

O estado `8C:9196` chama `8C:A6A3`, que passa pelo wrapper `84:E8A0` e pelo avanço `84:E5D1`; quando o helper retorna com a condição de conclusão, o estado seguinte é `8C:91AC`. O helper decrementa um contador de 16 bits: se o resultado for diferente de zero, mantém a animação; se for zero e o ponteiro de sequência não tiver o bit alto ligado, sinaliza conclusão. Com o bit alto ligado há outro processamento da sequência que ainda não foi traduzido neste modelo. A decisão depende da flag de zero do processador, não simplesmente do valor remanescente do acumulador.

`dist/penalty-keeper-animation-gate.mjs` cobre os dois primeiros caminhos da decisão e retorna resultado desconhecido quando é necessário recarregar a sequência. Nas duas capturas laterais, os seletores `28 → 30 → 14` foram observados nos quadros `9792 → 9795 → 9799`; o último foi registrado já com o estado `8C:91AC`. Esses intervalos são específicos das capturas e não validam os valores internos do contador. A auditoria `python tools/audit_issd_penalty_keeper_animation_gate.py` confere os bytes das rotinas, a tabela `03 03 03 00` e as duas sequências registradas; o relatório é `docs/issd-penalty-keeper-animation-gate.json`. Teste: `node --test dist/test-penalty-keeper-animation-gate.mjs`.

O caminho de recarga com ponteiro de sequência negativo foi posteriormente traduzido até a chamada de processamento gráfico: ele lê um word da tabela no banco `$82` usando metade do índice, carrega a duração a partir do byte inferior, limpa o bit alto do ponteiro quando o byte superior é zero e consulta as tabelas de variante e quadros. Conforme o bit alto do descritor, avança o índice em dois ou o reinicia. `nativePenaltyAnimationReload` recebe explicitamente a leitura do banco; o teste usa os ponteiros e durações da tabela lateral conferidos na ROM, inclusive o encerramento da sequência `03 03 03 00`.

A tabela examinada e os testes de instruções não comprovam, por si só, os valores do contador ou da variante nas capturas. Assim, os intervalos de quadro permanecem observados, e a animação não foi ligada dinamicamente à partida. A auditoria e os testes da seção anterior foram ampliados para incluir os bytes e tabelas da recarga.

#### Retorno após a recarga gráfica

Na continuação `84:E6C7`, os caminhos de retorno examinados restauram o banco de dados salvo com `PLB`, imediatamente antes de `RTS`. No 65C816, `PLB` atualiza a flag de zero conforme o byte restaurado; o wrapper `84:E8A0` retorna com `RTL` e `8C:A6A3` usa essa flag no `BEQ`, convertendo-a na condição que `8C:9196` consulta. Assim, nessa recarga, um banco salvo igual a zero sinaliza conclusão, enquanto um banco diferente de zero não sinaliza. A auditoria confere os bytes dos quatro pontos de retorno e dos wrappers na ROM.

`nativePenaltyAnimationReload` agora calcula essa condição quando recebe explicitamente `savedBank`; sem esse valor, continua retornando desconhecido. O modelo não reproduz as operações gráficas ou de DMA. Os registros existentes não capturaram o banco salvo nesse ponto, portanto ainda não comprovam qual dos caminhos ocorreu durante a animação observada nem autorizam uma temporização universal. Reprodução: `python tools/audit_issd_penalty_keeper_animation_gate.py` e `node --test dist/test-penalty-keeper-animation-gate.mjs`.

`stepLateralKeeperAnimation` reúne a decrementação do contador, a recarga de tabela e a escolha do próximo estado em uma chamada. Um teste sintético percorre duas recargas e a entrada em `8C:91AC` usando valores da tabela conferidos na ROM e um banco de dados fornecido pelo teste; sem banco informado, o resultado permanece desconhecido. Esse teste valida a composição das rotinas, não o estado inicial ou a temporização de uma captura real. Uma nova tentativa de captura isolada não chegou a produzir um registro completo, de modo que contador, variante e banco efetivos continuam pendentes de observação. A função ainda não controla a animação na partida web.

Os registros existentes foram reexaminados: nas capturas laterais, as alterações do seletor nos quadros 9792 e 9795, com o objeto no estado `8C:918C`, registraram banco de dados `$81`. O código desse estado prossegue por `8C:9196`; o trajeto auditado após o retorno de `8C:A6A3` até a leitura em `8C:9539`, incluindo `8C:A6F5` e `8C:952D`, não troca o banco. Isso é compatível com `$81` no retorno do auxiliar nessas ocorrências; a leitura de banco também foi `$81` na alteração seguinte, já em `8C:91AC`. O hook não registra diretamente a entrada nem o retorno do auxiliar, nem o contador e a variante, portanto não prova qual ramo de recarga executou. O relatório `docs/issd-penalty-keeper-animation-gate.json` agora conserva os bancos observados e a auditoria confere os bytes desse trajeto adicional.

`nativePenaltyAnimationSelector` traduz a entrada `8C:952D`: lê a tabela do banco fornecido em `endereço − 2 + índice` e só atualiza o seletor quando o byte é menor que `$7F`. Um teste combina esse seletor ao avanço da sequência: partindo de um estado inicial **hipotético**, com contador 3, índice 2, variante 0 e banco `$81`, reproduz as alterações `28 → 30 → 14` nos mesmos quadros das duas capturas laterais. A auditoria também confere a sequência de bytes em `81:DEBB`. Esse resultado demonstra compatibilidade de uma hipótese com as observações, mas não confirma o estado inicial nem exclui outras possibilidades; chamadas que entram diretamente em `8C:9531` também não são cobertas pelo helper. Teste: `node --test dist/test-penalty-keeper-animation-gate.mjs`.

#### Encerramento do mergulho lateral

Em `8C:91D2` (offset `0x611D2`), depois de avançar a animação, a ROM verifica o word de altura `+10` do objeto animado. Se ele não for negativo, limpa os bits `$2002` das suas flags e muda para `8C:91EE`; se for negativo, mantém esse trecho de flags. A rotina de movimento `8C:946C` copia a altura do objeto de movimento para o objeto ligado. Nas duas capturas laterais, a altura do objeto de movimento terminou em zero no quadro 9818 e as flags do objeto ligado no quadro 9819 coincidiram com essa limpeza. As escritas e o word de altura do objeto animado não foram observados diretamente nesse ponto, portanto a relação é corroborada pelo código e pelos estados adjacentes, não por um hook da instrução.

`nativeLateralKeeperLandingFlags` implementa essa condição. Um teste adicional liga a hipótese anterior de temporização aos bits de início e fim do salto e ao movimento: a partir das flags iniciais registradas, calcula as mudanças seguintes e reproduz todas as chamadas das duas capturas laterais. O teste ainda utiliza as flags próprias do goleiro capturadas e pressupõe o estado e o início da animação; não confirma esses valores nem cobre o salto central ou cobranças arbitrárias. Auditoria: `python tools/audit_issd_penalty_keeper_dive_flags.py`; testes: `node --test dist/test-penalty-keeper-dive-flags.mjs`. A integração à partida web continua pendente.

#### Transição da defesa central

A defesa central usa `8C:92B8` (offset `0x612B8` na ROM USA): após atualizar o seletor, a rotina ativa `$2000` e limpa `$0004` nas flags do objeto animado. Na repetição central, a verificação de contato do quadro 9794 registrou o byte inferior `$16`. No quadro 9795, o seletor mudou de 28 para 20 durante o estado `8C:92B8`; em seguida, o início do movimento do objeto ligado registrou flags `$2012` e a verificação de contato registrou o byte inferior `$12`. Essa ordem e os bits observados são compatíveis com a rotina, e a condição já traduzida em `8C:944C` aplica o impulso central armazenado.

`nativeCentralKeeperDiveFlags` traduz a alteração de bits; a auditoria `python tools/audit_issd_penalty_keeper_central_dive.py` confere a ROM, a ordem dos hooks e os objetos ligados. O teste `node --test dist/test-penalty-keeper-dive-flags.mjs` liga o resultado à aplicação do impulso. Apenas o byte inferior das flags anteriores foi capturado e as instruções de escrita não foram interceptadas individualmente. Trata-se de uma repetição sintética, não de validação geral nem de integração à partida web. Relatório: `docs/issd-penalty-keeper-central-dive.json`.

Na última chamada de movimento central registrada, no quadro 9823, a altura passou de `$FFFEB0` para zero e a velocidade vertical de 800 para zero; o retorno ao chão foi, portanto, observado. O desassemblador e os bytes da ROM em `8C:92DE` (`0x612DE`) mostram a mesma condição de altura e limpeza de `$2002` usada na defesa lateral. `nativeCentralKeeperLandingFlags` traduz essa operação e os testes conferem os dois ramos da condição. A captura termina sem observar a limpeza posterior das flags ou a conclusão da animação: esses eventos não são considerados confirmados apenas porque a posição atingiu o chão.

#### Preparação da animação central

O estado `8C:9153` encaminha para `8C:927A`, que inicializa a sequência de durações em `82:E76B` (`02 01 01 00`), a tabela de quadros em `82:E75B` e o seletor em `81:DEC9`. O estado intermediário `8C:929C` aponta para `8C:92A2`, que usa o mesmo auxiliar de avanço da defesa lateral, mas muda para `8C:92B8` quando a condição de conclusão é atendida. `stepCentralKeeperAnimation` reutiliza o modelo do auxiliar e seleciona os estados centrais.

Um teste com **estado inicial hipotético** — contador 2, índice 2, variante 0 e banco `$81` — reproduz a pose 28 no quadro 9789 e a pose 20 no quadro 9795, como na captura central, incluindo o estado intermediário. Os valores do contador e da variante não foram observados diretamente, portanto o teste demonstra compatibilidade, não identifica uma solução única ou temporização geral. `python tools/audit_issd_penalty_keeper_central_animation.py` confere os bytes das rotinas e tabelas e os dois registros de seletor; relatório: `docs/issd-penalty-keeper-central-animation.json`. Teste: `node --test dist/test-penalty-keeper-animation-gate.mjs`. A integração dinâmica à partida permanece pendente.

Um teste de integração das rotinas parte dessa mesma hipótese, aplica a transição central e calcula o impulso e as **29 chamadas de movimento** registradas até a chegada ao chão. Ele reproduz as flags e os estados capturados sem receber um quadro de impulso como parâmetro. O byte superior das flags anteriores não foi capturado e foi suposto como zero no teste; a condição própria do goleiro vem do registro. Essa compatibilidade não confirma as suposições nem a continuação após a chegada ao chão. Teste: `node --test dist/test-penalty-keeper-dive-flags.mjs`.

O laboratório agora oferece a seção **Pênaltis · movimento calculado do goleiro**, com seleção das três direções, avanço manual e reprodução das 38, 29 e 40 chamadas capturadas. O diagrama mostra o deslocamento horizontal e a altura em unidades internas; ele não representa o enquadramento ou os sprites da partida. O cálculo usa as condições registradas para cada chamada e confere todos os estados antes de mostrar a trajetória. Se os dados estiverem indisponíveis ou falharem na validação, os controles permanecem desativados. Teste: `node tools/test-penalty-contact-browser.mjs`.

### Correção de contato do goleiro na partida web

O protótipo verificava a altura da bola apenas no ponto horizontal mais próximo do goleiro. Um chute em subida podia entrar na área de alcance enquanto ainda estava baixo e ser ignorado porque já estava alto no ponto mais próximo. `goalkeeperShotContact` agora compara o trecho completo entre as posições anterior e atual com os três limites da área já usada pelo protótipo e retorna o primeiro instante de entrada. A ordem entre defesa e saída de campo usa esse instante tanto na partida local quanto na online.

Essa correção torna consistente a geometria **provisória** já existente; as dimensões de alcance, o tratamento de defesa e a interpolação durante cada atualização ainda não foram validados como física original da ROM. Foram testados chutes em subida, trajetórias fora do alcance e a ordem entre contato e linha de gol nos dois lados. Testes: `node dist/test-goalkeeper-model.mjs` e `node --test dist/test-online-goalkeeper.mjs dist/test-match-sides.mjs`.

Na partida local, um encaixe do goleiro de uma equipe humana agora transfere o controle para ele, como já acontecia no modo online. Isso permite ao jogador comandar a próxima ação com o goleiro; um rebote não altera o jogador controlado. O teste `node dist/test-goalkeeper-model.mjs` verifica os dois lados e ambos os resultados. A posse nas mãos, a animação correspondente e a reposição específica continuam dependendo das regras e animações ainda pendentes; esta mudança não as declara concluídas.

Após um encaixe, os dois modos agora marcam uma **posse protegida provisória**: a bola acompanha a posição do goleiro sem usar a condução comum, e a disputa de bola no chão não a retira dele. Passe, chute, reinício e reposição limpam esse estado; uma posse normal de goleiro em bola no chão não recebe automaticamente essa proteção. A bola é posicionada no centro do goleiro como solução temporária, não numa coordenada de mão reconstruída. A animação de bola nas mãos, a reposição manual específica e as condições reais da ROM permanecem pendentes.

O teste em dois navegadores `node tools/test-online-shot-browser.mjs` confirma o encaixe sincronizado, a posse protegida e a liberação pelo passe; `node --test dist/test-online-goalkeeper.mjs dist/test-online-ball.mjs`, `node dist/test-ball-steal.mjs`, `node dist/test-match-flow.mjs` e `node dist/test-goalkeeper-model.mjs` cobrem manutenção da posse, tentativas de roubo, liberação e comportamento local. A identidade dos arquivos online foi regenerada para manter a verificação de versões coerente.

Na partida local, a troca de jogador agora mantém o goleiro selecionado enquanto ele estiver com a bola encaixada; depois que a bola é solta, a troca volta a seguir a política existente. Isso evita entregar o goleiro à CPU por uma troca acidental durante a posse protegida. É uma decisão provisória da interface web, não uma regra de seleção comprovada na ROM. `node dist/test-match-flow.mjs` cobre os dois lados, e `node tools/test-online-shot-browser.mjs` confirma que o fluxo online continua sincronizado.

Ao pressionar **X** depois de um encaixe, o goleiro agora realiza uma reposição aérea na direção escolhida, com a assistência de destino já usada nos passes. Essa primeira implementação reutiliza o arco provisório do passe de lateral da versão web, não os vetores nativos do lançamento de goleiro: a posição da mão, a animação de lançamento, a escala e a recepção aérea específica ainda precisam de validação. Um passe de goleiro com a bola no chão continua usando a lógica de passe comum. A bola lançada pode quicar e desacelerar; um limite de parada evita que quiques muito pequenos se repitam indefinidamente. O mesmo ramo foi implementado nos modos local e online.

Testes: `node dist/test-match-flow.mjs`, `node dist/test-goalkeeper-model.mjs`, `node --test dist/test-online-goalkeeper.mjs dist/test-online-ball.mjs dist/test-throw-in.mjs` e `node tools/test-online-shot-browser.mjs`. Eles verificam liberação, direção, voo, quique e parada, equivalência entre a atualização local e online e sincronização entre dois navegadores. Não comprovam fidelidade da trajetória ou da animação à ROM.

O passe aéreo do goleiro agora também pode ser recebido ou interceptado antes de tocar o chão. Os modos local e online reutilizam a geometria de contato do protótipo. Quando um companheiro humano recebe, o controle passa para ele pela regra de posse existente. A bola é colocada junto ao recebedor e não há animação específica de domínio: o tipo de domínio, a escala e a decisão original da ROM continuam pendentes. Testes: `node dist/test-match-flow.mjs`, `node --test dist/test-online-ball.mjs dist/test-online-goalkeeper.mjs` e `node tools/test-online-shot-browser.mjs`.

Para evitar que uma reposição aérea rápida atravesse um jogador entre duas atualizações, a versão web agora verifica o segmento entre as posições da bola quando ambas estão no ar. A área de contato é derivada da mesma conversão e dos limites arredondados já utilizados pelo protótipo; se houver mais de um contato, vale o primeiro no trajeto. Quando a bola também cruza uma linha no mesmo intervalo, uma recepção anterior impede a saída; se a linha for cruzada primeiro ou no mesmo instante, a saída prevalece. O jogador é considerado parado durante o intervalo, o segmento é linear e quadros de impacto no chão não usam essa verificação; escala, interpolação e escolha de recebedor não foram confirmadas na ROM. A mudança vale para o lançamento do goleiro, não para a cobrança de lateral. Testes: `node dist/test-ball-contact.mjs`, `node dist/test-match-flow.mjs`, `node dist/test-goalkeeper-model.mjs` e `node --test dist/test-online-ball.mjs dist/test-online-goalkeeper.mjs`.

Ao receber uma reposição aérea perto de uma linha, a web verifica também se o reposicionamento imediato da bola ao pé do jogador atravessaria essa linha. Nesse caso, a bola fica no ponto interpolado de contato em vez de causar uma saída artificial no mesmo quadro; nas demais recepções, continua sendo posicionada junto ao pé. Essa é uma correção provisória da simulação web, não uma posição de domínio comprovada na ROM. Testes exercitam o caso local e online para os dois lados.

Na reposição do goleiro com origem conhecida, o intervalo provisório de 260 ms agora impede apenas o próprio goleiro de recuperar a bola imediatamente; companheiros próximos e adversários continuam elegíveis. Isso corrige passes curtos que atravessavam o companheiro porque o bloqueio anterior abrangia toda a equipe. Se a origem não estiver disponível, permanece a regra anterior. Essa escolha é uma política de jogabilidade web, ainda sem confirmação na ROM. A referência ao lançador é limpa quando a posse é retomada ou a jogada é reiniciada. Testes: `node --test dist/test-online-ball.mjs` e `node dist/test-match-flow.mjs`.

Essa mesma política agora vale quando uma reposição do goleiro já tocou o chão: apenas o lançador conhecido fica sujeito ao intervalo inicial, enquanto um companheiro ou adversário elegível pode receber. Sem lançador conhecido, mantém-se a regra anterior. A partida local também transfere o controle ao recebedor pela política de posse existente. A decisão continua provisória e não estabelece a regra original da ROM. Testes cobrem ambas as equipes, recepção local e online, lançador sozinho e origem desconhecida.

Na recuperação de qualquer bola solta no chão, os modos local e online agora encerram imediatamente os indicadores da ação anterior quando a posse muda, inclusive a referência ao goleiro lançador e o atrito de passe. Sem recebedor elegível, esses dados permanecem ativos; a prioridade da saída de campo continua a mesma. Isso corrige a consistência do estado web, não identifica uma rotina original da ROM. `node dist/test-match-flow.mjs` e `node --test dist/test-online-ball.mjs dist/test-online-goalkeeper.mjs` verificam a recepção e a ausência de recepção.

Ao preparar lateral, escanteio ou tiro de meta na web, o reinício agora limpa imediatamente o tipo de ação e o indicador de passe da jogada anterior, além da posse protegida e do lançador do goleiro. Antes, escanteios e tiros de meta podiam conservar esses indicadores até a atualização seguinte. É uma correção de consistência do estado da versão web, sem afirmar uma regra da ROM. `node dist/test-match-flow.mjs` cobre os três reinícios, ambos os modos e diferentes ações anteriores; os testes de lateral e bola online também foram executados.

Nas partidas local e online, a reposição aérea do goleiro agora perde 25% da velocidade horizontal em cada quique antes de rolar até parar. O fator é uma aproximação de jogabilidade inspirada no único impacto de bola tipo 2 documentado em `docs/issd-ball-type2-bounce-audit.json`; esse caso ocorreu após uma mudança intermediária de estado e não comprova que todo lançamento de goleiro siga a mesma regra. O cálculo vertical e a escala continuam provisórios. A mudança não altera os quiques das outras ações. Testes: `node --test dist/test-online-ball.mjs` verifica quiques sucessivos, sentidos opostos e parada; `node dist/test-goalkeeper-model.mjs` compara a trajetória local com a online em 200 atualizações.

Na partida local, um goleiro controlado pela CPU que encaixa a bola agora procura um companheiro à frente usando a assistência de passe existente e, quando encontra um, executa a reposição aérea provisória. Sem destinatário elegível, mantém a saída anterior; a CPU não toma a ação pelo goleiro humano e não escolhe jogador caído. O sentido acompanha a troca de lados. Essa escolha de destinatário é uma política web, não uma regra da ROM, e a animação específica da reposição continua pendente. Teste: `node dist/test-match-flow.mjs`.

Essa escolha também usa a mesma verificação provisória de adversários no corredor aplicada aos passes da CPU de linha. Se a opção preferida estiver bloqueada, o goleiro tenta outra opção à frente; se nenhuma estiver livre, usa a saída anterior. O teste `node dist/test-match-flow.mjs` cobre alternativa livre, ausência de opção e uma sequência de reposição até o companheiro receber nos dois lados. A regra de corredor e a trajetória aérea ainda não foram confirmadas na ROM.

### Composição dinâmica experimental do lançamento do goleiro

A orientação interna 0 do lançamento alto pode agora ser composta no laboratório a partir dos cinco descritores e tiles extraídos localmente da ROM. O exportador `tools/export_issd_keeper_throw_runtime.py` reaproveita a validação de ROM, VRAM, OAM e imagem de cada pose; o arquivo gerado `dist/assets/issd/native-keeper-throw-local.json` fica fora do Git. Com a paleta capturada, os cinco quadros da composição dinâmica coincidem pixel a pixel com a folha local validada, cujo hash também é conferido pelo teste.

O laboratório permite experimentar paletas de goleiro das equipes e duas opções de pele nas orientações internas 0, 7 e 1. O exportador confere as três sequências observadas e seus 15 descritores; com a paleta capturada, todos os quadros dinâmicos coincidem pixel a pixel com suas folhas locais validadas. As paletas de outras equipes e peles ainda **não foram comparadas com capturas correspondentes**; a orientação de tela e a aplicação à partida também permanecem pendentes. Alguns pixels sobrepostos nas referências foram associados a objetos OAM anteriores cuja identidade não foi confirmada.

O formato local `v2` contém as três sequências. O laboratório continua aceitando o formato `v1` anterior para a orientação 0 e mantém as folhas capturadas como alternativa quando os dados dinâmicos estão ausentes. Relatório sem gráficos: `docs/issd-keeper-throw-runtime-audit.json`. Regeneração: `python tools/export_issd_keeper_throw_runtime.py --rom 'International Superstar Soccer Deluxe/International Superstar Soccer Deluxe (USA).sfc' --state analysis/keeper-save-before-control/keeper-start.State --output dist/assets/issd/native-keeper-throw-local.json --report docs/issd-keeper-throw-runtime-audit.json`; teste: `node tools/test-goalkeeper-throw-runtime-browser.mjs`.

Os 16 ensaios de direção registrados em `docs/issd-goalkeeper-direction-search.json` foram confrontados novamente com os arquivos de captura e os cinco descritores validados de cada orientação. No único estado salvo estudado, direita antes de B produziu a sequência interna 0; esquerda, cima e diagonais superiores produziram a 7; baixo e diagonais inferiores produziram a 1. O resultado se repetiu nos ensaios em que se mudou de cima para cada direção antes de B. Durante B, a direção não estava pressionada. Isso é uma observação condicionada a esse estado, não comprova uma regra geral de direção na tela, espelhamento, física ou comportamento de outros goleiros; também não prova que a duração completa das animações foi observada. A prévia do laboratório exibe as condições correspondentes sem aplicar essa associação à partida. `python tools/export_issd_keeper_throw_direction_evidence.py` verifica entradas, integridade dos 16 ensaios e descritores antes de gerar `dist/data/issd-keeper-throw-input-evidence.json`, que contém somente resultados e nenhum gráfico da ROM.

O laboratório de locomoção permite **reproduzir ou pausar** a sequência de verificações de contato disponível para cada combinação capturada. A reprodução usa aproximadamente 60 quadros por segundo e aguarda a diferença entre os números de quadro registrados; ela não cria posições ou verificações intermediárias. Ao trocar a combinação, a reprodução é interrompida; sequências não capturadas permanecem indisponíveis. O diagrama continua representando coordenadas internas e não é uma animação visual do goleiro. Teste de navegador: `node tools/test-penalty-contact-browser.mjs`.
