import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
// --- CONFIG ---
const SUPABASE_URL = 'https://fgwmkessxizlojfxxhxj.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7RkbmcPSWLIK_DZCzLV2KQ_wbFwPjkW'; // ⚠️ NUNCA la sb_secret_
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --- NIVELES ---
const NIVELES = [
    { v: 1, ord: '1er', tipo: 'Año' }, { v: 2, ord: '2do', tipo: 'Año' },
    { v: 3, ord: '3er', tipo: 'Año' }, { v: 4, ord: '4to', tipo: 'Año' },
    { v: 5, ord: '5to', tipo: 'Año' }, { v: 6, ord: '6to', tipo: 'Año' },
    { v: 7, ord: '7mo', tipo: 'Año' }, { v: 8, ord: '8vo', tipo: 'Año' },
    { v: 9, ord: '9no', tipo: 'Año' }, { v: 10, ord: '10mo', tipo: 'Año' },
    { v: 11, ord: '1er', tipo: 'Bachillerato' }, { v: 12, ord: '2do', tipo: 'Bachillerato' },
    { v: 13, ord: '3er', tipo: 'Bachillerato' },
];

const esBachillerato = n => n >= 11 && n <= 13;
const labelNivel = n => {
    const x = NIVELES.find(i => i.v === n);
    return x ? `${x.ord} ${x.tipo}` : '';
};
const labelCurso = c => {
    if (!c) return '';
    const esp = c.especialidades?.nombre ? ` ${c.especialidades.nombre}` : '';
    return `${labelNivel(c.nivel)}${esp} ${c.paralelo}`;
};
const escapeHTML = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));

function calcularEdad(fechaNacimiento) {
    if (!fechaNacimiento) return null;
    const nac = new Date(fechaNacimiento);
    if (isNaN(nac.getTime())) return null;
    const hoy = new Date();
    let edad = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
    return edad >= 0 ? edad : null;
}

// --- ESTADO ---
const state = {
    seccion: 'usuarios',
    usuarioEditandoId: null,
    cursoEditandoId: null,
    especialidadEditandoId: null,
    fotoArchivo: null,
    fotoActualUrl: null,
    fotoEliminada: false,
    cursos: [],
    especialidades: [],
    usuariosCache: [],
};

// --- DOM ---
const $ = id => document.getElementById(id);
const vistas = {
    'usuarios-lista': $('vista-usuarios-lista'),
    'usuario-detalle': $('vista-usuario-detalle'),
    'usuarios-formulario': $('vista-usuarios-formulario'),
    'cursos-lista': $('vista-cursos-lista'),
    'cursos-formulario': $('vista-cursos-formulario'),
    'especialidades-lista': $('vista-especialidades-lista'),
    'especialidades-formulario': $('vista-especialidades-formulario'),
};

// --- FLATPICKR ---
let flatpickrFecha = null;

function initDatePicker() {
    if (window.flatpickr) {
        flatpickrFecha = window.flatpickr('#fecha_nacimiento', {
            locale: 'es',
            dateFormat: 'd/m/Y',
            maxDate: 'today',
            allowInput: false,
            disableMobile: true,
            onChange: () => actualizarBotonBorrarFecha(),  // 👈 nuevo
        });
    }
}

