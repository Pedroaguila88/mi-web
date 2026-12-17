// ============================================
//  COACH SYSTEM v7.0.0 - Backend Proxy Segurooooooo
//  Instalar dependencias: npm install
//  Correr: node server.js
// ============================================

const express = require('express');
const cors    = require('cors');
const bcrypt  = require('bcrypt');
const fetch   = require('node-fetch');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 3000;

const API_KEY = process.env.JSONBIN_API_KEY;
const BIN_ID  = process.env.JSONBIN_BIN_ID;

// -- MIDDLEWARES --
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static('public'));

// ── Helpers JSONBin ──────────────────────────────────────────────
function datosPorDefecto() {
    return {
        users:         {},
        rutinas:       {},
        historial:     {},
        mensajeMaster: '',
        recordes:      {},
        biblioteca:    [],
        archivos:      {}
    };
}

async function leerBin() {
    const res = await fetch(`https://api.jsonbin.io/v3/b/${BIN_ID}/latest`, {
        headers: { 'X-Master-Key': API_KEY }
    });
    const data = await res.json();
    const record = data.record || {};
    return {
        ...datosPorDefecto(),
        ...record,
        users:      record.users      || {},
        rutinas:    record.rutinas    || {},
        historial:  record.historial  || {},
        recordes:   record.recordes   || {},
        biblioteca: record.biblioteca || [],
        archivos:   record.archivos   || {}
    };
}

async function escribirBin(datos) {
    await fetch(`https://api.jsonbin.io/v3/b/${BIN_ID}`, {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Master-Key': API_KEY },
        body:    JSON.stringify(datos)
    });
}

// ── RUTAS ────────────────────────────────────────────────────────

// LOGIN
app.post('/api/login', async (req, res) => {
    try {
        const { usuario, password } = req.body;
        if (!usuario || !password) {
            return res.status(400).json({ ok: false, msg: 'Usuario y contraseña requeridos' });
        }

        const u = usuario.toLowerCase().trim();
        const masterUser = (process.env.MASTER_USER || '').toLowerCase().trim();
        const masterHash = (process.env.MASTER_PASS_HASH || '').trim();

        if (masterUser && u === masterUser) {
            const ok = await bcrypt.compare(password, masterHash);
            if (ok) return res.json({ ok: true, role: 'dev', usuario: u });
            return res.status(401).json({ ok: false, msg: 'Acceso denegado' });
        }

        const datos = await leerBin();
        const cuenta = datos.users[u];
        if (!cuenta) return res.status(401).json({ ok: false, msg: 'Acceso denegado' });

        const match = await bcrypt.compare(password, cuenta.passHash);
        if (!match) return res.status(401).json({ ok: false, msg: 'Acceso denegado' });

        res.json({ ok: true, role: cuenta.role, usuario: u, profe_asignado: cuenta.profe_asignado });
    } catch (e) {
        console.error('Error en /api/login:', e);
        res.status(500).json({ ok: false, msg: 'Error interno' });
    }
});

// GET DATOS — sin contraseñas, con todos los campos
app.get('/api/datos', async (req, res) => {
    try {
        const datos = await leerBin();
        const usersSeguros = {};
        for (const u in datos.users) {
            const { passHash, ...resto } = datos.users[u];
            usersSeguros[u] = resto;
        }
        res.json({
            users:         usersSeguros,
            rutinas:       datos.rutinas       || {},
            historial:     datos.historial     || {},
            mensajeMaster: datos.mensajeMaster || '',
            recordes:      datos.recordes      || {},
            biblioteca:    datos.biblioteca    || [],
            archivos:      datos.archivos      || {}
        });
    } catch (e) {
        console.error('Error en GET /api/datos:', e);
        res.status(500).json({ ok: false, msg: 'Error al leer datos' });
    }
});

// PUT DATOS — actualiza rutinas, historial, mensaje, récords, biblioteca y archivos
app.put('/api/datos', async (req, res) => {
    try {
        const datosActuales = await leerBin();
        const { rutinas, historial, mensajeMaster, recordes, biblioteca, archivos } = req.body;
        if (rutinas       !== undefined) datosActuales.rutinas       = rutinas;
        if (historial     !== undefined) datosActuales.historial     = historial;
        if (mensajeMaster !== undefined) datosActuales.mensajeMaster = mensajeMaster;
        if (recordes      !== undefined) datosActuales.recordes      = recordes;
        if (biblioteca    !== undefined) datosActuales.biblioteca    = biblioteca;
        if (archivos      !== undefined) datosActuales.archivos      = archivos;
        await escribirBin(datosActuales);
        res.json({ ok: true });
    } catch (e) {
        console.error('Error en PUT /api/datos:', e);
        res.status(500).json({ ok: false, msg: 'Error al guardar' });
    }
});

// CREAR RUTINA EN BIBLIOTECA
app.post('/api/biblioteca', async (req, res) => {
    try {
        const { nombre, descripcion, objetivo, tipo, ejercicios } = req.body;
        const datos = await leerBin();
        if (!datos.biblioteca) datos.biblioteca = [];
        const nueva = {
            id:          Date.now().toString(),
            nombre,
            descripcion: descripcion || '',
            objetivo:    objetivo    || '',
            tipo:        tipo        || '',
            ejercicios:  ejercicios  || [],
            creadaEn:    new Date().toLocaleDateString('es-PY')
        };
        datos.biblioteca.push(nueva);
        await escribirBin(datos);
        res.json({ ok: true, rutina: nueva });
    } catch (e) {
        console.error('Error en POST /api/biblioteca:', e);
        res.status(500).json({ ok: false, msg: 'Error al crear rutina' });
    }
});

