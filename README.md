# Morse Training

Sistema de treinamento de código Morse: aprender a **receber** (ouvir e escrever)
e a **transmitir** (chavear com timing correto), com análise de precisão do punho.

Aplicação 100% client-side — sem backend, sem conta, o progresso fica no seu
navegador.

## Estado

**Fases 0 a 5 concluídas.** As oito rotas estão todas no ar e utilizáveis:
progressão Koch em `/learn`, recepção com múltiplas fontes de conteúdo (letras
soltas, grupos, palavras comuns, indicativos, QSO simulado) em modo por blocos
ou ao vivo em `/copy`, straight key e paddle iâmbico (modos A/B) com
remapeamento de teclas em `/send` e `/settings`, análise de punho em
`/timing`, tabela de referência com códigos Q em `/reference`, dashboard de
progresso em `/`, e estatísticas/matriz de confusão em `/stats`. Falta a
Fase 6 — PWA offline, acessibilidade e passagem final de aceite — veja o
[ROADMAP](./docs/ROADMAP.md).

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

## Deploy (Vercel)

Build 100% estático (`adapter-static`, toda rota pré-renderizada) — não precisa
de nenhuma função serverless. `vercel.json` na raiz já diz ao Vercel para
tratar o projeto como site estático:

```json
{
	"buildCommand": "npm run build",
	"outputDirectory": "build",
	"framework": null,
	"cleanUrls": true
}
```

`cleanUrls` é o que faz `/copy` resolver para `build/copy.html` — o adapter
gera arquivos `.html` "soltos" por rota (não `/copy/index.html`), e sem essa
opção o Vercel serviria 404 em qualquer link da navegação. Basta importar o
repositório em vercel.com; a configuração acima já é suficiente, sem passos
manuais.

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
