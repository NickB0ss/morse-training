# Arquitetura

## 1. Stack

| Camada | Escolha |
|---|---|
| Framework | SvelteKit 2 + Svelte 5 (runes) |
| Linguagem | TypeScript, `strict` |
| Build | Vite 8 |
| Estilo | Tailwind CSS 4 (plugin Vite) |
| Testes | Vitest (núcleo em ambiente `node`, sem DOM) |
| Deploy | `adapter-static` → hospedagem estática (GitHub Pages) |

Sem backend, sem banco, sem autenticação: a aplicação inteira roda no navegador
e guarda estado localmente.

## 2. Camadas

A regra estrutural é uma só: **o que mede tempo não sabe o que é uma tela, e o
que desenha tela não mede tempo.**

```
┌─────────────────────────────────────────────────────────┐
│  Camada 4 — Rotas          src/routes/**                │
│  Páginas, layout, navegação                             │
├─────────────────────────────────────────────────────────┤
│  Camada 3 — Componentes    src/lib/components/**         │
│  UI reutilizável. Recebe dados, emite intenção.          │
├─────────────────────────────────────────────────────────┤
│  Camada 2 — Estado         src/lib/stores/**             │
│  Settings, progresso, sessão em curso. Runes/stores.     │
├─────────────────────────────────────────────────────────┤
│  Camada 1 — Plataforma     src/lib/platform/**           │
│  Áudio, teclado, ponteiro, storage. Toca APIs do browser.│
├─────────────────────────────────────────────────────────┤
│  Camada 0 — Núcleo         src/lib/morse/**              │
│  TypeScript puro. Zero DOM, zero Svelte, 100% testável.  │
└─────────────────────────────────────────────────────────┘
```

Dependências apontam **só para baixo**. O núcleo não importa nada das camadas
acima; a camada de plataforma não importa componentes. Isso não é purismo: é o
que permite testar toda a lógica de timing com timestamps injetados, sem
navegador e sem relógio real.

## 3. Fluxo de dados

### 3.1 Recepção (`/learn`, `/copy`) — saída de áudio

```
gerador de conteúdo        →  texto alvo
  (morse/content)
        ↓
encode                     →  Timeline: [{ on, startMs, durMs }, ...]
  (morse/encode)
        ↓
player                     →  agenda no AudioContext (currentTime + offset)
  (platform/audio)
        ↓
usuário digita             →  comparação e alinhamento
        ↓
scoring                    →  atualiza progresso e matriz de confusão
  (morse/session)
```

O ponto importante: `encode` produz uma **timeline em milissegundos**, um dado
puro. Quem toca isso — o `AudioContext`, um teste unitário, ou um futuro
renderizador visual — é problema de outra camada.

### 3.2 Transmissão (`/send`, `/timing`) — entrada de teclado

```
keydown / keyup            →  { down: boolean, timeMs: event.timeStamp }
  (platform/input)
        ↓
Keyer (máquina de estado)  →  gate de sidetone (imediato)
  (morse/keyer)            →  elementos + gaps com duração medida
        ↓
decode                     →  texto reconhecido
  (morse/decode)
        ↓
analysis                   →  desvio vs ideal, métricas, diagnóstico
  (morse/analysis)
        ↓
UI lê snapshot em rAF
```

O `Keyer` guarda estado mutável fora do sistema de reatividade do Svelte. A UI
não é notificada por evento de tecla — ela **puxa** um snapshot a cada frame.
Se o render engasgar, o timing já foi registrado corretamente de qualquer forma.

## 4. Decisões técnicas

Cada decisão abaixo tem uma razão concreta; estão registradas porque a alternativa
"óbvia" é geralmente a errada aqui.

### D-1 — Timestamps vêm de `event.timeStamp`

