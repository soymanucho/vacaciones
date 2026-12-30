<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Reglas de este proyecto

- El repositorio es público: nunca subir nombres, direcciones ni otros datos de una familia real. Los datos de
  cada familia viven solo en la base. Los ejemplos del código usan datos genéricos.
- Todo se renderiza en el servidor y tiene que funcionar sin JavaScript en el navegador: nada de componentes
  de cliente, `Suspense`, `loading.tsx` ni `<Link>`. Las acciones son `<form method="post">` contra un
  route handler que responde con una redirección 303; la navegación usa `<a href>` comunes.
- `cacheComponents` queda apagado a propósito (ver `next.config.ts`).
- CSS propio en `app/globals.css`, conservador: sin variables, sin `gap`, sin depender de hover, y todo lo
  que se toca mide al menos 44 px.
- Supabase solo desde el servidor (`lib/supabase/servidor.ts`). Lo de una familia se lee y escribe con el
  cliente de sesión, para que aplique la seguridad por fila; el cliente de servicio es solo para cachés
  compartidas, altas y administración.
- Las categorías y actividades son datos: la lógica decide por atributos, nunca por nombres.
- Nombres de código, tablas y textos en castellano rioplatense. Zona horaria America/Argentina/Buenos_Aires.
- Cada cambio va con sus pruebas (`npm test`) y tiene que compilar (`npm run build`).
