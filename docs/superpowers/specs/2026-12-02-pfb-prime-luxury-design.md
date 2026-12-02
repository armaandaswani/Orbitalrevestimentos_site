# Site com 2 produtos: TechStone e PFB (PFB Prime e PFB Luxury) — design

Data: 02/12/2026 · Pedido do dono (Armaan) · Branch `pfb-prime-luxury`

## Por quê

Hoje o site mostra três "linhas" soltas no menu (PFB, TechStone, PFB Carbon), cada uma com sua página e seu
catálogo em endereços diferentes. O dono quer **facilitar para o cliente**: dois produtos, TechStone e PFB.
O PFB explica a tecnologia uma vez e o cliente escolhe a variante para ver os detalhes.

## Decisões do dono (02/12/2026)

- Dois produtos: **TechStone** e **PFB**.
- O PFB tem duas variantes:
  - **PFB Prime**: o PFB de hoje, comercializado e disponível (pronta-entrega).
  - **PFB Luxury**: a variante que chega com o core carbon. **O nome "PFB Carbon" sai de tudo e vira "PFB Luxury"**; o carbono passa a ser parte da composição.
- A página do PFB explica a tecnologia PFB (o que vale para as duas) e pede ao cliente que escolha a variante. Cada variante mostra os seus detalhes **sem perder nada do que existe hoje**.
- **Dentro do PFB Luxury explica-se a inovação da tecnologia carbon** (as camadas, o clima e as madeiras que a página do Carbon já mostra).
- O catálogo navega entre PFB Prime, PFB Luxury e TechStone, de forma intuitiva e dinâmica, cada um com as suas subdivisões.
- Jeito escolhido: **A**, uma página por variante e um catálogo único com troca instantânea (alternativas abaixo).

## Metas, não-metas, anti-metas

- **Metas:** o cliente entende em segundos que são dois produtos; no PFB, entende a tecnologia e escolhe Prime ou Luxury; no catálogo, troca entre os três sem recarregar a página e chega a qualquer modelo; todo link antigo continua abrindo a coisa certa.
- **Não-metas (agora):** a troca do nome na Ste (atendente no WhatsApp), no vault, nos Stories e nos cadastros do painel administrativo. Vem depois, uma mudança por vez. A chave interna `carbon` da lista de espera e do banco fica como está; muda só o que o cliente lê.
- **Anti-metas (falha mesmo funcionando):**
  - um fato que só vale para o Prime aparecer como se valesse para o Luxury (o Luxury **não tem laudo**: nada de água, cupim, chamas, formaldeído, números da ficha, área úmida ou curva para ele);
  - um QR Code impresso, um link de modelo mandado no WhatsApp ou um link de e-mail parar de funcionar;
  - perder um capítulo, um botão ou uma interação que existe hoje;
  - páginas longas e mornas: a casa pede páginas curtas que tocam sozinhas ("cara de Apple").

## Jeitos considerados

- **A. Uma página por variante + catálogo único (escolhido).** `/produtos/pfb` vira a tecnologia com a escolha; Prime e Luxury ganham páginas próprias; o catálogo vira uma página com barra Prime | Luxury | TechStone e um endereço por produto. Mais trabalho (três entradas novas e o catálogo), mas cada variante guarda a história inteira e tem link próprio para o WhatsApp, a Ste e o Google.
- **B. Uma página do PFB com chave Prime ⇄ Luxury.** Página pesada (carrega as duas histórias), link direto do Luxury vira `#luxury`, o Google vê uma página só. Descartado.
- **C. Manter as páginas e só costurar.** Catálogo continua em três lugares e a troca recarrega a página: não é o "dinâmico" que o dono pediu. Descartado.

## Estrutura (endereços)

```
/produtos                   os 2 produtos (TechStone, PFB)
/produtos/pfb               tecnologia PFB → escolha [PFB Prime] [PFB Luxury]
/produtos/pfb/prime         tudo da página do PFB de hoje
/produtos/pfb/luxury        tudo da página /pfb-carbon de hoje, renomeado, com a inovação do carbono
/produtos/techstone         a página /techstone de hoje
/catalogo                   → /catalogo/prime
/catalogo/prime             catálogo do PFB de hoje (linhas Classic, Brilliance, Elegance)
/catalogo/luxury            catálogo do Carbon de hoje (5 madeiras)
/catalogo/techstone         catálogo da TechStone de hoje (filtro por tamanho)
```

Redirecionamentos (permanentes, guardando a query):

