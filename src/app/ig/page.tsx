import { redirect } from "next/navigation";

// Link curto do Instagram (bio, Stories e anúncios): abre o pré-contato com a
// origem marcada e a pergunta "Já escolheu um modelo?" (dono, 14/12/2026).
export default function InstagramContato() {
  redirect("/produtos?contato=1&utm_source=instagram");
}
