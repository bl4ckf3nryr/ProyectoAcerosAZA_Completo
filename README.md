# Sistema Web de Monitoreo y Trazabilidad del Trefilado — Aceros AZA

**Proyecto Integrado de Titulación / Ingeniería de Software**  
**Empresa Patrocinante:** Aceros AZA S.A.  
**Institución:** INACAP  
**Equipo de Desarrollo:** Lancelot Castro 
**Versión:** v16.0.0  
**Estado:** Funcional / Listo para Despliegue (Local y PaaS)  
**Lenguaje y Plataforma:** JavaScript Puro (ESM / Node.js 20+ / React 19) — *Sin TypeScript*

---

## 1. Resumen Ejecutivo y Dominio del Sistema

El **Sistema Web de Monitoreo y Trazabilidad del Trefilado** es una plataforma industrial full-stack desarrollada en **JavaScript puro** (Node.js + Express en backend y React + Vite en frontend), diseñada específicamente para los requerimientos de aseguramiento de calidad de **Aceros AZA**. Su propósito central es supervisar continuamente el ángulo de trefilado del alambrón y barras trefiladas, garantizando tolerancias dimensionales estrictas, trazabilidad hacia atrás (lotes, batches y turnos), auditoría inmutable de mediciones y análisis de indicadores productivos tipo **Power BI**.

### Objetivos Clave:
1. **Monitoreo en Línea (Vista Operador):** Visualización instantánea con auto-refresh de la última inspección emitida por sensores de hilera.
2. **Trazabilidad Histórica (Vista Supervisor):** Filtros combinables sobre más de 5.000 inspecciones con capacidad de anexar observaciones técnicas inmutables.
3. **Analítica Avanzada (Dashboard BI):** Slicers interactivos, cross-filtering automático, bandas de tolerancia, histograma de dispersión y drill-down temporal.
4. **Gobierno y Control (Vista Administrador):** Control de usuarios con RBAC estricto, gestión de recetas versionadas por vigencia y **Explorador de Base de Datos Turso Cloud embebido en la web** para auditoría directa del motor relacional.

### Historial de Iteraciones del Proyecto
Este repositorio contiene el historial completo de la evolución del sistema, demostrando un proceso de desarrollo iterativo y mejora continua:
- **`v1` (El Origen):** Implementación inicial utilizando TypeScript y Bun como gestor de paquetes.
- **`v2` a `v3` (Alineación Técnica):** Migración completa a JavaScript puro y estandarización del gestor a npm, en estricta conformidad con el stack declarado en el informe ES1.
- **`v4` (Corrección de Bugs):** Solución del problema de ordenamiento en la consulta de "Última Inspección".
- **`v5` (Seguridad y Autenticación):** Implementación del flujo funcional de recuperación de contraseña con tokens criptográficos.
- **`v6` (Gobierno y RBAC):** Creación del Panel de Administración exclusivo (Gestión de Recetas, Usuarios y Explorador de BD).
- **`v7` a `v8` (UX/UI):** Implementación y posterior corrección integral del sistema de temas Claro/Oscuro, solucionando problemas de contraste.
- **`v9` (Capa de Defensa en Profundidad):** Sanitización y enmascaramiento del campo `password_hash` en el Explorador de BD.
- **`v10` (Feedback del Cliente):** Se agregó el flujo de aprobación/rechazo de observaciones y el formulario de creación para Operadores, además de la limpieza visual de la interfaz.
- **`v11` (Auditoría y Exportación):** Implementación de la tabla AUDITORIA (9na tabla) para registrar acciones CRUD. Se agregó exportación a CSV (compatible con Excel mediante BOM UTF-8) exclusiva para el Administrador.
- **`v12` (Control de Acceso Avanzado):** Implementación de `AccessDeniedView.jsx` (pantalla completa de Error 403 para rutas protegidas) y `ForbiddenToast.jsx` (notificación flotante para APIs bloqueadas). Interceptor global `apiFetch` en React.
- **`v13` (Corrección de conexión en producción):** Se corrigió el error "Unexpected token" en la vista de recuperación de contraseña al consumir la API en Render. Se centralizaron las llamadas fetch en `src/services/api.js` usando `VITE_BACKEND_URL`.
- **`v14` (Migración a Turso / LibSQL):** Se migró la capa de datos de SQLite local a Turso (base de datos LibSQL en la nube). Se agregó el script `scripts/reset-turso-db.js` para DROP/CREATE/SEED. Se deshabilitó el seed automático en producción.
- **`v14.1` (UX de confirmación):** Se agregó el componente `ConfirmModal.jsx` para prevenir acciones destructivas accidentales (deshabilitar usuarios, cerrar vigencia de recetas).
- **`v15` (Dashboard y Analítica Avanzada):** Dashboard comparativo de operadores, KPIs interactivos en Histórico y Observaciones, sistema de alertas con sonido.
- **`v15.1` (Eliminación de Acceso Rápido):** Se eliminaron los botones de inicio de sesión de 1 clic por motivos de seguridad.
- **`v15.2` (Gráfico Comparativo de Operadores):** Nuevo gráfico de barras agrupadas con selector de métricas.
- **`v15.3` (KPIs en Histórico y Observaciones):** Paneles de KPIs interactivos con filtros y búsqueda.
- **`v15.4` (Sistema de Alertas):** Campana de notificaciones con sonido para rechazos en el último lote.
- **`v15.5` (Escalabilidad de Datos):** Semilla escalada de 2.000 a 5.000 inspecciones.
- **`v15.6` (Importación CSV):** Módulo de importación masiva de inspecciones desde plantillas CSV con validación.
- **`v15.7` (Integración Continua):** Pipeline de CI/CD con GitHub Actions (6 etapas).
- **`v15.8` (Hardening de Seguridad):** Rate limiting y política de contraseñas robusta.
- **`v15.9` (Mejoras del Cliente):** Desbloqueo rápido por Supervisor, parametrización de seguridad en Admin, alertas de bloqueo de cuenta, versión y autoría en el footer.
- **`v15.10` (Códigos Semánticos):** Códigos de lote y batch con formato semántico (fecha, turno, secuencia).
- **`v15.11` (CAPTCHA):** CAPTCHA SVG en el formulario de login.
- **`v15.12` (Visualización Dual):** Panel con imagen simulada de cámara de alta velocidad + gráfico + datos en la Vista del Operador.
- **`v15.13` (Cobertura y Paginación):** Métricas de cobertura con `c8` y paginación server-side en el histórico.
- **`v15.14` (Metadatos de Pruebas):** Generación automática de `test-report.json` con metadatos de las 47 pruebas.
- **`v15.15` (Trazabilidad de Acciones Administrativas):** Se agregó un campo opcional de "motivo" en el modal de confirmación para registrar por qué se deshabilita un usuario o se cierra la vigencia de una receta. El motivo se guarda en el campo `detalles` de la tabla `AUDITORIA`. Versión presentada en la ES4.
- **`v16` (Endurecimiento y ampliación de informes):** En respuesta al feedback del docente evaluador: motivo obligatorio en acciones administrativas, separación física de ambientes en Turso Cloud, JWT en cookies HttpOnly con revocación individual, filtros de rango de tiempo en el comparativo de operadores, filtros ampliados en informes, exportación a Excel y PDF, y suite de pruebas ampliada a 80.