`event.timeStamp` é um `DOMHighResTimeStamp` gravado quando o evento ocorreu, na
mesma origem de tempo de `performance.now()`. Se o JavaScript atrasar 30 ms por
GC ou layout, `Date.now()` no handler registra o atraso como parte do
chaveamento — `event.timeStamp` não. Sozinho, isso elimina a maior fonte de
jitter percebido.

### D-2 — Áudio agendado na timeline do `AudioContext`, nunca com `setTimeout`

`setTimeout` tem resolução e pontualidade ruins (pior ainda em aba de fundo, onde
é limitado a 1 s). O relógio do `AudioContext` é derivado da taxa de amostragem e
é preciso ao sample. Toda sequência de áudio é agendada de antemão em
`ctx.currentTime + offset`.

### D-3 — Oscilador contínuo com gate no ganho

Criar e destruir um `OscillatorNode` por elemento aloca objetos no caminho
crítico e produz glitch. Em vez disso: um oscilador vivo o tempo todo, ganho em
zero, e rampas de ~5 ms para abrir e fechar. Rampa é obrigatória — um degrau seco
no ganho gera um click audível bem desagradável em sessões longas.

### D-4 — Núcleo sem DOM

Todo o `src/lib/morse/**` recebe tempo como argumento e devolve dados. Nenhuma
chamada a `performance.now()` lá dentro. Testar "um dit de 60 ms seguido de gap
de 180 ms decodifica como E + fim de caractere" vira um teste de função pura, de
milissegundos, determinístico.

### D-5 — Svelte em vez de React

O analisador de timing redesenha a 60 fps enquanto o usuário chaveia. Svelte 5
compila para atualizações diretas de DOM, sem VDOM e sem re-render de árvore,
o que reduz o trabalho por frame no exato momento em que a latência importa.
Roteamento por arquivos e build estático fecham o pacote.

### D-6 — Estado local, sem backend

Não há nada no produto que exija servidor. Sem backend: sem custo, sem latência,
sem conta, funciona offline, e o dado do usuário nunca sai da máquina dele.
O preço é que progresso não sincroniza entre dispositivos — mitigado pelo
export/import JSON (RF-7.6).

### D-7 — Sem modo "morse devagar"

Decisão de produto com consequência técnica: a velocidade de caractere tem piso
de 15 WPM na UI, e a lentidão desejada é obtida por Farnsworth. Ver
[SPEC §1.1](./SPEC.md#11-princípio-pedagógico-dirige-o-design-inteiro).

### D-8 — `localStorage` para settings, IndexedDB para histórico

Settings são poucos, pequenos e lidos na inicialização — `localStorage` síncrono
é o certo. Histórico de sessões cresce sem limite e é consultado por filtro:
IndexedDB. Misturar os dois na mesma camada de storage é o que evita que a
escolha vaze para o resto do código.

## 5. Estrutura de diretórios

```
src/
  lib/
    morse/          # Camada 0 — núcleo puro (ver MODULES.md)
      alphabet.ts
      timing.ts
      encode.ts
      decode.ts
      keyer.ts
      analysis.ts
      content.ts
      session.ts
      *.test.ts
    platform/       # Camada 1 — APIs do browser
      audio/
      input/
      storage/
    stores/         # Camada 2 — estado da aplicação
    components/     # Camada 3 — UI reutilizável
  routes/           # Camada 4 — páginas
docs/               # esta documentação
static/             # assets estáticos
```

## 6. Testes

- **Núcleo** — unitários com Vitest, ambiente `node`. Cobrem tabela, encode,
  decode, timing, máquina de estado do keyer e análise. Timestamps sempre
  injetados.
- **Round-trip** como propriedade central: `decode(encode(texto)) === texto`
  para todo o alfabeto e para texto aleatório.
- **Plataforma** — testada por contrato com fakes (um `AudioContext` falso que
  registra o que foi agendado), não com áudio real.
- **UI** — verificação de tipos por `svelte-check`; testes de componente só onde
  houver lógica não trivial.
