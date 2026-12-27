# Portafolio — Frank Jaimes

Portafolio personal de una sola página con estética de cuaderno: se abre como una libreta
de tapa dura, las secciones aparecen a medida que haces scroll, un bolígrafo 3D recorre los
márgenes dejando un trazo rosa y los proyectos se muestran en una galería interactiva de
post-its en 3D.

## Stack

- [Astro 7](https://astro.build) — sitio estático
- [Tailwind CSS 4](https://tailwindcss.com) — integrado como plugin de Vite
- [Three.js](https://threejs.org) — bolígrafo 3D y galería de proyectos
- TypeScript

## Requisitos

- Node.js 24 o superior
- pnpm

## Uso

```bash
pnpm install
```

| Comando        | Qué hace                                             |
| -------------- | ---------------------------------------------------- |
| `pnpm dev`     | Servidor de desarrollo en `http://localhost:4321`    |
| `pnpm build`   | Genera el sitio estático en `dist/`                  |
| `pnpm preview` | Sirve localmente la build de `dist/`                 |
| `pnpm check`   | Revisa tipos y errores de los archivos `.astro`      |

## Estructura

```
public/
├── favicon.png
└── images/
    ├── avatar.jpg            # Foto de perfil
    └── projects/             # Portadas de proyectos (.png) y avatares (avatar/*.svg)
src/
├── components/               # Una sección de la página por componente
├── data/portfolio.ts         # Todo el contenido del portafolio
├── layouts/NotebookLayout.astro
├── pages/index.astro         # Ensambla las secciones
├── scripts/                  # Efectos e interacciones
└── styles/global.css
```

## Editar el contenido

Todo el texto vive en [`src/data/portfolio.ts`](src/data/portfolio.ts): perfil, capacidades,
herramientas, formación, proyectos, contacto y enlaces de navegación. Los componentes solo
lo leen y lo pintan, así que para cambiar el contenido no hace falta tocar el maquetado.

Para agregar un proyecto:

1. Añade la entrada al arreglo `projects` en `src/data/portfolio.ts`.
2. Guarda la portada en `public/images/projects/<slug>.png` y referénciala como
   `/images/projects/<slug>.png` en el campo `cover`.
3. Si el proyecto está publicado, marca `live: true`: la galería muestra la captura completa
   con la etiqueta «En vivo · Cloudflare» (portada de 940×623 como la de Hálito). Si está en otro
   servicio, indícalo en `host`, por ejemplo `host: 'Vercel'`.
4. Si no, puedes añadir un avatar en `public/images/projects/avatar/<slug>.svg` y registrarlo en
   el mapa de avatares de `src/components/ProjectsSection.astro`.

## Secciones

`Hero` → `About` → `Resume` → `Tools` → `Education` → `Projects` → `Contact`

## Efectos

| Script                   | Qué hace                                                                 |
| ------------------------ | ------------------------------------------------------------------------ |
| `avatarLoader.ts`        | Intro tipo libreta: escribe el nombre, dibuja el avatar y abre la tapa   |
| `scrollWriter.ts`        | Hace aparecer secciones, títulos y trazos SVG según el avance del scroll |
| `pinkTrail.ts`           | Traza la línea rosa que rodea el contenido por los márgenes              |
| `pen3d.ts`               | Bolígrafo 3D que sigue la punta del trazo rosa (más pequeño en móvil)    |
| `folioPostItGallery.ts`  | Galería 3D de proyectos navegable con arrastre, rueda y teclado          |
| `smoothScroll.ts`        | Desplazamiento suave a las anclas internas sin secuestrar el scroll      |

Los efectos respetan la preferencia del sistema `prefers-reduced-motion`.
