# Roadmap — o que falta até o projeto final

Cada fase entrega algo **utilizável**, não uma camada horizontal. Uma fase só
fecha quando seus critérios de saída passam.

Estado: ✅ feito · 🚧 em andamento · ⬜ não começado

---

## Fase 0 — Fundação ✅

Base do projeto e núcleo determinístico. Nada toca áudio ou tecla ainda.

- [x] Scaffold SvelteKit + TypeScript + Vite
- [x] Tailwind 4, `adapter-static`, Vitest configurados
- [x] `morse/alphabet.ts` — tabela completa, prosigns, `KOCH_ORDER`
- [x] `morse/timing.ts` — `durationsFor`, Farnsworth, conversões de WPM
- [x] `morse/encode.ts` — texto → `Timeline` com índice de caractere
- [x] `morse/decode.ts` — `patternToText` (determinístico)
- [x] Testes: round-trip `decode(encode(x)) === x` para todo o alfabeto
- [x] Testes: `PARIS ` = 50 unidades; Farnsworth com `s === c` volta a 3u/7u
- [x] Layout raiz + navegação entre as 8 rotas (páginas ainda vazias)
- [x] `/reference` funcional (tabela e busca, ainda sem áudio) — RF-6.1, 6.4, 6.5
- [x] Scripts `npm test`, `npm run check`, `npm run build`
- [x] CI no GitHub Actions: check + test + build
- [x] README do projeto

**Critérios de saída:** `npm test` verde com o round-trip completo do alfabeto;
`npm run build` gera site estático; `/reference` navegável. — **atingidos.**

Notas de implementação que valem para as próximas fases:

- `Timeline` inclui os eventos de silêncio (`on: false`), não só os de tom. Isso
  é o que permite testar o timing lendo a timeline de volta, e é o formato que
  `decodeTimeline` vai consumir na fase 2.
- O gap que separa dois caracteres é atribuído ao caractere que ele **fecha**,
  em `charIndexAt`. A UI que destaca a letra em execução depende disso.
- `<AR>` e `+` compartilham padrão, então `patternToText(textToPattern('<AR>'))`
  devolve `'+'`. É esperado e está coberto por teste — decodificação nunca
  recupera prosign que tenha equivalente imprimível.

---

## Fase 1 — Áudio e recepção ✅

Primeiro momento em que o projeto vira treino de verdade.

- [x] `platform/audio/context.ts` — singleton, `resumeAudio` em gesto do usuário
- [x] `platform/audio/sidetone.ts` — oscilador contínuo, gate com rampa de 5 ms
- [x] `platform/audio/player.ts` — `TimelinePlayer` agendado em `currentTime`
- [x] Clique na tabela de `/reference` toca o caractere — RF-6.2
- [x] `morse/content.ts` — `randomChars`, `randomGroups`, PRNG com seed
- [x] `morse/session.ts` — `alignAttempts` (Levenshtein com rastreio), `scoreSession`
- [x] `stores/settings.svelte.ts` + `platform/storage/settings.ts`
- [x] `SpeedControl.svelte` com trava `effectiveWpm ≤ charWpm` — RF-7.1
- [x] `/copy` no modo por blocos, com grupos de 5 — RF-3.1 (parcial), 3.2
- [x] `DiffView.svelte` — alinhamento enviado × digitado — RF-3.3
- [x] `/settings` com velocidade, tom e volume — RF-7.1, 7.2

**Critérios de saída:** dá para praticar recepção de grupos de 5 do começo ao
fim, ouvindo áudio limpo (sem click), com correção alinhada corretamente quando
o usuário omite uma letra. — **atingidos.**

Notas de implementação que valem para a próxima fase:

- `TimelinePlayer` busca o `AudioContext` só na hora de tocar (getter, não
  campo de instância) porque o componente que o instancia roda também durante
  o SSR do build estático, onde `AudioContext` não existe.
- `scoreSession` recebe um segundo argumento (`SessionMeta`) além de
  `attempts`: `mode`, `startedAt`, `durationMs` e `speed` são fatos da sessão,
  não algo recuperável de uma lista de comparações de caractere. Ajuste em
  relação ao esboço original em [MODULES](./MODULES.md).
