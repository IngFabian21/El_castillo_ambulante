
(() => {
    "use strict";

    // =====================================================
    // 1. DIRECCIONES DE LA API
    // =====================================================

    const API_ZONAS = "http://localhost:3000/api/configuracion/zonas";
    const API_UNIDADES = "http://localhost:3000/api/configuracion/unidades";
    const API_METODOS_PAGO = "http://localhost:3000/api/configuracion/metodos-pago";


    // =====================================================
    // 2. ELEMENTOS HTML - ZONAS
    // =====================================================

    const elementos = {
        tabla: document.getElementById("tablaZonas"),
        mensaje: document.getElementById("mensajeZonas"),
        formulario: document.getElementById("formZona"),
        modal: document.getElementById("modalZona"),
        tituloModal: document.getElementById("tituloModalZona"),
        id: document.getElementById("idZona"),
        nombre: document.getElementById("nombreZona"),
        descripcion: document.getElementById("descripcionZona"),
        mensajeFormulario: document.getElementById("mensajeFormularioZona"),
        botonGuardar: document.getElementById("btnGuardarZona")
    };


    // =====================================================
    // 3. ELEMENTOS HTML - UNIDADES
    // =====================================================

    const elementosUnidades = {
        tabla: document.getElementById("tablaUnidades"),
        mensaje: document.getElementById("mensajeUnidades"),
        formulario: document.getElementById("formUnidad"),
        modal: document.getElementById("modalUnidad"),
        tituloModal: document.getElementById("tituloModalUnidad"),
        id: document.getElementById("idUnidad"),
        nombre: document.getElementById("nombreUnidad"),
        descripcion: document.getElementById("descripcionUnidad"),
        mensajeFormulario: document.getElementById("mensajeFormularioUnidad"),
        botonGuardar: document.getElementById("btnGuardarUnidad")
    };


    // =====================================================
    // 4. ELEMENTOS HTML - MÉTODOS DE PAGO
    // =====================================================

    const elementosPagos = {
        tabla: document.getElementById("tablaMetodosPago"),
        mensaje: document.getElementById("mensajeMetodosPago"),
        formulario: document.getElementById("formMetodoPago"),
        modal: document.getElementById("modalMetodoPago"),
        tituloModal: document.getElementById("tituloModalMetodoPago"),
        id: document.getElementById("idMetodoPago"),
        nombre: document.getElementById("nombreMetodoPago"),
        mensajeFormulario: document.getElementById("mensajeFormularioMetodoPago"),
        botonGuardar: document.getElementById("btnGuardarMetodoPago")
    };


    // =====================================================
    // 5. MODALES Y DATOS
    // =====================================================

    const modalZona = new bootstrap.Modal(elementos.modal);
    const modalUnidad = new bootstrap.Modal(elementosUnidades.modal);
    const modalMetodoPago = new bootstrap.Modal(elementosPagos.modal);

    let zonas = [];
    let unidades = [];
    let metodosPago = [];


    // =====================================================
    // 6. FUNCIONES GENERALES
    // =====================================================

    function token() {
        const valor = window.Auth?.obtenerToken?.();

        if (!valor) {
            throw new Error("La sesión no está activa. Inicia sesión nuevamente.");
        }

        return valor;
    }


    async function api(url, opciones = {}) {
        const respuesta = await fetch(url, {
            ...opciones,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token()}`,
                ...(opciones.headers || {})
            }
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw new Error(
                datos.mensaje || "No fue posible completar la solicitud."
            );
        }

        return datos;
    }


    function escapar(valor) {
        return String(valor).replace(/[&<>"']/g, caracter => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[caracter]);
    }


    function mostrarMensajeEn(elemento, texto, tipo = "success") {
        elemento.className = `alert alert-${tipo}`;
        elemento.textContent = texto;
    }


    function limpiarMensajeEn(elemento) {
        elemento.className = "mb-3";
        elemento.textContent = "";
    }


    function mostrarMensaje(texto, tipo = "success") {
        mostrarMensajeEn(elementos.mensaje, texto, tipo);
    }


    function limpiarMensaje() {
        limpiarMensajeEn(elementos.mensaje);
    }


    function limpiarMensajeFormulario(elemento) {
        elemento.textContent = "";
        elemento.className = "small";
    }


    // =====================================================
    // 7. ZONAS
    // =====================================================

    function renderizarZonas() {
        if (!zonas.length) {
            elementos.tabla.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center text-muted">
                        Todavía no hay zonas registradas.
                    </td>
                </tr>`;
            return;
        }

        elementos.tabla.innerHTML = zonas.map(zona => {
            const activa = zona.status_zone === "AC";

            return `
                <tr>
                    <td class="fw-semibold">
                        ${escapar(zona.name_zone)}
                    </td>

                    <td>
                        ${escapar(zona.description || "—")}
                    </td>

                    <td>
                        <span class="badge ${activa ? "bg-success" : "bg-secondary"}">
                            ${activa ? "Activa" : "Inactiva"}
                        </span>
                    </td>

                    <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-primary me-1"
                            data-accion="editar"
                            data-id="${zona.id_zone}"
                            type="button"
                            aria-label="Editar zona">
                            <i class="bi bi-pencil"></i>
                        </button>

                        <button class="btn btn-sm ${activa ? "btn-outline-danger" : "btn-outline-success"}"
                            data-accion="estado"
                            data-id="${zona.id_zone}"
                            type="button">
                            ${activa ? "Desactivar" : "Activar"}
                        </button>
                    </td>
                </tr>`;
        }).join("");
    }


    async function cargarZonas() {
        limpiarMensaje();

        elementos.tabla.innerHTML = `
            <tr>
                <td colspan="4" class="text-center">
                    Cargando zonas...
                </td>
            </tr>`;

        try {
            zonas = await api(API_ZONAS);
            renderizarZonas();

        } catch (error) {
            elementos.tabla.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center text-danger">
                        No se pudieron cargar las zonas.
                    </td>
                </tr>`;

            mostrarMensaje(error.message, "danger");
        }
    }


    function abrirNuevaZona() {
        elementos.formulario.reset();
        elementos.id.value = "";
        elementos.tituloModal.textContent = "Nueva zona";

        limpiarMensajeFormulario(elementos.mensajeFormulario);

        modalZona.show();
    }


    function abrirEdicionZona(id) {
        const zona = zonas.find(
            item => Number(item.id_zone) === Number(id)
        );

        if (!zona) return;

        elementos.formulario.reset();

        elementos.id.value = zona.id_zone;
        elementos.nombre.value = zona.name_zone;
        elementos.descripcion.value = zona.description || "";

        elementos.tituloModal.textContent = "Editar zona";

        limpiarMensajeFormulario(elementos.mensajeFormulario);

        modalZona.show();
    }


    async function guardarZona(evento) {
        evento.preventDefault();

        const id = elementos.id.value;

        const datos = {
            name_zone: elementos.nombre.value.trim(),
            description: elementos.descripcion.value.trim()
        };

        if (!datos.name_zone) return;

        elementos.botonGuardar.disabled = true;
        elementos.botonGuardar.textContent = "Guardando...";

        try {
            const resultado = await api(
                id ? `${API_ZONAS}/${id}` : API_ZONAS,
                {
                    method: id ? "PUT" : "POST",
                    body: JSON.stringify(datos)
                }
            );

            modalZona.hide();

            mostrarMensaje(resultado.mensaje);

            await cargarZonas();

        } catch (error) {
            elementos.mensajeFormulario.textContent = error.message;
            elementos.mensajeFormulario.className = "small text-danger";

        } finally {
            elementos.botonGuardar.disabled = false;
            elementos.botonGuardar.textContent = "Guardar";
        }
    }


    async function cambiarEstadoZona(id) {
        const zona = zonas.find(
            item => Number(item.id_zone) === Number(id)
        );

        if (!zona) return;

        const nuevoEstado = zona.status_zone === "AC" ? "IN" : "AC";
        const accion = nuevoEstado === "AC" ? "activar" : "desactivar";

        if (!window.confirm(
            `¿Deseas ${accion} la zona "${zona.name_zone}"?`
        )) return;

        try {
            const resultado = await api(`${API_ZONAS}/${id}/estado`, {
                method: "PATCH",
                body: JSON.stringify({
                    status_zone: nuevoEstado
                })
            });

            mostrarMensaje(resultado.mensaje);

            await cargarZonas();

        } catch (error) {
            mostrarMensaje(error.message, "danger");
        }
    }


    // =====================================================
    // 8. UNIDADES DE MEDIDA
    // =====================================================

    function renderizarUnidades() {
        if (!unidades.length) {
            elementosUnidades.tabla.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center text-muted">
                        Todavía no hay unidades registradas.
                    </td>
                </tr>`;
            return;
        }

        elementosUnidades.tabla.innerHTML = unidades.map(unidad => {
            const activa = unidad.status_unit === "AC";

            return `
                <tr>
                    <td class="fw-semibold">
                        ${escapar(unidad.name_unit)}
                    </td>

                    <td>
                        ${escapar(unidad.descrip || "—")}
                    </td>

                    <td>
                        <span class="badge ${activa ? "bg-success" : "bg-secondary"}">
                            ${activa ? "Activa" : "Inactiva"}
                        </span>
                    </td>

                    <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-primary me-1"
                            data-accion="editar"
                            data-id="${unidad.id_unit}"
                            type="button"
                            aria-label="Editar unidad">
                            <i class="bi bi-pencil"></i>
                        </button>

                        <button class="btn btn-sm ${activa ? "btn-outline-danger" : "btn-outline-success"}"
                            data-accion="estado"
                            data-id="${unidad.id_unit}"
                            type="button">
                            ${activa ? "Desactivar" : "Activar"}
                        </button>
                    </td>
                </tr>`;
        }).join("");
    }


    async function cargarUnidades() {
        limpiarMensajeEn(elementosUnidades.mensaje);

        elementosUnidades.tabla.innerHTML = `
            <tr>
                <td colspan="4" class="text-center">
                    Cargando unidades...
                </td>
            </tr>`;

        try {
            unidades = await api(API_UNIDADES);
            renderizarUnidades();

        } catch (error) {
            elementosUnidades.tabla.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center text-danger">
                        No se pudieron cargar las unidades.
                    </td>
                </tr>`;

            mostrarMensajeEn(
                elementosUnidades.mensaje,
                error.message,
                "danger"
            );
        }
    }


    function abrirNuevaUnidad() {
        elementosUnidades.formulario.reset();
        elementosUnidades.id.value = "";

        elementosUnidades.tituloModal.textContent = "Nueva unidad";

        limpiarMensajeFormulario(
            elementosUnidades.mensajeFormulario
        );

        modalUnidad.show();
    }


    function abrirEdicionUnidad(id) {
        const unidad = unidades.find(
            item => Number(item.id_unit) === Number(id)
        );

        if (!unidad) return;

        elementosUnidades.formulario.reset();

        elementosUnidades.id.value = unidad.id_unit;
        elementosUnidades.nombre.value = unidad.name_unit;
        elementosUnidades.descripcion.value = unidad.descrip || "";

        elementosUnidades.tituloModal.textContent = "Editar unidad";

        limpiarMensajeFormulario(
            elementosUnidades.mensajeFormulario
        );

        modalUnidad.show();
    }


    async function guardarUnidad(evento) {
        evento.preventDefault();

        const id = elementosUnidades.id.value;

        const datos = {
            name_unit: elementosUnidades.nombre.value.trim(),
            descrip: elementosUnidades.descripcion.value.trim()
        };

        if (!datos.name_unit) return;

        elementosUnidades.botonGuardar.disabled = true;
        elementosUnidades.botonGuardar.textContent = "Guardando...";

        try {
            const resultado = await api(
                id ? `${API_UNIDADES}/${id}` : API_UNIDADES,
                {
                    method: id ? "PUT" : "POST",
                    body: JSON.stringify(datos)
                }
            );

            modalUnidad.hide();

            mostrarMensajeEn(
                elementosUnidades.mensaje,
                resultado.mensaje
            );

            await cargarUnidades();

        } catch (error) {
            elementosUnidades.mensajeFormulario.textContent = error.message;
            elementosUnidades.mensajeFormulario.className = "small text-danger";

        } finally {
            elementosUnidades.botonGuardar.disabled = false;
            elementosUnidades.botonGuardar.textContent = "Guardar";
        }
    }


    async function cambiarEstadoUnidad(id) {
        const unidad = unidades.find(
            item => Number(item.id_unit) === Number(id)
        );

        if (!unidad) return;

        const nuevoEstado = unidad.status_unit === "AC" ? "IN" : "AC";
        const accion = nuevoEstado === "AC" ? "activar" : "desactivar";

        if (!window.confirm(
            `¿Deseas ${accion} la unidad "${unidad.name_unit}"?`
        )) return;

        try {
            const resultado = await api(`${API_UNIDADES}/${id}/estado`, {
                method: "PATCH",
                body: JSON.stringify({
                    status_unit: nuevoEstado
                })
            });

            mostrarMensajeEn(
                elementosUnidades.mensaje,
                resultado.mensaje
            );

            await cargarUnidades();

        } catch (error) {
            mostrarMensajeEn(
                elementosUnidades.mensaje,
                error.message,
                "danger"
            );
        }
    }


    // =====================================================
    // 9. MÉTODOS DE PAGO
    // =====================================================

    function renderizarMetodosPago() {
        if (!metodosPago.length) {
            elementosPagos.tabla.innerHTML = `
                <tr>
                    <td colspan="3" class="text-center text-muted">
                        Todavía no hay métodos de pago registrados.
                    </td>
                </tr>`;
            return;
        }

        elementosPagos.tabla.innerHTML = metodosPago.map(metodo => {
            const activo = metodo.status_payment === "AC";

            return `
                <tr>
                    <td class="fw-semibold">
                        ${escapar(metodo.name_payment)}
                    </td>

                    <td>
                        <span class="badge ${activo ? "bg-success" : "bg-secondary"}">
                            ${activo ? "Activo" : "Inactivo"}
                        </span>
                    </td>

                    <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-primary me-1"
                            data-accion="editar"
                            data-id="${metodo.id_payment_method}"
                            type="button"
                            aria-label="Editar método de pago">
                            <i class="bi bi-pencil"></i>
                        </button>

                        <button class="btn btn-sm ${activo ? "btn-outline-danger" : "btn-outline-success"}"
                            data-accion="estado"
                            data-id="${metodo.id_payment_method}"
                            type="button">
                            ${activo ? "Desactivar" : "Activar"}
                        </button>
                    </td>
                </tr>`;
        }).join("");
    }


    async function cargarMetodosPago() {
        limpiarMensajeEn(elementosPagos.mensaje);

        elementosPagos.tabla.innerHTML = `
            <tr>
                <td colspan="3" class="text-center">
                    Cargando métodos de pago...
                </td>
            </tr>`;

        try {
            metodosPago = await api(API_METODOS_PAGO);
            renderizarMetodosPago();

        } catch (error) {
            elementosPagos.tabla.innerHTML = `
                <tr>
                    <td colspan="3" class="text-center text-danger">
                        No se pudieron cargar los métodos de pago.
                    </td>
                </tr>`;

            mostrarMensajeEn(
                elementosPagos.mensaje,
                error.message,
                "danger"
            );
        }
    }


    function abrirNuevoMetodoPago() {
        elementosPagos.formulario.reset();
        elementosPagos.id.value = "";

        elementosPagos.tituloModal.textContent = "Nuevo método de pago";

        limpiarMensajeFormulario(
            elementosPagos.mensajeFormulario
        );

        modalMetodoPago.show();
    }


    function abrirEdicionMetodoPago(id) {
        const metodo = metodosPago.find(
            item => Number(item.id_payment_method) === Number(id)
        );

        if (!metodo) return;

        elementosPagos.formulario.reset();

        elementosPagos.id.value = metodo.id_payment_method;
        elementosPagos.nombre.value = metodo.name_payment;

        elementosPagos.tituloModal.textContent = "Editar método de pago";

        limpiarMensajeFormulario(
            elementosPagos.mensajeFormulario
        );

        modalMetodoPago.show();
    }


    async function guardarMetodoPago(evento) {
        evento.preventDefault();

        const id = elementosPagos.id.value;

        const datos = {
            name_payment: elementosPagos.nombre.value.trim()
        };

        if (!datos.name_payment) return;

        elementosPagos.botonGuardar.disabled = true;
        elementosPagos.botonGuardar.textContent = "Guardando...";

        try {
            const resultado = await api(
                id ? `${API_METODOS_PAGO}/${id}` : API_METODOS_PAGO,
                {
                    method: id ? "PUT" : "POST",
                    body: JSON.stringify(datos)
                }
            );

            modalMetodoPago.hide();

            mostrarMensajeEn(
                elementosPagos.mensaje,
                resultado.mensaje
            );

            await cargarMetodosPago();

        } catch (error) {
            elementosPagos.mensajeFormulario.textContent = error.message;
            elementosPagos.mensajeFormulario.className = "small text-danger";

        } finally {
            elementosPagos.botonGuardar.disabled = false;
            elementosPagos.botonGuardar.textContent = "Guardar";
        }
    }


    async function cambiarEstadoMetodoPago(id) {
        const metodo = metodosPago.find(
            item => Number(item.id_payment_method) === Number(id)
        );

        if (!metodo) return;

        const nuevoEstado = metodo.status_payment === "AC" ? "IN" : "AC";
        const accion = nuevoEstado === "AC" ? "activar" : "desactivar";

        if (!window.confirm(
            `¿Deseas ${accion} el método de pago "${metodo.name_payment}"?`
        )) return;

        try {
            const resultado = await api(
                `${API_METODOS_PAGO}/${id}/estado`,
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        status_payment: nuevoEstado
                    })
                }
            );

            mostrarMensajeEn(
                elementosPagos.mensaje,
                resultado.mensaje
            );

            await cargarMetodosPago();

        } catch (error) {
            mostrarMensajeEn(
                elementosPagos.mensaje,
                error.message,
                "danger"
            );
        }
    }


    // =====================================================
    // 10. EVENTOS - ZONAS
    // =====================================================

    document.getElementById("btnNuevaZona")
        .addEventListener("click", abrirNuevaZona);

    elementos.formulario.addEventListener(
        "submit",
        guardarZona
    );

    elementos.tabla.addEventListener("click", evento => {
        const boton = evento.target.closest("button[data-accion]");

        if (!boton) return;

        if (boton.dataset.accion === "editar") {
            abrirEdicionZona(boton.dataset.id);
        }

        if (boton.dataset.accion === "estado") {
            cambiarEstadoZona(boton.dataset.id);
        }
    });


    // =====================================================
    // 11. EVENTOS - UNIDADES
    // =====================================================

    document.getElementById("btnNuevaUnidad")
        .addEventListener("click", abrirNuevaUnidad);

    elementosUnidades.formulario.addEventListener(
        "submit",
        guardarUnidad
    );

    elementosUnidades.tabla.addEventListener("click", evento => {
        const boton = evento.target.closest("button[data-accion]");

        if (!boton) return;

        if (boton.dataset.accion === "editar") {
            abrirEdicionUnidad(boton.dataset.id);
        }

        if (boton.dataset.accion === "estado") {
            cambiarEstadoUnidad(boton.dataset.id);
        }
    });


    // =====================================================
    // 12. EVENTOS - MÉTODOS DE PAGO
    // =====================================================

    document.getElementById("btnNuevoMetodoPago")
        .addEventListener("click", abrirNuevoMetodoPago);

    elementosPagos.formulario.addEventListener(
        "submit",
        guardarMetodoPago
    );

    elementosPagos.tabla.addEventListener("click", evento => {
        const boton = evento.target.closest("button[data-accion]");

        if (!boton) return;

        if (boton.dataset.accion === "editar") {
            abrirEdicionMetodoPago(boton.dataset.id);
        }

        if (boton.dataset.accion === "estado") {
            cambiarEstadoMetodoPago(boton.dataset.id);
        }
    });


    // =====================================================
    // 13. CARGA INICIAL
    // =====================================================

    cargarZonas();
    cargarUnidades();
    cargarMetodosPago();

})();
