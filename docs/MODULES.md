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

### 🚧 `decode.ts` — Padrão e timeline → texto

Duas entradas distintas, que não devem se confundir. `patternToText` está pronto;
`decodeTimeline` chega com o keyer, na fase 2.

```ts
// ✅ Determinístico: '.... ..' -> 'HI'
patternToText(pattern: string): string;
normalizePattern(pattern: string): string;   // aceita '·' e '—' como . e -
const UNKNOWN_CHAR = '?';                    // grupo que não existe na tabela

// ⬜ Tolerante: durações reais medidas -> texto reconhecido
interface DecodeOptions {
  speed?: SpeedSettings;   // se ausente, estima adaptativamente
  adaptive?: boolean;
}

interface DecodedChar {
  char: string;            // '?' quando o padrão não existe na tabela
  pattern: string;
  startMs: number;
  endMs: number;
  confident: boolean;      // false quando algum elemento caiu perto do limiar
}

decodeTimeline(events: readonly TimelineEvent[], opts?: DecodeOptions): DecodedChar[];
```

Classificação de elemento por limiar em **2 unidades** (dit abaixo, dah acima);
separação de caractere em 2u de silêncio, de palavra em 5u. Esses limiares ficam
no meio do caminho entre os valores ideais, que é o ponto de menor erro para um
punho irregular — detalhado em
[MORSE-REFERENCE](./MORSE-REFERENCE.md#4-limiares-de-decodificação).

`patternToText` separa palavras por `/` ou por dois espaços ou mais, e devolve
`UNKNOWN_CHAR` para grupo desconhecido. Prosign com padrão compartilhado não é
recuperável: `.-.-.` sempre volta como `+`, nunca como `<AR>`.

---

### ⬜ `keyer.ts` — Máquina de estado do chaveamento

O módulo mais sensível do projeto. Recebe eventos de tecla com timestamp e
produz elementos. **Não** conhece teclado, áudio ou DOM — recebe `down/up` e um
tempo, e devolve o que deve soar.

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

  // straight key
  down(timeMs: number): void;
  up(timeMs: number): void;

  // iambic
  paddleDown(paddle: Paddle, timeMs: number): void;
  paddleUp(paddle: Paddle, timeMs: number): void;

  /** Avança o tempo interno. Chamado no rAF; obrigatório no modo iâmbico, onde
   *  os elementos são gerados pelo relógio e não pela tecla. */
  tick(timeMs: number): void;

  snapshot(): KeyerSnapshot;
  reset(): void;

  onToneChange?: (on: boolean, timeMs: number) => void;
  onElement?: (el: KeyedElement) => void;
}
```

O modo iâmbico exige memória de pá (*paddle memory*): no modo B, um toque na pá
oposta durante um elemento é lembrado e emitido depois. Modo A não emite esse
elemento extra. Essa é exatamente a diferença entre A e B, e cada um precisa de
teste próprio.

---

### ⬜ `analysis.ts` — Análise de punho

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

---

### 🚧 `content.ts` — Geradores de conteúdo

`randomChars` e `randomGroups` estão prontos, com PRNG próprio (mulberry32).
`commonWords`, `callsigns` e `qsoScript` chegam na fase 5.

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

### 🚧 `session.ts` — Sessão, pontuação e progressão Koch

`alignAttempts` e `scoreSession` estão prontos (fase 1); `KochProgress` e o
resto da progressão Koch chegam na fase 4.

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
shouldUnlockNext(progress: KochProgress, window?: number): boolean;   // >=90% em 50
nextDrillChar(progress: KochProgress, rng: () => number): string;     // viés p/ os fracos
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
  gate(on: boolean, atTime?: number): void;
  setFrequency(hz: number): void;
  setVolume(v: number): void;
  stop(): void;
}
```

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

### ⬜ `input/keyboard.ts`

