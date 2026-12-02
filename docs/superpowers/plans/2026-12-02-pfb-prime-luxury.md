# Site com 2 produtos (TechStone e PFB Prime/Luxury) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganizar o site em dois produtos (TechStone e PFB). O PFB ganha uma página de tecnologia com a escolha entre PFB Prime e PFB Luxury (ex-PFB Carbon), e os três catálogos viram um só, com troca instantânea.

**Architecture:** Os endereços passam para `/produtos/pfb` (tecnologia), `/produtos/pfb/prime`, `/produtos/pfb/luxury`, `/produtos/techstone` e `/catalogo/{prime,luxury,techstone}`, todos lidos de um módulo puro de rotas. As páginas de hoje mudam de pasta sem mudar de conteúdo. O catálogo usa um layout do App Router com uma barra de produtos, e a troca entre rotas irmãs é navegação suave do Next. Os endereços antigos redirecionam em `next.config`, e as âncoras antigas são encaminhadas por um script na página da tecnologia.

**Tech Stack:** Next.js 16.2 (App Router; ler `node_modules/next/dist/docs/` antes de usar API nova), React, Tailwind v4 (`ds-*`), `node --test` para módulos puros, Playwright (runtime em `~/Desktop/Webdesign/tools/playwright-runtime`, checks em `~/orbital-movimento/.superpowers/checks/`).

**Spec:** `docs/superpowers/specs/2026-12-02-pfb-prime-luxury-design.md`

## Global Constraints

- O nome "PFB Carbon" não aparece em nada que o cliente lê. Fica só "PFB Luxury". A chave interna `carbon` (lista de espera, banco, nomes de arquivo `pfb-carbon`) não muda.
- "Painel Flexível em Fibra de Bambu" vai por extenso na primeira vez em cada página. Nunca "mais caro", nunca concorrentes, nunca "cola" (é "adesivo de alta aderência"). A camada é "substrato em fibra de bambu carbonizado".
- Sem número nem laudo para o Luxury além do que já está em `src/lib/pfb-carbon.ts` (medidas e densidades com "cerca de"). Água, mofo e cupim, chamas, formaldeído, ficha técnica, áreas úmidas e curva são só do Prime.
- O texto comum da tecnologia (aprovado pelo dono) diz apenas:
  - placa de 5 mm com substrato em fibra de bambu, para paredes e tetos de ambientes internos;
  - camadas unidas por adesivo de alta aderência;
  - pensada para o clima de Manaus;
  - fibra de bambu renovável (vale para as duas).
- Largura do Luxury ao cliente: 1,20 m (`MEDIDA = "2,80 × 1,20 m"`).
- Nada do conteúdo de hoje se perde: capítulos, botões, Baixar textura, Tenho interesse, filtros, `?modelo=`, `?linha=`, `?tamanho=`.
- Toda página nova declara `openGraph.images` com um JPG 1200×630 de até 300 KB (gerar com `scripts/gerar-og.sh`).
- Seções que tocam sozinhas usam `useToque`. Com prefers-reduced-motion, tocam só com fusões, como no main 13ae2cf.
- Texto novo passa pelas skills `orbital-marca` e `humanizer` antes do commit. A voz é curta e calorosa.
- O texto jurídico (`src/lib/clausulas-pedido.ts`, `/termos`) não muda.
- Commits com o e-mail `129905818+armaandaswani@users.noreply.github.com` no branch `pfb-prime-luxury`. Sem push: publicar só com o OK do dono.

## Review Focus

1. **QR Code impresso:** `/produtos?modelo=orb-003` e `/produtos/pfb?modelo=orb-003` abrem o modelo ORB-003 aberto em `/catalogo/prime`, sem passar por `/produtos/pfb/catalogo`. Teste: Task 2, `redirects.mjs`.
2. **Âncora antiga:** `/produtos/pfb#ficha` (rodapé antigo, links já compartilhados) leva a `/produtos/pfb/prime#ficha`. A âncora que existe na página da tecnologia fica nela. Teste: Task 4, `redirects.mjs`.
3. **Fato do Prime vazando:** na página da tecnologia, "0,2%", "cupim", "chamas", "formaldeído" e "úmid" só aparecem dentro do cartão do Prime. Na página do Luxury, nenhum deles aparece. Teste: Task 4, `pfb-escolha.mjs`.
4. **Voltar no catálogo:** Prime com `?linha=classic` → TechStone → botão voltar do navegador volta ao Prime com Classic marcado. Teste: Task 6, `catalogo-unico.mjs`.
5. **Laptop Windows e modo reduzido nas páginas novas:** nada sobreposto, as seções tocam (em fusão no reduzido). Teste: Task 7, `laptop-varredura.mjs` e `historia-reduzido.mjs` com as páginas novas.

