# Especificação do Produto

## 1. Visão

Uma aplicação web que treina código Morse de verdade — não um tradutor com
tabela na tela. O objetivo do usuário ao final é **copiar** (ouvir e escrever)
e **transmitir** (chavear) em pelo menos 15 WPM, com timing dentro da tolerância
que um operador humano do outro lado consegue decodificar sem esforço.

### 1.1 Princípio pedagógico (dirige o design inteiro)

Morse é aprendido como **som**, não como desenho. O erro clássico é memorizar a
tabela visual e traduzir mentalmente "ponto-traço → A". Isso funciona até ~10 WPM
e depois trava permanentemente, porque a tradução consciente não escala — e é
muito difícil de desaprender.

Por isso o produto adota, como padrão não-negociável:

- **Método Koch** — velocidade de caractere alta desde a primeira sessão
  (18–20 WPM), com apenas 2 caracteres, adicionando um novo só quando a precisão
  passa de 90%. O aluno nunca ouve morse "devagar".
- **Farnsworth** — o caractere é rápido, mas o espaço entre caracteres é
  esticado. Isso dá tempo de reagir sem ensinar o som errado.
- **A tabela é referência, não treino.** A página `/reference` existe para
  consulta e curiosidade; nenhum modo de treino a exibe durante o exercício.

Consequência de produto: **não existe modo "devagar"**. O que o usuário ajusta é
a velocidade *efetiva* (Farnsworth), nunca a velocidade do caractere abaixo de
15 WPM. Isso é intencional e deve ser explicado na UI, não escondido.

### 1.2 Não-objetivos

Fora de escopo, para deixar claro o que **não** vamos construir:

- Decodificação de áudio real (microfone / receptor de rádio). Grande, ruidoso,
  e não serve ao aprendizado.
- Rede: multiplayer, QSO com outra pessoa, ranking online.
- Backend, contas de usuário, login. Todo estado é local ao navegador.
- Tradutor texto↔morse como funcionalidade principal (existe embutido no
  gerador, mas não é um produto).

---

## 2. Usuários e cenários

| Perfil | Cenário |
|---|---|
| **Iniciante absoluto** | Nunca ouviu morse. Abre o site, começa em `/learn`, aprende K e M na primeira sessão de 10 min. |
| **Aprendiz intermediário** | Conhece 20 caracteres. Usa `/copy` para ganhar velocidade e `/stats` para ver quais letras confunde. |
| **Aprendiz de transmissão** | Já copia razoavelmente. Usa `/send` e `/timing` para corrigir o próprio punho ("fist"). |
| **Consulta rápida** | Quer lembrar o prosign `<SK>`. Vai direto em `/reference`. |

Sessão típica: **5 a 15 minutos**, diária. O produto deve ser utilizável em
sessões curtas — nada de fluxo de onboarding longo ou exercício que só faz
sentido em 40 minutos.

---

## 3. Requisitos funcionais por tela

Cada tela abaixo é uma rota. `RF-x.y` são os identificadores usados no
[ROADMAP](./ROADMAP.md) para rastrear implementação.

### 3.1 `/` — Dashboard

- **RF-1.1** Mostra o progresso Koch: caracteres dominados, o caractere atual em
  aprendizado, e quantos faltam dos 40.
- **RF-1.2** Mostra streak (dias consecutivos com pelo menos uma sessão) e tempo
  total praticado.
- **RF-1.3** Botão "Continuar treino" que leva ao modo recomendado pelo estado
  atual (ver RF-1.5).
- **RF-1.4** Resumo das últimas 5 sessões: modo, precisão, WPM.
- **RF-1.5** Recomendação de próximo passo, com regra explícita:
  - precisão do caractere atual < 90% → `/learn`
  - ≥ 90% mas velocidade efetiva < velocidade de caractere → `/copy`
  - todos os caracteres do conjunto dominados → `/send`

### 3.2 `/learn` — Aprendizado (Koch)

- **RF-2.1** Toca um caractere sorteado do conjunto ativo (os já dominados + o
  novo em treino), com viés que favorece o caractere novo e os de pior histórico.
- **RF-2.2** Usuário responde digitando a letra no teclado. Sem campo de texto
  visível a ser clicado — a tecla é a resposta.
- **RF-2.3** Feedback imediato: acerto avança para o próximo; erro mostra qual
  era, retoca o som, e reenfileira o caractere.
- **RF-2.4** Nenhuma tabela, dica visual de padrão, ou representação `.-` durante
  o exercício. O som é a única fonte.
- **RF-2.5** Ao atingir ≥ 90% de precisão em uma janela de 50 respostas com o
  caractere novo, oferece desbloquear o próximo da ordem Koch.
