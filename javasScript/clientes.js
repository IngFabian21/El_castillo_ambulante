
document.addEventListener("DOMContentLoaded", function () {

    // =====================================================
    // 1. ELEMENTOS Y CONFIGURACIÓN
    // =====================================================

    const API_CLIENTES = "http://localhost:3000/api/clientes";
    const API_PEDIDOS = "http://localhost:3000/api/pedidos";

    const buscarCliente = document.getElementById("buscarCliente");
    const tablaClientes = document.getElementById("tablaClientes");

    const formularioEditar = document.getElementById("formActualizarCliente");
    const modalEditarElemento = document.getElementById("modalActualizarCliente");

    const formularioAgregar = document.getElementById("formAddCliente");
    const modalAgregarElemento = document.getElementById("modalAddCliente");

    const selectorAnio = document.getElementById("anioEstClientes");
    const encabezadoEstadisticas = document.getElementById("encabezadoEstClientes");
    const tablaEstadisticas = document.getElementById("tablaEstClientes");
    const contenedorGrafico = document.getElementById("estClientes");

    const modalEditar = modalEditarElemento
        ? bootstrap.Modal.getOrCreateInstance(modalEditarElemento)
        : null;

    const modalAgregar = modalAgregarElemento
        ? bootstrap.Modal.getOrCreateInstance(modalAgregarElemento)
        : null;

    const meses = [
        "Enero", "Febrero", "Marzo", "Abril",
        "Mayo", "Junio", "Julio", "Agosto",
        "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];

    // Los clientes y pedidos ahora provienen de MySQL.
        let clientes = [];
        let pedidos = [];

        let graficoClientes = null;

    // =====================================================
    // 2. COMUNICACIÓN CON EL BACKEND
    // =====================================================

    async function solicitarAPI(url, opciones = {}) {

        if (!window.Auth || typeof Auth.obtenerToken !== "function") {
            throw new Error("No se encontró el sistema de autenticación.");
        }

        const token = Auth.obtenerToken();

        if (!token) {
            throw new Error("Tu sesión no está activa. Inicia sesión nuevamente.");
        }

        const respuesta = await fetch(url, {
            ...opciones,
            headers: {
                "Authorization": `Bearer ${token}`,
                ...(opciones.body ? {
                    "Content-Type": "application/json"
                } : {}),
                ...opciones.headers
            }
        });

        const resultado = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw new Error(
                resultado.mensaje || "Ocurrió un error al comunicarse con el servidor."
            );
        }

        return resultado;
    }

    // =====================================================
    // 3. FUNCIONES GENERALES
    // =====================================================

    function obtenerClientePorId(id) {
        return clientes.find(cliente =>
            String(cliente.id) === String(id)
        );
    }

    function obtenerTextoBusqueda() {
        return buscarCliente
            ? buscarCliente.value.trim().toLowerCase()
            : "";
    }

    function filtrarClientes() {

        const texto = obtenerTextoBusqueda();

        return clientes.filter(cliente => {

            const nombre = String(cliente.name_ctl || "").toLowerCase();
            const celular = String(cliente.phone || "").toLowerCase();
            const direccion = String(cliente.address_ctl || "").toLowerCase();

            return (
                nombre.includes(texto) ||
                celular.includes(texto) ||
                direccion.includes(texto)
            );
        });
    }

    function validarCampos(nombre, celular, direccion) {

        if (!nombre || !celular || !direccion) {
            alert("Completa todos los campos del cliente.");
            return false;
        }

        const numeroLimpio = celular.replace(/\D/g, "");

        if (numeroLimpio.length !== 10) {
            alert("El número celular debe contener 10 dígitos.");
            return false;
        }

        return true;
    }

    function celularDuplicado(celular, idExcluir = null) {

        const numeroLimpio = celular.replace(/\D/g, "");

        return clientes.some(cliente => {

            if (
                idExcluir !== null &&
                String(cliente.id) === String(idExcluir)
            ) {
                return false;
            }

            const celularExistente = String(cliente.phone || "")
                .replace(/\D/g, "");

            return celularExistente === numeroLimpio;
        });
    }

    // =====================================================
    // 4. CONSULTAR CLIENTES EN MYSQL
    // =====================================================

    async function cargarClientes() {

        if (!tablaClientes) return;

        tablaClientes.innerHTML = `
            <tr>
                <td colspan="5" class="text-center textSecondary">
                    Cargando clientes...
                </td>
            </tr>
        `;

        try {

            clientes = await solicitarAPI(API_CLIENTES);

            mostrarClientes();

            // Consultar los pedidos reales desde MySQL.
            try {
              pedidos = await solicitarAPI(API_PEDIDOS);
            } catch (error) {
              console.error(
                "Error al cargar pedidos para estadísticas:",
                error,
              );

              pedidos = [];

              if (contenedorGrafico) {
                contenedorGrafico.textContent =
                  "No se pudieron cargar los pedidos para las estadísticas.";
              }
            }

            // Actualizar estadísticas.
            if (selectorAnio) {
              cargarAnios();
            }

        } catch (error) {

            console.error("Error al cargar clientes:", error);

            tablaClientes.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center text-danger">
                        No se pudieron cargar los clientes.
                    </td>
                </tr>
            `;

            alert(error.message);
        }
    }

    // =====================================================
    // 5. MOSTRAR CLIENTES
    // =====================================================

    function mostrarClientes(lista = filtrarClientes()) {

        if (!tablaClientes) return;

        tablaClientes.innerHTML = "";

        if (lista.length === 0) {

            const fila = document.createElement("tr");
            const celda = document.createElement("td");

            celda.colSpan = 5;
            celda.className = "text-center textSecondary";
            celda.textContent = "No se encontraron clientes.";

            fila.appendChild(celda);
            tablaClientes.appendChild(fila);

            return;
        }

        lista.forEach(cliente => {

            const fila = document.createElement("tr");

            const estado = cliente.status_ctl === "AC"
                ? "Activo"
                : "Inactivo";

            const datos = [
                cliente.name_ctl || "",
                cliente.phone || "",
                cliente.address_ctl || "",
                estado
            ];

            datos.forEach(dato => {

                const celda = document.createElement("td");
                const texto = document.createElement("h6");

                texto.className = "textSecondary fw-semibold";
                texto.textContent = dato;

                celda.appendChild(texto);
                fila.appendChild(celda);
            });

            const celdaAcciones = document.createElement("td");
            const enlaceEditar = document.createElement("a");

            enlaceEditar.href = "#";
            enlaceEditar.className = "editarCliente";
            enlaceEditar.dataset.id = cliente.id;
            enlaceEditar.title = "Actualizar cliente";
            enlaceEditar.setAttribute("aria-label", "Actualizar cliente");

            const icono = document.createElement("i");
            icono.className = "bi bi-pencil-square";

            enlaceEditar.appendChild(icono);
            celdaAcciones.appendChild(enlaceEditar);
            fila.appendChild(celdaAcciones);

            tablaClientes.appendChild(fila);
        });
    }

    if (buscarCliente) {
        buscarCliente.addEventListener("input", function () {
            mostrarClientes();
        });
    }

    // =====================================================
    // 6. CARGAR CLIENTE EN EL MODAL DE EDICIÓN
    // =====================================================

    if (tablaClientes && modalEditar) {

        tablaClientes.addEventListener("click", function (evento) {

            const botonEditar = evento.target.closest(".editarCliente");

            if (!botonEditar) return;

            evento.preventDefault();

            const cliente = obtenerClientePorId(botonEditar.dataset.id);

            if (!cliente) {
                alert("No se encontró el cliente seleccionado.");
                return;
            }

            document.getElementById("idClienteEditar").value = cliente.id;

            document.getElementById("nombreClienteEditar").value =
                cliente.name_ctl || "";

            document.getElementById("celularClienteEditar").value =
                cliente.phone || "";

            document.getElementById("direccionClienteEditar").value =
                cliente.address_ctl || "";

            document.getElementById("estadoClienteEditar").value =
                cliente.status_ctl || "AC";

            modalEditar.show();
        });
    }

    // =====================================================
    // 7. ACTUALIZAR CLIENTE EN MYSQL
    // =====================================================

    if (formularioEditar) {

        formularioEditar.addEventListener("submit", async function (evento) {

            evento.preventDefault();

            const id = document.getElementById("idClienteEditar").value;

            const nombre = document.getElementById("nombreClienteEditar")
                .value.trim();

            const celular = document.getElementById("celularClienteEditar")
                .value.trim();

            const direccion = document.getElementById("direccionClienteEditar")
                .value.trim();

            const estado = document.getElementById("estadoClienteEditar").value;

            if (!validarCampos(nombre, celular, direccion)) return;

            const cliente = obtenerClientePorId(id);

            if (!cliente) {
                alert("No se encontró el cliente que deseas actualizar.");
                return;
            }

            if (celularDuplicado(celular, id)) {
                alert("Ya existe otro cliente registrado con ese número celular.");
                return;
            }

            const datosCliente = {
                name_ctl: nombre,
                phone: celular.replace(/\D/g, ""),
                address_ctl: direccion,
                status_ctl: estado
            };

            try {

                const resultado = await solicitarAPI(
                    `${API_CLIENTES}/${id}`,
                    {
                        method: "PUT",
                        body: JSON.stringify(datosCliente)
                    }
                );

                await cargarClientes();

                modalEditar.hide();

                alert(resultado.mensaje);

            } catch (error) {

                console.error("Error al actualizar cliente:", error);
                alert(error.message);
            }
        });
    }

    // =====================================================
    // 8. AGREGAR NUEVO CLIENTE EN MYSQL
    // =====================================================

    if (formularioAgregar) {

        formularioAgregar.addEventListener("submit", async function (evento) {

            evento.preventDefault();

            const campoNombre = document.getElementById("nombreNuevoCliente");
            const campoCelular = document.getElementById("celularNuevoCliente");
            const campoDireccion = document.getElementById("direccionNuevoCliente");

            if (!campoNombre || !campoCelular || !campoDireccion) {
                console.error("No se encontraron los campos para agregar clientes.");
                return;
            }

            const nombre = campoNombre.value.trim();
            const celular = campoCelular.value.trim();
            const direccion = campoDireccion.value.trim();

            if (!validarCampos(nombre, celular, direccion)) return;

            if (celularDuplicado(celular)) {
                alert("Ya existe un cliente registrado con ese número celular.");
                return;
            }

            const nuevoCliente = {
                name_ctl: nombre,
                phone: celular.replace(/\D/g, ""),
                address_ctl: direccion
            };

            try {

                const resultado = await solicitarAPI(
                    API_CLIENTES,
                    {
                        method: "POST",
                        body: JSON.stringify(nuevoCliente)
                    }
                );

                if (buscarCliente) {
                    buscarCliente.value = "";
                }

                await cargarClientes();

                formularioAgregar.reset();

                if (modalAgregar) {
                    modalAgregar.hide();
                }

                alert(resultado.mensaje);

            } catch (error) {

                console.error("Error al registrar cliente:", error);
                alert(error.message);
            }
        });
    }

    // =====================================================
    // 9. OBTENER AÑOS REGISTRADOS EN LOS PEDIDOS
    // =====================================================

    function obtenerAnioPedido(fecha) {

        if (!fecha) return null;

        const coincidencia = String(fecha).match(/^(\d{4})-(\d{1,2})/);

        return coincidencia ? Number(coincidencia[1]) : null;
    }

    function obtenerMesPedido(fecha) {

        if (!fecha) return null;

        const coincidencia = String(fecha).match(/^\d{4}-(\d{1,2})/);

        if (!coincidencia) return null;

        const mes = Number(coincidencia[1]) - 1;

        return mes >= 0 && mes <= 11 ? mes : null;
    }

    function cargarAnios() {
      if (!selectorAnio) return;

      const anios = [
        ...new Set(
          pedidos
            .map((pedido) => obtenerAnioPedido(pedido.date_ord))
            .filter((anio) => anio !== null),
        ),
      ].sort((a, b) => b - a);

      selectorAnio.innerHTML = "";

      if (anios.length === 0) {
        const opcion = document.createElement("option");

        opcion.value = "";
        opcion.textContent = "No hay años registrados";

        selectorAnio.appendChild(opcion);

        mostrarEstadisticas();

        return;
      }

      anios.forEach((anio) => {
        const opcion = document.createElement("option");

        opcion.value = anio;
        opcion.textContent = anio;

        selectorAnio.appendChild(opcion);
      });

      selectorAnio.value = anios[0];

      mostrarEstadisticas();
    }

    // =====================================================
    // 10. CALCULAR REFERENCIAS COMPRADAS POR CLIENTE Y MES
    // =====================================================

    function obtenerEstadisticas(anioSeleccionado) {
      const estadisticas = {};

      clientes.forEach((cliente) => {
        estadisticas[cliente.id] = Array(12).fill(0);
      });

      pedidos.forEach((pedido) => {
        const anio = obtenerAnioPedido(pedido.date_ord);
        const mes = obtenerMesPedido(pedido.date_ord);

        if (anio !== Number(anioSeleccionado) || mes === null) {
          return;
        }

        const clienteId = pedido.id_cliente;

        if (!Object.prototype.hasOwnProperty.call(estadisticas, clienteId)) {
          return;
        }

        // Los detalles vienen incluidos en cada pedido
        // desde la API de pedidos.
        const detalles = pedido.detalles || [];

        detalles.forEach((detalle) => {
          const cantidad = Number(detalle.lot) || 0;

          if (cantidad > 0) {
            estadisticas[clienteId][mes] += cantidad;
          }
        });
      });

      return estadisticas;
    }

    // =====================================================
    // 11. MOSTRAR TABLA Y GRÁFICA DE ESTADÍSTICAS
    // =====================================================

    function mostrarEstadisticas() {

        if (
            !selectorAnio ||
            !encabezadoEstadisticas ||
            !tablaEstadisticas ||
            !contenedorGrafico
        ) {
            return;
        }

        const anio = selectorAnio.value;

        encabezadoEstadisticas.innerHTML = "";
        tablaEstadisticas.innerHTML = "";
        contenedorGrafico.innerHTML = "";

        if (graficoClientes) {
            graficoClientes.destroy();
            graficoClientes = null;
        }

        if (!anio) {

            contenedorGrafico.textContent =
                "No hay pedidos registrados para consultar estadísticas.";

            return;
        }

        const estadisticas = obtenerEstadisticas(anio);

        const mesesConDatos = meses
            .map((nombre, indice) => ({
                nombre,
                indice
            }))
            .filter(mes =>
                clientes.some(cliente =>
                    estadisticas[cliente.id][mes.indice] > 0
                )
            );

        // ---------------------------------------------
        // ENCABEZADO
        // ---------------------------------------------

        const filaEncabezado = document.createElement("tr");

        const thMes = document.createElement("th");

        thMes.textContent = "Mes";

        filaEncabezado.appendChild(thMes);

        clientes.forEach(cliente => {

            const th = document.createElement("th");

            th.textContent = cliente.name_ctl;

            filaEncabezado.appendChild(th);
        });

        encabezadoEstadisticas.appendChild(filaEncabezado);

        // ---------------------------------------------
        // CUERPO DE LA TABLA
        // ---------------------------------------------

        if (mesesConDatos.length === 0) {

            const fila = document.createElement("tr");
            const celda = document.createElement("td");

            celda.colSpan = clientes.length + 1;

            celda.className = "text-center textSecondary";

            celda.textContent =
                `No hay referencias compradas registradas en ${anio}.`;

            fila.appendChild(celda);
            tablaEstadisticas.appendChild(fila);

            contenedorGrafico.textContent =
                `No hay referencias compradas registradas en ${anio}.`;

            return;
        }

        mesesConDatos.forEach(mes => {

            const fila = document.createElement("tr");

            const celdaMes = document.createElement("td");

            celdaMes.textContent = mes.nombre;

            fila.appendChild(celdaMes);

            clientes.forEach(cliente => {

                const celda = document.createElement("td");
                const texto = document.createElement("h6");

                texto.className = "textSecondary fw-semibold";

                texto.textContent =
                    estadisticas[cliente.id][mes.indice];

                celda.appendChild(texto);
                fila.appendChild(celda);
            });

            tablaEstadisticas.appendChild(fila);
        });

        // ---------------------------------------------
        // GRÁFICA
        // ---------------------------------------------

        if (typeof ApexCharts === "undefined") {

            contenedorGrafico.textContent =
                "No se pudo cargar ApexCharts para mostrar la gráfica.";

            console.error("ApexCharts no está disponible.");

            return;
        }

        const series = clientes.map(cliente => ({
            name: cliente.name_ctl,
            data: mesesConDatos.map(mes =>
                estadisticas[cliente.id][mes.indice]
            )
        }));

        const opciones = {

            series: series,

            chart: {
                type: "bar",
                height: 400,
                stacked: true,
                toolbar: {
                    show: true
                }
            },

            plotOptions: {
                bar: {
                    horizontal: true,
                    dataLabels: {
                        total: {
                            enabled: true,
                            style: {
                                fontSize: "13px",
                                fontWeight: 900
                            }
                        }
                    }
                }
            },

            dataLabels: {
                enabled: false
            },

            stroke: {
                width: 1,
                colors: ["#fff"]
            },

            title: {
                text: `Referencias compradas por cliente - ${anio}`
            },

            xaxis: {
                categories: mesesConDatos.map(mes => mes.nombre),
                title: {
                    text: "Cantidad de referencias compradas"
                }
            },

            legend: {
                position: "top",
                horizontalAlign: "left"
            },

            fill: {
                opacity: 1
            },

            noData: {
                text: "No hay datos disponibles"
            }
        };

        graficoClientes = new ApexCharts(
            contenedorGrafico,
            opciones
        );

        graficoClientes.render();
    }

    // =====================================================
    // 12. EVENTO DEL SELECTOR DE AÑO
    // =====================================================

    if (selectorAnio) {
        selectorAnio.addEventListener("change", mostrarEstadisticas);
    }

    // =====================================================
    // 13. INICIALIZAR MÓDULO
    // =====================================================

    cargarClientes();

});
