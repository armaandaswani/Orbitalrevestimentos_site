"use client";

// Guarda o cupom de indicação do parceiro (?cupom=) em qualquer página do site
// (ver src/lib/cupom-indicacao.ts). Não desenha nada.
import { useEffect } from "react";
import { guardarCupomDaUrl } from "@/lib/cupom-indicacao";

export default function CapturaCupom() {
  useEffect(() => {
    guardarCupomDaUrl(window.location.search);
  }, []);
  return null;
}