- `alignAttempts` devolve `responseMs`/`atMs` sempre em 0 — o modo por blocos
  não tem timing por caractere. Um futuro modo ao vivo preenche isso por conta
  própria.

---

## Fase 2 — Transmissão com straight key ✅

- [x] `platform/input/keyboard.ts` — `event.timeStamp`, descarte de `repeat`,
      `preventDefault`, liberação da tecla ao perder foco
- [x] `morse/keyer.ts` — modo `straight` (elemento pela duração do pressionamento)
- [x] `morse/decode.ts` — `decodeTimeline` com limiares fixos (2u / 2u / 5u)
- [x] `KeyInput.svelte` — superfície de chaveamento com indicador de tom
- [x] Sidetone ligado ao keyer, latência imperceptível — RF-4.3
- [x] `/send` com alvo, decodificação ao vivo e pontuação — RF-4.1, 4.4, 4.5
- [x] Modo livre de chaveamento — RF-4.7
- [x] `platform/input/pointer.ts` — chaveamento por toque/mouse — RF-4.6
- [x] Testes do keyer com timestamps injetados, sem relógio real

**Critérios de saída:** chavear `HELLO` na barra de espaço decodifica como
`HELLO`; o tom não fica preso ao trocar de janela no meio de um dah. —
**atingidos** (verificado manualmente no navegador; `alt-tab`/perda de foco
libera a tecla via `blur` em `keyboard.ts`).

Notas de implementação que valem para a próxima fase:

- `Sidetone` (fase 1) tinha o `AudioContext` num campo de construtor, o que
  quebraria a renderização no servidor assim que um componente real o
  instanciasse (o mesmo problema que `TimelinePlayer` já evitava com um
  getter lazy). Corrigido para o mesmo padrão: `ctx` só é buscado em `start()`.
- Os três limiares de decodificação (dit/dah, gap de elemento/caractere, gap
  de caractere/palavra) viraram uma função só, `decode.decodeThresholds`,
  reaproveitada por `keyer.ts` para classificar cada elemento assim que a
  tecla sobe — evita duplicar a conta em dois módulos e, principalmente,
  evita hardcodar "2 unidades" em vez de usar as durações reais (que sob
  Farnsworth pesado esticam bem além de `2 × unitMs`).
