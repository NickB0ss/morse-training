# Morse Training

Sistema de treinamento de código Morse: aprender a **receber** (ouvir e escrever)
e a **transmitir** (chavear com timing correto), com análise de precisão do punho.

Aplicação 100% client-side — sem backend, sem conta, o progresso fica no seu
navegador.

## Estado

**Fases 0 a 2 concluídas.** O núcleo de Morse está escrito e testado (tabela,
timing com Farnsworth, texto ↔ timeline, decodificação determinística e
tolerante, keyer de straight key), as oito rotas existem com navegação, e
`/reference`, `/copy` e `/send` já são utilizáveis: dá para ouvir e escrever
código Morse, e para chavear de verdade com a barra de espaço ou por toque,
com sidetone e decodificação ao vivo. Koch, análise de punho e keyer iâmbico
são as fases seguintes — veja o [ROADMAP](./docs/ROADMAP.md).

## Documentação

Toda a documentação está em [`docs/`](./docs/README.md):

- [SPEC.md](./docs/SPEC.md) — especificação completa do produto
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) — stack, camadas e decisões técnicas
- [MODULES.md](./docs/MODULES.md) — divisão em módulos e contratos de API
- [MORSE-REFERENCE.md](./docs/MORSE-REFERENCE.md) — timing, fórmulas, método Koch
- [ROADMAP.md](./docs/ROADMAP.md) — o que falta até o produto final

## Desenvolvimento

```bash
npm install
npm run dev          # servidor de desenvolvimento
npm test             # testes do núcleo (Vitest)
npm run check        # verificação de tipos
npm run build        # build estático em build/
```

## Stack

SvelteKit 2 · Svelte 5 (runes) · TypeScript · Vite · Tailwind 4 · Vitest ·
`adapter-static`

O núcleo de Morse (`src/lib/morse/`) é TypeScript puro, sem DOM e sem framework —
todo o timing é testável com timestamps injetados.

```
src/lib/morse/     núcleo puro: alphabet, timing, encode, decode, keyer
src/lib/components/  UI reutilizável
src/routes/          as 8 telas
```

Nenhuma constante de timing entra no código sem estar justificada em
[MORSE-REFERENCE](./docs/MORSE-REFERENCE.md), e `1200 / wpm` só existe dentro de
`morse/timing.ts`.