---

### Task 1: Módulo de rotas, produtos e nome Luxury

**Files:**
- Create: `src/lib/rotas-produtos.ts`, `src/lib/rotas-produtos.test.mjs`, `src/lib/nome-luxury.test.mjs`
- Modify:
  - `src/lib/product-link.ts:32` (`CATALOGO_PATH`)
  - `src/lib/techstone.ts:57` (`CATALOGO_TECHSTONE`)
  - `src/lib/pfb-carbon.ts:45-46` (`PAGINA_CARBON`, `CATALOGO_CARBON`) and its `TEXTOS`
  - `src/lib/lista-espera.ts:19` (label), `src/lib/linhas.ts`
  - `src/lib/product-link.test.mjs`, `src/lib/pfb-carbon.test.mjs`
  - `package.json`: add `test:rotas` → `node --test "src/lib/rotas-produtos.test.mjs" "src/lib/nome-luxury.test.mjs"`

**Interfaces:**
- Produces (`src/lib/rotas-produtos.ts`, puro, sem import, roda no `node --test`):
  - `export const ROTAS = { pfb: "/produtos/pfb", prime: "/produtos/pfb/prime", luxury: "/produtos/pfb/luxury", techstone: "/produtos/techstone", catalogo: "/catalogo" } as const`
  - `export type ProdutoCatalogo = "prime" | "luxury" | "techstone"`
  - `export const CATALOGOS: Record<ProdutoCatalogo, string>` = `/catalogo/prime`, `/catalogo/luxury`, `/catalogo/techstone`
  - `export const ABAS_CATALOGO: ReadonlyArray<{ chave: ProdutoCatalogo; nome: string; situacao: string; href: string }>` in the order Prime, Luxury, TechStone, with nome `"PFB Prime"`, `"PFB Luxury"`, `"TechStone"`
  - `export function produtoDoCaminho(pathname: string): ProdutoCatalogo | null`
  - `export function ancoraDoPrime(hash: string, idsDaPagina: readonly string[]): string | null`: returns `"/produtos/pfb/prime#<id>"` when the hash is not empty and not in `idsDaPagina`; otherwise `null`
- Produces (`src/lib/linhas.ts`): `LINHAS` becomes `PRODUTOS: ProdutoOrbital[]` with two entries, `slug: "pfb" | "techstone"`. `ProdutoOrbital` = today's `LinhaOrbital` plus `variantes: VarianteOrbital[]` (empty for TechStone). `VarianteOrbital = { slug: "prime" | "luxury"; nome: "PFB Prime" | "PFB Luxury"; situacao: "pronta-entrega" | "em-breve"; resumo: string; href: string; catalogo: string; imagem: { src: string; alt: string } }`.
  - The PFB card keeps today's PFB photo and uses; it uses `href: ROTAS.pfb`.
  - The Luxury variant's resumo is today's Carbon resumo, renamed.
  - `SITUACAO_ROTULO` stays.
- `CATALOGO_PATH = CATALOGOS.prime`, `CATALOGO_TECHSTONE = CATALOGOS.techstone`, `PAGINA_CARBON = ROTAS.luxury`, `CATALOGO_CARBON = CATALOGOS.luxury` (names kept, values new).

- [ ] **Step 1: Write the failing tests**
  - `rotas-produtos.test.mjs`:
    - `ancoraDoPrime("#ficha", ["escolha","bambu"]) === "/produtos/pfb/prime#ficha"`
    - `ancoraDoPrime("#bambu", ["escolha","bambu"]) === null`
    - `ancoraDoPrime("", []) === null`
    - `produtoDoCaminho("/catalogo/luxury") === "luxury"`
    - `produtoDoCaminho("/catalogo") === null`
    - `ABAS_CATALOGO.map(a => a.nome)` deep-equals `["PFB Prime","PFB Luxury","TechStone"]`
  - `product-link.test.mjs`: the expected path becomes `/catalogo/prime?modelo=orb-003` (and `?linha=classic&modelo=…`).
  - `nome-luxury.test.mjs`: walks `src/app`, `src/components`, `src/lib` (skips `src/app/admin`, `src/app/api/admin` and `*.test.mjs`). It asserts that no `.ts`/`.tsx` file contains the string `PFB Carbon`, and that no file outside `src/lib/rotas-produtos.ts` and `next.config.ts` contains the literal `"/pfb-carbon` or `"/techstone`.