---

## 2. Stack Tecnológico Obligatorio (100% JavaScript)

| Capa | Tecnología Seleccionada | Justificación Técnica de Dominio |
|---|---|---|
| **Base de Datos** | **Turso Cloud (LibSQL, SQLite remoto)** | Motor relacional compatible con SQLite y transaccional ACID. Permite persistencia real en la nube sin depender de archivos locales y resuelve el problema de los reinicios en Render. |
| **Backend** | **Node.js + Express (JavaScript ESM), `cookie-parser`, `exceljs`, `pdfkit`** | Arquitectura asíncrona no bloqueante; punto de entrada único (`server.js`) con middleware Vite en desarrollo y servicio estático en producción. Lectura de cookies de sesión y generación de informes Excel y PDF. |
| **Frontend** | **React 19 + Vite + Tailwind CSS (JavaScript JSX)** | SPA modular y reactiva en JavaScript nativo con compilación ultrarrápida ES modules; diseño industrial ergonómico de alto contraste con soporte de temas Claro/Oscuro. |
| **Autenticación** | **JWT en cookie HttpOnly + bcryptjs** | Token firmado con rol embebido en payload (`Operador`, `Supervisor`, `Administrador`), revocable individualmente en el logout mediante `TOKEN_REVOCADO`, y bloqueo automático tras 3 intentos fallidos. |
| **Dashboard** | **Recharts** | Biblioteca declarativa de visualización reactiva con soporte nativo de cross-filtering, tooltips enriquecidos, bandas de tolerancia y selector de zoom interactivo (*Brush*). |
| **Simulador de Planta**| **API REST con Token de Servicio** | Permite a sistemas automatizados y cURL/k6 registrar telemetría vía cabecera `x-service-token: <TOKEN_DE_SERVICIO>` sin depender de sesiones de usuario. |
| **Cobertura de Código** | **`c8`** | Métricas de cobertura nativas de V8 sobre la suite de pruebas: 75.7% de líneas y 80% de funciones (medición sobre la suite v15, de 47 pruebas). |
| **CI/CD** | **GitHub Actions** | Pipeline de integración continua de 6 etapas, todas en verde. |
| **Seguridad Avanzada** | **CAPTCHA SVG, Rate Limiting, parametrización dinámica** | Capas adicionales de defensa en el login y umbrales de seguridad configurables desde el panel de Administración (ver Sección 15). |
| **Metadatos de Pruebas** | **`test-report.json`** | Reporte generado automáticamente con los metadatos de los 80 casos de prueba. |

---

## 3. Modelo de Datos Relacional (DER) — 10 Tablas

El esquema relacional implementado en Turso Cloud cumple rigurosamente con la normalización de datos y los índices requeridos:

```
[TURNO] (1:N) ────> [LOTE] (1:N) ────> [BATCH]
                      │                  │
                      └───┐          ┌───┘
                          ▼          ▼
[RECETA] (1:N) ───────> [INSPECCION] (Inmutable) <──── (1:N) [OBSERVACION] (Append-only)
                                                                 ▲
                                                                 │ (N:1)
[ROL] (1:N) ──────────────────────────────────────────────> [USUARIO]
                                                                 │
                                                                 │ (1:N)
                                                            [AUDITORIA]

[TOKEN_REVOCADO] (hashes de tokens revocados)
```

### Detalle de Entidades