- **RF-2.6** Sessão termina por tempo (padrão 5 min) ou por comando do usuário,
  e grava o resultado.

### 3.3 `/copy` — Treino de recepção

- **RF-3.1** Fontes de conteúdo selecionáveis:
  - caracteres aleatórios do conjunto dominado
  - grupos de 5 caracteres (formato de treino clássico)
  - palavras comuns em inglês filtradas pelo conjunto dominado
  - indicativos de chamada (callsigns) gerados
  - QSO simulado (diálogo de rádio realista, com códigos Q e abreviações)
- **RF-3.2** Dois modos de entrada:
  - **ao vivo** — digita enquanto ouve, sem pausa
  - **por blocos** — ouve um grupo, digita, confere
- **RF-3.3** Correção mostra alinhamento caractere a caractere entre o enviado e
  o digitado, destacando inserções, omissões e trocas.
- **RF-3.4** Ajuste de velocidade de caractere e velocidade efetiva independentes.
- **RF-3.5** Registra por caractere: acertos, erros, e **com o que foi
  confundido** (a matriz de confusão alimenta `/stats`).

### 3.4 `/send` — Treino de transmissão

- **RF-4.1** O site pede um alvo ("transmita: HELLO") e escuta o chaveamento.
- **RF-4.2** Tipos de chave suportados:
  - **straight key** — uma tecla (padrão: barra de espaço); a duração do
    pressionamento decide dit ou dah
  - **iambic paddle** — duas teclas (padrão: `,` e `.`); os elementos são gerados
    automaticamente no timing correto, modos A e B
- **RF-4.3** Sidetone audível durante o chaveamento, com latência imperceptível.
- **RF-4.4** Decodifica em tempo real e mostra **o que foi entendido**, não o que
  era esperado — é assim que o usuário percebe que seu punho está errado.
- **RF-4.5** Ao final, compara o decodificado com o alvo e pontua.
- **RF-4.6** Entrada alternativa por mouse/toque, para uso em celular.
- **RF-4.7** Modo livre: chaveia o que quiser, o site só decodifica.

### 3.5 `/timing` — Analisador de punho

- **RF-5.1** Visualização de barras da sequência chaveada, em escala de tempo
  real, com o ideal sobreposto.
- **RF-5.2** Métricas por sessão:
  - duração média de dit e de dah, com desvio padrão
  - razão dah:dit (ideal 3.0)
  - gaps intra-caractere, inter-caractere e inter-palavra vs ideal
  - WPM estimado
  - **score de consistência** (0–100) — ver RF-5.4
- **RF-5.3** Histograma das durações de elemento; um punho bom mostra duas
  colunas estreitas e bem separadas.
