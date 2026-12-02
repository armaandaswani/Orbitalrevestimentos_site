import { revalidatePath } from "next/cache";

/**
 * Chamada por PATCH, POST, DELETE e reordenar de /api/admin/partner-showrooms:
 * invalida as páginas que mostram showrooms e revendas.
 */
export function revalidarLugares(): void {
  revalidatePath("/onde-comprar");
  revalidatePath("/");
  revalidatePath("/projetos");
  revalidatePath("/produtos/pfb");
  // A lista de showrooms do PFB mora na página do PFB Prime (dono, 02/12/2026).
  revalidatePath("/produtos/pfb/prime");
}
