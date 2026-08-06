# Documentação — Morse Training

Sistema de treinamento de código Morse: aprender a **receber** (ouvir e escrever)
e a **transmitir** (chavear com timing correto), com análise de precisão.

## Índice

| Documento | O que contém |
|---|---|
| [SPEC.md](./SPEC.md) | Especificação completa do produto: visão, escopo, todas as telas, requisitos funcionais e não-funcionais, critérios de aceite |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Stack, camadas, fluxo de dados, e as decisões técnicas com suas justificativas |
| [MODULES.md](./MODULES.md) | Divisão em módulos, responsabilidade e contrato de API de cada um |
| [MORSE-REFERENCE.md](./MORSE-REFERENCE.md) | Fonte da verdade técnica: tabela, regras de timing, fórmulas (PARIS, Farnsworth), método Koch |
| [ROADMAP.md](./ROADMAP.md) | Tudo que falta fazer até o projeto final, em fases com checklist e critérios de saída |

## Estado atual

**Fases 0, 1 e 2 concluídas.** O núcleo determinístico (`alphabet`, `timing`,
`encode`, `decode` — inclusive `decodeTimeline` — `content`, `session` e agora
`keyer`) está coberto por testes; áudio toca de verdade (`platform/audio`);
`/reference` toca o som de cada caractere; `/copy` já treina recepção em
grupos de 5, por blocos, com correção alinhada caractere a caractere;
`/send` chaveia de verdade com a barra de espaço (straight key) ou por
toque/mouse, decodifica ao vivo e pontua contra um alvo; `/settings` ajusta
velocidade, tom e volume, salvos no navegador. Ainda não há keyer iâmbico nem
análise de punho — isso é fase 3 em diante. O detalhamento do que falta está
no [ROADMAP](./ROADMAP.md).

## Convenções

- **Documentação** em português.
- **Código, nomes de símbolo e comentários** em inglês — mantém consistência com
  as APIs do browser e com a terminologia de rádio (`dit`, `dah`, `wpm`, `keyer`).
- **Vocabulário do domínio** definido no [glossário da SPEC](./SPEC.md#glossário).