- **RF-5.4** O score de consistência é definido, não arbitrário: penaliza
  proporcionalmente o desvio de cada elemento e gap em relação ao ideal, com
  tolerância documentada em [MORSE-REFERENCE](./MORSE-REFERENCE.md#tolerâncias).
- **RF-5.5** Aponta o defeito específico em texto ("seus dahs estão curtos:
  2.3:1 em vez de 3:1"), porque o número sozinho não ensina.

### 3.6 `/reference` — Referência

- **RF-6.1** Tabela completa: letras, dígitos, pontuação, prosigns.
- **RF-6.2** Cada linha toca o som ao ser clicada.
- **RF-6.3** Códigos Q e abreviações comuns de rádio.
- **RF-6.4** Busca por caractere ou por padrão.
- **RF-6.5** Aviso visível de que consultar a tabela durante o treino atrapalha
  o aprendizado (ver §1.1) — o usuário precisa saber *por que* ela está separada.

### 3.7 `/settings` — Configurações

- **RF-7.1** Velocidade de caractere (WPM) e velocidade efetiva (Farnsworth),
  com a efetiva limitada a ≤ velocidade de caractere.
- **RF-7.2** Frequência do tom (400–1000 Hz, padrão 600 Hz) e volume.
- **RF-7.3** Tipo de chave e remapeamento das teclas.
- **RF-7.4** Modo iâmbico A ou B.
- **RF-7.5** Duração padrão de sessão.
- **RF-7.6** Exportar e importar progresso em JSON; apagar todos os dados.

### 3.8 `/stats` — Estatísticas

- **RF-8.1** Evolução de precisão e WPM ao longo do tempo.
- **RF-8.2** Precisão por caractere, ordenada do pior para o melhor.
- **RF-8.3** Matriz de confusão — quais pares o usuário troca.
- **RF-8.4** Histórico de sessões com filtro por modo.

---

## 4. Requisitos não-funcionais

### RNF-1 — Fidelidade de timing (o requisito mais importante)

- **RNF-1.1** Todo timestamp de input vem de `event.timeStamp`, jamais de
  `Date.now()` dentro do handler. O timestamp reflete quando o evento ocorreu,
  não quando o JavaScript conseguiu processá-lo.
- **RNF-1.2** O erro de medição do timing de chaveamento deve ficar abaixo de
  **2 ms**. Referência: a 20 WPM um dit tem 60 ms, então 2 ms é ~3% — abaixo da
  variação de um operador humano treinado.
- **RNF-1.3** O áudio é agendado na timeline do `AudioContext`
  (`ctx.currentTime + offset`), nunca por `setTimeout`.
- **RNF-1.4** Nenhuma renderização de framework é disparada por evento de tecla.
  A UI lê o estado do keyer em `requestAnimationFrame`.
- **RNF-1.5** Auto-repeat do sistema operacional (`event.repeat`) é descartado.

### RNF-2 — Áudio

- **RNF-2.1** Tom senoidal com rampa de ataque/decaimento de ~5 ms, para não
  produzir o "click" de borda quadrada.
- **RNF-2.2** `AudioContext` com `latencyHint: 'interactive'`.
- **RNF-2.3** Oscilador contínuo com gate no ganho — não criar e destruir nós por
  elemento.
- **RNF-2.4** O contexto só inicia após gesto do usuário (política de autoplay),
  e a UI deixa isso explícito em vez de falhar em silêncio.

### RNF-3 — Persistência

- **RNF-3.1** Todo dado é local. Sem servidor, sem conta.
- **RNF-3.2** Configurações em `localStorage`; histórico de sessões em IndexedDB.
- **RNF-3.3** Esquema versionado, com migração — quem praticou 3 meses não pode
  perder o histórico em um deploy.

### RNF-4 — Compatibilidade e acesso

- **RNF-4.1** Alvo: Chrome, Firefox e Safari atuais, desktop e mobile.
- **RNF-4.2** Funciona offline após a primeira visita (PWA).
- **RNF-4.3** Build estático, sem runtime de servidor.
- **RNF-4.4** Navegável por teclado; contraste AA; a informação essencial nunca
  é transmitida só por cor.
- **RNF-4.5** Respeita `prefers-reduced-motion` nas animações do analisador.

### RNF-5 — Qualidade

- **RNF-5.1** Todo o núcleo (`src/lib/morse/**`) é TypeScript puro, sem
  dependência de DOM, e coberto por testes unitários.
- **RNF-5.2** Testes de timing usam timestamps injetados — nunca relógio real.
- **RNF-5.3** `svelte-check` sem erros.

---

## 5. Critérios de aceite do produto final

O projeto está pronto quando:

1. Um iniciante consegue, sem instrução externa, chegar de zero a 5 caracteres
   dominados usando só a interface.
2. `/copy` sustenta um fluxo contínuo de 20 WPM sem falha de timing ou de áudio.
3. `/send` decodifica corretamente ≥ 95% dos caracteres chaveados por um
   operador com punho consistente, tanto em straight key quanto em iâmbico.
4. `/timing` aponta um defeito de punho deliberadamente introduzido (dahs curtos,
   gaps largos) com diagnóstico em texto correto.
5. O progresso sobrevive a fechar o navegador, e pode ser exportado e reimportado.
6. A aplicação carrega e funciona offline.
7. Todos os RF acima implementados, todos os RNF verificáveis atendidos.

---

## Glossário

| Termo | Significado |
|---|---|
| **dit** | Elemento curto (`.`). Unidade base de tempo. |
| **dah** | Elemento longo (`-`). Três unidades. |
| **elemento** | Um dit ou um dah. |
| **gap** | Silêncio. Intra-caractere (1u), inter-caractere (3u), inter-palavra (7u). |
| **WPM** | Words per minute, medido pela palavra padrão `PARIS` (50 unidades). |
| **Farnsworth** | Enviar o caractere rápido mas espaçar mais, para reduzir a velocidade efetiva sem distorcer o som do caractere. |
| **Koch** | Método de aprendizado: velocidade final desde o início, poucos caracteres, adicionar um por vez com ≥90% de precisão. |
| **straight key** | Chave manual de uma tecla; o operador controla a duração de cada elemento. |
| **iambic paddle** | Chave de duas pás; o eletrônico gera os elementos no timing correto, e pressionar as duas alterna dit/dah. |
| **punho / fist** | O estilo e a regularidade pessoal do chaveamento de um operador. |
| **prosign** | Sinal procedimental enviado como caractere único, ex. `<AR>` = fim da mensagem. |
| **QSO** | Um contato/conversa por rádio. |
| **código Q** | Abreviações de três letras iniciadas em Q, ex. QTH = localização. |
| **sidetone** | O tom que o próprio operador ouve enquanto chaveia. |
