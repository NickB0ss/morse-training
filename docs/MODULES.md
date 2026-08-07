# Módulos

Cada módulo tem **uma** responsabilidade e um contrato explícito. As assinaturas
abaixo são o contrato acordado — o código deve segui-las, e mudanças nelas são
mudanças de design que passam por este documento.

Legenda de estado: ✅ pronto · 🚧 em andamento · ⬜ não começado

---

## Camada 0 — Núcleo (`src/lib/morse/`)

TypeScript puro. Nenhum import de `svelte`, `$app`, ou API de browser. Recebe
tempo como argumento, devolve dados.

### ✅ `alphabet.ts` — Tabela

Fonte única da verdade sobre quais caracteres existem e qual o padrão de cada um.

```ts
type Element = 'dit' | 'dah';
type CharacterKind = 'letter' | 'digit' | 'punctuation' | 'prosign';

interface MorseCharacter {
  char: string;      // 'A' | '7' | '?' | '<AR>'
  pattern: string;   // '.-'
  kind: CharacterKind;
  name?: string;
}

const CHARACTERS: readonly MorseCharacter[];
const CHAR_TO_PATTERN: ReadonlyMap<string, string>;
const PATTERN_TO_CHAR: ReadonlyMap<string, string>;
const KOCH_ORDER: readonly string[];      // 40 caracteres, ordem de introdução

patternOf(char: string): string | undefined;
charOf(pattern: string): string | undefined;
elementsOf(char: string): Element[] | undefined;
```

**Cuidado documentado:** alguns prosigns compartilham padrão com pontuação
(`<AR>` e `+` são ambos `.-.-.`). `PATTERN_TO_CHAR` resolve pela ordem de
`CHARACTERS`, e o caractere imprimível sempre ganha.

---

### ✅ `timing.ts` — Unidades, WPM e Farnsworth

Converte velocidade em durações. Todas as outras partes do sistema perguntam
aqui quanto dura alguma coisa; ninguém calcula `1200 / wpm` por conta própria.

```ts
interface SpeedSettings {
  charWpm: number;       // velocidade do caractere, >= 15
  effectiveWpm: number;  // velocidade efetiva (Farnsworth), <= charWpm
}

interface Durations {
  unitMs: number;          // 1200 / charWpm
  ditMs: number;           // 1u
  dahMs: number;           // 3u
  elementGapMs: number;    // 1u   (intra-caractere)
  charGapMs: number;       // 3u, ou esticado por Farnsworth
  wordGapMs: number;       // 7u, ou esticado por Farnsworth
}

durationsFor(speed: SpeedSettings): Durations;
unitMsFor(charWpm: number): number;
wpmFromUnitMs(unitMs: number): number;

/** Limita a velocidade ao que o produto permite; é aqui que mora o piso de 15
 *  WPM de caractere e a trava `effectiveWpm <= charWpm` usada por RF-7.1. */
clampSpeed(speed: SpeedSettings): SpeedSettings;

/** Duração de `PARIS ` nessa configuração. Serve de verificação direta: tem que
 *  dar exatamente 60000/effectiveWpm. */
parisWordMs(speed: SpeedSettings): number;

const PARIS_UNITS = 50, PARIS_ELEMENT_UNITS = 31, PARIS_GAP_UNITS = 19;
const MIN_CHAR_WPM = 15, MAX_CHAR_WPM = 60, MIN_EFFECTIVE_WPM = 3;
const DEFAULT_SPEED: SpeedSettings;   // 20 / 12
```

