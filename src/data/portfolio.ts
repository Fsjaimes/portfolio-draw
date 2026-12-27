export interface Capability {
  id: string;
  title: string;
  description: string;
  icon: 'stack' | 'ddd' | 'database' | 'ui' | 'ai' | 'docs';
  note: string;
}

export interface ToolItem {
  name: string;
  description: string;
  highlight?: boolean;
  logo?: 'claude' | 'codex' | 'cursor';
}

export interface EducationItem {
  period: string;
  title: string;
  institution: string;
  featured?: boolean;
  inProgress?: boolean;
}

export interface ProjectItem {
  slug: string;
  title: string;
  summary: string;
  cover: string;
  stack: string[];
  year: string;
  url: string;
  repo: string;
  featured?: boolean;
  /** Sitio publicado: la galería muestra la captura y la etiqueta «En vivo · <host>». */
  live?: boolean;
  /** Dónde está publicado. Si no se indica, Cloudflare. */
  host?: string;
}

export interface ContactChannel {
  label: string;
  value: string;
  href: string;
  external: boolean;
  copyable?: boolean;
}

export const profile = {
  firstName: 'Frank',
  lastName: 'Jaimes',
  fullName: 'Frank Jaimes',
  role: 'Desarrollador Full Stack y Tecnólogo en Desarrollo de Sistemas Informáticos',
  experience: '2 años de experiencia',
  avatarSrc: '/images/avatar.jpg',
  avatarAlt: 'Ilustración de perfil de Frank Jaimes',
  aboutParagraphs: [
    'Soy desarrollador Full Stack y Tecnólogo en Desarrollo de Sistemas Informáticos, con 2 años de experiencia construyendo aplicaciones web robustas, escalables y bien diseñadas.',
    'Trabajo con Laravel, Vue.js e Inertia, aplicando Domain-Driven Design (DDD) para crear sistemas organizados, mantenibles y alineados con las necesidades del negocio. Tengo experiencia en el modelado de bases de datos, la integración y el consumo de APIs, y el desarrollo de interfaces limpias, intuitivas y cuidadas al detalle.',
    'Mi fortaleza es la visión integral: entiendo tanto la arquitectura y la lógica del backend como la experiencia del usuario en el frontend, lo que me permite diseñar soluciones completas y coherentes de principio a fin. Me adapto rápido a nuevas tecnologías, trabajo bien en equipo y de forma autónoma, y disfruto convertir problemas complejos en productos simples y funcionales.',
  ],
};

export const capabilities: Capability[] = [
  {
    id: 'laravel-vue-inertia',
    title: 'Laravel, Vue.js e Inertia',
    description:
      'Apps web completas, del backend a la interfaz, con un solo criterio.',
    icon: 'stack',
    note: 'De punta a punta',
  },
  {
    id: 'ddd',
    title: 'Arquitectura DDD',
    description:
      'Sistemas organizados por dominio, mantenibles y centrados en el negocio.',
    icon: 'ddd',
    note: 'Dominio primero',
  },
  {
    id: 'db-apis',
    title: 'Bases de datos y APIs',
    description:
      'Modelado de datos, diseño de APIs e integración con servicios externos.',
    icon: 'database',
    note: 'Datos claros',
  },
  {
    id: 'clean-ui',
    title: 'Interfaces limpias',
    description:
      'Pantallas intuitivas y cuidadas al detalle, pensadas para quien las usa.',
    icon: 'ui',
    note: 'Foco en el usuario',
  },
  {
    id: 'ai-agents',
    title: 'Desarrollo con agentes de IA',
    description:
      'Trabajo con Claude Code y Codex, creando skills propias de documentación, video y diseño.',
    icon: 'ai',
    note: 'Skills propias',
  },
  {
    id: 'clear-docs',
    title: 'Documentación clara',
    description:
      'Guías y manuales técnicos que otra persona puede seguir sin preguntarme.',
    icon: 'docs',
    note: 'Cero fricción',
  },
];