1. **`ROL`**: Catálogo de perfiles del sistema (`Administrador`, `Supervisor`, `Operador`). Tabla relacional separada (no enum).
2. **`USUARIO`**: Credenciales de login (`nombre_usuario` UNIQUE), validación de `rut` chileno con algoritmo Módulo 11 en JavaScript, `apellido`, `password_hash` (bcrypt), `habilitado` (DEFAULT 1) e `intentos_fallidos` (bloqueo tras 3).
3. **`TURNO`**: Turnos de operación de planta (`Mañana` 08:00-16:00, `Tarde` 16:00-00:00, `Noche` 00:00-08:00). **Sin relación con USUARIO** por decisión explícita de diseño de planta.
4. **`LOTE`**: Lotes de alambrón producidos (`correlativo`, `fecha_creacion`, FK `id_turno`). Desde la v15.10 usa **códigos semánticos** con formato `LOT-YYYYMMDD-Turno-Secuencial`.
5. **`BATCH`**: Sub-lotes por bobina de trefilado (exactamente 4 batches por lote, FK `id_lote`). Desde la v15.10 sus códigos también son **semánticos** (fecha, turno y secuencia), coherentes con el código del LOTE al que pertenecen.
6. **`RECETA`**: Parámetros de tolerancia (`limite_minimo`, `limite_maximo`), `vigente_desde`, `vigente_hasta`. Restricción `CHECK (limite_minimo < limite_maximo)`. Versionado temporal inmutable.
7. **`INSPECCION`**: Medición de ángulo (`angulo` REAL), `estado` (`aprobado`, `rechazado`, `sin receta`). **Campo calculado y almacenado en inserción, inmutable (sin UPDATE ni DELETE)**.
8. **`OBSERVACION`**: Bitácora técnica anexable (`texto`, `fecha_hora`, FK `id_inspeccion`, FK `id_usuario`, `estado` TEXT DEFAULT `'pendiente'` CHECK IN (`'pendiente'`, `'aprobada'`, `'rechazada'`)). **Append-only (solo se agregan, nunca se modifican ni eliminan)**. El campo `estado` permite el flujo de validación por parte del Supervisor.
9. **`AUDITORIA`**: Registro **append-only** de acciones CRUD (`id`, `usuario_id`, `accion`, `tabla_afectada`, `registro_id`, `detalles`, `fecha_hora`). FK a `USUARIO`. El campo `detalles` registra el motivo de la acción administrativa, **obligatorio** al deshabilitar un usuario o cerrar la vigencia de una receta.
10. **`TOKEN_REVOCADO`**: Tokens invalidados antes de su expiración (`id`, `token_hash` UNIQUE, `revocado_en`). Almacena el hash SHA-256, nunca el token en claro.

### Índices de Rendimiento Creados:
- `idx_inspeccion_fecha_lote`: Índice compuesto `(fecha_hora, id_lote)` en `INSPECCION`.
- `idx_inspeccion_receta`: Índice sobre `id_receta` en `INSPECCION`.
- `idx_lote_turno`: Índice sobre `id_turno` en `LOTE`.
- `idx_inspeccion_fecha_hora`: Índice descendente para consulta O(1) de último resultado.
- `idx_lote_usuario`: Índice de soporte para el gráfico comparativo de operadores (v15.2).
- `idx_token_revocado_hash`: Índice sobre `token_hash` en `TOKEN_REVOCADO` para verificar la revocación.

---

## 4. Matriz de Casos de Uso y Requisitos No Funcionales

| Código | Descripción | Cumplimiento Técnico en JavaScript |
|---|---|---|
| **CU1** | Autenticación de Usuario | Validación bcryptjs, JWT a 8h emitido en cookie HttpOnly, revocación en logout y bloqueo tras 3 fallas. |
| **CU2** | Registrar Inspección Automática | Endpoint `POST /api/inspecciones` accesible vía `x-service-token` de máquina o JWT. Cálculo automático e inmutable del estado. |
| **CU3** | Consultar Último Resultado | Vista Operador con auto-refresh (2s/3s/5s/10s), medidor de tolerancia y franja distintiva para *Sin Receta*. |
| **CU4** | Consultar Histórico | Tabla paginada con filtros combinables (fecha, lote, receta, estado, turno, operador, batch, desviación) y exportación CSV, Excel y PDF. |
| **CU5** | Visualizar Dashboard Interactivo | Dashboard BI con KPIs, tendencia con zoom, producción por receta, cross-filtering, bookmarks y rango de tiempo en el comparativo de operadores. |
| **CU6** | Registrar y Aprobar Observación | Flujo bidireccional: el Operador crea observaciones desde su vista (estado `pendiente`); el Supervisor las revisa y ejecuta la aprobación o rechazo mediante `PUT /api/observaciones/:id/estado`. Registro append-only. |
| **CU7** | Gestionar Recetas | CRUD con validación `mínimo < máximo`, versionado temporal (`vigente_hasta = now`) y motivo obligatorio al cerrar la vigencia. |
| **CU8** | Gestionar Usuarios | CRUD con validación de RUT chileno, roles únicos, motivo obligatorio al deshabilitar y opcional al habilitar/desbloquear. |
| **CU9** | Auditoría de Acciones | Registro automático en `AUDITORIA` (incluye motivo) y exportación filtrada a CSV, Excel y PDF (solo Administrador). |
| **CU11** | Sistema de Alertas | Campana de notificaciones con sonido ante rechazos en el último lote. |
| **CU12** | Importación Masiva CSV | Carga masiva de inspecciones desde plantillas CSV con validación previa de filas. |
| **CU13** | Desbloqueo por Supervisor | Desbloqueo rápido de cuentas bloqueadas por intentos fallidos, con alertas de bloqueo. |
| **CU14** | Parametrización de Seguridad | Configuración dinámica de parámetros de seguridad desde el panel de Administración. |
| **CU15** | Protección con CAPTCHA | CAPTCHA SVG en el formulario de login. |
| **CU16** | Registro de Motivo en Auditoría | Motivo obligatorio (HTTP 400 si falta) al deshabilitar usuarios o cerrar recetas; se almacena en `AUDITORIA.detalles`. |
| **RNF01** | Autenticación JWT + Bcrypt | Tokens firmados con rol en payload, en cookie `HttpOnly; Secure` y revocables; contraseñas con salt round 10. |
| **RNF02** | Disponibilidad Remota PaaS | Despliegue en contenedor PaaS con puerto 3000 y persistencia en Turso Cloud. |
| **RNF03** | Tiempo de Respuesta &lt; 3s | Consultas sobre 5.000 inspecciones optimizadas mediante índices compuestos. |
| **RNF04** | Actualización Automática | Polling configurable en Vista Operador con contador visual de intervalo. |
| **RNF05** | Histórico Inmutable | No existen endpoints ni sentencias SQL para UPDATE o DELETE en tabla INSPECCION. |
| **RNF06** | Observaciones Append-Only | Inserciones estrictas sin capacidad de modificación posterior. |
| **RNF08** | Trazabilidad Normalizada | Trazabilidad completa N2, N7 desde inspección hasta lote, batch, turno y operario observador. |