// EDITAR RUTINA DE BIBLIOTECA
app.put('/api/biblioteca/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre, descripcion, objetivo, tipo, ejercicios } = req.body;
        const datos = await leerBin();
        const idx = (datos.biblioteca || []).findIndex(r => r.id === id);
        if (idx === -1) return res.status(404).json({ ok: false, msg: 'Rutina no encontrada' });

        datos.biblioteca[idx] = {
            ...datos.biblioteca[idx],
            nombre:      nombre      !== undefined ? nombre      : datos.biblioteca[idx].nombre,
            descripcion: descripcion !== undefined ? descripcion : datos.biblioteca[idx].descripcion,
            objetivo:    objetivo    !== undefined ? objetivo    : datos.biblioteca[idx].objetivo,
            tipo:        tipo        !== undefined ? tipo        : datos.biblioteca[idx].tipo,
            ejercicios:  ejercicios  !== undefined ? ejercicios  : datos.biblioteca[idx].ejercicios
        };
        await escribirBin(datos);
        res.json({ ok: true });
    } catch (e) {
        console.error('Error en PUT /api/biblioteca/:id:', e);
        res.status(500).json({ ok: false, msg: 'Error al editar rutina' });
    }
});

// ELIMINAR RUTINA DE BIBLIOTECA
app.delete('/api/biblioteca/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const datos = await leerBin();
        datos.biblioteca = (datos.biblioteca || []).filter(r => r.id !== id);
        await escribirBin(datos);
        res.json({ ok: true });
    } catch (e) {
        console.error('Error en DELETE /api/biblioteca/:id:', e);
        res.status(500).json({ ok: false, msg: 'Error al eliminar rutina' });
    }
});

// CREAR USUARIO
app.post('/api/usuarios', async (req, res) => {
    try {
        const { usuario, password, role, profe_asignado, foto, fechaInicio, bloqueado } = req.body;
        if (!usuario || !password) {
            return res.status(400).json({ ok: false, msg: 'Usuario y contraseña requeridos' });
        }
        const u = usuario.toLowerCase().trim();
        const passHash = await bcrypt.hash(password, 10);
        const datos = await leerBin();
        datos.users[u] = {
            passHash,
            role,
            profe_asignado: role === 'alumno' ? (profe_asignado || null) : null,
            foto:           foto        || null,
            fechaInicio:    fechaInicio || null,
            bloqueado:      bloqueado   || false
        };
        await escribirBin(datos);
        res.json({ ok: true });
    } catch (e) {
        console.error('Error en POST /api/usuarios:', e);
        res.status(500).json({ ok: false, msg: 'Error al crear usuario' });
    }
});

// EDITAR USUARIO
app.put('/api/usuarios/:user', async (req, res) => {
    try {
        const oldU = req.params.user.toLowerCase().trim();
        const { nuevoUsuario, nuevaPassword, profe_asignado, foto, fechaInicio, bloqueado } = req.body;
        const newU = (nuevoUsuario || oldU).toLowerCase().trim();
        const datos = await leerBin();
        const cuenta = datos.users[oldU];
        if (!cuenta) return res.status(404).json({ ok: false, msg: 'Usuario no encontrado' });

        const passHash = (!nuevaPassword || nuevaPassword === '_KEEP_')
            ? cuenta.passHash
            : await bcrypt.hash(nuevaPassword, 10);

        const actualizados = {
            ...cuenta,
            passHash,
            profe_asignado: profe_asignado !== undefined ? profe_asignado : cuenta.profe_asignado,
            foto:           foto           !== undefined ? foto           : cuenta.foto,
            fechaInicio:    fechaInicio    !== undefined ? fechaInicio    : cuenta.fechaInicio,
            bloqueado:      bloqueado      !== undefined ? bloqueado      : cuenta.bloqueado
        };

        if (newU !== oldU) {
            datos.users[newU] = actualizados;
            if (datos.rutinas[oldU])   { datos.rutinas[newU]   = datos.rutinas[oldU];   delete datos.rutinas[oldU]; }
            if (datos.historial[oldU]) { datos.historial[newU] = datos.historial[oldU]; delete datos.historial[oldU]; }
            if (datos.recordes[oldU])  { datos.recordes[newU]  = datos.recordes[oldU];  delete datos.recordes[oldU]; }
            if (datos.archivos[oldU])  { datos.archivos[newU]  = datos.archivos[oldU];  delete datos.archivos[oldU]; }
            delete datos.users[oldU];
        } else {
            datos.users[oldU] = actualizados;
        }

        await escribirBin(datos);
        res.json({ ok: true });
    } catch (e) {
        console.error('Error en PUT /api/usuarios/:user:', e);
        res.status(500).json({ ok: false, msg: 'Error al editar usuario' });
    }
});

// ELIMINAR USUARIO
app.delete('/api/usuarios/:user', async (req, res) => {
    try {
        const u = req.params.user.toLowerCase().trim();
        const datos = await leerBin();
        if (datos.users)     delete datos.users[u];
        if (datos.recordes)  delete datos.recordes[u];
        if (datos.rutinas)   delete datos.rutinas[u];
        if (datos.historial) delete datos.historial[u];
        if (datos.archivos)  delete datos.archivos[u];
        await escribirBin(datos);
        res.json({ ok: true });
    } catch (e) {
        console.error('Error en DELETE /api/usuarios/:user:', e);
        res.status(500).json({ ok: false, msg: 'Error al eliminar usuario' });
    }
});

app.listen(PORT, () => console.log(`✅ Coach System v7.0.0 corriendo en puerto ${PORT}`));
