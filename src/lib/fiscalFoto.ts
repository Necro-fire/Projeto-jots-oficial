export const NCM_POR_MATERIAL = [
  { material: "Plástico", materiais: ["Acetato","Nylon","TR90","TR","Plástico"], ncm: "90031100", label: "9003.11.00" },
  { material: "Metal", materiais: ["Metal","Alumínio","Titanium","Titânio"], ncm: "90031910", label: "9003.19.10" },
] as const;

export function grupoFiscal(material = "") {
  return NCM_POR_MATERIAL.find(grupo =>
    grupo.materiais.some(nome => nome.toUpperCase() === material.trim().toUpperCase())
  );
}

export function sugestaoFiscal(material?: string, categoria?: string, solar?: string) {
  if (categoria === "Solar" && solar === "completo") return "90041000";
  if (categoria === "Grau" || categoria === "Receituário" || (categoria === "Solar" && solar === "armacao"))
    return grupoFiscal(material)?.ncm ?? "";
  return "";
}