---

## 5. Credenciales de Prueba Precargadas (Seed)

El sistema incluye 5 usuarios de prueba cargados por el seed (el seed automático está deshabilitado en producción):

| Usuario | Contraseña | Rol | RUT |
|---|---|---|---|
| **`admin`** | `admin123` | **Administrador** | `11.111.111-1` |
| **`supervisor`** | `super123` | **Supervisor** | `12.222.222-2` |
| **`operador1`** | `oper123` | **Operador** | `13.333.333-3` |
| **`operador2`** | `oper123` | **Operador** | `14.444.444-4` |
| **`operador3`** | `oper123` | **Operador** | `15.555.555-5` |

---

## 6. Instrucciones de Instalación y Comandos de Ejecución (Node.js)

Al no requerir compilación TypeScript previa, la ejecución se realiza con **Node.js nativo**:

1. **Instalar dependencias de producción:**
   ```bash
   npm install
   ```

   **Configurar las variables de entorno** a partir de `.env.example` (ver Sección 21):
   ```bash
   NODE_ENV=development
   TURSO_DATABASE_URL=<URL_BD_PRODUCCION>
   TURSO_DATABASE_URL_DEV=<URL_BD_DESARROLLO>
   TURSO_DATABASE_URL_TEST=<URL_BD_PRUEBAS>
   ALLOWED_ORIGINS=https://proyecto-aceros-aza-completo.vercel.app
   RENDER_BACKEND_URL=<URL_BACKEND_RENDER>
   VERCEL_FRONTEND_URL=https://proyecto-aceros-aza-completo.vercel.app
   ```
   *`.env.example` documenta la lista completa, incluidas las credenciales de acceso.*

2. **Ejecutar el Seed de 5.000 inspecciones (JavaScript):**
   ```bash
   node db/seed.js
   # o vía script:
   npm run seed
   ```
   *Para reiniciar la base de datos en Turso Cloud (DROP/CREATE/SEED) se utiliza el script `scripts/reset-turso-db.js`. Esta operación elimina los datos existentes. En producción el script se bloquea salvo que se indique el flag explícito:*
   ```bash
   # Solo para un seed controlado en producción: ELIMINA todos los datos
   node scripts/reset-turso-db.js --force-prod
   ```

3. **Iniciar el Servidor en Desarrollo (Node.js + Express + Vite):**
   ```bash
   node server.js
   # o vía script:
   npm run dev
   ```
   *El servidor inicia en `http://localhost:3000` montando la API REST y la SPA de React.*

4. **Ejecutar Pruebas Automatizadas Unitarias (JavaScript):**
   ```bash
   node tests/api.test.js
   # o vía script:
   npm test
   ```

5. **Generar el Reporte de Cobertura (c8):**
   ```bash
   npm run test:coverage
   ```

6. **Construir y Desplegar para Producción:**
   ```bash
   npm run build
   npm start
   ```

El estado del servicio se consulta en `GET /api/health`, que informa `"desarrolladores": ["Lancelot Castro"]`.

---

## 7. Emulador de Telemetría Industrial (Simulador API)

El sistema cuenta con un simulador integrado que reproduce el envío de telemetría desde los troqueles de la acería:

### Envío mediante cURL (Token de Servicio de Máquina):
```bash
curl -X POST http://localhost:3000/api/inspecciones \
  -H "Content-Type: application/json" \
  -H "x-service-token: <TOKEN_DE_SERVICIO>" \
  -d '{
    "angulo": 13.45,
    "id_lote": 50,
    "id_batch": 200,
    "id_receta": 1
  }'
```

### Botón en Interfaz Web:
En la barra superior de navegación, el botón **"Simulador"** permite:
- Disparar una medición instantánea.
- Iniciar un flujo continuo (1 medición cada 3 segundos) para observar el refresco en vivo en la Vista Operador y en los gráficos del Supervisor.

---

## 8. Justificación Técnica de Elección de Herramientas (Informe Académico)

