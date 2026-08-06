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

**Fase 0 concluída.** O núcleo determinístico (`alphabet`, `timing`, `encode`,
`patternToText`) está escrito e coberto por testes, o layout com as 8 rotas está
de pé e `/reference` já é utilizável. Nada toca áudio ou teclado ainda — isso é a
fase 1. O detalhamento do que falta está no [ROADMAP](./ROADMAP.md).

## Convenções

- **Documentação** em português.
- **Código, nomes de símbolo e comentários** em inglês — mantém consistência com
  as APIs do browser e com a terminologia de rádio (`dit`, `dah`, `wpm`, `keyer`).
- **Vocabulário do domínio** definido no [glossário da SPEC](./SPEC.md#glossário).
