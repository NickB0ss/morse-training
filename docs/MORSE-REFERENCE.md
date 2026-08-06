# Referência técnica do Morse

Fonte da verdade para todo número mágico do projeto. Nenhuma constante de timing
deve aparecer no código sem estar definida aqui.

---

## 1. Estrutura do timing

A unidade base é o **dit**. Tudo é múltiplo inteiro dela:

| Elemento | Unidades | Som |
|---|---|---|
| dit | 1 | tom |
| dah | 3 | tom |
| gap entre elementos do mesmo caractere | 1 | silêncio |
| gap entre caracteres | 3 | silêncio |
| gap entre palavras | 7 | silêncio |

O gap inter-caractere de 3u **inclui** o gap de 1u que já segue o último
elemento — na prática, ao terminar um caractere você espera 3u no total, não
1u + 3u. Mesma regra para os 7u de palavra. Erro comum de implementação.

Exemplo, `HI` a 20 WPM (unidade = 60 ms):

```
H = ....            I = ..
▇ ▁ ▇ ▁ ▇ ▁ ▇ ▁▁▁ ▇ ▁ ▇
1 1 1 1 1 1 1  3  1 1 1     = 13 unidades = 780 ms
```

---

## 2. Velocidade: PARIS e a fórmula do WPM

A palavra padrão é `PARIS ` (com o espaço final), escolhida porque tem
exatamente **50 unidades**:

| Parte | Cálculo | Unidades |
|---|---|---|
| P `.--.` | 1+1+3+1+3+1+1 | 11 |
| A `.-` | 1+1+3 | 5 |
| R `.-.` | 1+1+3+1+1 | 7 |
| I `..` | 1+1+1 | 3 |
| S `...` | 1+1+1+1+1 | 5 |
| Caracteres (soma) | | **31** |
| 4 gaps inter-caractere | 4 × 3 | 12 |
| 1 gap de palavra | | 7 |
| Gaps (soma) | | **19** |
| **Total** | | **50** |

A `W` palavras por minuto, 50·W unidades cabem em 60 s, logo:

```
unit_ms = 60000 / (50 · W) = 1200 / W
```

| WPM | Unidade | dit | dah |
|---|---|---|---|
| 15 | 80 ms | 80 ms | 240 ms |
| 18 | 66,7 ms | 66,7 ms | 200 ms |
| 20 | 60 ms | 60 ms | 180 ms |
| 25 | 48 ms | 48 ms | 144 ms |
| 30 | 40 ms | 40 ms | 120 ms |

---

## 3. Farnsworth

Objetivo: reduzir a velocidade *efetiva* sem tornar o caractere lento. O
caractere é enviado a `c` WPM; os gaps entre caracteres e palavras são esticados
até que a taxa média resulte em `s` WPM efetivos (`s ≤ c`).

Partindo da decomposição 31 + 19 da seção anterior:

- tempo dos caracteres a `c` WPM: `31 · 1,2/c = 37,2/c` segundos
- tempo total desejado da palavra a `s` WPM: `60/s` segundos
- tempo que sobra para distribuir nos gaps:

```
ta = 60/s − 37,2/c = (60c − 37,2s) / (s·c)      [segundos]
```

Distribuído proporcionalmente entre as 19 unidades de gap:

```
gap_inter_caractere = 3·ta/19       [segundos]
gap_inter_palavra   = 7·ta/19       [segundos]
```

*(Fórmula padrão da ARRL, publicada por Jon Bloom, KE3Z, na QEX.)*

**Invariante de teste:** com `s === c`, o resultado tem que voltar a exatamente
3u e 7u. Se não voltar, a implementação está errada.

Exemplo — caractere a 20 WPM, efetivo 10 WPM:
`ta = 60/10 − 37,2/20 = 6 − 1,86 = 4,14 s` →
gap de caractere `654 ms` (contra 180 ms normais), gap de palavra `1526 ms`.
O dit continua com 60 ms: o som do caractere não muda.

---

## 4. Limiares de decodificação

Ao decodificar chaveamento humano, o limiar fica **no meio geométrico entre os
valores ideais** — é a posição que minimiza o erro para um punho irregular.

| Decisão | Ideal | Limiar |
|---|---|---|
| dit vs dah | 1u vs 3u | **2u** |
| gap de elemento vs gap de caractere | 1u vs 3u | **2u** |
| gap de caractere vs gap de palavra | 3u vs 7u | **5u** |

Um elemento a menos de 30% de distância do limiar é marcado com
`confident: false` — a UI usa isso para mostrar "quase virou outra coisa", que é
informação de treino valiosa.

### Estimativa adaptativa

No modo adaptativo, a unidade é estimada do próprio chaveamento em vez de vir da
configuração:

1. Colete pelo menos 8 elementos.
2. Separe em dois grupos por *k-means* de 1 dimensão com k=2 (sementes no mínimo
   e no máximo).