- [ ] **Step 2: Run** `npm run test:rotas && npm run test:links`. Expected: FAIL (module missing, old paths, "PFB Carbon" found).

- [ ] **Step 3: Implement**
  - Implement `rotas-produtos.ts`, the constants and `PRODUTOS` above.
  - Rename every customer-facing "PFB Carbon" in `src/lib/*.ts`:
    - "Luxury Line" and "linha de luxo" → "PFB Luxury";
    - in `lista-espera.ts` the aposto stays "a linha de luxo do Painel Flexível em Fibra de Bambu" only if it no longer reads as a second name; otherwise "do Painel Flexível em Fibra de Bambu".
  - Pages and components that still import `LINHAS` are updated in Tasks 3 and 5. Until then, keep `export const LINHAS = PRODUTOS` as a temporary alias so the build stays green, and remove it in Task 5.

- [ ] **Step 4: Run** `npm run test:rotas && npm run test:links && npm run test:pfb`. Expected: PASS. The name test may still fail on components; that is fixed in Tasks 3–5, so here run it with `--test-name-pattern lib`, or make the walker take its roots from an env var.

- [ ] **Step 5: Commit** "Rotas dos 2 produtos e nome PFB Luxury nos módulos"

### Task 2: Mover as páginas e redirecionar os endereços antigos

**Files:**
- Move:
  - `src/app/produtos/pfb/page.tsx` → `src/app/produtos/pfb/prime/page.tsx`
  - `src/app/pfb-carbon/page.tsx` → `src/app/produtos/pfb/luxury/page.tsx`
  - `src/app/techstone/page.tsx` → `src/app/produtos/techstone/page.tsx`
  - `src/app/produtos/pfb/catalogo/{layout,page}.tsx` → `src/app/catalogo/prime/`
  - `src/app/pfb-carbon/catalogo/page.tsx` → `src/app/catalogo/luxury/page.tsx`
  - `src/app/techstone/catalogo/page.tsx` → `src/app/catalogo/techstone/page.tsx`
- Modify: `next.config.ts` `redirects()` (lines 71+), `src/app/sitemap.ts`, `src/lib/chat-paginas.ts`, `src/lib/chat-prompt.ts` (line 26 "PÁGINAS REAIS")
- Create: `~/orbital-movimento/.superpowers/checks/redirects.mjs`

**Interfaces:**
- Consumes: `ROTAS`, `CATALOGOS` (Task 1).
- Produces: the routes above live. A temporary `src/app/produtos/pfb/page.tsx` that renders the Prime page, so `/produtos/pfb` keeps working until Task 4 replaces it.

- [ ] **Step 1: Write `redirects.mjs`** (uso: `node redirects.mjs <base>`). It does a `fetch` with `redirect: "manual"` for each line and asserts status 301 or 308 plus the `location` (path + query):
  - `/pfb-carbon` → `/produtos/pfb/luxury`
  - `/pfb-carbon/catalogo` → `/catalogo/luxury`
  - `/techstone` → `/produtos/techstone`
  - `/techstone/catalogo?tamanho=1200x600` → `/catalogo/techstone?tamanho=1200x600`
  - `/produtos/pfb/catalogo?linha=classic&modelo=orb-003` → `/catalogo/prime?linha=classic&modelo=orb-003`
  - `/produtos?modelo=orb-003` → `/catalogo/prime?modelo=orb-003`
  - `/produtos/pfb?modelo=orb-003` → `/catalogo/prime?modelo=orb-003`
  - `/catalogo` → `/catalogo/prime`
  - `/tecnologia` → `/produtos/pfb`

  It also opens `/produtos?modelo=orb-003` in Playwright and asserts the open model shows `ORB-003`.
- [ ] **Step 2: Run** against `http://localhost:3241` (preview "orbital-viz"). Expected: FAIL.
- [ ] **Step 3: Implement**
  - Move the files with `git mv`.
  - Update `canonical`, `openGraph.url` and the BreadcrumbList in each moved page. Prime title: "PFB Prime: Painel Flexível em Fibra de Bambu em pronta-entrega". Luxury: the renamed Carbon titles. Catálogo Prime breadcrumb: Produtos › Painel Flexível em Fibra de Bambu › PFB Prime › Catálogo.
  - Add the redirects with `permanent: true`, and point the two `?modelo=` rules straight to `/catalogo/prime`.
  - In the sitemap, replace the old URLs with the 7 new ones.
  - In `chat-paginas.ts`, add the labels "Conhecer o PFB Prime", "Conhecer o PFB Luxury" and "Ver o catálogo", and put the old routes in `PAGINAS_ANTIGAS`.
