import { NOMBRE_APP } from "@/lib/entorno";

export const metadata = { title: `Privacidad · ${NOMBRE_APP}` };

export default function Privacidad() {
  return (
    <main className="hoja">
      <h1>Privacidad</h1>
      <p className="suave">
        {NOMBRE_APP} es una app gratuita, hecha por un papá para su familia y compartida con otras familias.
      </p>

      <h2>Qué guardamos</h2>
      <ul>
        <li>El correo de la cuenta de Google de cada adulto que entra, para reconocerlo.</li>
        <li>El nombre de la familia y los nombres de pila de sus integrantes.</li>
        <li>La localidad de la casa, para mostrar el clima.</li>
        <li>
          Lo que cada familia carga: actividades, tareas, comidas, retos, personas y lugares para visitar,
          eventos, y lo que se va marcando como hecho.
        </li>
        <li>Si la familia conecta un calendario, la dirección privada de ese calendario y sus eventos.</li>
      </ul>

      <h2>Qué no guardamos</h2>
      <ul>
        <li>Fotos, apellidos, fechas de nacimiento ni datos de salud.</li>
        <li>Cuentas para los chicos: solo entran los adultos.</li>
      </ul>

      <h2>Quién lo ve</h2>
      <p>
        Cada familia ve solamente sus propios datos. Ninguna familia puede ver ni cambiar lo de otra, y no
        compartimos ni vendemos datos a nadie.
      </p>

      <h2>Servicios que usamos</h2>
      <p>
        La app funciona sobre Vercel y Supabase. El pronóstico viene de Open-Meteo y las lecturas del día de
        Evangelizo; a esos servicios solo les llega la ubicación aproximada de la casa o la fecha, nunca
        nombres.
      </p>

      <h2>Borrar todo</h2>
      <p>
        Cada familia puede borrar su cuenta y todos sus datos cuando quiera desde la configuración. El borrado
        es definitivo.
      </p>

      <p className="pie">
        <a href="/">Volver al inicio</a>
      </p>
    </main>
  );
}
