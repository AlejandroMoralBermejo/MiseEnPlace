# Diseño de MiseEnPlace

Identidad **Mantel**: blanco azulado con azul intenso. Solo tema claro, sin colores oscuros de fondo. Simple y funcional, sin emojis.

La fuente de verdad es el código (colores en `src/app/globals.css`). Las maquetas de [`boards/`](boards/) son del diseño anterior y ya no aplican.

## Paleta

| Función | Token | Color |
|---|---|---|
| Fondo | `ground` | `#F2F5FB` |
| Superficie | `surface` | `#FFFFFF` |
| Texto | `ink` | `#14203A` |
| Texto secundario | `muted` | `#48546F` |
| Borde de controles | `line` | `#7381A0` |
| Separadores y bordes de tarjeta | `soft` | `#DCE3F0` |
| Seleccionado o activo | `tint` | `#E3E9FB` |
| Principal | `primary` | `#2747D8` |
| Texto sobre principal | `on-primary` | `#FFFFFF` |
| Acento | `accent` | `#C2470A` |
| Error | `danger` | `#B3261E` |
| Fondo de error | `danger-tint` | `#FBE3E0` |
| Éxito | `success` | `#17703F` |

Tipos de comida, siempre con texto `ink`: Desayuno `#FBD98A`, Comida `#FBC4B0`, Cena `#BCD6F7`, Merienda `#C3E6C4`, Snack `#E3C8EC`.

## Tipografía

- **Títulos:** Outfit (500 a 700).
- **Texto e interfaz:** Plus Jakarta Sans.

## Logo

Cuatro casillas, tres en `line` y una en `primary`. El dibujo está en `src/components/Icons.tsx` y `src/app/icon.svg`; los iconos de la app se regeneran con `node scripts/generate-icons.mjs`.

## Navegación

- Móvil: botón de tres barras arriba a la izquierda que abre un menú lateral.
- Escritorio (desde 1024 px, `lg`): el menú es una barra lateral fija.
- La app abre en Inicio (`/home`).

## Pautas

- Crear algo en línea: botón redondo azul con un "+" blanco.
- Una sola acción principal por pantalla.
- Zonas táctiles de 44 px como mínimo.
- Editar: se toca la fila o la tarjeta. Eliminar: siempre pide confirmación.
- Vocabulario: "Añadir", no "Agregar".
- Contraste de texto de 4,5:1 como mínimo.

## Decisiones de producto

- El registro está cerrado y no hay recuperación de contraseña; se cambia desde Mi cuenta.