- [ ] **Step 4: Run** `node redirects.mjs http://localhost:3241`, `npm run test:chat`, `npx tsc --noEmit`, `npm run lint`. Expected: all PASS / no errors.
- [ ] **Step 5: Commit** "Páginas nos endereços novos e redirecionamentos dos antigos"

### Task 3: PFB Prime e PFB Luxury nas páginas novas

**Files:**
- Modify: `src/components/pfb-carbon/*.tsx` (customer text only, via `TEXTOS`), `src/components/pfb/AberturaPfb.tsx`, `src/components/pfb/BambuPfb.tsx`
- Create: `src/components/pfb/AtalhosVariante.tsx`
- Update check: `~/orbital-movimento/.superpowers/checks/pfb-carbon.mjs` (base path → `/produtos/pfb/luxury`)

**Interfaces:**
- Produces:
  - `AtalhosVariante({ atual }: { atual: "prime" | "luxury" })`: a discreet row at the top with "← Tecnologia PFB" (`ROTAS.pfb`) and "Conhecer também o PFB Luxury" / "o PFB Prime".
  - `BambuPfb({ comFrase = true }: { comFrase?: boolean })`: `comFrase={false}` hides `BAMBU.frase` ("Sem formaldeído…").
- The Prime page shows `<AtalhosVariante atual="prime" />` before `AberturaPfb`. `AberturaPfb` shows "PFB Prime" as eyebrow above the full name.
- The Luxury page shows `<AtalhosVariante atual="luxury" />`. The Abertura, Camadas and Clima of the Carbon page carry the innovation text, renamed. "core carbon" appears only as the name of the innovation; the layer name is unchanged.

- [ ] **Step 1: Update `pfb-carbon.mjs`** to the new path and add these asserts:
  - the page has no "PFB Carbon";
  - "PFB Luxury" is visible in the abertura;
  - the "← Tecnologia PFB" link goes to `/produtos/pfb`.

  Add a short `pfb-prime.mjs` asserting:
  - every chapter id of today (`pfb-o-que-e-titulo`, `pfb-camadas-titulo`, `pfb-ficha-titulo`, `pfb-manaus-titulo`, `pfb-linhas-titulo`, `pfb-instalador-titulo`, `pfb-serve-titulo`, `pfb-bambu-titulo`, `pfb-pedir-titulo`) plus the Teste de água exists;
  - "PFB Prime" is visible;
  - the Luxury shortcut goes to `/produtos/pfb/luxury`.
- [ ] **Step 2: Run** both at 390 and 1440. Expected: FAIL.
- [ ] **Step 3: Implement** the components and texts. Run the new copy through `humanizer`.
- [ ] **Step 4: Run** `pfb-carbon.mjs`, `pfb-prime.mjs`, `historia-reduzido.mjs` (update its paths first), `npm run test:pfb`. Expected: PASS.
- [ ] **Step 5: Commit** "PFB Prime e PFB Luxury com atalhos entre si"

### Task 4: Página da tecnologia PFB e a escolha

**Files:**
- Create:
  - `src/lib/pfb-tecnologia-textos.ts` + `src/lib/pfb-tecnologia-textos.test.mjs` (runs under `test:pfb`)
  - `src/components/pfb-tecnologia/TecnologiaPfb.tsx`, `AberturaTecnologia.tsx`, `ComumPfb.tsx`, `EscolhaVariante.tsx`, `EncaminhaAncora.tsx`
- Modify: `src/app/produtos/pfb/page.tsx` (replaces the temporary page from Task 2), `scripts/gerar-og.sh` (+ `public/images/og/pfb-tecnologia.jpg`)
- Create check: `~/orbital-movimento/.superpowers/checks/pfb-escolha.mjs`; extend `redirects.mjs` with the anchor cases

**Interfaces:**
- Consumes: `ROTAS`, `CATALOGOS`, `ancoraDoPrime` (Task 1); `SELOS` (`pfb-textos.ts`); `BambuPfb({ comFrase: false })` (Task 3); `SolicitarManual`; `FechamentoPfb`'s consultant/where-to-see block (reuse or extract).
- Produces: `TEXTOS_TECNOLOGIA` with `abertura`, `comum`, `prime`, `luxury`, `fechamento`. The `comum` block holds exactly the four approved claims from Global Constraints.
- Section ids: `escolha`, `comum`, `bambu`, `pedir`. Each variant card has `data-variante="prime" | "luxury"`. `SELOS` render only inside the Prime card.

