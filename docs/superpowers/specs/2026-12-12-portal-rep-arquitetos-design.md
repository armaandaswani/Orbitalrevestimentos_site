# Portal dos representantes: aba "Arquitetos" (relacionamento) — desenho

Aprovado pelo dono em 12/12/2026 (áudio + três escolhas). Etapa 1 de 4.

## Por quê

O representante comissionado (time da Orbital, faz relações públicas com arquitetos) precisa ver num lugar só tudo o que já sabemos de cada arquiteto e decidir rápido com quem falar. Hoje os dados existem, mas espalhados: planilha de aniversários (tabela `aniversarios`, 469), e-mails do Brevo (`arq_email_envios`, com aberto_em/clicou_em), CRM do rep (`rep_partner_crm`, notas, reuniões), primeiro contato pela Ste, pedidos e cupons. Ninguém deve digitar o que o sistema já sabe. Exemplo do dono: "Alexandre não é contatado há mais de um mês → mandar mensagem perguntando como ele está".

## Metas

- Uma aba nova **Arquitetos** em `/representante` (e a mesma visão para o admin), com:
  - **Lista** de todos os arquitetos, com filtros: sem contato há N dias (padrão 30), nunca contatado, abriu ou clicou e-mail recente, por escritório, por responsável, busca por nome, @ ou e-mail. Ordenada por quem mais precisa de atenção.
  - **Ficha** de cada arquiteto: dados (escritório, @, WhatsApp, e-mail, aniversário, parceiro/cupom), responsável, alerta "sem contato há N dias" com a sugestão de ação, e a **linha do tempo** preenchida sozinha.
- **Todos os representantes veem tudo** (escolha do dono). Cada arquiteto mostra quem cuida dele (responsável, pode ser vazio). Qualquer rep pode assumir.
- **Zero token**: nada de IA no caminho. Só cruzamento por e-mail, telefone e @, e datas.
- **Planilha**: o portal manda (escolha do dono). A Google Sheet só recebe uma cópia automática para leitura, por link CSV com token (mesmo padrão de `api/emails-arquitetos/planilha`, lido com `=IMPORTDATA`).

## Fora (não fazer)

- Nada para os arquitetos verem; não é o portal do parceiro.
- Não editar a planilha pela API do Google. Não fazer sincronização nos dois sentidos.
- Não mexer na Ste, na VM, nos crons do Instagram nem no envio de e-mails nesta etapa.
- "Quem começou a seguir" fica fora: a API do Instagram não entrega a lista, e a conta já recebeu aviso de automação.

## Etapas (uma por vez, cada uma publicada só com o OK do dono)

1. **Esta:** ficha + linha do tempo + aba, só com o que já está no Supabase.
2. A Ste grava cada conversa de arquiteto no WhatsApp (hoje só o primeiro contato chega).
3. Instagram: Directs e comentários (hoje só no SQLite da VM).
4. Respostas aos e-mails (precisa ler a caixa do replyTo).

## Como (decidido)

- **Ficha única** (`arquitetos`): uma linha por pessoa, ligando `aniversarios`, `partners` e `rep_partner_crm` (prospectos), casando por e-mail (minúsculo), telefone (últimos 8 dígitos, como o código atual) e @ (minúsculo, sem @). Responsável (`sales_rep_id`, nulo = sem dono).
- **Linha do tempo** (`arquiteto_eventos`): um registro por acontecimento (tipo, canal, data, resumo curto, link, origem). Chave de origem única para não duplicar. As etapas 2–4 vão gravar na mesma tabela.
- **Consolidação** idempotente e determinística, rodando de hora em hora no cron já existente ou em rota própria, que lê as tabelas atuais e grava na ficha e nos eventos. Nenhuma chamada de IA.
- **Último contato** = conversa de verdade: WhatsApp, Direct, reunião, ligação ou mensagem anotada pelo rep, resposta de e-mail. E-mail aberto ou clicado é sinal de interesse: aparece na linha do tempo e no filtro, mas não zera o contador.
- Celular primeiro (o rep usa no telefone). Marca: Noto Serif + Inter, sem sombras, voz calorosa e curta.
- Migração nova (097+), compatível com o padrão `isMissingColumn`: o site não quebra se rodar antes da migração.

## Deixado para quem constrói

Layout exato, nomes de colunas e de rotas, regra de ordenação da lista, se a consolidação também roda ao abrir a página, paginação.

## Abordagens consideradas

- **A (escolhida):** ficha única + linha do tempo em tabelas próprias, alimentadas por consolidação e, depois, por cada canal.
- B: esticar o `rep_partner_crm`. Recusada: ele é por representante (o arquiteto se repetiria em cada conta) e os 469 da planilha não cabem.
- C: ler cada fonte ao abrir a página. Recusada: lenta para filtrar 469 e cai junto quando a VM da Ste cai.
