/**
 * Lê a lista de produtos de /api/products (ou de uma variação com parâmetros).
 * Auditoria 04/12 (A7): com o banco oscilando a API devolve {error} e as páginas
 * punham esse objeto no lugar da lista e quebravam inteiras. Aqui qualquer coisa
 * que não seja uma lista vira exceção, e a página mostra "Tentar de novo".
 */
export async function carregarProdutos<T = unknown>(url: string, buscar: typeof fetch = fetch): Promise<T[]> {
  const r = await buscar(url);
  if (!r.ok) throw new Error(`Produtos: HTTP ${r.status}`);
  const dados: unknown = await r.json();
  if (!Array.isArray(dados)) throw new Error("Produtos: a resposta não é uma lista");
  return dados as T[];
}