Page order:
1. AberturaTecnologia: full name, one line, buttons "PFB Prime" / "PFB Luxury" that scroll to `#escolha`.
2. ComumPfb: plays by itself with useToque.
3. BambuPfb `comFrase={false}`.
4. EscolhaVariante: two cards side by side from `lg`, stacked below. Each card has photo, situação, essentials, "Ver o PFB Prime" / "Ver o PFB Luxury" and "Ver no catálogo".
   - Prime: pronta-entrega em Manaus · mármore e madeira · Classic, Brilliance, Elegance · 1,20 × 2,90 m · SELOS.
   - Luxury: em chegada · cinco madeiras · core carbon (substrato em fibra de bambu carbonizado) · 2,80 × 1,20 m · lista de espera.
5. Fechamento: onde ver, consultor, `SolicitarManual`.

`EncaminhaAncora` runs on mount and calls `location.replace(ancoraDoPrime(location.hash, ids))` when the result is not null.

- [ ] **Step 1: Write the failing tests**
  - `pfb-tecnologia-textos.test.mjs`: `JSON.stringify(TEXTOS_TECNOLOGIA.comum)` matches none of `/0,2|cupim|chama|formalde|úmid|curva/i`; `TEXTOS_TECNOLOGIA.luxury` likewise; no text contains "PFB Carbon".
  - `pfb-escolha.mjs` at 390/1440:
    - the first screen shows both buttons;
    - `#escolha` has two `[data-variante]`;
    - the page text outside `[data-variante=prime]` has none of "0,2%", "cupim", "chamas", "formaldeído", "úmid";
    - the card links go to `ROTAS.prime`, `ROTAS.luxury`, `CATALOGOS.prime`, `CATALOGOS.luxury`;
    - the manual request exists;
    - no page error.
  - `redirects.mjs` (extend): `/produtos/pfb#ficha` ends at `/produtos/pfb/prime#ficha`; `/produtos/pfb#escolha` stays.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Copy goes through `humanizer`; the `comum` text through `revisor-tecnico`. Generate the OG image (crop of `public/images/academia/escadaria-residencial.jpg`) and declare `openGraph.images`, canonical `/produtos/pfb`, and a BreadcrumbList.
