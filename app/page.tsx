import { connection } from "next/server";
import { VistaEjemplo } from "@/app/_ejemplo/VistaEjemplo";
import { franjaDeHora, momentoEnZona, segundosHastaRecarga } from "@/lib/fecha";

export default async function Inicio() {
  // La pantalla depende de la hora: se arma en cada pedido, nunca en la compilación.
  await connection();
  const momento = momentoEnZona();
  const franjaActual = franjaDeHora(momento.hora);

  return (
    <>
      {/* La pantalla se actualiza sola, sin JavaScript: cada pocos minutos y al cambiar de franja. */}
      <meta httpEquiv="refresh" content={String(segundosHastaRecarga(momento))} />
      <VistaEjemplo momento={momento} franjaActual={franjaActual} />
    </>
  );
}