3. `unit ≈ média(grupo curto)`, validado por `média(grupo longo) / unit ∈ [2, 4]`.
4. Se a validação falhar, o operador está irregular demais: mantenha a última
   estimativa boa e sinalize.

Começar por limiar fixo derivado do WPM configurado; adaptativo é refinamento
(ver [ROADMAP](./ROADMAP.md) fase 5). Adaptativo desde o início torna qualquer
bug de decodificação muito mais difícil de diagnosticar.

---

## 5. Tolerâncias e score de consistência

Erro relativo de cada medição em relação ao ideal:

```
e = |medido − ideal| / ideal
```

| Faixa | Classificação |
|---|---|
| e ≤ 0,10 | excelente |
| 0,10 < e ≤ 0,25 | aceitável |
| e > 0,25 | defeito a corrigir |

Penalidade por medição, com zona morta em 10% e saturação em 50%:

```
p = clamp((e − 0,10) / 0,40, 0, 1)
```

Score final, com os pesos abaixo:

```
score = 100 · (1 − Σ(peso_i · p_i))
```

| Métrica | Peso |
|---|---|
| duração do dit | 0,25 |
| duração do dah | 0,25 |
| gap intra-caractere | 0,20 |
| gap inter-caractere | 0,20 |
| gap inter-palavra | 0,10 |

Cada `p_i` usa a **média** do desvio das medições daquela categoria; o desvio
padrão entra em `ElementStats` e é reportado à parte, porque irregularidade e
viés são defeitos diferentes: dahs consistentemente curtos e dahs erráticos
pedem correções distintas.

### Diagnósticos em texto

Regras que geram as mensagens de RF-5.5:

| Condição | Mensagem |
|---|---|
| `dahDitRatio < 2,7` | "seus dahs estão curtos: X:1 em vez de 3:1" |
| `dahDitRatio > 3,3` | "seus dahs estão longos: X:1 em vez de 3:1" |
| `dit.stdDev / dit.mean > 0,20` | "duração dos dits irregular — foque em manter o ritmo" |
| `charGap.ratioToIdeal < 0,8` | "pouco espaço entre caracteres: as letras se fundem" |
| `charGap.ratioToIdeal > 1,5` | "espaço demais entre caracteres — parece pausa de palavra" |
| `wordGap.ratioToIdeal < 0,7` | "palavras coladas: separe com 7 unidades" |

---

## 6. Método Koch

Ordem de introdução (implementada em `KOCH_ORDER`):

```
K M R S U A P T L O W I . N J E F 0 Y ,
V G 5 / Q 9 Z H 3 8 B ? 4 2 7 C 1 D 6 X
```

A ordem alterna sons maximamente distintos no início (K `-.-` e M `--` não se
confundem) e deixa os pares parecidos para quando já existe discriminação
treinada.

Regras:

1. Começa com os **2 primeiros** caracteres (K, M).
2. Velocidade de caractere **18–20 WPM desde a primeira sessão**. Nunca reduzir.
3. Velocidade efetiva ajustada por Farnsworth conforme conforto.
4. Adiciona o próximo caractere quando a precisão fica **≥ 90% em uma janela de
   50 respostas**.
5. Se cair abaixo de 80%, o caractere recém-adicionado volta a ser o foco (mas
   nada é removido do conjunto).

---

## 7. Códigos Q e abreviações

Usados pelo gerador de QSO e pela página de referência.

| Código | Pergunta | Resposta |
|---|---|---|
| QTH | Qual sua localização? | Minha localização é… |
| QRZ | Quem me chama? | Você é chamado por… |
| QRM | Há interferência? | Há interferência |
| QRN | Há ruído estático? | Há ruído estático |
| QSB | O sinal está desvanecendo? | O sinal desvanece |
| QRS | Devo transmitir mais devagar? | Transmita mais devagar |
| QRQ | Devo transmitir mais rápido? | Transmita mais rápido |
| QRT | Devo parar de transmitir? | Vou parar |
| QSL | Você confirma? | Confirmado |
| QSO | Pode conversar? | Posso conversar |
| QRV | Está pronto? | Estou pronto |

| Abrev. | Significado |
|---|---|
| CQ | Chamada geral |
| DE | "de" (origem) |
| K | Câmbio (transmita) |
| KN | Câmbio só para a estação nomeada |
| AR | Fim da mensagem |
| SK | Fim do contato |
| BT | Separador de parágrafo |
| R | Recebido |
| RST | Relatório de sinal (legibilidade, força, tom) |
| TU | Obrigado |
| 73 | Cordiais saudações |
| OM | "old man", o operador |
| PSE | Por favor |
| ES | E |
| HI | Risada |
| WX | Condição do tempo |
| RIG | Equipamento |
| ANT | Antena |

QSO típico gerado pelo `content.ts`:

```
CQ CQ CQ DE PY2ABC PY2ABC K
PY2ABC DE PU3XYZ = GM OM = UR RST 599 599 = QTH SAO PAULO =
NAME NICK NICK = HW? = PY2ABC DE PU3XYZ K
```
