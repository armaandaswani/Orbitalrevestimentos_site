/**
 * Copia um texto para a área de transferência, com saída quando o navegador nega.
 * O navegador embutido do app do Claude (e alguns WebViews) recusa navigator.clipboard
 * ("Document is not focused"); antes o erro era engolido e o botão não fazia nada (dono,
 * 06/12/2026). Agora: tenta a API moderna, depois o caminho antigo (selecionar o campo e
 * execCommand("copy")). Se nada copiar, o campo fica selecionado para o ⌘C e a função
 * devolve false, para o cartão dizer isso.
 */
export async function copiarTexto(texto: string, campo?: HTMLInputElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    /* segue para o caminho antigo */
  }
  if (!campo) return false;
  campo.focus();
  campo.select();
  campo.setSelectionRange(0, campo.value.length);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  }
}