En estricta conformidad con el informe aprobado de Lancelot Castro:

1. **JavaScript nativo (Node.js + React JSX) frente a TypeScript:**
   - **Simplicidad arquitectónica y curva de adopción:** Alineación directa con el stack aprobado por el comité evaluador de INACAP. Elimina la necesidad de pasos de transpilación intermedia en servidores de despliegue continuo, reduciendo tiempos de despliegue y dependencias en tiempo de ejecución.
   - **Mantenibilidad y flexibilidad:** Código limpio, modular y comentado con JSDoc y validaciones estrictas en tiempo de ejecución para reglas de negocio (ej. validación del algoritmo Módulo 11 para RUT chileno, verificación de límites angulares y sanitización de sentencias SQL).

2. **Turso Cloud (LibSQL) frente a motores cliente-servidor autoadministrados:**
   - **Adecuación al dominio:** Proporciona transaccionalidad ACID y compatibilidad con SQLite, con persistencia real en la nube independiente de los reinicios en Render.
   - **Mantenibilidad:** Al ser un servicio gestionado, no requiere administrar un servidor de base de datos propio ni depender de archivos locales.

3. **Recharts en React frente a herramientas BI externas:**
   - **Integración profunda con el estado React:** Permite implementar *cross-filtering* reactivo en memoria cliente sin incurrir en costos de licencias por usuario de Power BI Embedded ni retardos de renderizado mediante iframes pesados.
   
4. **Tecnologías y alternativas descartadas (Análisis Comparativo):**
En conformidad con las buenas prácticas de ingeniería y la rúbrica de evaluación, se evaluaron las siguientes alternativas antes de la selección final:
   - **PostgreSQL (descartado):** Si bien es un motor robusto para alta concurrencia, se descartó por estar sobredimensionado para un volumen académico de 5.000 registros. Turso Cloud mantiene la compatibilidad con SQLite y ofrece persistencia remota como servicio gestionado.
   - **TypeScript (descartado):** Aunque aporta tipado estático, se descartó para mantener la consistencia estricta con el stack declarado en el informe (JavaScript nativo), reducir la curva de aprendizaje del equipo y agilizar los ciclos de despliegue eliminando la necesidad de transpiladores y configuraciones de `tsconfig`.
   - **Power BI / Tableau (descartado):** Se evaluaron herramientas de BI externas, pero se descartaron debido al alto costo de licenciamiento y la dificultad de integración embebida en un entorno web SPA. Recharts permitió construir un dashboard interactivo (con cross-filtering y drill-down) de forma nativa en React, sin dependencias externas ni iframes pesados.

---

## 9. Explorador de Base de Datos Embebido (Exclusivo Administrador)

Ubicado en la pestaña **"Explorador BD"**, este módulo proporciona una interfaz web equivalente a **DB Browser for SQLite**:
- **Catálogo de tablas:** Muestra las 10 tablas de Turso Cloud con el número exacto de filas.
- **Estructura y Claves:** Muestra la definición de cada columna (`INTEGER`, `REAL`, `TEXT`), marcas `PRIMARY KEY`, `NOT NULL`, relaciones `FOREIGN KEY` y definición de índices.
- **Visualizador de filas:** Tabla interactiva con paginación de registros reales.
- **Consola SQL Segura:** Permite escribir y ejecutar consultas `SELECT` directas con medición de tiempo de ejecución en milisegundos, limitación automática a 100 filas y bloqueo estricto de cualquier comando destructivo (`INSERT`, `UPDATE`, `DELETE`, `DROP`).

### Seguridad y Protección de Datos Sensibles (Capa de Defensa en Profundidad)
Para cumplir con las normativas de privacidad y evitar la fuga de información crítica, se implementó un mecanismo de **sanitización de datos sensibles** en el backend:
1. **Enmascaramiento de Credenciales:** Tanto en la vista previa de la tabla `USUARIO` como en la consola SQL personalizada, el campo `password_hash` (que contiene el hash bcrypt) es interceptado y reemplazado por una insignia de seguridad con el texto **`[OCULTO POR SEGURIDAD]`**.
2. **Aislamiento de la Regla:** Esta política de censura aplica únicamente al campo sensible de la tabla `USUARIO`. Las demás tablas (Inspecciones, Recetas, Observaciones, etc.) se muestran con su contenido completo para fines de auditoría operacional.
3. **Protección en Frontend:** La interfaz renderiza el texto censurado con un estilo visual en ámbar (`bg-amber-500/15 text-amber-700 dark:text-amber-400`), notificando al administrador que el campo existe en el esquema de la base de datos pero su lectura está restringida por política de seguridad.

---

## 10. Flujo Real de Recuperación de Contraseña (Tokens en BD y Seguridad)

Para garantizar un estándar corporativo de seguridad sin requerir un servidor SMTP externo en el entorno evaluativo, se implementó un **flujo 100% funcional y persistido en Turso Cloud**:

