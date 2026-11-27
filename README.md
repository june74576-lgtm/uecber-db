# UECBER — Sistema de Gestión

Aplicación web para la gestión de usuarios, cursos y especialidades de la Unidad Educativa Católica Bicentenario "Eugenio Espejo" (UECBER).

## ✨ Características

- **Usuarios**: alta, edición, eliminación y vista detallada de estudiantes y representantes legales.
- **Cursos**: gestión por nivel (1er Año a 3er Bachillerato) y paralelo, con especialidad para bachillerato.
- **Especialidades**: catálogo reutilizable para asignar a cursos de bachillerato.
- **Fotos de perfil**: subida, previsualización y eliminación automática de imágenes huérfanas.
- **Búsqueda**: filtro en tiempo real en todas las listas.
- **Validación visual**: icono de advertencia para usuarios con datos incompletos.
- **Diseño responsive**: interfaz adaptada a escritorio, tablet y móvil.
- **Fecha de nacimiento**: selector de calendario con cálculo automático de edad.

## 🛠️ Stack

- **Frontend**: HTML5, CSS3 (vanilla) y JavaScript (ES Modules)
- **Backend / Base de datos**: [Supabase](https://supabase.com) (PostgreSQL + Storage + Auth)
- **Calendario**: [Flatpickr](https://flatpickr.js.org/)
- **Iconos**: [Font Awesome 6](https://fontawesome.com/)
- **Tipografía**: [Inter](https://fonts.google.com/specimen/Inter)

## 🚀 Demo

El sitio está publicado en GitHub Pages:

👉 **https://TU-USUARIO.github.io/uecber-gestion/**

## 📁 Estructura del proyecto

```
uecber-gestion/
├── index.html          # Interfaz principal
├── styles.css          # Estilos y diseño responsive
├── app.js              # Lógica de la aplicación
├── lg1.svg             # Logo institucional
└── README.md
```

## 🗄️ Configuración de Supabase

### 1. Crear las tablas

Ejecuta el siguiente SQL en el **SQL Editor** de Supabase:

```sql
-- Tabla de especialidades
CREATE TABLE IF NOT EXISTS public.especialidades (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de cursos
CREATE TABLE IF NOT EXISTS public.cursos (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    nivel INTEGER NOT NULL CHECK (nivel BETWEEN 1 AND 13),
    paralelo TEXT NOT NULL,
    especialidad_id UUID REFERENCES public.especialidades(id) ON DELETE SET NULL,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de usuarios
CREATE TABLE IF NOT EXISTS public.usuarios (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    primer_nombre TEXT,
    segundo_nombre TEXT,
    primer_apellido TEXT,
    segundo_apellido TEXT,
    fecha_nacimiento DATE,
    cedula TEXT UNIQUE,
    es_estudiante BOOLEAN DEFAULT FALSE,
    curso_id UUID REFERENCES public.cursos(id) ON DELETE SET NULL,
    foto_url TEXT,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE public.especialidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cursos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;

-- Políticas (prototipo, ajustar en producción)
CREATE POLICY "Acceso total especialidades" ON public.especialidades
    FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total cursos" ON public.cursos
    FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total usuarios" ON public.usuarios
    FOR ALL USING (true) WITH CHECK (true);
```

### 2. Crear el bucket de almacenamiento

1. Ve a **Storage** → **New bucket** → nómbralo `avatars` → **Public bucket: ✅** → Create.
2. En SQL Editor, añade las políticas del bucket:

```sql
CREATE POLICY "Subida pública" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'avatars');
CREATE POLICY "Lectura pública" ON storage.objects
    FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "Borrado público" ON storage.objects
    FOR DELETE USING (bucket_id = 'avatars');
```

### 3. Configurar las credenciales

En `app.js`, reemplaza las credenciales por las de tu proyecto:

```js
const SUPABASE_URL = 'https://tu-proyecto.supabase.co';
const SUPABASE_ANON_KEY = 'tu_publishable_key';
```

> ⚠️ **Importante**: usa siempre la **publishable key** (o `anon` key) en el frontend. **NUNCA** subas la `secret` o `service_role` key al repositorio.

## 🧑‍💻 Ejecutar en local

Como el proyecto usa módulos ES (por el `import` de Supabase), necesitas servirlo con un servidor local. No funciona abriendo el `index.html` directamente con `file://`.

**Opción A — VS Code:** instala la extensión [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) y haz click derecho en `index.html` → *Open with Live Server*.

**Opción B — Python:** en la carpeta del proyecto:

```bash
python -m http.server 8000
```

Luego abre [http://localhost:8000](http://localhost:8000).

**Opción C — Node.js:**

```bash
npx serve
```

## 🌍 Despliegue

El proyecto se despliega automáticamente en **GitHub Pages** con cada push a la rama `main`.

Para activarlo: **Settings → Pages → Source: Deploy from a branch → main / (root) → Save**.

## 📝 Licencia

Proyecto desarrollado como parte de las prácticas profesionales (pasantía) en UECBER. Uso interno institucional.

## 👤 Autor

**[June]**
- Estudiante en prácticas — UECBER
- GitHub: [@june74576-lgtm](https://github.com/june74576-lgtm)