| De | Para |
|---|---|
| `/pfb-carbon` | `/produtos/pfb/luxury` |
| `/pfb-carbon/catalogo` | `/catalogo/luxury` |
| `/techstone` | `/produtos/techstone` |
| `/techstone/catalogo` (`?tamanho=`) | `/catalogo/techstone` (mesma query) |
| `/produtos/pfb/catalogo` (`?linha=`, `?modelo=`) | `/catalogo/prime` (mesma query) |
| `/produtos?modelo=` e `/produtos/pfb?modelo=` (QR Codes impressos) | `/catalogo/prime?modelo=` (hoje vão para `/produtos/pfb/catalogo`; trocar o destino direto, sem duas voltas) |
| `/tecnologia`, `/guias/mdf-manaus` | continuam em `/produtos/pfb` |

`/produtos/pfb` **não** redireciona: vira a página da tecnologia. Âncoras antigas que só existem no Prime
(`/produtos/pfb#ficha`, `#agua`, `#linhas` e as outras âncoras de capítulo de hoje) chegam à página da tecnologia
porque o servidor não vê o `#`; um script curto na página manda o visitante para `/produtos/pfb/prime#<mesma âncora>`
quando a âncora não existir nela. Links internos (rodapé "Ficha técnica do PFB", home) passam a apontar direto para o Prime.

## `/produtos/pfb` — a tecnologia PFB e a escolha

Curta, no padrão das páginas que tocam sozinhas (useToque; com "Efeitos de animação" desligados toca em fusões,
como entrou no ar em 02/12, main 13ae2cf).

1. **Abertura:** "Painel Flexível em Fibra de Bambu (PFB)" por extenso, uma frase e os dois botões de escolha já na primeira tela ("PFB Prime" e "PFB Luxury"), para quem já sabe o que quer.
2. **O que é (comum às duas):** só o que vale para as duas variantes, com fonte no vault. As composições são
   diferentes (Prime: película protetora, película de PVC impressa, adesivo, PVC, substrato de fibra de bambu;
   Luxury: filme PET, adesivo, SPC, substrato em fibra de bambu carbonizado, SPC), então a parte comum diz só:
   - placa de 5 mm com substrato em fibra de bambu, para paredes e tetos de ambientes internos;
   - camadas unidas por adesivo de alta aderência;
   - feita pensando no clima de Manaus (a Orbital muda a composição para resistir cada vez mais ao clima amazônico; o Luxury é o passo seguinte).
   "Impresso" e "renovável" não entram como comuns sem o OK do dono (ver Perguntas ao dono). As camadas de cada uma ficam só na página de cada variante.
3. **Bambu renovável** (o capítulo BambuPfb de hoje, **sem** a frase "sem formaldeído", que vem da ficha do Prime e vai para o Prime). Só fica na página comum se o dono confirmar que "renovável" vale para o Luxury; senão vai para o Prime.
4. **A escolha:** dois cartões lado a lado (empilhados no celular), cada um com foto, situação e o essencial:
   - **PFB Prime**: pronta-entrega em Manaus · mármore e madeira · linhas Classic, Brilliance e Elegance · placa 1,20 × 2,90 m · os selos de hoje (água e umidade, mofo e cupim, não propaga chamas…) **ficam dentro deste cartão**, porque são do Prime.
   - **PFB Luxury**: em chegada · cinco madeiras · core carbon (substrato em fibra de bambu carbonizado) · placa 1,20 × 2,80 m · lista de espera.
   - Botões: "Ver o PFB Prime" / "Ver o PFB Luxury", e "Ver no catálogo" em cada um.
5. **Fechamento** curto: onde ver e falar com um consultor (o FechamentoPfb de hoje, sem o que for só do Prime).

Todo texto novo passa pelo `humanizer` e pelo `revisor-tecnico` (fatos e números) antes do dono.

## `/produtos/pfb/prime` — PFB Prime

A página `/produtos/pfb` de hoje, inteira, no novo endereço, com o nome **PFB Prime** onde a página fala da
variante (abertura, metadados, compartilhamento). Mantém todos os capítulos: Abertura, O que é (selos),
Camadas, Ficha técnica (e ART), Teste de água, Manaus, Linhas (Classic, Brilliance, Elegance), Instalador,
Serve para o meu projeto, Bambu, Fechamento. Ganha no topo um atalho discreto "Conhecer também o PFB Luxury" e
"← Tecnologia PFB".

## `/produtos/pfb/luxury` — PFB Luxury

A página `/pfb-carbon` de hoje, inteira, no novo endereço, renomeada para **PFB Luxury**. É aqui que se explica a
inovação do carbono: Abertura, A placa por dentro (as cinco camadas com o "substrato em fibra de bambu
carbonizado", nunca "cola"), Clima ("Aqui o clima é outro"), A placa em números (só os números que o dono já
afirmou: medidas e densidades com "cerca de"), Cinco madeiras, Lista de espera. Mantém o tom premium. Atalhos
"Conhecer também o PFB Prime" e "← Tecnologia PFB".