### Arquitectura de Seguridad
1. **Generación Criptográfica:** El token se genera con `crypto.randomBytes(32).toString('hex')` (64 caracteres hexadecimales de alta entropía).
2. **Persistencia en `USUARIO`:** Almacenado en las columnas `reset_token` y `reset_token_expira` (`TEXT ISO 8601`).
3. **Expiración Estricta:** Límite máximo de 1 hora. Peticiones con tokens vencidos son rechazadas con código HTTP 400.
4. **Token de Uso Único (Single-Use):** Una vez actualizada la contraseña, el token y su expiración se limpian (`NULL`), se reinician los `intentos_fallidos = 0` y la cuenta se desbloquea (`habilitado = 1`).
5. **Ruta Pública:** La vista `/reset-password?token=...` es accesible públicamente sin requerir sesión iniciada.
6. **Protección contra Enumeración:** La API responde de forma uniforme si el usuario o RUT existe o no, protegiendo la identidad de los colaboradores.
7. **Simulación SMTP en Terminal:** Para facilitar la revisión del docente evaluador, cada solicitud imprime en la consola del servidor un encabezado estructurado simulando el despacho por correo corporativo.

### Endpoints de la API
- **`POST /api/auth/recuperar-password`**: Recibe `{ identificador }` (RUT o nombre de usuario). Genera el token, guarda la expiración y retorna el enlace generado.
- **`GET /api/auth/verificar-token-reset?token=...`**: Valida existencia y vigencia del token antes de mostrar el formulario de cambio.
- **`POST /api/auth/reset-password`**: Recibe `{ token, nuevaPassword }`. Hashea la nueva clave con `bcryptjs` (salt 10), actualiza la base de datos e invalida el token.

---

## 11. Panel de Administración Unificado y Control RBAC

Para optimizar la experiencia de usuario y estructurar la gestión de planta conforme a las especificaciones del informe académico, se consolidaron los módulos de administración en un contenedor unificado:

### Estructura de Navegación
- **Enlace Exclusivo en Navbar:** Visible únicamente para el rol `Administrador` con insignia corporativa `Admin`.
- **Contenedor con Pestañas (`AdminPanelView.jsx`):**
  1. **Pestaña 1 — Gestión de Recetas (`CU7`):** Configuración de tolerancias mínimas y máximas (`min < max`), versionado temporal inmutable por vigencia (`vigente_hasta`).
  2. **Pestaña 2 — Gestión de Usuarios (`CU8`):** Control RBAC, validación de RUT chileno con algoritmo Módulo 11 en JavaScript, alta/edición de credenciales y desbloqueo tras bloqueo de 3 intentos fallidos.
  3. **Pestaña 3 — Explorador de Base de Datos (Turso Cloud):** Catálogo de las 10 tablas, visualizador de esquema con claves foráneas, paginación de filas y consola SQL segura (bloqueo estricto de comandos destructivos).
  4. **Botón 4 — Descargar Informe de Auditoría:** Exporta la bitácora en CSV y, desde el modal de filtros, permite elegir formato (CSV, Excel o PDF).
  5. **Botón 5 — Confirmación de Acciones Destructivas:** Se implementó un modal de confirmación (`ConfirmModal.jsx`) que se muestra antes de deshabilitar un usuario o cerrar la vigencia de una receta, previniendo errores humanos. El modal exige al Administrador documentar el motivo de la acción (ej. 'Cambio de turno', 'Receta obsoleta'). Este motivo se registra en la tabla `AUDITORIA` para garantizar la trazabilidad completa.

### Control de Acceso y Enrutamiento Protegido
- **Redirección Post-Login:** Al iniciar sesión con credenciales de `Administrador`, el sistema redirige automáticamente al **Panel de Administración** (`/admin`).
- **Protección de Ruta:** Si un usuario no autorizado intenta acceder a `/admin`, el frontend renderiza `AccessDeniedView` (HTTP 403) en lugar de redirigir silenciosamente. Además, si intenta consumir un endpoint protegido, el backend retorna HTTP 403 y el interceptor global dispara un `ForbiddenToast` informando del bloqueo.

---

## 12. Modo Claro / Modo Oscuro Funcional y Persistente

El sistema cuenta con un conmutador de tema visual accesible tanto desde la barra superior de navegación (`Navbar.jsx`) como desde la vista de autenticación y restablecimiento de credenciales:

### Características de la Implementación
1. **Configuración Tailwind CSS v4:** Variante personalizada `@custom-variant dark (&:where(.dark, .dark *));` habilitada en `src/index.css` para soportar activación por clase en el elemento `<html>` en lugar de consulta de medios únicamente.
2. **Contexto Centralizado (`ThemeContext.jsx`):** Expone `theme` (`'dark'` o `'light'`) y la función `toggleTheme()`.
3. **Persistencia Local (`localStorage`):** Guarda la selección del usuario bajo las claves `theme` y `aza_theme` para recordar la preferencia ante recargas de página.
4. **Íconos Dinámicos de Lucide React:**
   - En **Modo Oscuro**, el botón muestra el ícono de **Sol (`Sun`)** invitando a cambiar a modo claro.
   - En **Modo Claro**, el botón muestra el ícono de **Luna (`Moon`)** invitando a volver al modo oscuro.
5. **Paleta Industrial Adaptativa:**
   - **Modo Oscuro (por defecto):** Fondos `slate-950` y `slate-900`, tarjetas industriales con bordes sutiles `slate-800` y acentos naranja `orange-500`.
   - **Modo Claro:** Fondos suaves `bg-slate-50` / `bg-white`, tarjetas de contraste óptimo con bordes `border-slate-200`, sombras suaves y tipografía de alta legibilidad sin pérdida de acentos corporativos AZA.

---

## 13. Flujo de Observaciones y Aprobación (v10)

A partir de la v10, el módulo de observaciones implementa un flujo de validación bidireccional entre roles, motivado por el feedback de los representantes de Aceros AZA.