- [ ] **Step 4: Run** the new tests, `pfb-escolha.mjs`, `redirects.mjs`, `historia-reduzido.mjs` (add `/produtos/pfb` to its pages), `npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** "Página da tecnologia PFB com a escolha entre Prime e Luxury"

### Task 5: Menu, /produtos e links do site

**Files:**
- Modify:
  - `src/components/Navbar.tsx` (lines 9–10, 22, 38–40, 105–135, 169–200)
  - `src/components/linhas/SeletorLinhas.tsx`
  - `src/app/produtos/page.tsx`
  - `src/components/Footer.tsx:45`
  - `src/app/page.tsx:49,203`
  - `src/components/projetos/ChamadaProjeto.tsx`
  - `src/app/simulador/page.tsx`, `src/app/visualizador/page.tsx`, `src/app/sobre/page.tsx`
  - `src/components/techstone/*.tsx` (hard-coded `/techstone` paths)
  - `src/lib/cartao-pdv.ts` (comment), `src/lib/comunicado-metropolitano-email.ts`
  - remove the `LINHAS` alias from Task 1
- Create check: `~/orbital-movimento/.superpowers/checks/menu-produtos.mjs`

**Interfaces:**
- Consumes: `PRODUTOS`, `ROTAS`, `CATALOGOS`.
- Menu, computer: "Produtos" opens TechStone and PFB, with PFB Prime and PFB Luxury indented under PFB.
- Menu, mobile: the same as a list.
- The "Catálogo" button goes to `ROTAS.catalogo` (internal `Link`, not a new tab).
- `/produtos`: SeletorLinhas with 2 products. The PFB card shows the two variants as chips linking to each variant.
- Footer "Ficha técnica do PFB" → `ROTAS.prime + "#ficha"`; home `#ficha` link likewise; home description: "TechStone e PFB Luxury".

- [ ] **Step 1: Write `menu-produtos.mjs`** at 390/1440:
  - the menu shows exactly TechStone, PFB, PFB Prime and PFB Luxury, with the right hrefs;
  - "Catálogo" goes to `/catalogo/prime` after the redirect;
  - `/produtos` has 2 cards plus 2 variant chips;
  - no visible "PFB Carbon" on `/`, `/produtos` or `/sobre`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `menu-produtos.mjs`, `node --test src/lib/nome-luxury.test.mjs` (full scope now), `npx tsc --noEmit`, `npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** "Menu e vitrine com 2 produtos"

### Task 6: Catálogo único

**Files:**
- Create: `src/app/catalogo/layout.tsx`, `src/components/catalogo/BarraCatalogo.tsx`
- Modify:
  - `src/app/catalogo/{prime,luxury,techstone}/page.tsx` (from Task 2): drop their own repeated page headers only where the bar now names the product
  - `src/components/techstone/CatalogoTechStone.tsx:43` (`replaceState` path comes from `catalogoTechStone`)
  - `src/app/catalogo/prime/page.tsx` (`replaceState` paths via `catalogoPath`; "Baixar o catálogo em PDF" link to the Drive URL that was in `Navbar.tsx:9`)
- Create check: `~/orbital-movimento/.superpowers/checks/catalogo-unico.mjs`; update `textura-galeria.mjs` paths

**Interfaces:**
- Consumes: `ABAS_CATALOGO`, `produtoDoCaminho`.
- `BarraCatalogo()` is a client component. It reads `usePathname()` and renders `ABAS_CATALOGO` as `<Link>`s with `aria-current="page"` on the active one and `data-aba=<chave>`. It is sticky below the header (`top` = header height). On mobile it scrolls sideways, keeping the active tab in view. Changing tabs scrolls to the top of the grid.
- `layout.tsx` renders `<BarraCatalogo />` + `children` and keeps the per-page metadata in the children.

- [ ] **Step 1: Write `catalogo-unico.mjs`** at 390/1440:
  - open `/catalogo/prime?linha=classic`;
  - set `window.__marca = 1`, click `[data-aba=techstone]`, assert the URL is `/catalogo/techstone` and `window.__marca === 1` (no reload);
  - click `[data-aba=luxury]` and assert the 5 woods are visible;
  - `page.goBack()` twice and assert the URL is `/catalogo/prime?linha=classic` and the Classic filter is pressed;
  - `/catalogo/prime?modelo=orb-003` opens the model;
  - `/catalogo/techstone?tamanho=…` has the filter pressed;
  - Baixar textura and Tenho interesse still exist in each;
  - no horizontal scroll;
  - no page error.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `catalogo-unico.mjs`, `textura-galeria.mjs`, `pfb-carbon.mjs`, `redirects.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** "Catálogo único: PFB Prime, PFB Luxury e TechStone"

### Task 7: Varredura final

**Files:** update the page lists in `laptop-varredura.mjs`, `historia-reduzido.mjs`, `projetos-entrada.mjs` (unchanged path), and `techstone-apresentacao.mjs` (new path; drop the stale "Foto inteira" wait).

- [ ] **Step 1: Run on the dev server:**
  - `laptop-varredura.mjs` in normal and reduzido modes, with the new 10-page list (`/`, `/produtos`, `/produtos/pfb`, `/produtos/pfb/prime`, `/produtos/pfb/luxury`, `/produtos/techstone`, `/catalogo/prime`, `/catalogo/luxury`, `/catalogo/techstone`, `/projetos`);
  - `historia-reduzido.mjs` at 390 and 1536;
  - every check from Tasks 2–6;
  - `npm run test:rotas test:links test:pfb test:chat test:pedidos`;
  - `npx tsc --noEmit`, `npm run lint`.

  Expected: 0 problems, everything PASS.
- [ ] **Step 2:** `qa-revisor` gate on the branch diff, then a `code-review` of the branch. Fix what they confirm.
- [ ] **Step 3:** Take screenshots (390 and 1440) of the technology page, the two variant cards and the catalog bar, and send them to the owner. **Do not push.** Publish only after the owner's explicit OK. Then:
  - `git fetch --depth 30 origin main`, rebase, `git push origin HEAD:main`;
  - confirm the Vercel deployment is READY (`list_deployments`) and run `redirects.mjs` and `catalogo-unico.mjs` against `https://orbitalrevestimentos.com.br`;
  - update the memory `project_pfb_prime_luxury.md`.

Follow-up, not part of this plan: the rename in the Ste, the vault, the Stories and the admin. Each is a separate change.