function fechaDBdesdeInput() {
    const val = $('fecha_nacimiento').value.trim();
    if (!val) return null;
    // d/m/Y (flatpickr) o Y-m-d (fallback nativo)
    if (val.includes('/')) {
        const [d, m, a] = val.split('/');
        if (d && m && a && a.length === 4) {
            return `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        }
    } else if (val.includes('-')) {
        return val;
    }
    return null;
}

function fechaInputDesdeDB(fecha) {
    if (!fecha) {
        if (flatpickrFecha) flatpickrFecha.clear();
        else $('fecha_nacimiento').value = '';
        actualizarBotonBorrarFecha();  // 👈 nuevo
        return;
    }
    const [a, m, d] = fecha.split('-');
    if (flatpickrFecha) {
        flatpickrFecha.setDate(new Date(parseInt(a), parseInt(m) - 1, parseInt(d)), false);
    } else {
        $('fecha_nacimiento').value = fecha;
    }
    actualizarBotonBorrarFecha();  // 👈 nuevo
}

function actualizarBotonBorrarFecha() {
    const btn = document.getElementById('btn-borrar-fecha');
    if (!btn) return;
    const tieneFecha = document.getElementById('fecha_nacimiento').value.trim() !== '';
    btn.classList.toggle('oculto', !tieneFecha);
}

// --- TOAST ---
let toastTimer;
function toast(msg, type = 'info') {
    const t = $('toast');
    t.textContent = msg;
    t.className = `toast ${type} show`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

// --- NAVEGACIÓN ---
function irSeccion(seccion) {
    state.seccion = seccion;
    document.querySelectorAll('.nav-item').forEach(n =>
        n.classList.toggle('active', n.dataset.seccion === seccion)
    );
    mostrarVista(`${seccion}-lista`);
    if (seccion === 'usuarios') cargarUsuarios();
    else if (seccion === 'cursos') cargarCursosLista();
    else if (seccion === 'especialidades') cargarEspecialidadesLista();
}

function mostrarVista(nombre) {
    Object.values(vistas).forEach(v => v.classList.add('oculto'));
    vistas[nombre].classList.remove('oculto');
}

// ================================================================
// USUARIOS — LISTA
// ================================================================
function camposFaltantes(u) {
    const faltan = [];
    if (!u.primer_nombre?.trim()) faltan.push('Primer nombre');
    if (!u.segundo_nombre?.trim()) faltan.push('Segundo nombre');
    if (!u.primer_apellido?.trim()) faltan.push('Primer apellido');
    if (!u.segundo_apellido?.trim()) faltan.push('Segundo apellido');
    if (!u.cedula?.trim()) faltan.push('Cédula');
    if (!u.fecha_nacimiento) faltan.push('Fecha de nacimiento');
    if (u.es_estudiante && !u.curso_id) faltan.push('Curso');
    return faltan;
}

async function cargarUsuarios() {
    const { data, error } = await supabase
        .from('usuarios')
        .select('*, cursos(*, especialidades(nombre))')
        .order('creado_en', { ascending: false });
    if (error) { console.error(error); toast('Error al cargar usuarios', 'error'); return; }
    state.usuariosCache = data || [];
    renderizarUsuarios(state.usuariosCache);
}

function avatarHTML(u) {
    if (u.foto_url) return `<img src="${escapeHTML(u.foto_url)}" alt="" class="usuario-foto">`;
    const iniciales = `${u.primer_nombre?.[0] || ''}${u.primer_apellido?.[0] || ''}`.toUpperCase() || '?';
    return `<div class="usuario-foto">${escapeHTML(iniciales)}</div>`;
}

function renderizarUsuarios(usuarios) {
    const cont = $('lista-usuarios');
    cont.innerHTML = '';
    if (usuarios.length === 0) {
        cont.innerHTML = `
            <div class="detalle-layout">
                <div class="detalle-columna-info">
                    <div class="detalle-nombres">
                        <div class="detalle-fila">${escapeHTML(linea1)}</div>
                        <div class="detalle-fila">${escapeHTML(linea2)}</div>
                    </div>
                    <hr class="detalle-separador">
                    <div class="detalle-info">
                        <div class="detalle-info-row"><i class="fas fa-cake-candles"></i>${fechaRow}</div>
                        <div class="detalle-info-row"><i class="fas fa-id-card"></i>${cedulaRow}</div>
                        <div class="detalle-info-row"><i class="fas fa-graduation-cap"></i>${cursoRow}</div>
                    </div>
                </div>
                <div class="detalle-columna-foto">
                    ${fotoHTML}
                </div>
            </div>
        `;
        return;
    }
    usuarios.forEach((u, i) => {
        const nombreCompleto = [u.primer_nombre, u.segundo_nombre, u.primer_apellido, u.segundo_apellido]
            .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Sin nombre';
        const subtitulo = !u.es_estudiante ? 'Representante' : (u.cursos ? labelCurso(u.cursos) : 'Estudiante');
        const faltan = camposFaltantes(u);

        const warningHTML = faltan.length > 0
            ? `<span class="warning-wrap">
                <i class="fas fa-exclamation-triangle warning-icon"></i>
                <span class="tooltip">Incompleto\n${faltan.map(f => `· Falta ${f}`).join('\n')}</span>
               </span>`
            : '';

        const el = document.createElement('div');
        el.className = 'usuario-item';
        el.style.animationDelay = `${i * 30}ms`;
        el.dataset.id = u.id;
        el.innerHTML = `
            ${avatarHTML(u)}
            <div class="usuario-info">
                <div class="usuario-nombre">${escapeHTML(nombreCompleto)}</div>
                <div class="usuario-curso">${escapeHTML(subtitulo)}</div>
            </div>
            ${warningHTML}
            <div class="usuario-acciones">
                <button class="btn-icono editar" data-id="${u.id}" title="Editar"><i class="fas fa-pencil-alt"></i></button>
                <button class="btn-icono eliminar" data-id="${u.id}" title="Eliminar"><i class="fas fa-trash"></i></button>
            </div>
        `;
        cont.appendChild(el);
    });

    // Click en la fila (excepto botones y warning) → detalle
    cont.querySelectorAll('.usuario-item').forEach(el => {
        el.addEventListener('click', e => {
            if (e.target.closest('.btn-icono') || e.target.closest('.warning-wrap')) return;
            abrirDetalleUsuario(el.dataset.id);
        });
    });
    cont.querySelectorAll('.btn-icono.editar').forEach(b =>
        b.addEventListener('click', e => { e.stopPropagation(); abrirFormularioUsuario(b.dataset.id); }));
    cont.querySelectorAll('.btn-icono.eliminar').forEach(b =>
        b.addEventListener('click', e => { e.stopPropagation(); eliminarUsuario(b.dataset.id); }));

    // Click en el icono de advertencia → muestra el tooltip (útil en móvil, donde no hay hover)
    cont.querySelectorAll('.warning-icon').forEach(icon => {
        icon.addEventListener('click', e => {
            e.stopPropagation();
            const wrap = icon.closest('.warning-wrap');
            document.querySelectorAll('.warning-wrap.active').forEach(w => {
                if (w !== wrap) w.classList.remove('active');
            });
            wrap.classList.toggle('active');
        });
    });
}

// ================================================================
// USUARIOS — DETALLE
// ================================================================
function abrirDetalleUsuario(id) {
    const u = state.usuariosCache.find(x => x.id === id);
    if (!u) { toast('Usuario no encontrado', 'error'); return; }
    renderDetalle(u);
    mostrarVista('usuario-detalle');
}

function renderDetalle(u) {
    const cont = $('detalle-usuario-contenido');
    const linea1 = [u.primer_nombre, u.segundo_nombre].filter(Boolean).join(' ') || '—';
    const linea2 = [u.primer_apellido, u.segundo_apellido].filter(Boolean).join(' ') || '—';

    const fotoHTML = u.foto_url
        ? `<img class="detalle-foto" src="${escapeHTML(u.foto_url)}" alt="">`
        : `<div class="detalle-foto detalle-foto-vacia">${escapeHTML(`${u.primer_nombre?.[0] || ''}${u.primer_apellido?.[0] || ''}`.toUpperCase() || '?')}</div>`;

    let fechaRow;
    if (u.fecha_nacimiento) {
        const [a, m, d] = u.fecha_nacimiento.split('-');
        const edad = calcularEdad(u.fecha_nacimiento);
        fechaRow = `<span>${d}/${m}/${a}</span>${edad !== null ? `<span class="detalle-edad">Edad: ${edad} año${edad === 1 ? '' : 's'}</span>` : ''}`;
    } else {
        fechaRow = `<span class="detalle-vacio">Sin fecha de nacimiento</span>`;
    }

    const cedulaRow = u.cedula
        ? `<span>Cédula: ${escapeHTML(u.cedula)}</span>`
        : `<span class="detalle-vacio">Sin cédula</span>`;

    let cursoRow;
    if (!u.es_estudiante) cursoRow = `<span>Representante</span>`;
    else if (u.cursos) cursoRow = `<span>${escapeHTML(labelCurso(u.cursos))}</span>`;
    else cursoRow = `<span class="detalle-vacio">Estudiante sin curso asignado</span>`;

    cont.innerHTML = `
        <div class="detalle-top">
            <div class="detalle-nombres">
                <div class="detalle-fila">${escapeHTML(linea1)}</div>
                <div class="detalle-fila">${escapeHTML(linea2)}</div>
            </div>
            ${fotoHTML}
        </div>
        <hr class="detalle-separador">
        <div class="detalle-info">
            <div class="detalle-info-row"><i class="fas fa-cake-candles"></i>${fechaRow}</div>
            <div class="detalle-info-row"><i class="fas fa-id-card"></i>${cedulaRow}</div>
            <div class="detalle-info-row"><i class="fas fa-graduation-cap"></i>${cursoRow}</div>
        </div>
    `;
}

// ================================================================
// USUARIOS — FORMULARIO
// ================================================================
async function poblarSelectCursos() {
    const { data, error } = await supabase.from('cursos').select('*, especialidades(nombre)').order('nivel').order('paralelo');
    if (error) { console.error(error); return; }
    state.cursos = data || [];
    const sel = $('curso');
    sel.innerHTML = '<option value="">Seleccionar curso...</option>';
    state.cursos.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = labelCurso(c);
        sel.appendChild(opt);
    });
    if (state.cursos.length === 0) {
        sel.innerHTML = '<option value="">No hay cursos. Crea uno primero.</option>';
    }
}

function limpiarFormularioUsuario() {
    $('formulario-usuario').reset();
    state.usuarioEditandoId = null;
    state.fotoArchivo = null;
    state.fotoActualUrl = null;
    state.fotoEliminada = false;
    $('preview-foto').classList.add('oculto');
    $('btn-subir-foto').classList.remove('oculto');
    $('img-preview').src = '';
    $('grupo-curso').classList.add('oculto');
    fechaInputDesdeDB(null);
}

async function abrirFormularioUsuario(id = null) {
    limpiarFormularioUsuario();
    await poblarSelectCursos();
    if (id) {
        const { data: u, error } = await supabase.from('usuarios').select('*').eq('id', id).single();
        if (error || !u) { toast('Error al cargar usuario', 'error'); return; }
        state.usuarioEditandoId = id;
        $('titulo-formulario-usuario').textContent = 'Editar Usuario';
        $('primer_nombre').value = u.primer_nombre || '';
        $('segundo_nombre').value = u.segundo_nombre || '';
        $('primer_apellido').value = u.primer_apellido || '';
        $('segundo_apellido').value = u.segundo_apellido || '';
        $('cedula').value = u.cedula || '';
        fechaInputDesdeDB(u.fecha_nacimiento);
        $('es_estudiante').checked = !!u.es_estudiante;
        if (u.es_estudiante) $('grupo-curso').classList.remove('oculto');
        if (u.curso_id) $('curso').value = u.curso_id;
        if (u.foto_url) {
            state.fotoActualUrl = u.foto_url;
            $('img-preview').src = u.foto_url;
            $('preview-foto').classList.remove('oculto');
            $('btn-subir-foto').classList.add('oculto');
        }
    } else {
        $('titulo-formulario-usuario').textContent = 'Añadir Usuario';
    }
    mostrarVista('usuarios-formulario');
}

async function guardarUsuario(e) {
    e.preventDefault();
    const fechaNacimiento = fechaDBdesdeInput();
    const esEst = $('es_estudiante').checked;
    const cursoId = esEst ? ($('curso').value || null) : null;

    const usuarioData = {
        primer_nombre: $('primer_nombre').value.trim() || null,
        segundo_nombre: $('segundo_nombre').value.trim() || null,
        primer_apellido: $('primer_apellido').value.trim() || null,
        segundo_apellido: $('segundo_apellido').value.trim() || null,
        fecha_nacimiento: fechaNacimiento,
        cedula: $('cedula').value.trim() || null,
        es_estudiante: esEst,
        curso_id: cursoId,
    };

    // Foto: nueva / borrada / sin cambios
    if (state.fotoArchivo) {
        if (state.fotoActualUrl) {
            const path = state.fotoActualUrl.split('/avatars/')[1]?.split('?')[0];
            if (path) await supabase.storage.from('avatars').remove([path]);
        }
        const ext = state.fotoArchivo.name.split('.').pop().toLowerCase();
        const nombre = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { data: up, error: upErr } = await supabase.storage.from('avatars').upload(nombre, state.fotoArchivo);
        if (upErr) { console.error(upErr); toast('Error al subir foto', 'error'); return; }
        const { data: url } = supabase.storage.from('avatars').getPublicUrl(up.path);
        usuarioData.foto_url = url.publicUrl;
    } else if (state.fotoEliminada && state.fotoActualUrl) {
        const path = state.fotoActualUrl.split('/avatars/')[1]?.split('?')[0];
        if (path) await supabase.storage.from('avatars').remove([path]);
        usuarioData.foto_url = null;
    }

    let error;
    if (state.usuarioEditandoId) {
        ({ error } = await supabase.from('usuarios').update(usuarioData).eq('id', state.usuarioEditandoId));
    } else {
        ({ error } = await supabase.from('usuarios').insert([usuarioData]));
    }

    if (error) { console.error(error); toast(error.message || 'Error al guardar', 'error'); return; }

    toast(state.usuarioEditandoId ? 'Usuario actualizado' : 'Usuario creado', 'success');
    limpiarFormularioUsuario();
    mostrarVista('usuarios-lista');
    cargarUsuarios();
}

async function eliminarUsuario(id) {
    if (!confirm('¿Eliminar este usuario?')) return;
    const { data: u } = await supabase.from('usuarios').select('foto_url').eq('id', id).single();
    if (u?.foto_url) {
        const path = u.foto_url.split('/avatars/')[1]?.split('?')[0];
        if (path) await supabase.storage.from('avatars').remove([path]);
    }
    const { error } = await supabase.from('usuarios').delete().eq('id', id);
    if (error) { toast('No se pudo eliminar', 'error'); return; }
    toast('Usuario eliminado', 'success');
    cargarUsuarios();
}

// ================================================================
// CURSOS
// ================================================================
async function cargarCursosLista() {
    const { data, error } = await supabase.from('cursos').select('*, especialidades(nombre)').order('nivel').order('paralelo');
    if (error) { console.error(error); return; }
    state.cursos = data || [];
    renderizarCursos(state.cursos);
}

function renderizarCursos(cursos) {
    const cont = $('lista-cursos');
    cont.innerHTML = '';
    if (cursos.length === 0) {
        cont.innerHTML = `<div class="empty-state"><i class="fas fa-graduation-cap"></i>No hay cursos todavía.</div>`;
        return;
    }
    cursos.forEach((c, i) => {
        const el = document.createElement('div');
        el.className = 'usuario-item';
        el.style.animationDelay = `${i * 30}ms`;
        el.innerHTML = `
            <div class="usuario-foto"><i class="fas fa-graduation-cap"></i></div>
            <div class="usuario-info">
                <div class="usuario-nombre">${escapeHTML(labelCurso(c))}</div>
                <div class="usuario-curso">Nivel ${c.nivel} · Paralelo ${escapeHTML(c.paralelo)}</div>
            </div>
            <div class="usuario-acciones">
                <button class="btn-icono editar" data-id="${c.id}" title="Editar"><i class="fas fa-pencil-alt"></i></button>
                <button class="btn-icono eliminar" data-id="${c.id}" title="Eliminar"><i class="fas fa-trash"></i></button>
            </div>
        `;
        cont.appendChild(el);
    });
    cont.querySelectorAll('.btn-icono.editar').forEach(b =>
        b.addEventListener('click', () => abrirFormularioCurso(b.dataset.id)));
    cont.querySelectorAll('.btn-icono.eliminar').forEach(b =>
        b.addEventListener('click', () => eliminarCurso(b.dataset.id)));
}

async function cargarEspecialidadesCache() {
    const { data } = await supabase.from('especialidades').select('*').order('nombre');
    state.especialidades = data || [];
}

async function poblarSelectEspecialidades() {
    await cargarEspecialidadesCache();
    const sel = $('especialidad-curso');
    sel.innerHTML = '<option value="">Seleccionar especialidad...</option>';
    state.especialidades.forEach(e => {
        const opt = document.createElement('option');
        opt.value = e.id;
        opt.textContent = e.nombre;
        sel.appendChild(opt);
    });
    if (state.especialidades.length === 0) {
        sel.innerHTML = '<option value="">No hay especialidades. Crea una primero.</option>';
    }
}

function actualizarPreviewCurso() {
    const nivel = parseInt($('nivel-slider').value);
    $('nivel-label').textContent = labelNivel(nivel);
    $('grupo-especialidad-curso').classList.toggle('oculto', !esBachillerato(nivel));

    const espSel = $('especialidad-curso');
    const espText = espSel.selectedOptions[0]?.textContent || '';
    const espNombre = (espText && !espText.startsWith('Seleccionar') && !espText.startsWith('No hay')) ? espText : '';
    const paralelo = $('paralelo-curso').value;
    const base = labelNivel(nivel);
    const esp = esBachillerato(nivel) && espNombre ? ` ${espNombre}` : '';
    $('preview-nombre-curso').textContent = `${base}${esp} ${paralelo}`;
    actualizarSliderTrack();
}

function actualizarSliderTrack() {
    const slider = $('nivel-slider');
    const pct = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;
    slider.style.background = `linear-gradient(to right, var(--primary) 0%, var(--primary) ${pct}%, var(--border) ${pct}%, var(--border) 100%)`;
}

async function abrirFormularioCurso(id = null) {
    await poblarSelectEspecialidades();
    $('formulario-curso').reset();
    state.cursoEditandoId = null;
    $('nivel-slider').value = 1;
    $('paralelo-curso').value = 'A';
    $('titulo-formulario-curso').textContent = 'Añadir Curso';
    if (id) {
        const { data: c, error } = await supabase.from('cursos').select('*').eq('id', id).single();
        if (error || !c) { toast('Error al cargar curso', 'error'); return; }
        state.cursoEditandoId = id;
        $('titulo-formulario-curso').textContent = 'Editar Curso';
        $('nivel-slider').value = c.nivel;
        $('paralelo-curso').value = c.paralelo;
        if (c.especialidad_id) $('especialidad-curso').value = c.especialidad_id;
    }
    actualizarPreviewCurso();
    mostrarVista('cursos-formulario');
}

async function guardarCurso(e) {
    e.preventDefault();
    const nivel = parseInt($('nivel-slider').value);
    const paralelo = $('paralelo-curso').value;
    const espId = esBachillerato(nivel) ? ($('especialidad-curso').value || null) : null;
    if (esBachillerato(nivel) && !espId) { toast('Selecciona una especialidad para bachillerato', 'error'); return; }

    const data = { nivel, paralelo, especialidad_id: espId };
    let error;
    if (state.cursoEditandoId) {
        ({ error } = await supabase.from('cursos').update(data).eq('id', state.cursoEditandoId));
    } else {
        ({ error } = await supabase.from('cursos').insert([data]));
    }
    if (error) {
        console.error(error);
        const msg = error.message?.includes('unique') ? 'Ese curso ya existe' : (error.message || 'Error');
        toast(msg, 'error');
        return;
    }
    toast(state.cursoEditandoId ? 'Curso actualizado' : 'Curso creado', 'success');
    state.cursoEditandoId = null;
    mostrarVista('cursos-lista');
    cargarCursosLista();
}

async function eliminarCurso(id) {
    if (!confirm('¿Eliminar este curso? Los usuarios asignados quedarán sin curso.')) return;
    const { error } = await supabase.from('cursos').delete().eq('id', id);
    if (error) { toast('No se pudo eliminar', 'error'); return; }
    toast('Curso eliminado', 'success');
    cargarCursosLista();
}

// ================================================================
// ESPECIALIDADES
// ================================================================
async function cargarEspecialidadesLista() {
    const { data, error } = await supabase.from('especialidades').select('*').order('nombre');
    if (error) { console.error(error); return; }
    state.especialidades = data || [];
    renderizarEspecialidades(state.especialidades);
}

function renderizarEspecialidades(lista) {
    const cont = $('lista-especialidades');
    cont.innerHTML = '';
    if (lista.length === 0) {
        cont.innerHTML = `<div class="empty-state"><i class="fas fa-book"></i>No hay especialidades todavía.</div>`;
        return;
    }
    lista.forEach((e, i) => {
        const el = document.createElement('div');
        el.className = 'usuario-item';
        el.style.animationDelay = `${i * 30}ms`;
        el.innerHTML = `
            <div class="usuario-foto"><i class="fas fa-book"></i></div>
            <div class="usuario-info">
                <div class="usuario-nombre">${escapeHTML(e.nombre)}</div>
            </div>
            <div class="usuario-acciones">
                <button class="btn-icono editar" data-id="${e.id}" title="Editar"><i class="fas fa-pencil-alt"></i></button>
                <button class="btn-icono eliminar" data-id="${e.id}" title="Eliminar"><i class="fas fa-trash"></i></button>
            </div>
        `;
        cont.appendChild(el);
    });
    cont.querySelectorAll('.btn-icono.editar').forEach(b =>
        b.addEventListener('click', () => abrirFormularioEspecialidad(b.dataset.id)));
    cont.querySelectorAll('.btn-icono.eliminar').forEach(b =>
        b.addEventListener('click', () => eliminarEspecialidad(b.dataset.id)));
}

async function abrirFormularioEspecialidad(id = null) {
    $('formulario-especialidad').reset();
    state.especialidadEditandoId = null;
    $('titulo-formulario-especialidad').textContent = 'Añadir Especialidad';
    if (id) {
        const { data: e } = await supabase.from('especialidades').select('*').eq('id', id).single();
        if (e) {
            state.especialidadEditandoId = id;
            $('titulo-formulario-especialidad').textContent = 'Editar Especialidad';
            $('nombre-especialidad').value = e.nombre;
        }
    }
    mostrarVista('especialidades-formulario');
}

async function guardarEspecialidad(e) {
    e.preventDefault();
    const nombre = $('nombre-especialidad').value.trim();
    if (!nombre) { toast('Escribe un nombre', 'error'); return; }
    let error;
    if (state.especialidadEditandoId) {
        ({ error } = await supabase.from('especialidades').update({ nombre }).eq('id', state.especialidadEditandoId));
    } else {
        ({ error } = await supabase.from('especialidades').insert([{ nombre }]));
    }
    if (error) {
        const msg = error.message?.includes('unique') ? 'Ya existe esa especialidad' : (error.message || 'Error');
        toast(msg, 'error');
        return;
    }
    toast(state.especialidadEditandoId ? 'Especialidad actualizada' : 'Especialidad creada', 'success');
    state.especialidadEditandoId = null;
    mostrarVista('especialidades-lista');
    cargarEspecialidadesLista();
}

async function eliminarEspecialidad(id) {
    if (!confirm('¿Eliminar esta especialidad? Los cursos que la usen quedarán sin especialidad.')) return;
    const { error } = await supabase.from('especialidades').delete().eq('id', id);
    if (error) { toast('No se pudo eliminar', 'error'); return; }
    toast('Especialidad eliminada', 'success');
    cargarEspecialidadesLista();
}

// ================================================================
// EVENTOS GLOBALES
// ================================================================
document.addEventListener('DOMContentLoaded', () => {
    initDatePicker();

    document.querySelectorAll('.nav-item').forEach(btn =>
        btn.addEventListener('click', () => {
            irSeccion(btn.dataset.seccion);
            cerrarSidebarMovil();
        }));

    // Usuarios
    $('btn-anadir-usuario').addEventListener('click', () => abrirFormularioUsuario());
    $('btn-descartar-usuario').addEventListener('click', () => { limpiarFormularioUsuario(); mostrarVista('usuarios-lista'); });
    $('formulario-usuario').addEventListener('submit', guardarUsuario);
    $('btn-volver-detalle').addEventListener('click', () => mostrarVista('usuarios-lista'));

    $('es_estudiante').addEventListener('change', e => {
        $('grupo-curso').classList.toggle('oculto', !e.target.checked);
    });

    // Foto
    $('btn-subir-foto').addEventListener('click', () => $('input-foto').click());
    $('input-foto').addEventListener('change', e => {
        const file = e.target.files[0];
        if (!file) return;
        state.fotoArchivo = file;
        state.fotoEliminada = false;
        const r = new FileReader();
        r.onload = ev => {
            $('img-preview').src = ev.target.result;
            $('preview-foto').classList.remove('oculto');
            $('btn-subir-foto').classList.add('oculto');
        };
        r.readAsDataURL(file);
    });
    // Borrar fecha de nacimiento
    document.getElementById('btn-borrar-fecha').addEventListener('click', () => {
        if (flatpickrFecha) {
            flatpickrFecha.clear();
        } else {
            document.getElementById('fecha_nacimiento').value = '';
        }
        actualizarBotonBorrarFecha();
    });
    // --- Menú móvil ---
    const sidebarEl = document.getElementById('sidebar');
    const overlayEl = document.getElementById('sidebar-overlay');
    const btnMenuMovil = document.getElementById('btn-menu-movil');

    function cerrarSidebarMovil() {
        sidebarEl.classList.remove('abierto');
        overlayEl.classList.remove('activo');
    }

    btnMenuMovil.addEventListener('click', () => {
        sidebarEl.classList.add('abierto');
        overlayEl.classList.add('activo');
    });
    overlayEl.addEventListener('click', cerrarSidebarMovil);

    // Si se rota el dispositivo o cambia el tamaño, cerrar por seguridad
    window.addEventListener('resize', () => {
        if (window.innerWidth > 768) cerrarSidebarMovil();
    });
    $('btn-eliminar-foto').addEventListener('click', () => {
        state.fotoArchivo = null;
        state.fotoEliminada = true;
        $('input-foto').value = '';
        $('preview-foto').classList.add('oculto');
        $('btn-subir-foto').classList.remove('oculto');
        $('img-preview').src = '';
    });

    // Cursos
    $('btn-anadir-curso').addEventListener('click', () => abrirFormularioCurso());
    $('btn-descartar-curso').addEventListener('click', () => { state.cursoEditandoId = null; mostrarVista('cursos-lista'); });
    $('formulario-curso').addEventListener('submit', guardarCurso);
    $('nivel-slider').addEventListener('input', actualizarPreviewCurso);
    $('especialidad-curso').addEventListener('change', actualizarPreviewCurso);
    $('paralelo-curso').addEventListener('change', actualizarPreviewCurso);

    // Especialidades
    $('btn-anadir-especialidad').addEventListener('click', () => abrirFormularioEspecialidad());
    $('btn-descartar-especialidad').addEventListener('click', () => { state.especialidadEditandoId = null; mostrarVista('especialidades-lista'); });
    $('formulario-especialidad').addEventListener('submit', guardarEspecialidad);

    // Búsquedas
    const wireBusqueda = (inputId, itemSelector, campos) => {
        $(inputId).addEventListener('input', e => {
            const q = e.target.value.toLowerCase();
            document.querySelectorAll(itemSelector).forEach(item => {
                const texto = campos.map(c => item.querySelector(c)?.textContent.toLowerCase() || '').join(' ');
                item.style.display = texto.includes(q) ? 'flex' : 'none';
            });
        });
    };
    wireBusqueda('buscar-usuarios', '#lista-usuarios .usuario-item', ['.usuario-nombre', '.usuario-curso']);
    wireBusqueda('buscar-cursos', '#lista-cursos .usuario-item', ['.usuario-nombre', '.usuario-curso']);
    wireBusqueda('buscar-especialidades', '#lista-especialidades .usuario-item', ['.usuario-nombre']);

    irSeccion('usuarios');

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.warning-wrap')) {
            document.querySelectorAll('.warning-wrap.active').forEach(w => w.classList.remove('active'));
        }
    });
});