```ts
interface KeyBinding { straight: string; ditPaddle: string; dahPaddle: string; }  // KeyboardEvent.code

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
senão um `alt-tab` no meio de um dah deixa o tom preso.

### ⬜ `input/pointer.ts`

Mesma interface `KeySource`, via `pointerdown`/`pointerup`, para mobile (RF-4.6).

### ✅ `storage/settings.ts`

```ts
loadSettings(): AppSettings;
saveSettings(s: AppSettings): void;
```

### ⬜ `storage/history.ts`

```ts
saveSession(r: SessionResult): Promise<void>;
listSessions(filter?: { mode?: string; since?: number }): Promise<SessionResult[]>;
loadProgress(): Promise<KochProgress>;
saveProgress(p: KochProgress): Promise<void>;
exportAll(): Promise<string>;      // JSON
importAll(json: string): Promise<void>;
clearAll(): Promise<void>;
```

Esquema versionado com migração (RNF-3.3).

---

## Camada 2 — Estado (`src/lib/stores/`)

| Módulo | Conteúdo | Estado |
|---|---|---|
| `settings.svelte.ts` | Configurações reativas, persistidas a cada mudança | ✅ |
| `progress.svelte.ts` | Progresso Koch e estatísticas por caractere | ⬜ |
| `session.svelte.ts` | Sessão em curso: alvo, tentativas, tempo restante | ⬜ |

Regra: store **não** contém regra de negócio. Ela guarda estado e delega para o
núcleo. Se aparecer `1200 / wpm` dentro de uma store, está no lugar errado.

---

## Camada 3 — Componentes (`src/lib/components/`)

| Componente | Papel | Estado |
|---|---|---|
| `MorsePattern.svelte` | Desenha um padrão em escala (dah = 3 × dit) | ✅ |
| `UnderConstruction.svelte` | Tela cuja fase ainda não chegou: diz o que virá e quando | ✅ |
| `MorseTable.svelte` | Tabela de referência, clique toca o som | ⬜ |
| `KeyInput.svelte` | Superfície de chaveamento (teclado + toque), com indicador de tom | ⬜ |
| `TimingChart.svelte` | Barras de timing real vs ideal, canvas, redesenho em rAF | ⬜ |
| `ElementHistogram.svelte` | Histograma de durações de elemento | ⬜ |
| `CopyInput.svelte` | Campo de digitação do treino de recepção | ⬜ |
| `DiffView.svelte` | Alinhamento enviado × digitado, com marcação de erro | ✅ |
| `SpeedControl.svelte` | Ajuste de char/effective WPM, com o limite entre eles | ✅ |
| `ProgressRing.svelte` | Progresso Koch | ⬜ |
| `ConfusionMatrix.svelte` | Matriz de confusão | ⬜ |
| `StatCard.svelte` | Métrica individual | ⬜ |

---

## Camada 4 — Rotas (`src/routes/`)

Layout raiz com a navegação entre as oito rotas: ✅. A lista de telas, com rótulo
e resumo, vive em `src/lib/navigation.ts` — é a fonte única do menu e dos cards
da home.

| Rota | RF cobertos | Estado |
|---|---|---|
| `/` | RF-1.x | 🚧 apresentação do projeto; dashboard real na fase 4 |
| `/learn` | RF-2.x | ⬜ |
| `/copy` | RF-3.1 (parcial: aleatório letras/números, sem palavras/callsigns/QSO) · 3.2 (só por blocos) · 3.3, 3.4 ✅ · 3.5 pendente | 🚧 |
| `/send` | RF-4.x | ⬜ |
| `/timing` | RF-5.x | ⬜ |
| `/reference` | RF-6.1, 6.2, 6.4, 6.5 ✅ · 6.3 (códigos Q) pendente | 🚧 |
| `/settings` | RF-7.1, 7.2 ✅ · 7.3–7.6 pendentes | 🚧 |
| `/stats` | RF-8.x | ⬜ |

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