export const aiCodeAgents: ToolItem[] = [
  {
    name: 'Claude Code',
    description:
      'Mi agente principal en la terminal. Con él construí mis skills de documentación y de videos tutoriales.',
    highlight: true,
    logo: 'claude',
  },
  {
    name: 'Codex',
    description:
      'Agente de código de OpenAI para desarrollar y revisar cambios.',
    logo: 'codex',
  },
  {
    name: 'Cursor',
    description:
      'Editor de código con IA integrada para el trabajo del día a día.',
    logo: 'cursor',
  },
];

export const teamAndCodeTools: ToolItem[] = [
  {
    name: 'Jira',
    description: 'Tareas y sprints con Scrum',
  },
  {
    name: 'Git',
    description: 'Control de versiones',
  },
  {
    name: 'GitHub',
    description: 'Repositorios y revisión de código',
  },
  {
    name: 'Docker',
    description: 'Entornos y servicios en contenedores',
  },
];

export const education: EducationItem[] = [
  {
    period: '2014 – 2019',
    title: 'Bachiller Técnico',
    institution: 'Institución Educativa Maiporé',
  },
  {
    period: '2018 – 2019',
    title: 'Técnico en Mercadeo',
    institution: 'SENA',
  },
  {
    period: '2021 – 2024',
    title: 'Tecnología en Desarrollo de Sistemas Informáticos',
    institution: 'Unidades Tecnológicas de Santander',
    featured: true,
  },
  {
    period: '2024',
    title:
      'Curso corto: soporte técnico para el mantenimiento de equipos de cómputo',
    institution: 'SENA',
  },
  {
    period: '2024',
    title:
      'Curso corto: marco de trabajo Scrum para proyectos de desarrollo de software',
    institution: 'SENA',
  },
  {
    period: 'En curso (culmina en 2027)',
    title: 'Ingeniería de Sistemas',
    institution: 'Unidades Tecnológicas de Santander',
    featured: true,
    inProgress: true,
  },
];