## `/produtos` e o menu

- `/produtos`: dois cartões grandes, **TechStone** e **PFB**. O cartão do PFB mostra as duas variantes como etiquetas que levam direto a cada uma.
- Menu (computador): "Produtos" abre TechStone e PFB; sob o PFB, PFB Prime e PFB Luxury. Celular: o mesmo, em lista.
- Botão "Catálogo" do topo: passa a abrir `/catalogo` (hoje abre um PDF no Google Drive). O PDF continua disponível como "Baixar o catálogo em PDF" dentro de `/catalogo/prime`.
- `lib/linhas.ts` (hoje três linhas, uma delas `carbon`) passa a descrever **produtos e variantes**; menu, `/produtos`, rodapé, ContatoSheet e chat do site leem daí.

## `/catalogo` — catálogo único

- Um layout compartilhado (`app/catalogo/layout.tsx`) com a **barra de produtos** fixa sob o cabeçalho: `PFB Prime · pronta-entrega` | `PFB Luxury · em chegada` | `TechStone`. É navegação entre rotas irmãs do Next: a troca é instantânea (sem recarregar), cada uma tem seu link, o voltar do navegador funciona.
- Dentro de cada um, as subdivisões que já existem:
  - Prime: filtro de linha (Classic, Brilliance, Elegance), `?modelo=` abre o modelo, Baixar textura, consultor.
  - Luxury: as cinco madeiras, Baixar textura, Tenho interesse (lista de espera).
  - TechStone: filtro de tamanho (`?tamanho=`), Baixar textura, lista de espera.
- Reaproveita os componentes de hoje (catálogo do PFB, `CatalogoCarbon`, `CatalogoTechStone`); a mudança é o lugar e a barra, não o conteúdo.
- No celular a barra rola de lado se não couber e marca o produto atual; trocar de produto leva ao topo da grade.

## Restrições

- Marca: "Painel Flexível em Fibra de Bambu" por extenso na primeira vez; nunca "mais caro"; sem concorrentes; Noto Serif + Inter; sem sombras.
- Microtexto caloroso e curto, na voz das experiências do site.
- Sem número nem laudo para o Luxury além do que o vault já registra.
- Cada página nova com `openGraph` próprio e imagem JPG 1200×630 até 300 KB (miniatura do WhatsApp).
- `sitemap.ts`, `chat-paginas.ts`, `chat-prompt.ts`, `product-link.ts` (`CATALOGO_PATH`) e os testes `*.test.mjs` atualizados para os endereços novos.
- Testes Playwright em `~/orbital-movimento/.superpowers/checks/` atualizados (pfb-carbon, textura-galeria, historia-reduzido, laptop-varredura, techstone) e novos para a escolha e o catálogo; 390/768/1440 e os laptops Windows; modo reduzido incluído.
- Nada vai ao ar em pedaços: tudo no branch, testes e `qa-revisor` passando, publicação só com o OK do dono.

## Decisões do construtor (leitura independente, 02/12/2026)

- **Manual Técnico de Instalação:** as cláusulas do pedido (`clausulas-pedido.ts`) e `/termos` mandam pedir o manual em `orbitalrevestimentos.com.br/produtos/pfb`. Como contratos assinados citam esse endereço, a página da tecnologia ganha o pedido do manual (o mesmo componente de hoje, rotulado como do PFB Prime) e a página do Prime continua com ele. **Texto jurídico não muda neste trabalho.** Se o manual vale para o Luxury é decisão futura do dono.
- **Códigos de modelo do Luxury e da TechStone** (ORB-020 a 036 já criados no banco com `show_in_catalog:false`): ficam como estão. Os catálogos do Luxury e da TechStone continuam estáticos como hoje e os links de modelo (`product-link.ts`, QR Codes) continuam só do Prime. Ligar esses códigos é outro trabalho.
- **Largura do Luxury:** 1,20 m ao cliente (o vault registra 1,22 m como largura bruta do fornecedor; o cálculo do painel administrativo com 1,22 m é pendência conhecida e fica fora daqui).

## Perguntas ao dono

1. O texto comum da tecnologia (acima, item 2 da página `/produtos/pfb`) está certo? E "fibra de bambu renovável" vale também para o PFB Luxury?

## Deixado ao construtor

Componentização, nomes de arquivos, como mover as rotas (mover pastas ou reexportar), o desenho exato da barra
e dos cartões de escolha (seguindo o design system `ds-*` e o toolkit de webdesign), as fotos de cada cartão
dentre as que já existem, e a ordem de implementação.
