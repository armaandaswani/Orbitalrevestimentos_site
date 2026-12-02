"use client";

import { useEffect } from "react";
import { ancoraDoPrime } from "@/lib/rotas-produtos";

/**
 * Links antigos como /produtos/pfb#ficha (rodapé antigo, links compartilhados)
 * chegam à página da tecnologia: se a âncora não existe nela, ela é do PFB Prime.
 */
export default function EncaminhaAncora() {
  useEffect(() => {
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    const destino = ancoraDoPrime(location.hash, ids);
    if (destino) location.replace(destino);
  }, []);
  return null;
}
