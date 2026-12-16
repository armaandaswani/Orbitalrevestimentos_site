import { redirect } from "next/navigation";

// Link curto do Instagram (bio, Stories e anúncios): abre o pré-contato com a
// origem marcada (dono, 14/12/2026); a pergunta do modelo saiu em 15/12.
export default function InstagramContato() {
  redirect("/produtos?contato=1&utm_source=instagram");
}
