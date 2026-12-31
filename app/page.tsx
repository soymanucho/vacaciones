import { redirect } from "next/navigation";
import { connection } from "next/server";
import { VistaEjemplo } from "@/app/_ejemplo/VistaEjemplo";
import { VistaTablero } from "@/app/_tablero/Tablero";
import { prepararDia } from "@/lib/datos/dia";
import { traerPronostico } from "@/lib/datos/pronostico";
import { abrirTablero } from "@/lib/datos/sesion";
import { prepararVisitas } from "@/lib/datos/visitas";
import { FRANJAS, franjaDeHora, horasDeFranja, momentoEnZona, segundosHastaRecarga, sumarDias } from "@/lib/fecha";

export default async function Inicio({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  // La pantalla depende de la hora y de quién entra: se arma en cada pedido, nunca en la compilación.
  await connection();
  const entrada = await abrirTablero();

  if (entrada.estado === "sin-familia") redirect("/bienvenida");

  if (entrada.estado !== "listo") {
    // Sin sesión se muestra la vista de ejemplo, con datos inventados.
    const momento = momentoEnZona();
    return (
      <>
        <meta httpEquiv="refresh" content={String(segundosHastaRecarga(momento))} />
        <VistaEjemplo momento={momento} franjaActual={franjaDeHora(momento.hora)} />
      </>
    );
  }

  const { supabase, tablero, momento } = entrada;
  const { aviso } = await searchParams;
  const horas = await traerPronostico(tablero.familia.latitud, tablero.familia.longitud, tablero.familia.zonaHoraria);

  // El plan de hoy es firme. El de mañana se arma hoy, como tentativo, para poder anticiparlo.
  const franjasPasadas = FRANJAS.filter((f) => momento.hora >= horasDeFranja(f, tablero.horarios)[1]);
  const hoy = await prepararDia(supabase, tablero, { fecha: momento.fecha, firme: true, franjasPasadas, horas });
  const manana = await prepararDia(supabase, tablero, {
    fecha: sumarDias(momento.fecha, 1),
    firme: false,
    franjasPasadas: [],
    horas,
  });

  await prepararVisitas(supabase, tablero, momento.fecha);

  return (
    <>
      {/* La pantalla se actualiza sola, sin JavaScript: cada pocos minutos y al cambiar de franja. */}
      <meta httpEquiv="refresh" content={`${segundosHastaRecarga(momento, tablero.horarios)};url=/`} />
      <VistaTablero
        tablero={tablero}
        momento={momento}
        franjaActual={franjaDeHora(momento.hora, tablero.horarios)}
        hoy={hoy}
        manana={manana}
        aviso={typeof aviso === "string" ? aviso : undefined}
      />
    </>
  );
}