Fórmulas e sua justificativa em
[MORSE-REFERENCE](./MORSE-REFERENCE.md#3-farnsworth). Quando
`effectiveWpm === charWpm`, os gaps voltam exatamente a 3u e 7u — é um teste
obrigatório.

Velocidade não-positiva ou não-finita levanta `RangeError`: melhor estourar aqui
do que produzir uma timeline de `Infinity` ms lá na frente.

---

### ✅ `encode.ts` — Texto → timeline

```ts
interface TimelineEvent {
  on: boolean;      // true = tom ligado, false = silêncio
  startMs: number;  // relativo ao início da timeline
  durMs: number;
}

interface EncodedChar {
  char: string;     // 'A' | '7' | '<AR>'
  pattern: string;
  startMs: number;
  endMs: number;    // fim do último elemento; o gap seguinte não entra
}

interface Timeline {
  events: readonly TimelineEvent[];
  totalMs: number;
  /** Índice: qual caractere do texto originou cada evento. Usado para destacar
   *  a letra em execução na UI e para alinhar erros. */
  charIndexAt: readonly number[];
  chars: readonly EncodedChar[];   // os caracteres efetivamente enviados
  text: string;                    // texto normalizado
  unknown: readonly string[];      // o que a tabela não conhece
}

textToPattern(text: string): string;          // 'HI' -> '.... ..'
normalizeText(text: string): string;          // '  hi   om ' -> 'HI OM'
encodeText(text: string, speed: SpeedSettings): Timeline;
encodeChar(char: string, speed: SpeedSettings): Timeline;
```

Normaliza para maiúsculas, colapsa espaços repetidos, ignora caracteres
desconhecidos (e os reporta em `unknown`, em vez de falhar em silêncio).
Prosigns escritos como `<AR>` são lidos como um caractere só.

Decisões que o resto do sistema assume:

- **O silêncio está na timeline.** Eventos com `on: false` são emitidos junto com
  os de tom. O player ignora; o teste e o futuro `decodeTimeline` usam.
- **Um gap só entre caracteres.** Os 3u inter-caractere já incluem o 1u que
  seguiria o último elemento — nunca 1u + 3u (MORSE-REFERENCE §1).
- **Gap pertence ao caractere que ele fecha**, em `charIndexAt`; o gap
  intra-caractere pertence ao próprio caractere.
- **Sem gap pendurado no fim**: `totalMs` termina junto com o último tom.
- `textToPattern` separa caracteres por espaço e palavras por ` / `.

---

### ✅ `decode.ts` — Padrão e timeline → texto

Duas entradas distintas, que não devem se confundir. `patternToText` é
determinístico; `decodeTimeline` é a metade tolerante, que lê durações
medidas em vez de dots/dashes já separados.

```ts
// ✅ Determinístico: '.... ..' -> 'HI'
patternToText(pattern: string): string;
normalizePattern(pattern: string): string;   // aceita '·' e '—' como . e -
const UNKNOWN_CHAR = '?';                    // grupo que não existe na tabela

// ✅ Tolerante: durações reais medidas -> texto reconhecido (limiar fixo, ou
// estimado do próprio punho com `adaptive`)
interface DecodeOptions {
  speed?: SpeedSettings;   // ausente = DEFAULT_SPEED; ignorado se adaptive
  adaptive?: boolean;      // ✅ fase 5 — ver estimateThresholds abaixo
}

// ✅ fase 5, não estava no esboço original: k-means 1D (k=2) sobre as
// durações "on" separa dit de dah sem depender de SpeedSettings nenhum;
// os gaps só entram em k=3 quando há pelo menos 3 durações distintas — do
// contrário caem no fallback de 3u/7u derivado do centro do cluster de dit
// via wpmFromUnitMs, a mesma conta que analysis.ts já fazia.
estimateThresholds(events: readonly TimelineEvent[]): DecodeThresholds;

interface DecodedChar {
  char: string;            // '?' quando o padrão não existe na tabela
  pattern: string;
  startMs: number;
  endMs: number;
  confident: boolean;      // false quando algum elemento caiu perto do limiar
}

decodeTimeline(events: readonly TimelineEvent[], opts?: DecodeOptions): DecodedChar[];

// ✅ Os três limiares acima, calculados a partir de uma velocidade — usado por
// decodeTimeline e reaproveitado por keyer.ts para classificar um elemento
// assim que a tecla sobe. Não estava no esboço original deste contrato.
interface DecodeThresholds { ditDahMs: number; elementCharMs: number; charWordMs: number; }
decodeThresholds(speed: SpeedSettings): DecodeThresholds;
```

Cada limiar é o **ponto médio entre as duas durações ideais que ele separa**,
calculado com `durationsFor(speed)` em vez de multiplicar a unidade crua por
2 ou 5: sem Farnsworth isso dá exatamente a tabela 2u/2u/5u de
[MORSE-REFERENCE](./MORSE-REFERENCE.md#4-limiares-de-decodificação), mas com
Farnsworth pesado o gap inter-caractere real pode passar de `2 × unitMs` —
um limiar fixo em unidade crua classificaria gaps normais como fim de
palavra. Um elemento a menos de 30% de distância do limiar de dit/dah marca
o caractere inteiro com `confident: false`.

Um gap de silêncio pode chegar em mais de um evento (um keyer ao vivo relata
a pausa em pedaços conforme o tempo passa) — `decodeTimeline` acumula a
duração entre elementos e só decide a fronteira quando o total cruza o
limiar, nunca duas vezes para a mesma pausa.

`patternToText` separa palavras por `/` ou por dois espaços ou mais, e devolve
`UNKNOWN_CHAR` para grupo desconhecido. Prosign com padrão compartilhado não é
recuperável: `.-.-.` sempre volta como `+`, nunca como `<AR>`.

---

### ✅ `keyer.ts` — Máquina de estado do chaveamento

O módulo mais sensível do projeto. Recebe eventos de tecla com timestamp e
produz elementos. **Não** conhece teclado, áudio ou DOM — recebe `down/up` (ou
`paddleDown/paddleUp`) e um tempo, e devolve o que deve soar.

Fase 2 implementou só o straight key; iâmbico (modos A e B) chegou na fase 5.
As duas famílias de método são mutuamente exclusivas por construção —
`down`/`up` lançam num keyer iâmbico, `paddleDown`/`paddleUp` lançam num
straight — porque o straight key decide a duração pelo próprio operador,
enquanto o iâmbico é o keyer quem gera os elementos no relógio; misturar as
duas APIs na mesma instância não faz sentido físico.

```ts
type KeyerMode = 'straight' | 'iambic-a' | 'iambic-b';
type Paddle = 'dit' | 'dah';

interface KeyedElement {
  element: Element;
  startMs: number;
  durMs: number;
  /** Gap de silêncio que precede este elemento (0 no primeiro). */
  gapBeforeMs: number;
}

interface KeyerSnapshot {
  toneOn: boolean;
  elements: readonly KeyedElement[];
  currentPattern: string;   // padrão do caractere ainda em formação
}

class Keyer {
  constructor(opts: { mode: KeyerMode; speed: SpeedSettings });
  setSpeed(speed: SpeedSettings): void;   // não estava no esboço original

  // ✅ straight key
  down(timeMs: number): void;
  up(timeMs: number): void;

  // ✅ iambic (fase 5)
  paddleDown(paddle: Paddle, timeMs: number): void;
  paddleUp(paddle: Paddle, timeMs: number): void;

  /** Avança o tempo interno. No straight key, só limpa `currentPattern` quando
   *  o silêncio à direita cruza o limiar de gap de caractere — o elemento em
   *  si já foi reportado via onElement. No modo iâmbico faz o trabalho de
   *  verdade: dispara qualquer fronteira de elemento/gap que `timeMs` já
   *  alcançou (em loop — mais de uma fronteira pode ter passado desde a
   *  última chamada). */
  tick(timeMs: number): void;

  snapshot(): KeyerSnapshot;
  reset(): void;

  onToneChange?: (on: boolean, timeMs: number) => void;
  onElement?: (el: KeyedElement) => void;
}

/** ✅ KeyedElement[] -> TimelineEvent[], para alimentar decode.decodeTimeline
 *  com o que o próprio Keyer coletou. Função livre, não faz parte da classe —
 *  também não estava no esboço original. */
elementsToTimelineEvents(elements: readonly KeyedElement[], trailingSilenceMs?: number): TimelineEvent[];
```

A classificação dit/dah usa `decode.decodeThresholds(speed).ditDahMs` no
momento em que a tecla sobe — `keyer.ts` não duplica a conta do limiar, só a
reaproveita de `decode.ts` (mesma camada 0, sem ciclo: `keyer` importa de
`decode`, nunca o contrário).

O modo iâmbico exige memória de pá (*paddle memory*): no modo B, um toque na pá
oposta durante um elemento (ou durante o gap seguinte) é lembrado mesmo que
ambas as pás já estejam soltas quando o elemento em curso terminar. Modo A
não emite esse elemento extra. Essa é exatamente a diferença entre A e B, e
tem teste próprio (`keyer.test.ts`, "mode A drops..." / "mode B sends...").

Toda a temporização do iâmbico é agendada, não guiada pela cadência de
`tick()`: `paddleDown`/o fim de um elemento calculam de antemão exatamente
quando o elemento atual termina e o gap seguinte termina, a partir de
`durationsFor(speed)`; `tick(timeMs)` só verifica se essas fronteiras já
decididas foram cruzadas. Isso mantém a duração de cada dit/dah exata mesmo
chamando `tick()` em intervalos irregulares (`requestAnimationFrame`, por
exemplo) — a alternativa (medir a partir de quando `tick()` foi chamado)
deixaria a duração real do elemento depender de quão frequentemente a UI
redesenha.

Squeeze (as duas pás pressionadas) alterna a partir do último elemento
enviado (`lastElementType`); um squeeze "do zero", sem elemento anterior,
começa em dit — escolha arbitrária mas documentada, não um comportamento
observado de hardware real específico.

---

### ✅ `analysis.ts` — Análise de punho

```ts
interface ElementStats {
  meanMs: number;
  stdDevMs: number;
  count: number;
  /** Desvio relativo ao ideal: 1.0 é perfeito. */
  ratioToIdeal: number;
}

interface FistAnalysis {
  dit: ElementStats;
  dah: ElementStats;
  dahDitRatio: number;          // ideal 3.0
  elementGap: ElementStats;
  charGap: ElementStats;
  wordGap: ElementStats;
  estimatedWpm: number;
  consistencyScore: number;     // 0–100
  diagnostics: Diagnostic[];    // problemas em linguagem natural
}

interface Diagnostic {
  severity: 'info' | 'warn' | 'error';
  message: string;              // "seus dahs estão curtos: 2.3:1 em vez de 3:1"
  metric: string;
}

analyzeFist(elements: readonly KeyedElement[], speed?: SpeedSettings): FistAnalysis;
```

Se `speed` não vier, a velocidade é estimada do próprio chaveamento — assim o
usuário é avaliado pela sua **consistência**, não por bater uma velocidade alvo.
Elemento de duração zero (bounce, ou timestamp duplicado) é descartado dessa
estimativa antes de virar denominador, não conta como "dit instantâneo".

Cada `gapBeforeMs` é classificado em intra-caractere, inter-caractere ou
inter-palavra reaproveitando `decode.decodeThresholds` — mesma razão de
`keyer.ts` não duplicar a conta do limiar. `consistencyScore` renormaliza os
pesos de `docs/MORSE-REFERENCE.md#5` quando alguma categoria ainda não tem
amostra, em vez de contar a ausência como penalidade zero.

---

### ✅ `content.ts` — Geradores de conteúdo

`randomChars` e `randomGroups` prontos desde a fase 1, com PRNG próprio
(mulberry32). `commonWords`, `callsigns` e `qsoScript` chegaram na fase 5 —
todos descartam palavra inteira (nunca caractere isolado) que não caiba no
charset, então um aprendiz com poucos caracteres liberados recebe `''` da
maioria: é conteúdo avançado por design, não um degrade parcial.

```ts
interface GeneratorOptions {
  charset: readonly string[];   // caracteres liberados
  count: number;
  seed?: number;                // reprodutibilidade em testes
}

randomChars(opts: GeneratorOptions): string;
randomGroups(opts: GeneratorOptions & { groupSize?: number }): string;  // padrão 5
commonWords(opts: GeneratorOptions): string;
callsigns(opts: GeneratorOptions): string;
qsoScript(opts: { charset?: readonly string[]; seed?: number }): string;
```

Todos aceitam `seed` e usam PRNG próprio, não `Math.random()` — teste de
gerador precisa ser determinístico.

Filtro obrigatório: nunca gerar conteúdo com caractere fora do `charset`.
Palavras e QSO que não couberem no conjunto liberado são descartados na geração.

---

### ✅ `session.ts` — Sessão, pontuação e progressão Koch

`alignAttempts` e `scoreSession` prontos desde a fase 1; `KochProgress` e o
resto da progressão Koch chegaram na fase 4.

```ts
interface Attempt {
  expected: string;
  actual: string;
  correct: boolean;
  responseMs: number;
  atMs: number;
}

interface SessionResult {
  mode: 'learn' | 'copy' | 'send';
  startedAt: number;
  durationMs: number;
  attempts: readonly Attempt[];
  accuracy: number;
  charWpm: number;
  effectiveWpm: number;
}

// ✅ scoreSession recebe isto além de attempts: mode, tempo e velocidade são
// fatos da sessão, não algo recuperável de comparações caractere a caractere.
// Ajuste em relação ao esboço original deste contrato.
interface SessionMeta {
  mode: SessionResult['mode'];
  startedAt: number;
  durationMs: number;
  speed: SpeedSettings;
}

interface KochProgress {
  unlockedCount: number;                    // quantos da KOCH_ORDER
  perChar: Record<string, CharStats>;
  currentChar: string;
}

interface CharStats { correct: number; wrong: number; confusedWith: Record<string, number>; }

/** ✅ Alinha enviado x digitado tratando inserção, omissão e troca (Levenshtein
 *  com rastreio), para que uma letra perdida não desalinhe o resto.
 *  responseMs/atMs voltam 0: uma comparação de duas strings não carrega
 *  timing por caractere. */
alignAttempts(sent: string, typed: string): Attempt[];

// ✅
scoreSession(attempts: readonly Attempt[], meta: SessionMeta): SessionResult;
// ✅ deviates from the sketch above: KochProgress carries one more field,
// `recentCurrent` (a rolling window bounded to `UNLOCK_WINDOW`), because the
// unlock check needs the last N responses to the *current* character
// specifically — CharStats' lifetime correct/wrong counters can't answer that.
shouldUnlockNext(progress: KochProgress, window?: number): boolean;   // >=90% em 50
nextDrillChar(progress: KochProgress, rng: () => number): string;     // viés p/ os fracos
// ✅ fase 4, não estava no esboço original: dashboard (RF-1.x) precisa dessas
// três sem duplicar regra de negócio na rota ou na store.
createInitialProgress(): KochProgress;
unlockNext(progress: KochProgress): KochProgress;
recordAttempt(progress: KochProgress, expected: string, actual: string): KochProgress;
activeChars(progress: KochProgress): string[];
dominatedChars(progress: KochProgress): string[];
totalPracticeMs(sessions: readonly SessionResult[]): number;
computeStreakDays(sessions: readonly SessionResult[], now?: number): number;
recommendNextMode(progress: KochProgress, speed: SpeedSettings): SessionResult['mode'];
```

O alinhamento é o detalhe que faz ou quebra o `/copy`: comparar posição a
posição faz uma única omissão marcar todo o resto como erro, e a estatística vira
lixo.

---

## Camada 1 — Plataforma (`src/lib/platform/`)

Único lugar que toca API de browser. Cada módulo esconde uma API atrás de uma
interface testável com fake.

### ✅ `audio/context.ts`

```ts
getAudioContext(): AudioContext;   // singleton, latencyHint 'interactive'
resumeAudio(): Promise<void>;      // chamar em gesto do usuário
isAudioReady(): boolean;
```

### ✅ `audio/sidetone.ts`

Tom ao vivo para o chaveamento. Oscilador contínuo, gate no ganho (D-3).

```ts
class Sidetone {
  constructor(opts?: { frequencyHz?: number; volume?: number });
  start(): void;                 // liga o oscilador (ganho em 0)
  gate(on: boolean, atTime?: number): void;   // no-op antes de start()
  setFrequency(hz: number): void;
  setVolume(v: number): void;
  stop(): void;
}
```

Assim como `TimelinePlayer`, `ctx` é um getter buscado só em `start()`, não um
campo preenchido no construtor — `KeyInput.svelte` instancia `Sidetone` no
corpo do componente, que roda também durante o SSR do build estático. Isso
mudou na fase 2: antes o construtor pegava o `AudioContext` na hora, o que
quebraria a renderização no servidor assim que um componente real passasse a
instanciar a classe.

### ✅ `audio/player.ts`

Toca uma `Timeline` inteira, agendada de antemão (D-2).

```ts
class TimelinePlayer {
  play(timeline: Timeline, opts?: { frequencyHz?: number; volume?: number }): Promise<void>;
  stop(): void;
  get isPlaying(): boolean;
  /** Posição atual em ms, para destacar o caractere em execução. */
  get positionMs(): number;
}
```

`ctx` é um getter, não um campo preenchido no construtor: o componente que
instancia `TimelinePlayer` roda também durante o SSR do build estático, onde
`AudioContext` não existe. Buscar o contexto só na hora de tocar evita que a
mera construção do player quebre a renderização no servidor.

### ✅ `input/keyboard.ts`

```ts
interface KeyBinding { straight: string; ditPaddle: string; dahPaddle: string; }  // KeyboardEvent.code
const DEFAULT_KEY_BINDING: KeyBinding;   // Space / Comma / Period

interface KeySource {
  attach(target: Window | HTMLElement): void;
  detach(): void;
  onDown?: (key: 'straight' | 'dit' | 'dah', timeMs: number) => void;
  onUp?: (key: 'straight' | 'dit' | 'dah', timeMs: number) => void;
}

createKeyboardSource(bindings: KeyBinding): KeySource;
```

Obrigações: descartar `event.repeat` (RNF-1.5), `preventDefault` no espaço,
usar `event.timeStamp` (D-1), e liberar a tecla ao perder o foco da janela —
senão um `alt-tab` no meio de um dah deixa o tom preso. `attach` é sempre
chamado com `window`: o straight key precisa funcionar mesmo sem foco na
superfície de chaveamento, como uma tecla física de verdade.

### ✅ `input/pointer.ts`

Mesma interface `KeySource`, via `pointerdown`/`pointerup`/`pointercancel`,
para mobile (RF-4.6). Uma instância só reporta `'straight'` — duas pás
independentes por toque (fase 5) não pediram um segundo nome de tecla aqui,
só uma segunda *instância*: `KeyInput.svelte` desenha duas zonas de toque no
modo iâmbico e liga um `createPointerSource()` a cada uma, traduzindo o
`'straight'` de cada instância para `paddleDown('dit', …)`/`paddleDown('dah', …)`
ele mesmo — este módulo continua agnóstico de modo. `pointercancel` (o
navegador assumindo o gesto, a caneta levantando) também libera a tecla, pelo
mesmo motivo do `blur` no teclado.

```ts
createPointerSource(): KeySource;
```

### ✅ `storage/settings.ts`

```ts
loadSettings(): AppSettings;
saveSettings(s: AppSettings): void;
```

### ✅ `storage/history.ts`

```ts
saveSession(r: SessionResult): Promise<void>;
listSessions(filter?: { mode?: string; since?: number }): Promise<SessionResult[]>;
loadProgress(): Promise<KochProgress>;
saveProgress(p: KochProgress): Promise<void>;
exportAll(): Promise<string>;      // JSON
importAll(json: string): Promise<void>;
clearAll(): Promise<void>;
```

Esquema versionado com migração (RNF-3.3) — mas não como bump de
`DB_VERSION` do IndexedDB a cada campo novo. `sanitizeProgress` e uma
sanitização equivalente para sessões preenchem o que um registro mais antigo
não tinha, o mesmo padrão que `storage/settings.ts` já usa para
`localStorage`. `DB_VERSION` só sobe quando o layout de object stores muda de
verdade — nenhuma mudança até agora precisou disso. Testado com
`fake-indexeddb` (devDependency só de teste).

---

## Camada 2 — Estado (`src/lib/stores/`)

| Módulo | Conteúdo | Estado |
|---|---|---|
| `settings.svelte.ts` | Configurações reativas, persistidas a cada mudança | ✅ |
| `progress.svelte.ts` | Progresso Koch, histórico de sessões e estatísticas por caractere | ✅ |
| `session.svelte.ts` | Sessão em curso: alvo, tentativas, tempo restante | ⬜ |

Regra: store **não** contém regra de negócio. Ela guarda estado e delega para o
núcleo. Se aparecer `1200 / wpm` dentro de uma store, está no lugar errado.

`progress.svelte.ts` não chegou a precisar de `session.svelte.ts` ao lado:
`/learn`, `/copy` e `/send` continuam guardando o estado de sessão em curso
(`phase`, `target`, `attempts`) como `$state` local da própria rota — é
estado específico de UI de cada tela, não algo que outra tela precisaria ler.
Uma store de sessão só ganharia razão de existir se duas rotas passassem a
compartilhar uma sessão em andamento, o que não é o caso.

Novidade que o esboço original não previa: `#persist()` (e `addSession`)
passam por `$state.snapshot()` antes de entregar dados ao IndexedDB. O
algoritmo de clonagem estruturada do navegador rejeita o proxy reativo do
Svelte 5 (`DataCloneError: ... could not be cloned`) — só aparece testando de
verdade no navegador, porque `morse/session.ts` é puro e os testes unitários
nunca constroem um `KochProgress` a partir de um `$state`.

---

## Camada 3 — Componentes (`src/lib/components/`)

| Componente | Papel | Estado |
|---|---|---|
| `MorsePattern.svelte` | Desenha um padrão em escala (dah = 3 × dit) | ✅ |
| `UnderConstruction.svelte` | Tela cuja fase ainda não chegou: diz o que virá e quando | ✅ |
| `MorseTable.svelte` | Tabela de referência, clique toca o som | ⬜ |
| `KeyInput.svelte` | Superfície de chaveamento (teclado + toque), com indicador de tom | ✅ |
| `TimingChart.svelte` | Barras de timing real vs ideal, canvas, redesenho em rAF | ✅ |
| `ElementHistogram.svelte` | Histograma de durações de elemento | ✅ |
| `CopyInput.svelte` | Campo de digitação do treino de recepção | ⬜ |
| `DiffView.svelte` | Alinhamento enviado × digitado, com marcação de erro | ✅ |
| `SpeedControl.svelte` | Ajuste de char/effective WPM, com o limite entre eles | ✅ |
| `ProgressRing.svelte` | Progresso Koch | ⬜ (fase 4 renderizou como texto/números em `/`, não anel — ver nota) |
| `ConfusionMatrix.svelte` | Matriz de confusão | ⬜ (fase 4 renderizou como tabela em `/stats`, não componente — ver nota) |
| `StatCard.svelte` | Métrica individual | ⬜ (fase 4 renderizou inline em `/`, não componente — ver nota) |

Os três acima ficaram sem componente dedicado: `/` e `/stats` só têm cada um
o seu próprio card/tabela, então extrair um componente reutilizável não tinha
um segundo caller para justificar a abstração ainda (regra do projeto: sem
abstração prematura). Extrai quando uma segunda tela precisar da mesma peça.

---

## Camada 4 — Rotas (`src/routes/`)

Layout raiz com a navegação entre as oito rotas: ✅. A lista de telas, com rótulo
e resumo, vive em `src/lib/navigation.ts` — é a fonte única do menu e dos cards
da home.

| Rota | RF cobertos | Estado |
|---|---|---|
| `/` | RF-1.x ✅ | ✅ |
| `/learn` | RF-2.x ✅ | ✅ |
| `/copy` | RF-3.1 a 3.5 ✅ | ✅ |
| `/send` | RF-4.1 a 4.7 ✅ | ✅ |
| `/timing` | RF-5.x | ✅ |
| `/reference` | RF-6.1 a 6.5 ✅ | ✅ |
| `/settings` | RF-7.1 a 7.4, 7.6 ✅ · 7.5 (duração padrão de sessão) pendente | 🚧 |
| `/stats` | RF-8.x ✅ | ✅ |

---

## Grafo de dependências

```
routes ──> components ──> stores ──> platform ──> morse (núcleo)
   │            │            │                       ▲
   └────────────┴────────────┴───────────────────────┘
                   (todos podem usar o núcleo direto)
```

Nenhuma seta aponta para a esquerda. Um import de `components` dentro de
`platform`, ou de qualquer coisa dentro de `morse/`, é erro de arquitetura.