- `Keyer` ganhou `setSpeed()` e a função livre `elementsToTimelineEvents()`
  (fora da classe), nenhum dos dois no esboço original em
  [MODULES](./MODULES.md#-keyerts--máquina-de-estado-do-chaveamento). A
  segunda é o que deixa `/send` alimentar `decodeTimeline` — a mesma função
  pura testada com `encodeText` — a partir do que o próprio `Keyer` coletou.
- Iâmbico (`paddleDown`/`paddleUp`) lança em vez de fazer algo pela metade.
  A fase 5 implementa de verdade, com bateria de testes própria para A vs B.

---

## Fase 3 — Analisador de timing ✅

- [x] `morse/analysis.ts` — `analyzeFist`, `ElementStats`, score de consistência
- [x] Diagnósticos em texto conforme a tabela de regras — RF-5.5
- [x] `TimingChart.svelte` — canvas, real vs ideal, redesenho em rAF — RF-5.1
- [x] `ElementHistogram.svelte` — RF-5.3
- [x] `/timing` completa com todas as métricas — RF-5.2, 5.4
- [x] Estimativa de WPM a partir do próprio chaveamento
- [x] Respeitar `prefers-reduced-motion` — RNF-4.5
- [x] Testes: punho com defeito conhecido produz o diagnóstico esperado

**Critérios de saída:** chavear deliberadamente com dahs curtos faz a página
apontar exatamente esse defeito, com a razão numérica correta. —
**atingidos** (verificado manualmente no navegador com Playwright: 6 elementos
chaveados com dahs alongados produzem exatamente "seus dahs estão longos:
X:1 em vez de 3:1"; testes unitários cobrem os demais diagnósticos e o score).

Notas de implementação que valem para a próxima fase:

- `analyzeFist` bucket-classifica cada `gapBeforeMs` em intra-caractere,
  inter-caractere ou inter-palavra reaproveitando `decode.decodeThresholds`
  (mesmo raciocínio de `keyer.ts`: não duplicar a conta do limiar). Efeito
  colateral aceito: um gap de palavra que rodou bem curto cai do lado do
  gap de caractere em vez de ser contado como palavra — ambíguo por
  natureza a partir só da duração, então o diagnóstico "palavras coladas"
  (RF-5.5) é alcançável mas raro por construção, não por bug.
- Sem `speed` explícito, o ideal vem da própria unidade implícita do punho
  (dit médio, sem Farnsworth assumido) — ver `resolveIdealSpeed`. Uma
  duração zero (bounce de teclado, ou um clique sintético em teste) é
  descartada nessa estimativa antes de dividir; sem essa guarda,
  `wpmFromUnitMs(0)` derrubava a página inteira via um `$derived` que
  recalcula a cada elemento novo.
- O score renormaliza os pesos quando alguma categoria ainda não tem
  amostra (ex.: sessão muito curta, sem gap de palavra ainda) em vez de
  contar a ausência como penalidade zero — um punho com poucos dados não
  deveria pontuar 100 só por a maioria das categorias estar vazia.
- `TimingChart`/`ElementHistogram` recebem o array `elements` (`$state`
  mutado via `.push` por elemento chaveado) como prop. Um `$effect` que só
  referencia o identificador `elements` sem tocar `.length`/iterar não
  resubscreve a mutações in-place em Svelte 5 — só a reatribuições. Os dois
  componentes leem `elements.length` (ou iteram) explicitamente por causa
  disso.
- `KeyInput.svelte` rodava `onDestroy` durante o SSR (Svelte sempre roda
  `onDestroy` no render do servidor, mesmo quando `onMount` nunca chega a
  rodar) chamando `cancelAnimationFrame`/`window` sem guarda — invisível
  enquanto todo consumidor só montava o componente atrás de uma interação
  do cliente (`/send`). `/timing` monta incondicionalmente, e expôs o bug;
  corrigido com uma flag `mounted` setada em `onMount`.

---

## Fase 4 — Koch, progresso e estatísticas ✅

- [x] `platform/storage/history.ts` — IndexedDB, esquema versionado com migração
- [x] `stores/progress.svelte.ts` — progresso Koch e stats por caractere
- [x] `session.ts` — `shouldUnlockNext`, `nextDrillChar` com viés para os fracos
- [x] `/learn` completa — RF-2.1 a 2.6
- [x] Matriz de confusão coletada em `/learn` e `/copy` — RF-3.5
- [x] `/stats` — evolução, precisão por caractere, matriz — RF-8.1 a 8.4
- [x] `/` dashboard com progresso, streak e recomendação — RF-1.1 a 1.5
- [x] Export/import JSON e apagar dados — RF-7.6
- [x] Testes de migração de esquema entre versões

**Critérios de saída:** um usuário novo chega a 5 caracteres dominados usando só
a interface, fecha o navegador, reabre e o progresso continua. — **atingidos**
(verificado manualmente no navegador com Playwright: `/learn` grava sessão e
progresso no IndexedDB, `/stats` e `/` refletem o histórico, export → apagar →
import devolve o estado idêntico; `npm test` cobre a progressão Koch e a
migração de esquema).

Notas de implementação que valem para a próxima fase:

- `KochProgress` ganhou um campo além do esboço em [MODULES](./MODULES.md#-sessionts--sessão-pontuação-e-progressão-koch):
  `recentCurrent`, a janela rolante (até 50 entradas) de acertos/erros do
  caractere em treino. RF-2.5 pede "≥ 90% em uma janela de 50 respostas com o
  caractere novo" especificamente — não uma taxa acumulada desde sempre — e
  isso não dá para derivar de `CharStats.correct`/`wrong` sozinhos, que são
  contadores vitalícios. Manter a janela só para o caractere atual (em vez de
  todos os 40) evita inflar `CharStats` com histórico que só importa enquanto
  aquele caractere está sendo aprendido.
- "Esquema versionado com migração" (RNF-3.3) não é bump de versão do
  IndexedDB a cada mudança de forma — isso obrigaria reescrever
  `onupgradeneeded` toda vez que `KochProgress` ganhasse um campo. Em vez
  disso, `sanitizeProgress`/`sanitizeSession` em `history.ts` preenchem o que
  falta em um registro mais antigo, do mesmo jeito que `storage/settings.ts`
  já fazia para `localStorage`. `DB_VERSION` só sobe quando o *layout* de
  stores muda de verdade. Testado com `fake-indexeddb`
  (`history.test.ts`), incluindo o caso de um registro anterior ao campo
  `recentCurrent`.
- `ProgressStore` (a store reativa) precisou de `$state.snapshot()` antes de
  passar `KochProgress` ou `SessionResult` para `saveProgress`/`saveSession`:
  o algoritmo de clonagem estruturada do IndexedDB rejeita o proxy reativo do
  Svelte 5 direto (`DataCloneError: ... could not be cloned`), então persistir
  sem o snapshot falha silenciosamente atrás de uma promise não tratada — só
  apareceu testando de verdade no navegador, não em teste unitário isolado
  (`morse/session.ts` é puro e nunca vê um `$state`).
- `/learn` responde por `keydown` cru na janela, não por um `<input>` (RF-2.2,
  2.4) — o mesmo padrão de "sem `$state` em handler de tecla" que
  `KeyInput.svelte` já seguia para o chaveamento, aqui simplificado porque não
  há gate de áudio por frame, só leitura de uma tecla por vez.
- Um erro na rodada reenfileira o mesmo caractere para a próxima tentativa
  (RF-2.3) em vez de deixar o sorteio ponderado de `nextDrillChar` decidir
  quando ele volta — junto com o viés a favor de caracteres fracos, o efeito
  combinado é retry imediato **e** reforço nas rodadas seguintes.
- O dashboard (`/`) substituiu o conteúdo de apresentação do projeto que
  vivia em `+page.svelte` desde a fase 0 — wordmark, cards das 8 telas, tabela
  de timing. RF-1.1 a 1.5 pedem uma tela funcional de progresso, não uma
  landing page; a apresentação do projeto fica pendente de um novo lar (tela
  de ajuda, fase 6) se ainda fizer sentido.

---

## Fase 5 — Conteúdo avançado e refinamentos ✅

- [x] `content.ts` — `commonWords`, `callsigns`, `qsoScript` — RF-3.1 (completo)
- [x] `/copy` no modo ao vivo, sem pausa — RF-3.2
- [x] Decodificação adaptativa (k-means 1D para estimar a unidade)
- [x] Keyer iâmbico modos A e B, com memória de pá — RF-4.2
- [x] Remapeamento de teclas e escolha de modo iâmbico — RF-7.3, 7.4
- [x] Códigos Q e abreviações em `/reference` — RF-6.3
- [x] Testes: A e B divergem exatamente no elemento extra do squeeze

**Critérios de saída:** QSO simulado copiável de ponta a ponta; keyer iâmbico
gera elementos no timing correto e A/B se comportam conforme a especificação.
— **atingidos** (`keyer.test.ts` cobre straight, iâmbico A e B, incluindo a
divergência exata do squeeze; verificado manualmente no navegador com
Playwright: segurar a pá de dit padrão em `/send` decodifica como uma
sequência de dits, `/copy` com fonte "Palavras comuns" corretamente recusa
gerar conteúdo fora do conjunto Koch ativo em vez de forçar algo, `/reference`
acha "QTH" pela busca).

Notas de implementação que valem para a próxima fase:

- `Keyer` ganhou um segundo modo de operação inteiramente dirigido a relógio
  (`iambic-a`/`iambic-b`), ao lado do straight key dirigido pela tecla. As
  duas famílias de método (`down`/`up` vs. `paddleDown`/`paddleUp`) são
  mutuamente exclusivas por construção — chamar a errada lança. A diferença
  A/B inteira se resume a uma linha em `decideNext()`: mode B ainda honra um
  toque na pá oposta lembrado (`latched`) mesmo com as duas pás já soltas;
  mode A não. Timing do iâmbico é agendado (cada elemento calcula seu próprio
  fim exato na hora em que começa, via `durationsFor`), não amarrado à
  cadência de `tick()` — importante porque `KeyInput` chama `tick()` a partir
  de `requestAnimationFrame`, que não é um relógio confiável para duração de
  elemento.
- `decodeTimeline({ adaptive: true })` ignora `speed` e estima os limiares do
  próprio timing via `estimateThresholds` (k-means 1D, k=2 nos elementos para
  separar dit de dah). Os gaps só entram em k=3 quando há pelo menos 3
  durações distintas de silêncio; do contrário caem no fallback de 3u/7u
  derivado do centro do cluster de dit — clusterizar 1 ou 2 valores repetidos
  em 3 baldes inventaria estrutura que a mensagem ainda não produziu.
- `/copy` trocou o seletor manual "Letras / Números / Letras e números" (um
  resquício da fase 1, antes de existir progresso Koch) por
  `progressStore.activeChars` — RF-3.1 pede "do conjunto dominado"
  especificamente, e agora que a fase 4 deu ao projeto uma noção real de
  conjunto dominado, manter os dois desalinhados não fazia sentido. Efeito
  colateral aceito e documentado na própria UI: um aprendiz com poucos
  caracteres ativos recebe `''` das fontes de palavras/indicativos/QSO — ver
  a nota em `content.ts` sobre isso ser intencional.
- `KeyInput.svelte` não ganhou um `setMode()` reativo — `Keyer` também não
  tem um, de propósito (straight e iâmbico decidem duração a partir de fontes
  fisicamente diferentes; não existe uma forma sensata de converter uma
  instância em voo). `/send` força remontagem com `{#key settings.keyerMode}`
  quando o usuário troca de tipo de chave em `/settings` em vez disso.
- O remapeamento de teclas em `/settings` escuta o próximo `keydown` global
  (`svelte:window`) enquanto um campo está "ouvindo" e grava `event.code` — a
  mesma fonte de verdade que `platform/input/keyboard.ts` já usa para casar
  tecla física com `KeyName`, então uma tecla remapeada funciona sem
  `KeyInput` saber que algo mudou.

---

## Fase 6 — Acabamento e lançamento ⬜

- [ ] PWA: service worker, manifest, funcionamento offline — RNF-4.2
- [ ] Passagem de acessibilidade: foco, contraste, leitor de tela — RNF-4.4
- [ ] Teste em Safari e em mobile real — RNF-4.1
- [ ] Verificação de latência de input contra o alvo de 2 ms — RNF-1.2
- [x] Deploy no Vercel — `vercel.json` + `adapter-static`; sem Action própria,
      o git integration do Vercel builda e publica a cada push (import do
      repositório em vercel.com é o único passo manual)
- [ ] Tela de ajuda: por que Koch, por que não existe modo devagar
- [ ] Passagem final nos critérios de aceite da [SPEC §5](./SPEC.md#5-critérios-de-aceite-do-produto-final)

**Critérios de saída:** os 7 critérios de aceite do produto verificados, site no
ar e funcionando offline.

---

## Riscos conhecidos

| Risco | Mitigação |
|---|---|
| Latência/jitter de áudio variando por navegador | Agendamento na timeline do `AudioContext` (D-2); medir em Chrome, Firefox e Safari na fase 6 |
| Safari com política de autoplay mais restrita | `resumeAudio()` sempre atrás de gesto explícito, com aviso na UI (RNF-2.4) |
| Keyer iâmbico é sutil e fácil de errar | Deixado para a fase 5, com bateria de testes de timestamp injetado |
| Alinhamento de texto errado corrompe toda a estatística | `alignAttempts` entra cedo (fase 1) e com testes próprios |
| Perda de progresso em mudança de esquema | Esquema versionado desde a fase 4 + export JSON |
| Teclado de celular não gera evento utilizável para chavear | `pointer.ts` como caminho de entrada primário no mobile |