export const projects: ProjectItem[] = [
  {
    slug: 'halito',
    title: 'Hálito',
    summary:
      'Atlas 3D del calor y el aire de Bucaramanga con datos abiertos del IDEAM, la CDMB y Landsat.',
    cover: '/images/projects/halito.png',
    stack: ['Python', 'FastAPI', 'Vue', 'MapLibre', 'PostGIS'],
    year: '2026',
    url: 'https://halito-60e.pages.dev',
    repo: 'https://github.com/Fsjaimes/Halito',
    featured: true,
    live: true,
  },
  {
    slug: 'beauty-by-stefy',
    title: 'Beauty by Stefy',
    summary:
      'Catálogo virtual de maquillaje con más de mil productos, filtros por marca y precio y pedidos por WhatsApp.',
    cover: '/images/projects/beauty-by-stefy.png',
    stack: ['Vue', 'Tailwind', 'Cloudflare', 'Google Sheets', 'Cloudinary'],
    year: '2026',
    url: 'https://beauty-by-stefy.pages.dev',
    repo: 'https://github.com/Fsjaimes/beauty-by-stefy',
    live: true,
  },
  {
    slug: 'vuelo-chicamocha',
    title: 'Vuelo sobre el Chicamocha',
    summary:
      'Vuelo interactivo en 3D sobre el Cañón del Chicamocha, con relieve real, para invitar a conocer Santander.',
    cover: '/images/projects/vuelo-chicamocha.png',
    stack: ['Vue', 'TypeScript', 'Three.js', 'GLSL', 'GSAP'],
    year: '2026',
    url: 'https://vuelo-chicamocha.vercel.app',
    repo: 'https://github.com/Fsjaimes/vuelo-chicamocha',
    live: true,
    host: 'Vercel',
  },
  {
    slug: 'intuicion',
    title: 'Intuición',
    summary:
      'Agent skill que explica conceptos técnicos nuevos con analogías y diagramas isométricos interactivos.',
    cover: '/images/projects/intuicion.png',
    stack: ['Agent Skill', 'SVG', 'HTML'],
    year: '2026',
    url: 'https://github.com/Fsjaimes/intuicion',
    repo: 'https://github.com/Fsjaimes/intuicion',
  },
  {
    slug: 'documentation-skill',
    title: 'Documentation Skill',
    summary:
      'Skill que estructura la documentación técnica de un proceso con identidad visual y figuras interactivas.',
    cover: '/images/projects/documentation-skill.png',
    stack: ['Agent Skill', 'Docs', 'HTML'],
    year: '2026',
    url: 'https://github.com/Fsjaimes/documentation-skill',
    repo: 'https://github.com/Fsjaimes/documentation-skill',
  },
  {
    slug: 'tutorial-screencast',
    title: 'Tutorial Screencast',
    summary:
      'Skill para generar videos tutoriales simulados de aplicaciones web con HyperFrames, cursor y zooms.',
    cover: '/images/projects/tutorial-screencast.png',
    stack: ['HyperFrames', 'Agent Skill', 'Video'],
    year: '2026',
    url: 'https://github.com/Fsjaimes/skill-tutorial-screencast',
    repo: 'https://github.com/Fsjaimes/skill-tutorial-screencast',
  },
  {
    slug: 'breakelab-skill',
    title: 'Breakelab Skill',
    summary:
      'Skill para agentes de IA que encuentra fallos con revisores rivales, fuzzing y mutación demostrados con tests.',
    cover: '/images/projects/breakelab-skill.png',
    stack: ['Testing', 'Fuzzing', 'Agent Skill'],
    year: '2026',
    url: 'https://github.com/Fsjaimes/breakelab-skill',
    repo: 'https://github.com/Fsjaimes/breakelab-skill',
  },
  {
    slug: 'app-web-rag',
    title: 'App Web RAG',
    summary:
      'Aplicación web en Laravel conectada a un microservicio Python para consumo de modelos y RAG.',
    cover: '/images/projects/app-web-rag.png',
    stack: ['Laravel', 'Python', 'RAG'],
    year: '2026',
    url: 'https://github.com/Fsjaimes/app-web-rag',
    repo: 'https://github.com/Fsjaimes/app-web-rag',
  },
  {
    slug: 'composer-adjuntos',
    title: 'Composer Adjuntos',
    summary:
      'Módulo genérico en PHP para gestión de adjuntos estructurado bajo Domain-Driven Design (DDD).',
    cover: '/images/projects/composer-adjuntos.png',
    stack: ['PHP', 'Laravel', 'DDD'],
    year: '2026',
    url: 'https://github.com/Fsjaimes/composer-adjuntos',
    repo: 'https://github.com/Fsjaimes/composer-adjuntos',
  },
];

export const contact = {
  prompt: '¿Tienes un proyecto o una pregunta? Escríbeme.',
  channels: [
    {
      label: 'Correo',
      value: 'Franchojaimes07@gmail.com',
      href: 'mailto:Franchojaimes07@gmail.com',
      external: false,
      copyable: true,
    },
    {
      label: 'LinkedIn',
      value: 'frank-jaimes',
      href: 'https://www.linkedin.com/in/frank-jaimes',
      external: true,
    },
    {
      label: 'GitHub',
      value: 'Fsjaimes',
      href: 'https://github.com/Fsjaimes',
      external: true,
    },
  ] satisfies ContactChannel[],
};

export const navLinks = [
  { id: 'about', label: 'Sobre mí' },
  { id: 'resume', label: 'Resumen' },
  { id: 'herramientas', label: 'Herramientas' },
  { id: 'formacion', label: 'Formación' },
  { id: 'proyectos', label: 'Proyectos' },
  { id: 'contact', label: 'Contacto' },
];