### Arquitectura del Flujo

**Rol Operador — Creación de Observaciones:**
- El panel **"Observaciones de la Inspección"** aparece debajo del medidor de tolerancia en la Vista Operador.
- El Operador puede redactar y enviar una observación directamente desde su vista mediante un formulario con `textarea` y botón **"Enviar Observación"**.
- Toda observación creada por el Operador se persiste con `estado = 'pendiente'` hasta que el Supervisor la revise.
- El endpoint `GET /api/observaciones/por-inspeccion/:id_inspeccion` (cualquier rol autenticado) permite al Operador consultar las observaciones asociadas a su inspección activa.

**Rol Supervisor — Revisión y Aprobación:**
- La vista de observaciones del Supervisor presenta una **lista vertical de una sola columna** (rediseño solicitado por el cliente para mejorar la lectura cronológica; reemplaza la cuadrícula de 2 columnas anterior).
- Se dispone de filtros por estado: **Todas / Pendientes / Aprobadas / Rechazadas**, con contadores en tiempo real.
- Cada observación en estado `pendiente` muestra botones de acción: **"Aprobar"** (verde) y **"Rechazar"** (rojo).
- El endpoint `PUT /api/observaciones/:id/estado` está protegido por RBAC (solo roles `Supervisor` y `Administrador`).

### Comportamiento del Sistema

| Aspecto | Detalle |
|---|---|
| **Persistencia del estado** | Campo `estado` en tabla `OBSERVACION` (TEXT, DEFAULT `'pendiente'`, CHECK IN (`'pendiente'`, `'aprobada'`, `'rechazada'`)). |
| **Inmutabilidad** | Las observaciones siguen siendo append-only. Solo el campo `estado` es modificable por el Supervisor. |
| **Sincronización** | El flujo es asíncrono (no en tiempo real por WebSocket). El Supervisor visualiza las observaciones nuevas al ingresar o recargar la pestaña correspondiente. |
| **Control de acceso** | El endpoint de aprobación/rechazo está protegido por RBAC; el de consulta por inspección es accesible a cualquier rol autenticado. |

### Cambios Adicionales de la v10

- **Limpieza visual corporativa:** Se eliminaron los badges técnicos internos (`CU1`, `RF06`, `RBAC`, `SQLite 3`, `Power BI Engine`, etc.) de toda la interfaz, resultando en un diseño 100% orientado al usuario final.
- **Corrección de bug React:** Se resolvió el error *Invalid hook call* (múltiples instancias de React) mediante la configuración de `resolve.dedupe: ['react', 'react-dom']` en `vite.config.js`.

---

## 14. Suite de Pruebas Automatizadas

El proyecto cuenta con **80 pruebas automatizadas**, todas en verde, ejecutadas sobre Node.js puro (sin frameworks externos), que cubren los módulos de autenticación, inspecciones, observaciones, recetas, usuarios, auditoría y el manejo de errores HTTP 403:

```bash
npm test
# node tests/api.test.js
```

Las pruebas validan de extremo a extremo los flujos críticos del sistema: autenticación con JWT, bloqueo por intentos fallidos, registro y consulta de inspecciones, flujo de observaciones pendientes/aprobadas/rechazadas, control RBAC en cada endpoint protegido, registro en la tabla AUDITORIA ante operaciones CRUD y el retorno correcto de HTTP 403 para accesos no autorizados.

Al finalizar la ejecución se genera automáticamente el archivo `test-report.json`, que contiene los metadatos individuales de cada una de las 80 pruebas.

Grupos de pruebas incorporados en v16:
- **Motivo obligatorio** en acciones administrativas.
- **Cookies HttpOnly y revocación** de tokens.
- **Filtros de tiempo** en el comparativo de operadores.
- **Filtros ampliados** en auditoría e histórico.
- **Exportación CSV/XLSX/PDF:** tipo MIME, firmas `PK` y `%PDF-`, hoja "Auditoría", sanitización de fórmulas y coincidencia exacta de filtros.

---

## 15. Seguridad Avanzada (v15.8 - v16)

Entre la v15.8 y la v15.11 se incorporaron capas adicionales de defensa sobre el flujo de autenticación:

1. **Rate Limiting:** Máximo de 5 intentos por IP cada 15 minutos sobre el login.
2. **Política de Contraseñas Robusta:** Mínimo de 8 caracteres, al menos una mayúscula y un número.
3. **CAPTCHA SVG:** Desafío visual en el formulario de login (v15.11).
4. **Parametrización Dinámica de Seguridad:** Los parámetros de seguridad se configuran desde el panel de Administración, sin modificar código (v15.9).
5. **Desbloqueo Rápido por Supervisor:** El rol `Supervisor` puede desbloquear cuentas bloqueadas por intentos fallidos, con alertas de bloqueo de cuenta (v15.9).

### Sesión y orígenes permitidos (v16)

6. **JWT en cookie HttpOnly:** El login no devuelve el token en el JSON; lo emite en una cookie `HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=28800` (8h, configurable). El frontend no guarda el token en `localStorage` y envía todas las peticiones con `credentials: 'include'`.
7. **Orden de autenticación:** El middleware lee la cookie, con fallback a `Authorization: Bearer`. El simulador y la telemetría usan `x-service-token`.
8. **Revocación individual:** `POST /api/auth/logout` guarda el hash SHA-256 del token en `TOKEN_REVOCADO` y limpia la cookie.
9. **CORS estricto:** `credentials: true` con lista blanca explícita (sin `*`), que incluye `https://proyecto-aceros-aza-completo.vercel.app`.

