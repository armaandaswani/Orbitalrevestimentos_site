/**
 * "Só 1 e-mail por mês" (escolha da página /sair, tabela arq_email_mensais).
 *
 * Quem escolheu recebe no máximo UM e-mail da jornada por mês de Manaus: o
 * primeiro que chegar a ele no mês. Nos outros e-mails do mesmo mês a pessoa
 * simplesmente não é destinatária (a linha "reservado" dela sai da fila do
 * e-mail), então o e-mail termina normalmente e ela não volta para ele depois.
 * Puro, para testar com `node --test`.
 */

/** O mês de Manaus (UTC-4) que contém `hoje` ("AAAA-MM-DD"), em UTC: [dia 1 00h, dia 1 do mês seguinte 00h). */
export function janelaDoMes(hoje: string): { de: string; ate: string } {
  const [a, m] = hoje.split("-").map(Number);
  const de = new Date(Date.UTC(a, m - 1, 1, 4));
  const ate = new Date(Date.UTC(a, m, 1, 4));
  return { de: de.toISOString(), ate: ate.toISOString() };
}

/**
 * Quem do "1 por mês" já recebeu um e-mail da jornada neste mês e, por isso,
 * fica fora dos próximos até o mês virar. `receberamNoMes` são os e-mails com
 * envio "enviado" dentro de janelaDoMes(hoje).
 */
export function mensaisParaPular(mensais: Iterable<string>, receberamNoMes: Iterable<string>): Set<string> {
  const ja = new Set([...receberamNoMes].map((e) => e.trim().toLowerCase()));
  const out = new Set<string>();
  for (const e of mensais) {
    const n = e.trim().toLowerCase();
    if (ja.has(n)) out.add(n);
  }
  return out;
}
