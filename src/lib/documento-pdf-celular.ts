/**
 * "Imprimir / PDF" do documento comercial no celular (dono, 30/11/2026). No
 * iPhone o window.print() não faz nada fora do Safari (site aberto pela tela de
 * início ou pelo navegador de outro app), então no celular o botão pega o PDF
 * pronto do servidor (o mesmo do e-mail) e abre a folha de compartilhar com o
 * arquivo: dali vai direto para o WhatsApp, para Arquivos ou para imprimir.
 *
 * O PDF é buscado antes do toque: o Safari só abre a folha dentro do gesto, e
 * esperar a geração no meio perde o gesto (NotAllowedError).
 */

/**
 * Aparelho de toque (celular, tablet). Nele o window.print() pode falhar calado,
 * então o botão usa o PDF do servidor: compartilha se der, senão abre/baixa.
 */
export function aparelhoDeToque(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

/** Celular cuja folha de compartilhar aceita PDF. */
export function celularCompartilhaPdf(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  if (!aparelhoDeToque()) return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], "t.pdf", { type: "application/pdf" })] });
  } catch {
    return false;
  }
}

const NOME = /filename="([^"]+)"/;

/** Gera o PDF no servidor. null se falhar. */
export async function buscarPdf(
  id: string,
  opcoes: { tipo: string; includeImages: boolean; includeDescriptions: boolean },
  sinal?: AbortSignal,
): Promise<File | null> {
  try {
    const r = await fetch(`/api/admin/pedidos/${id}/send-document`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "pdf",
        tipo: opcoes.tipo,
        include_images: opcoes.includeImages,
        include_descriptions: opcoes.includeDescriptions,
      }),
      signal: sinal,
    });
    if (!r.ok) return null;
    const nome = NOME.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? "Documento-Orbital.pdf";
    return new File([await r.blob()], nome, { type: "application/pdf" });
  } catch {
    return null;
  }
}

/**
 * Abre a folha com o PDF. Só o arquivo, sem texto: com texto junto, o WhatsApp
 * no iPhone manda só o texto. "ok" = foi ou a pessoa fechou; "toque" = o gesto
 * se perdeu (o PDF ficou pronto agora, tocar de novo); "falhou" = baixar.
 */
export async function compartilharPdf(arquivo: File): Promise<"ok" | "toque" | "falhou"> {
  try {
    await navigator.share({ files: [arquivo] });
    return "ok";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "ok";
    if (e instanceof DOMException && e.name === "NotAllowedError") return "toque";
    return "falhou";
  }
}

/** Reserva: abre o PDF numa aba (no iPhone, o leitor de PDF tem o compartilhar). */
export function abrirPdf(arquivo: File): void {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