---

## 16. Visualización Dual (v15.12)

La Vista del Operador incorpora un panel de visualización dual que combina en una sola pantalla:
- **Imagen simulada de la cámara de alta velocidad** (1.660 fps) que captura el trefilado.
- **Gráfico del ángulo** de la inspección.
- **Datos de producción** asociados a la medición.

---

## 17. Paginación Server-Side (v15.13)

El histórico de inspecciones pagina en el servidor para mantener los tiempos de respuesta con el volumen de 5.000 inspecciones:
- **Endpoint:** `GET /api/inspecciones?page=1&limit=20`.
- **Selector de registros por página** en el Histórico: 10, 20, 50 o 100.

---

## 18. Trazabilidad de Acciones Administrativas (v15.15 - v16)

A partir de la v15.15, el sistema registra el motivo de la deshabilitación de usuarios y del cierre de vigencia de recetas en la tabla `AUDITORIA`:
- **Captura del motivo:** El modal de confirmación (`ConfirmModal.jsx`) exige el motivo (`required`) y el backend responde HTTP 400 si falta.
- **Habilitar o desbloquear:** En estas acciones el motivo sigue siendo opcional.
- **Persistencia:** El motivo se almacena en el campo `detalles` de la tabla `AUDITORIA`, junto con el usuario, la acción, la tabla afectada y el registro involucrado.
- **Exportación:** Los informes de auditoría (CSV, Excel y PDF) incluyen este motivo en la columna "Detalles".

---

## 19. Filtros Analíticos y de Informes (v16)

### Comparativo de operadores (Dashboard BI)
- **Endpoint:** `GET /api/dashboard/desempeno-operadores?desde=...&hasta=...` (ISO 8601).
- **Validación estricta:** formato, fecha real de calendario y `desde <= hasta`.
- **Selector:** 24 horas, 7 días, 30 días, 3 meses o Personalizado (inputs `type="date"`).
- El subtítulo del gráfico muestra el rango activo y se indica claramente cuando no hay datos.
- El cross-filtering por receta, estado, turno y lote también aplica a esta comparativa.

### Informes de gestión
- **Auditoría:** filtros opcionales `usuario_id`, `accion`, `tabla_afectada`, `desde` y `hasta`.
- **Histórico:** suma `id_usuario` (operador), `id_batch`, `desviacion_min` y `desviacion_max`.
- **Desviación angular:** distancia al centro del rango de la receta, `ABS(angulo - (min + max) / 2)`.
- `GET /api/inspecciones/meta/filtros` incluye las listas de operadores y batches.

*El modelo no tiene campos `tipo_acero` ni `espesor`; se usa `RECETA.nombre_receta` como proxy funcional (documentado en el código).*

---

## 20. Exportación de Informes (CSV / Excel / PDF)

| Informe | Endpoint | Filtros |
|---|---|---|
| Auditoría | `GET /api/admin/auditoria/exportar?format=csv\|xlsx\|pdf` | Los de auditoría (Sección 19). |
| Histórico | `GET /api/inspecciones/exportar?format=csv\|xlsx\|pdf` | Los mismos del histórico. |

- **CSV:** se mantiene, compatible con Excel.
- **Excel (`.xlsx`):** generado con `exceljs`, con encabezados en negrita y autofiltro (la auditoría usa la hoja "Auditoría").
- **PDF:** generado con `pdfkit`, A4 horizontal, con paginación automática y numeración.
- **Sanitización de fórmulas (CSV y XLSX):** las celdas que comienzan con `=`, `+`, `-`, `@`, tabulación o retorno de carro se neutralizan anteponiendo `'`.
- **Tope de seguridad:** la exportación del histórico se limita a 10.000 filas; el PDF avisa si se trunca.
- **Lógica compartida:** `backend/shared/helpers/exportHelper.js`.
- **Interfaz:** selector de formato en `AdminPanelView` (modal de filtros) y menú "Exportar" en `SupervisorHistoricoView`, manteniendo el botón CSV.

---

## 21. Separación de Ambientes (dev / test / prod)

| Ambiente | Base de datos Turso | Variable de URL |
|---|---|---|
| Producción | `trefilado-aza-prod` | `TURSO_DATABASE_URL` |
| Desarrollo | `trefilado-aza-dev` | `TURSO_DATABASE_URL_DEV` |
| Pruebas | `trefilado-aza-test` | `TURSO_DATABASE_URL_TEST` |

- La conexión se resuelve según `NODE_ENV`.
- **Fallback controlado:** si faltan las variables de dev o test, se usa producción y se emite un `console.warn`.
- **Protección de producción:** `scripts/reset-turso-db.js` se bloquea en producción salvo con `--force-prod`.

> **Precaución:** configure las variables de dev y test antes de ejecutar pruebas o seeds, para evitar que el fallback escriba en producción.

---

## 22. Hoja de Ruta v17

Mejoras pendientes:
- Autenticación multifactor (MFA/TOTP).
- Pruebas de API con Supertest y end-to-end con Playwright.
- Backups automatizados.
- Monitoreo continuo.
- Triggers de inmutabilidad en la base de datos.
- Cobertura de pruebas superior al 80%.
- Campos de tipo de acero y espesor en el modelo de datos.

---

**Aceros AZA S.A. — INACAP 2026 — v16.0.0**  
*Lancelot Castro*