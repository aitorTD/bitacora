# Versión de prueba de la bitácora

Otra forma de contar los mismos datos: una inmersión real que se recorre con el scroll, los colores que se
pierden con la profundidad, el registro, el mapa y las especies. Es una web aparte: lee de `../src` la lista de
especies, el mapa y la conexión con Supabase, pero no cambia nada de la web original.

```sh
npm install && npm run dev      # en local
npm run build                   # deja la web en dist/, con los datos en vivo de Supabase
```

**Publicarla en Vercel como proyecto propio:** Add New → Project → este mismo repositorio, con
*Root Directory* = `prueba`. Las claves públicas las toma del `.env` de la raíz.

- `inmersion.js`: la inmersión guiada (un solo canvas 2D). `pez.js`: el pez de la portada (WebGL sin librerías).
- `agua.js`: cuánta luz deja pasar el agua a cada profundidad; de ahí salen los azules.
- `scripts/assets.mjs`: vuelve a dibujar las imágenes a partir de las figuras 3D del álbum.
- `scripts/copia.mjs`: guarda una copia de los datos para sitios desde los que no se puede llamar a Supabase.
