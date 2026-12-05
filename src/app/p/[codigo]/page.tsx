import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-auth";
import { isMissingTable } from "@/lib/db-compat";
import {
  APOIO_PRODUTO, BUCKET_PROJETOS, caminhoProjeto, formatoCodigo, rotuloProduto, situacaoValida,
  type ArquivoProjeto, type ProdutoProjeto, type SituacaoProjeto,
} from "@/lib/projeto-parceiro";
import SituacaoProjetoAdmin from "@/components/parceiro/SituacaoProjetoAdmin";

/**
 * Link curto do projeto que o arquiteto mandou pelo portal (/p/<12 base62>).
 * Vai na mensagem do WhatsApp de vendas. Só a sessão do admin vê o pedido: o
 * cliente, o telefone e os arquivos (URL assinada de 10 min). Sem a sessão,
 * qualquer código bem formado mostra a mesma tela de entrar, sem tocar no banco.
 * Ao abrir como admin um projeto "Enviado", ele passa a "Em atendimento".
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Projeto do parceiro",
  robots: { index: false, follow: false },
};

interface Linha {
  codigo: string;
  client_name: string;
  client_phone: string;
  produto: ProdutoProjeto;
  ambientes: string | null;
  arquivos: ArquivoProjeto[] | null;
  status: SituacaoProjeto;
  created_at: string;
  partners: { name: string | null; coupon_code: string | null } | null;
}

const caixa = "w-full max-w-2xl mx-auto bg-white border border-[#e2e2e2] px-6 py-8 sm:px-10";
const MB = (n: number) => `${(n / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

export default async function ProjetoParceiroPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  if (!formatoCodigo(codigo)) notFound();

  const admin = verifySessionToken((await cookies()).get(ADMIN_COOKIE)?.value);
  if (!admin) {
    return (
      <div className="min-h-[70vh] bg-[#F6F5F2] pt-28 pb-24 px-4">
        <div className={`${caixa} text-center`}>
          <h1 className="font-serif text-[#0B1F45] text-2xl">Entre no painel da Orbital para ver este projeto</h1>
          <p className="text-[15px] text-[#43474e] mt-3">Os dados do cliente e os arquivos ficam só para a equipe da Orbital.</p>
          <Link
            href={`/admin?voltar=${encodeURIComponent(caminhoProjeto(codigo))}`}
            className="inline-flex items-center justify-center min-h-11 mt-6 bg-[#0B1F45] text-white text-sm font-semibold px-6 hover:bg-[#2347A0] transition-colors"
          >
            Entrar no painel
          </Link>
        </div>
      </div>
    );
  }

  let db: SupabaseClient;
  try {
    db = supabaseAdmin();
  } catch {
    return <Aviso titulo="Banco indisponível" texto="O Supabase não está configurado neste ambiente." />;
  }
  const { data, error } = await db
    .from("partner_project_requests")
    .select("codigo, client_name, client_phone, produto, ambientes, arquivos, status, created_at, partners(name, coupon_code)")
    .eq("codigo", codigo)
    .maybeSingle();
  if (error) {
    if (isMissingTable(error)) return <Aviso titulo="Ainda sem a tabela de projetos" texto="A migração 090 (partner_project_requests) ainda não foi aplicada." />;
    console.error("[p/codigo]", error.message);
    return <Aviso titulo="Não deu para abrir agora" texto="Tente de novo em instantes." />;
  }
  if (!data) notFound();
  const p = data as unknown as Linha;

  // Abriu um projeto novo: a Orbital já está atendendo.
  let status: SituacaoProjeto = situacaoValida(p.status) ? p.status : "enviado";
  if (status === "enviado") {
    const { error: e2 } = await db
      .from("partner_project_requests")
      .update({ status: "em_atendimento", updated_at: new Date().toISOString() })
      .eq("codigo", codigo)
      .eq("status", "enviado");
    if (!e2) status = "em_atendimento";
  }

  const arquivos = Array.isArray(p.arquivos) ? p.arquivos : [];
  const assinados = arquivos.length
    ? (await db.storage.from(BUCKET_PROJETOS).createSignedUrls(arquivos.map((a) => a.path), 600)).data ?? []
    : [];
  const urlDe = (path: string) => assinados.find((s) => s.path === path)?.signedUrl ?? null;
  const fone = String(p.client_phone ?? "").replace(/\D/g, "");
  const apoio = APOIO_PRODUTO[p.produto];

  return (
    <div className="min-h-[70vh] bg-[#F6F5F2] pt-28 pb-24 px-4">
      <div className={caixa}>
        <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#1F7A44]">Projeto enviado pelo portal</p>
        <h1 className="font-serif text-[#0B1F45] text-[28px] leading-tight mt-1">{p.client_name}</h1>
        <p className="text-[14px] text-[#43474e] mt-1">
          {new Date(p.created_at).toLocaleString("pt-BR", { timeZone: "America/Manaus", dateStyle: "short", timeStyle: "short" })}
        </p>

        <dl className="mt-6 divide-y divide-[#ecebe6] text-[15px]">
          <div className="py-3 flex gap-4"><dt className="w-40 flex-shrink-0 text-[#43474e]">Arquiteto</dt><dd className="text-[#0B1F45]">{p.partners?.name ?? "—"}{p.partners?.coupon_code ? ` · cupom ${p.partners.coupon_code}` : ""}</dd></div>
          <div className="py-3 flex gap-4"><dt className="w-40 flex-shrink-0 text-[#43474e]">WhatsApp do cliente</dt><dd><a className="text-[#2347A0] underline underline-offset-2" href={`https://wa.me/55${fone}`} target="_blank" rel="noopener noreferrer">{p.client_phone}</a></dd></div>
          <div className="py-3 flex gap-4"><dt className="w-40 flex-shrink-0 text-[#43474e]">Produto</dt><dd className="text-[#0B1F45]">{rotuloProduto(p.produto)}{apoio ? <span className="block text-[13px] text-[#43474e]">{apoio}</span> : null}</dd></div>
          <div className="py-3 flex gap-4"><dt className="w-40 flex-shrink-0 text-[#43474e]">Ambientes e medidas</dt><dd className="text-[#0B1F45] whitespace-pre-line">{p.ambientes || "No projeto"}</dd></div>
        </dl>

        <h2 className="mt-8 text-[13px] font-semibold uppercase tracking-[0.1em] text-[#43474e]">Arquivos ({arquivos.length})</h2>
        {arquivos.length ? (
          <ul className="mt-3 space-y-2">
            {arquivos.map((a) => {
              const url = urlDe(a.path);
              return (
                <li key={a.path} className="flex items-center justify-between gap-4 border border-[#e2e2e2] px-4 py-3">
                  <span className="min-w-0 truncate text-[15px] text-[#0B1F45]">{a.name}<span className="text-[#43474e] text-[13px]"> · {MB(a.size)}</span></span>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="flex-shrink-0 text-[14px] text-[#2347A0] underline underline-offset-2">Abrir</a>
                  ) : (
                    <span className="flex-shrink-0 text-[13px] text-[#43474e]">Indisponível</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-[15px] text-[#43474e]">Sem arquivos por aqui: o arquiteto ficou de mandar na conversa do WhatsApp.</p>
        )}
        {arquivos.length > 0 && <p className="mt-2 text-[13px] text-[#43474e]">Os links valem 10 minutos. Recarregue a página para gerar novos.</p>}

        <h2 className="mt-8 text-[13px] font-semibold uppercase tracking-[0.1em] text-[#43474e]">Situação</h2>
        <SituacaoProjetoAdmin codigo={p.codigo} inicial={status} />
      </div>
    </div>
  );
}

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="min-h-[70vh] bg-[#F6F5F2] pt-28 pb-24 px-4">
      <div className={caixa}>
        <h1 className="font-serif text-[#0B1F45] text-2xl">{titulo}</h1>
        <p className="text-[15px] text-[#43474e] mt-3">{texto}</p>
      </div>
    </div>
  );
}
