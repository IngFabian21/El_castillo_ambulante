/* =========================================================
   ESTADO LOCAL DEL MODULO PEDIDOS
   Los datos se alimentan exclusivamente desde la API/MySQL.
   No depende de datosFicticios.js.
   ========================================================= */

window.PedidosStore = {
  pedidos: [],
  detalles: [],
  clientes: [],
  referencias: [],

  obtenerPedido(id) {
    return this.pedidos.find((p) => Number(p.id) === Number(id));
  },

  obtenerDetallesPedido(idPedido) {
    return this.detalles.filter((d) => Number(d.id_order) === Number(idPedido));
  },

  obtenerReferencia(id) {
    return this.referencias.find((r) => Number(r.id) === Number(id));
  },

  nombreCliente(id) {
    const cliente = this.clientes.find((c) => Number(c.id) === Number(id));
    return cliente ? cliente.name_ctl : "Cliente no encontrado";
  },

  calcularTotalPedido(idPedido) {
    return this.obtenerDetallesPedido(idPedido).reduce((total, detalle) => {
      const referencia = this.obtenerReferencia(detalle.id_reference);
      const precio = Number(detalle.unit_price ?? referencia?.price ?? 0);
      return total + (Number(detalle.lot) || 0) * precio;
    }, 0);
  },

  formatoCOP(valor) {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0,
    }).format(Number(valor) || 0);
  },
};

/* =========================================================
   API DE REFERENCIAS
   Fuente única de referencias para todo pedidos.js
   ========================================================= */

window.ReferenciasAPI = (function () {
  const API_URL = "http://localhost:3000/api/referencias";

  let referencias = [];
  let cargadas = false;
  let solicitudCarga = null;

  async function solicitar(ruta = "", opciones = {}) {
    const token = Auth.obtenerToken();

    if (!token) {
      throw new Error("La sesión ha expirado. Inicia sesión nuevamente.");
    }

    const respuesta = await fetch(`${API_URL}${ruta}`, {
      ...opciones,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(opciones.headers || {}),
      },
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(
        resultado.mensaje ||
          resultado.error ||
          "No se pudo completar la operación.",
      );
    }

    return resultado;
  }

  async function cargar(forzar = false) {
    if (cargadas && !forzar) {
      return referencias;
    }

    if (solicitudCarga && !forzar) {
      return solicitudCarga;
    }

    solicitudCarga = (async function () {
      try {
        const resultado = await solicitar();

        referencias = Array.isArray(resultado)
          ? resultado
          : resultado.referencias || resultado.datos || resultado.data || [];

        PedidosStore.referencias.splice(
          0,
          PedidosStore.referencias.length,
          ...referencias,
        );

        cargadas = true;

        return referencias;
      } finally {
        solicitudCarga = null;
      }
    })();

    return solicitudCarga;
  }

  function obtener(id) {
    return referencias.find(
      (referencia) => Number(referencia.id) === Number(id),
    );
  }

  function listar() {
    return [...referencias];
  }

  function notificar() {
    document.dispatchEvent(new Event("referencias:actualizadas"));
  }

  async function crear(datos) {
    const resultado = await solicitar("", {
      method: "POST",
      body: JSON.stringify(datos),
    });

    await cargar(true);
    notificar();

    return resultado;
  }

  async function actualizar(id, datos) {
    const resultado = await solicitar(`/${id}`, {
      method: "PUT",
      body: JSON.stringify(datos),
    });

    await cargar(true);
    notificar();

    return resultado;
  }

  return {
    cargar,
    obtener,
    listar,
    crear,
    actualizar,
  };
})();

/* =========================================================
   API DE PEDIDOS
   ========================================================= */

window.PedidosAPI = (function () {
  const API_URL = "http://localhost:3000/api/pedidos";
  const CLIENTES_URL = "http://localhost:3000/api/clientes";

  async function solicitar(url, ruta = "", opciones = {}) {
    const token = Auth.obtenerToken();

    if (!token) {
      throw new Error("La sesión ha expirado. Inicia sesión nuevamente.");
    }

    const respuesta = await fetch(`${url}${ruta}`, {
      ...opciones,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(opciones.headers || {}),
      },
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(
        resultado.mensaje ||
          resultado.error ||
          "No se pudo completar la operación.",
      );
    }

    return resultado;
  }

  function obtenerLista(resultado, propiedades) {
    if (Array.isArray(resultado)) return resultado;

    for (const propiedad of propiedades) {
      if (Array.isArray(resultado?.[propiedad])) {
        return resultado[propiedad];
      }
    }

    return [];
  }

  async function cargar() {
    const [resultadoPedidos, resultadoClientes] = await Promise.all([
      solicitar(API_URL),
      solicitar(CLIENTES_URL),
    ]);

    const pedidos = obtenerLista(resultadoPedidos, [
      "pedidos",
      "datos",
      "data",
    ]);

    const clientes = obtenerLista(resultadoClientes, [
      "clientes",
      "datos",
      "data",
    ]);

    const referencias = await ReferenciasAPI.cargar(true);

    // Reemplazar el estado del módulo con los datos reales de MySQL.
    PedidosStore.pedidos.length = 0;
    PedidosStore.detalles.length = 0;
    PedidosStore.clientes.length = 0;
    PedidosStore.referencias.length = 0;

    PedidosStore.clientes.push(...clientes);
    PedidosStore.referencias.push(...referencias);

    pedidos.forEach((pedido) => {
      const pedidoNormalizado = {
        ...pedido,
        id: Number(pedido.id),
        id_cliente: Number(pedido.id_cliente),
        date_ord: String(pedido.date_ord).substring(0, 10),
      };

      PedidosStore.pedidos.push(pedidoNormalizado);

      (pedido.detalles || []).forEach((detalle) => {
        PedidosStore.detalles.push({
          ...detalle,
          id_order: Number(pedido.id),
          id_reference: Number(detalle.id_reference),
          lot: Number(detalle.lot),
          unit_price: Number(detalle.unit_price),
        });
      });
    });

    document.dispatchEvent(new Event("pedidos:actualizados"));

    return pedidos;
  }

  async function crear(datos) {
    return await solicitar(API_URL, "", {
      method: "POST",
      body: JSON.stringify(datos),
    });
  }

  async function actualizar(id, datos) {
    return await solicitar(API_URL, `/${id}`, {
      method: "PUT",
      body: JSON.stringify(datos),
    });
  }

  async function eliminar(id) {
    return await solicitar(API_URL, `/${id}`, {
      method: "DELETE",
    });
  }

  return {
    cargar,
    crear,
    actualizar,
    eliminar,
  };
})();

/* filtros y tabla pedidos incluido modal de detalles pedido*/
document.addEventListener("DOMContentLoaded", function () {
  const filtroFecha = document.getElementById("filtroFecha");
  const filtroCliente = document.getElementById("filtroCliente");
  const limpiarFiltros = document.getElementById("limpiarFiltros");

  const cuerpoTablaPedidos = document.getElementById("cuerpoTablaPedidos");

  const detalleReferenciasPedido = document.getElementById(
    "detalleReferenciasPedido",
  );

  const informacionPedido = document.getElementById("informacionPedido");

  // Cargar los clientes en el select desde la API.
  function cargarClientes() {
    filtroCliente.innerHTML = `
            <option value="">Todos los clientes</option>
        `;

    PedidosStore.clientes.forEach(function (cliente) {
      const opcion = document.createElement("option");

      opcion.value = cliente.id;
      opcion.textContent = cliente.name_ctl;

      filtroCliente.appendChild(opcion);
    });
  }

  // Convertir la fecha YYYY-MM-DD a DD-MM-YYYY.
  function formatearFecha(fecha) {
    if (!fecha) return "";

    const partes = fecha.split("-");

    return `${partes[2]}-${partes[1]}-${partes[0]}`;
  }

  // Contar las referencias distintas de un pedido.
  function contarReferencias(idPedido) {
    return PedidosStore.obtenerDetallesPedido(idPedido).length;
  }

  // Dibujar la tabla principal.
  function mostrarPedidos(listaPedidos) {
    cuerpoTablaPedidos.innerHTML = "";

    if (listaPedidos.length === 0) {
      cuerpoTablaPedidos.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center">
                        No se encontraron pedidos.
                    </td>
                </tr>
            `;

      return;
    }

    listaPedidos.forEach(function (pedido) {
      const cantidadReferencias = contarReferencias(pedido.id);
      const total = PedidosStore.calcularTotalPedido(pedido.id);

      const fila = document.createElement("tr");

      fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatearFecha(pedido.date_ord)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${PedidosStore.nombreCliente(pedido.id_cliente)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        <a href="#"
                           data-bs-toggle="modal"
                           data-bs-target="#modalMostrarPedido"
                           data-pedido-id="${pedido.id}">
                            ${cantidadReferencias} refs
                        </a>
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${PedidosStore.formatoCOP(total)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        <a href="#" class="editarPedido me-2"
                           data-pedido-id="${pedido.id}"
                           title="Editar pedido"
                           aria-label="Editar pedido">
                            <i class="bi bi-pencil-square"></i>
                        </a>

                        <a href="#" class="eliminarPedido"
                           data-pedido-id="${pedido.id}"
                           title="Eliminar pedido"
                           aria-label="Eliminar pedido">
                            <i class="bi bi-trash"></i>
                        </a>
                    </h6>
                </td>
            `;

      cuerpoTablaPedidos.appendChild(fila);
    });
  }

  // Mostrar el detalle de referencias en el modal.
  function mostrarDetallePedido(idPedido) {
    const pedido = PedidosStore.obtenerPedido(Number(idPedido));

    if (!pedido) return;

    const detalles = PedidosStore.obtenerDetallesPedido(pedido.id);

    informacionPedido.textContent =
      `Cliente: ${PedidosStore.nombreCliente(pedido.id_cliente)} | ` +
      `Fecha: ${formatearFecha(pedido.date_ord)}`;

    detalleReferenciasPedido.innerHTML = "";

    if (detalles.length === 0) {
      detalleReferenciasPedido.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center">
                        Este pedido no tiene referencias.
                    </td>
                </tr>
            `;

      return;
    }

    detalles.forEach(function (detalle) {
      const referencia = PedidosStore.obtenerReferencia(detalle.id_reference);

      const fila = document.createElement("tr");

      fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${
                          referencia
                            ? referencia.name_ref
                            : "Referencia no encontrada"
                        }
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${detalle.lot}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${PedidosStore.formatoCOP(
                          Number(
                            detalle.unit_price ??
                              (referencia ? referencia.price : 0),
                          ),
                        )}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${PedidosStore.formatoCOP(
                          Number(
                            detalle.unit_price ??
                              (referencia ? referencia.price : 0),
                          ) * Number(detalle.lot || 0),
                        )}
                    </h6>
                </td>
            `;

      detalleReferenciasPedido.appendChild(fila);
    });
  }

  // Buscar por fecha, cliente o ambos.
  function buscarPedidos() {
    const fecha = filtroFecha.value;
    const idCliente = filtroCliente.value;

    const pedidosFiltrados = PedidosStore.pedidos.filter(function (pedido) {
      const coincideFecha = !fecha || pedido.date_ord === fecha;

      const coincideCliente =
        !idCliente || pedido.id_cliente === Number(idCliente);

      return coincideFecha && coincideCliente;
    });

    mostrarPedidos(pedidosFiltrados);
  }

  // Acciones de la tabla: detalle, edición y eliminación.
  cuerpoTablaPedidos.addEventListener("click", async function (evento) {
    const enlace = evento.target.closest("[data-pedido-id]");

    if (!enlace) return;

    evento.preventDefault();

    const idPedido = Number(enlace.dataset.pedidoId);

    if (enlace.classList.contains("editarPedido")) {
      document.dispatchEvent(
        new CustomEvent("pedido:editar", {
          detail: { id: idPedido },
        }),
      );

      return;
    }

    if (enlace.classList.contains("eliminarPedido")) {
      const pedido = PedidosStore.obtenerPedido(idPedido);

      if (!pedido) return;
      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0);

      const fechaPedido = new Date(`${pedido.date_ord}T00:00:00`);

      if (fechaPedido < hoy) {
        alert("No se pueden eliminar pedidos de fechas anteriores a hoy.");
        return;
      }

      if (
        !confirm(
          `¿Deseas eliminar el pedido #${idPedido} y todos sus detalles?`,
        )
      )
        return;

      try {
        await PedidosAPI.eliminar(idPedido);

        await PedidosAPI.cargar();

        alert("Pedido eliminado correctamente.");
      } catch (error) {
        alert(error.message);
      }

      return;
    }

    if (
      enlace.hasAttribute("data-bs-toggle") &&
      enlace.getAttribute("data-bs-target") === "#modalMostrarPedido"
    ) {
      mostrarDetallePedido(idPedido);
    }
  });

  // Permite refrescar la tabla desde otros bloques del archivo.
  document.addEventListener("pedidos:actualizados", buscarPedidos);

  // Eventos de los filtros.
  filtroFecha.addEventListener("change", buscarPedidos);
  filtroCliente.addEventListener("change", buscarPedidos);

  // Limpiar los filtros.
  limpiarFiltros.addEventListener("click", function () {
    filtroFecha.value = "";
    filtroCliente.value = "";

    buscarPedidos();
  });

  // Inicializar.
  (async function () {
    try {
      await PedidosAPI.cargar();

      cargarClientes();
      mostrarPedidos(PedidosStore.pedidos);
    } catch (error) {
      console.error("Error al cargar pedidos:", error);

      cuerpoTablaPedidos.innerHTML = `
            <tr>
                <td colspan="5" class="text-center text-danger">
                    No se pudieron cargar los pedidos.
                </td>
            </tr>
        `;
    }
  })();
});

/*modal para agregar un pedido*/

document.addEventListener("DOMContentLoaded", function () {
  // =========================================
  // 1. ELEMENTOS DEL HTML
  // =========================================

  const nCliente = document.getElementById("nCliente");
  const fechaPedido = document.getElementById("fecha");

  const btnConfirmarCliente = document.getElementById("btnConfirmarCliente");

  const seccionReferencias = document.getElementById("seccionReferencias");

  const contenedorReferencias = document.getElementById(
    "contenedorReferencias",
  );

  const btnAgregarReferencia = document.getElementById("btnAgregarReferencia");

  const btnConfirmarPedido = document.getElementById("btnConfirmarPedido");

  const totalPedido = document.getElementById("totalPedido");
  const mensajePedido = document.getElementById("mensajePedido");
  const modalElemento = document.getElementById("modalAddPedido");

  if (
    !nCliente ||
    !fechaPedido ||
    !btnConfirmarCliente ||
    !seccionReferencias ||
    !contenedorReferencias ||
    !btnAgregarReferencia ||
    !btnConfirmarPedido ||
    !totalPedido ||
    !mensajePedido ||
    !modalElemento
  ) {
    console.error(
      "No se encontraron todos los elementos del modal de pedidos.",
    );
    return;
  }

  let clienteConfirmado = false;

  const ahora = new Date();

  fechaPedido.min =
    `${ahora.getFullYear()}-` +
    `${String(ahora.getMonth() + 1).padStart(2, "0")}-` +
    `${String(ahora.getDate()).padStart(2, "0")}`;

  // =========================================
  // 2. MOSTRAR MENSAJES
  // =========================================

  function mostrarMensaje(texto, tipo = "danger") {
    mensajePedido.textContent = texto;
    mensajePedido.className = `px-3 text-${tipo}`;
  }

  // =========================================
  // 3. CARGAR CLIENTES ACTIVOS
  // =========================================

  async function cargarClientesNuevoPedido() {
    try {
      const token = Auth.obtenerToken();

      if (!token) {
        throw new Error("La sesión ha expirado. Inicia sesión nuevamente.");
      }

      const respuesta = await fetch("http://localhost:3000/api/clientes", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const resultado = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          resultado.mensaje ||
            resultado.error ||
            "No se pudieron cargar los clientes.",
        );
      }

      // Aceptar las diferentes estructuras de respuesta de la API.
      const clientesDB = Array.isArray(resultado)
        ? resultado
        : resultado.clientes || resultado.datos || resultado.data || [];

      if (!Array.isArray(clientesDB)) {
        throw new Error("La respuesta de clientes no tiene un formato válido.");
      }

      // Actualizar el arreglo compartido con los clientes reales.
      PedidosStore.clientes.splice(
        0,
        PedidosStore.clientes.length,
        ...clientesDB,
      );

      // Limpiar el select.
      nCliente.innerHTML = "";

      const opcionInicial = document.createElement("option");
      opcionInicial.value = "";
      opcionInicial.textContent = "Seleccione un cliente";

      nCliente.appendChild(opcionInicial);

      // Agregar únicamente clientes activos.
      PedidosStore.clientes
        .filter((cliente) => cliente.status_ctl === "AC")
        .forEach((cliente) => {
          const opcion = document.createElement("option");

          opcion.value = cliente.id;
          opcion.textContent = cliente.name_ctl;

          nCliente.appendChild(opcion);
        });

      if (nCliente.options.length === 1) {
        mostrarMensaje("No hay clientes activos registrados.");
      }
    } catch (error) {
      console.error("Error cargando clientes para pedidos:", error);

      nCliente.innerHTML = `
            <option value="">No se pudieron cargar los clientes</option>
        `;

      mostrarMensaje(error.message);
    }
  }

  // =========================================
  // 4. CONFIRMAR CLIENTE Y FECHA
  // =========================================

  btnConfirmarCliente.addEventListener("click", async function () {
    const idCliente = nCliente.value;
    const fecha = fechaPedido.value;

    if (!idCliente || !fecha) {
      clienteConfirmado = false;
      seccionReferencias.hidden = true;

      mostrarMensaje("Selecciona un cliente y una fecha antes de continuar.");

      return;
    }

    const hoyLocal = new Date();
    hoyLocal.setHours(0, 0, 0, 0);

    const fechaSeleccionada = new Date(`${fecha}T00:00:00`);

    if (
      Number.isNaN(fechaSeleccionada.getTime()) ||
      fechaSeleccionada < hoyLocal
    ) {
      clienteConfirmado = false;
      seccionReferencias.hidden = true;
      btnConfirmarPedido.disabled = true;

      mostrarMensaje("La fecha del pedido debe ser hoy o una fecha futura.");

      return;
    }

    const clienteExiste = PedidosStore.clientes.some(
      (cliente) =>
        String(cliente.id) === String(idCliente) && cliente.status_ctl === "AC",
    );

    if (!clienteExiste) {
      clienteConfirmado = false;
      seccionReferencias.hidden = true;

      mostrarMensaje("El cliente seleccionado no está activo.");

      return;
    }

    try {
      await ReferenciasAPI.cargar();

      clienteConfirmado = true;
      seccionReferencias.hidden = false;
      btnConfirmarPedido.disabled = false;

      if (contenedorReferencias.children.length === 0) {
        agregarFilaReferencia();
      }

      mostrarMensaje(
        "Cliente y fecha confirmados. Ahora agrega las referencias.",
        "success",
      );
    } catch (error) {
      clienteConfirmado = false;
      seccionReferencias.hidden = true;
      btnConfirmarPedido.disabled = true;

      mostrarMensaje(error.message);
    }
  });

  // Si se cambia el cliente o la fecha, hay que confirmar de nuevo.
  nCliente.addEventListener("change", invalidarConfirmacion);
  fechaPedido.addEventListener("change", invalidarConfirmacion);

  function invalidarConfirmacion() {
    clienteConfirmado = false;
    seccionReferencias.hidden = true;
    btnConfirmarPedido.disabled = true;

    mostrarMensaje("Confirma nuevamente el cliente y la fecha.", "warning");
  }

  // =========================================
  // 5. AGREGAR FILA DE REFERENCIA
  // =========================================

  function agregarFilaReferencia() {
    if (!clienteConfirmado) {
      mostrarMensaje("Primero confirma el cliente y la fecha.");

      return;
    }

    const referenciasActivas = ReferenciasAPI.listar().filter(
      (referencia) => referencia.status_ref === "AC",
    );

    if (referenciasActivas.length === 0) {
      mostrarMensaje("No hay referencias activas disponibles.");

      return;
    }

    const fila = document.createElement("div");

    fila.className = "row g-2 align-items-end p-3 border-bottom";

    fila.innerHTML = `
        <div class="col-md-4">
            <label class="form-label textSecondary fw-semibold">
                Referencia
            </label>

            <select class="form-select selectorReferencia">
                <option value="">Seleccione una referencia</option>
            </select>
        </div>

        <div class="col-md-2">
            <label class="form-label textSecondary fw-semibold">
                Cantidad
            </label>

            <input type="number"
                class="form-control cantidadReferencia"
                min="1" step="1" value="1">
        </div>

        <div class="col-md-2">
            <label class="form-label textSecondary fw-semibold">
                Precio
            </label>

            <input type="text"
                class="form-control precioReferencia"
                value="$0" disabled>
        </div>

        <div class="col-md-2">
            <label class="form-label textSecondary fw-semibold">
                Subtotal
            </label>

            <input type="text"
                class="form-control subtotalReferencia"
                value="$0" disabled>
        </div>

        <div class="col-md-2">
            <button type="button"
                class="btn btn-success textMain fw-semibold btnGeneric eliminarFila w-100"
                aria-label="Eliminar referencia"
                title="Eliminar referencia">
                <i class="bi bi-trash3-fill"></i>
            </button>
        </div>
    `;

    const selector = fila.querySelector(".selectorReferencia");
    const cantidad = fila.querySelector(".cantidadReferencia");

    referenciasActivas.forEach((referencia) => {
      const opcion = document.createElement("option");

      opcion.value = referencia.id;
      opcion.textContent = referencia.name_ref;

      selector.appendChild(opcion);
    });

    selector.addEventListener("change", actualizarTotales);
    cantidad.addEventListener("input", actualizarTotales);

    fila.querySelector(".eliminarFila").addEventListener("click", function () {
      fila.remove();
      actualizarTotales();
    });

    contenedorReferencias.appendChild(fila);

    actualizarTotales();
  }

  btnAgregarReferencia.addEventListener("click", agregarFilaReferencia);

  // =========================================
  // 6. CALCULAR PRECIOS Y TOTAL
  // =========================================

  function formatoMoneda(valor) {
    if (typeof formatoCOP === "function") {
      return PedidosStore.formatoCOP(valor);
    }

    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0,
    }).format(valor);
  }

  function actualizarTotales() {
    let total = 0;

    const filas = contenedorReferencias.querySelectorAll(
      ".row.g-2.align-items-end",
    );

    filas.forEach((fila) => {
      const selector = fila.querySelector(".selectorReferencia");

      const campoCantidad = fila.querySelector(".cantidadReferencia");

      const idReferencia = selector.value;
      const cantidad = Number(campoCantidad.value);

      const referencia = ReferenciasAPI.obtener(idReferencia);

      const precio = referencia ? Number(referencia.price) : 0;

      const subtotal =
        referencia &&
        Number.isFinite(cantidad) &&
        Number.isInteger(cantidad) &&
        cantidad > 0
          ? precio * cantidad
          : 0;

      fila.querySelector(".precioReferencia").value = formatoMoneda(precio);

      fila.querySelector(".subtotalReferencia").value = formatoMoneda(subtotal);

      total += subtotal;
    });

    totalPedido.textContent = formatoMoneda(total);
  }
  // =========================================
  // 7. CONFIRMAR Y GUARDAR PEDIDO
  // =========================================
  btnConfirmarPedido.addEventListener("click", async function () {
    const idCliente = nCliente.value;
    const fecha = fechaPedido.value;

    if (!clienteConfirmado || !idCliente || !fecha) {
      mostrarMensaje("Confirma primero el cliente y la fecha.");
      return;
    }

    const hoyValidacion = new Date();
    hoyValidacion.setHours(0, 0, 0, 0);

    if (new Date(`${fecha}T00:00:00`) < hoyValidacion) {
      mostrarMensaje(
        "No puedes registrar pedidos con fechas anteriores a hoy.",
      );
      return;
    }

    const cliente = PedidosStore.clientes.find(
      (c) => String(c.id) === String(idCliente) && c.status_ctl === "AC",
    );

    if (!cliente) {
      mostrarMensaje("El cliente seleccionado no es válido.");
      return;
    }

    const filas = [
      ...contenedorReferencias.querySelectorAll(".row.g-2.align-items-end"),
    ];

    if (filas.length === 0) {
      mostrarMensaje("Agrega al menos una referencia al pedido.");
      return;
    }

    const detallesNuevos = [];

    for (const fila of filas) {
      const idReferencia = fila.querySelector(".selectorReferencia").value;

      const cantidad = Number(fila.querySelector(".cantidadReferencia").value);

      const referencia = ReferenciasAPI.obtener(idReferencia);

      if (!referencia || referencia.status_ref !== "AC") {
        mostrarMensaje("La referencia seleccionada no está activa.");
        return;
      }
      if (!referencia || !Number.isInteger(cantidad) || cantidad <= 0) {
        mostrarMensaje(
          "Selecciona una referencia activa y una cantidad válida en cada fila.",
        );
        return;
      }

      // Evitar referencias repetidas en el mismo pedido.
      const yaExiste = detallesNuevos.some(
        (detalle) => String(detalle.id_reference) === String(idReferencia),
      );

      if (yaExiste) {
        mostrarMensaje(
          "No repitas una referencia. Aumenta su cantidad en la fila existente.",
        );
        return;
      }

      detallesNuevos.push({
        id_reference: Number(idReferencia),
        lot: cantidad,
        unit_price: Number(referencia.price),
      });
    }

    // Generar un ID único para el pedido.

    // Guardar el pedido.
    const nuevoPedido = {
      id_cliente: Number(cliente.id),
      date_ord: fecha,
      detalles: detallesNuevos,
    };
    try {
      btnConfirmarPedido.disabled = true;
      mostrarMensaje("Guardando pedido...", "secondary");

      await PedidosAPI.crear(nuevoPedido);

      await PedidosAPI.cargar();

      formularioLimpiar();

      const modal = bootstrap.Modal.getInstance(modalElemento);

      if (modal) {
        modal.hide();
      } else {
        bootstrap.Modal.getOrCreateInstance(modalElemento).hide();
      }

      mostrarMensaje("Pedido agregado correctamente.", "success");
    } catch (error) {
      mostrarMensaje(error.message);
    } finally {
      btnConfirmarPedido.disabled = false;
    }
  });

  // =========================================
  // 8. LIMPIAR EL MODAL
  // =========================================

  function formularioLimpiar() {
    nCliente.value = "";
    fechaPedido.value = "";

    contenedorReferencias.innerHTML = "";
    seccionReferencias.hidden = true;

    totalPedido.textContent = formatoMoneda(0);

    clienteConfirmado = false;
    btnConfirmarPedido.disabled = true;
  }

  // =========================================
  // 9. INICIALIZAR
  // =========================================

  btnConfirmarPedido.disabled = true;

  cargarClientesNuevoPedido();

  // Limpiar al cerrar el modal.
  modalElemento.addEventListener("hidden.bs.modal", function () {
    formularioLimpiar();
    mensajePedido.textContent = "";
    mensajePedido.className = "px-3";
  });
});

/*ESTADÍSTICAS DE PEDIDOS: TABLA Y GRÁFICO*/

document.addEventListener("DOMContentLoaded", function () {
  /* =============================================
       1. ELEMENTOS DEL HTML
    ============================================= */

  const selectorAnio = document.getElementById("filtroAnioPedidos");
  const encabezadoTabla = document.getElementById(
    "encabezadoReferenciasPedidos",
  );
  const cuerpoTabla = document.getElementById("tablaReferenciasPedidos");
  const elementoGrafico = document.querySelector("#estPedidos");

  // Comprobar que existan los elementos necesarios.
  if (!selectorAnio || !encabezadoTabla || !cuerpoTabla) {
    return;
  }

  /* =============================================
       2. MESES DEL AÑO
    ============================================= */

  const meses = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
  ];

  /* =============================================
       3. CONFIGURACIÓN DEL GRÁFICO
    ============================================= */

  let chart = null;

  if (elementoGrafico && typeof ApexCharts !== "undefined") {
    const opcionesGrafico = {
      series: [],

      chart: {
        type: "bar",
        height: 350,
        stacked: true,
      },

      plotOptions: {
        bar: {
          horizontal: true,
          dataLabels: {
            total: {
              enabled: true,
              offsetX: 0,
              style: {
                fontSize: "13px",
                fontWeight: 900,
              },
            },
          },
        },
      },

      stroke: {
        width: 1,
        colors: ["#fff"],
      },

      title: {
        text: "Ventas mensuales por referencia",
      },

      xaxis: {
        categories: [],
      },

      yaxis: {
        title: {
          text: undefined,
        },
      },

      fill: {
        opacity: 1,
      },

      legend: {
        position: "top",
        horizontalAlign: "left",
        offsetX: 40,
      },

      noData: {
        text: "No hay ventas para mostrar",
      },
    };

    chart = new ApexCharts(elementoGrafico, opcionesGrafico);
    chart.render();
  }

  /* =============================================
       4. CARGAR LOS AÑOS DISPONIBLES
    ============================================= */

  const anios = [
    ...new Set(
      PedidosStore.pedidos.map((pedido) =>
        String(pedido.date_ord).substring(0, 4),
      ),
    ),
  ].sort((a, b) => Number(b) - Number(a));

  selectorAnio.innerHTML = anios
    .map(
      (anio) => `
        <option value="${anio}">${anio}</option>
    `,
    )
    .join("");

  /* =============================================
       5. FUNCIÓN PRINCIPAL DE ESTADÍSTICAS
    ============================================= */

  function cargarEstadisticasPedidos() {
    const anioSeleccionado = selectorAnio.value;

    // Filtrar todos los pedidos del año seleccionado.
    const pedidosAnio = PedidosStore.pedidos.filter(
      (pedido) => String(pedido.date_ord).substring(0, 4) === anioSeleccionado,
    );

    // Identificar las referencias que tuvieron ventas.
    const idsReferenciasVendidas = new Set();

    pedidosAnio.forEach((pedido) => {
      const detallesPedido = PedidosStore.detalles.filter(
        (detalle) => String(detalle.id_order) === String(pedido.id),
      );

      detallesPedido.forEach((detalle) => {
        idsReferenciasVendidas.add(String(detalle.id_reference));
      });
    });

    const referenciasVendidas = PedidosStore.referencias.filter((referencia) =>
      idsReferenciasVendidas.has(String(referencia.id)),
    );

    /* =============================================
           6. CREAR ENCABEZADOS DE LA TABLA
        ============================================= */

    encabezadoTabla.innerHTML = `
            <tr>
                <th>
                    <h6 class="textSecondary fw-semibold">Mes</h6>
                </th>

                ${referenciasVendidas
                  .map(
                    (referencia) => `
                    <th>
                        <h6 class="textSecondary fw-semibold">
                            ${referencia.name_ref}
                        </h6>
                    </th>
                `,
                  )
                  .join("")}
            </tr>
        `;

    /* =============================================
           7. PREPARAR LAS VENTAS DE LOS 12 MESES
        ============================================= */

    const ventasPorMes = Array.from({ length: 12 }, () => ({}));

    // Sumar las unidades de cada referencia por mes.
    pedidosAnio.forEach((pedido) => {
      const mes = Number(String(pedido.date_ord).substring(5, 7)) - 1;

      // Evitar fechas con meses inválidos.
      if (mes < 0 || mes > 11) return;

      const detallesPedido = PedidosStore.detalles.filter(
        (detalle) => String(detalle.id_order) === String(pedido.id),
      );

      detallesPedido.forEach((detalle) => {
        const idReferencia = String(detalle.id_reference);
        const cantidad = Number(detalle.lot) || 0;

        ventasPorMes[mes][idReferencia] =
          (ventasPorMes[mes][idReferencia] || 0) + cantidad;
      });
    });

    /* =============================================
           8. IDENTIFICAR TODOS LOS MESES CON VENTAS
        ============================================= */

    const mesesConVentas = ventasPorMes
      .map((ventas, indice) => ({
        nombre: meses[indice],
        ventas: ventas,
      }))
      .filter((mes) =>
        referenciasVendidas.some(
          (referencia) => (mes.ventas[String(referencia.id)] || 0) > 0,
        ),
      );

    /* =============================================
           9. ACTUALIZAR LA TABLA
        ============================================= */

    cuerpoTabla.innerHTML = mesesConVentas
      .map(
        (mes) => `
            <tr>
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${mes.nombre}
                    </h6>
                </td>

                ${referenciasVendidas
                  .map(
                    (referencia) => `
                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${mes.ventas[String(referencia.id)] || 0}
                        </h6>
                    </td>
                `,
                  )
                  .join("")}
            </tr>
        `,
      )
      .join("");

    // Mensaje cuando no existen ventas.
    if (mesesConVentas.length === 0) {
      cuerpoTabla.innerHTML = `
                <tr>
                    <td colspan="${referenciasVendidas.length + 1}">
                        No hay ventas registradas para este año.
                    </td>
                </tr>
            `;
    }

    /* =============================================
           10. PREPARAR LAS SERIES DEL GRÁFICO
        ============================================= */

    const seriesGrafico = referenciasVendidas.map((referencia) => ({
      name: referencia.name_ref,

      data: mesesConVentas.map((mes) => mes.ventas[String(referencia.id)] || 0),
    }));

    /* =============================================
           11. ACTUALIZAR EL GRÁFICO
        ============================================= */

    if (chart) {
      chart.updateOptions({
        xaxis: {
          categories: mesesConVentas.map((mes) => mes.nombre),
        },
      });

      chart.updateSeries(seriesGrafico);
    }
  }

  /* =============================================
       12. EVENTOS
    ============================================= */

  // Actualizar tabla y gráfico al cambiar el año.
  selectorAnio.addEventListener("change", cargarEstadisticasPedidos);

  document.addEventListener("pedidos:actualizados", function () {
    const aniosActualizados = [
      ...new Set(
        PedidosStore.pedidos.map((p) => String(p.date_ord).slice(0, 4)),
      ),
    ].sort((a, b) => Number(b) - Number(a));

    const anioActual = selectorAnio.value;

    selectorAnio.innerHTML = aniosActualizados
      .map(
        (anio) => `
            <option value="${anio}">${anio}</option>
        `,
      )
      .join("");

    selectorAnio.value = aniosActualizados.includes(anioActual)
      ? anioActual
      : aniosActualizados[0] || "";

    cargarEstadisticasPedidos();
  });

  // Cargar las estadísticas inicialmente.
  cargarEstadisticasPedidos();
});

/*Generacion de pedidos diario PDF*/
document.addEventListener("DOMContentLoaded", function () {
  const selectorFecha = document.getElementById("fechaGenerarPedido");
  const btnGenerarPDF = document.getElementById("btnGenerarPDF");
  const mensaje = document.getElementById("mensajeReporte");

  if (!selectorFecha || !btnGenerarPDF) return;

  btnGenerarPDF.addEventListener("click", generarPDF);

  function generarPDF() {
    const fecha = selectorFecha.value;

    if (!fecha) {
      mostrarMensaje("Selecciona una fecha para generar el reporte.");
      return;
    }

    if (!window.jspdf || !window.jspdf.jsPDF) {
      mostrarMensaje("No se pudo cargar la librería para generar el PDF.");
      return;
    }

    // Buscar los pedidos de la fecha seleccionada.
    const pedidosFecha = PedidosStore.pedidos.filter(
      (pedido) => String(pedido.date_ord).substring(0, 10) === fecha,
    );

    // Preparar el total de cada referencia por cliente.
    const referencias = [...PedidosStore.referencias];
    const cantidades = {};

    PedidosStore.clientes.forEach((cliente) => {
      cantidades[cliente.id] = {};

      referencias.forEach((referencia) => {
        cantidades[cliente.id][referencia.id] = 0;
      });
    });

    pedidosFecha.forEach((pedido) => {
      const detalles = PedidosStore.detalles.filter(
        (detalle) => Number(detalle.id_order) === Number(pedido.id),
      );

      detalles.forEach((detalle) => {
        const idCliente = Number(pedido.id_cliente);
        const idReferencia = Number(detalle.id_reference);
        const cantidad = Number(detalle.lot) || 0;

        if (
          cantidades[idCliente] &&
          Object.prototype.hasOwnProperty.call(
            cantidades[idCliente],
            idReferencia,
          )
        ) {
          cantidades[idCliente][idReferencia] += cantidad;
        }
      });
    });

    // Crear las columnas y filas del PDF.
    const encabezados = [
      "CLIENTE",
      ...referencias.map((referencia) => referencia.name_ref),
      "TOTAL",
    ];

    const filas = PedidosStore.clientes.map((cliente) => {
      const totalCliente = referencias.reduce(
        (total, referencia) => total + cantidades[cliente.id][referencia.id],
        0,
      );

      return [
        cliente.name_ctl,
        ...referencias.map(
          (referencia) => cantidades[cliente.id][referencia.id] || "",
        ),
        totalCliente || "",
      ];
    });

    // Calcular totales por referencia.
    const totales = referencias.map((referencia) =>
      PedidosStore.clientes.reduce(
        (total, cliente) => total + cantidades[cliente.id][referencia.id],
        0,
      ),
    );

    const totalGeneral = totales.reduce(
      (total, cantidad) => total + cantidad,
      0,
    );

    filas.push(["TOTAL", ...totales, totalGeneral]);

    // Crear el documento PDF en orientación horizontal.
    const { jsPDF } = window.jspdf;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const [anio, mes, dia] = fecha.split("-");
    const fechaTexto = `${dia}/${mes}/${anio}`;

    // Encabezado del documento.
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("REPORTE DIARIO DE PEDIDOS", 148.5, 13, {
      align: "center",
    });

    doc.setFontSize(10);
    doc.text(`Fecha: ${fechaTexto}`, 148.5, 20, {
      align: "center",
    });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Pedidos registrados: ${pedidosFecha.length}`, 7, 25);

    // Dibujar la tabla directamente en el PDF.
    doc.autoTable({
      head: [encabezados],
      body: filas,
      startY: 29,
      theme: "grid",

      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 2,
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        textColor: [0, 0, 0],
        halign: "center",
        valign: "middle",
      },

      headStyles: {
        fillColor: [0, 174, 220],
        textColor: [0, 0, 0],
        fontStyle: "bold",
      },

      columnStyles: {
        0: {
          halign: "left",
          cellWidth: 48,
        },
      },

      alternateRowStyles: {
        fillColor: [220, 234, 245],
      },

      didParseCell: function (data) {
        if (data.section === "body" && data.row.index === filas.length - 1) {
          data.cell.styles.fillColor = [245, 231, 178];
          data.cell.styles.fontStyle = "bold";
        }
      },

      margin: {
        top: 29,
        right: 7,
        bottom: 10,
        left: 7,
      },
    });

    // Descargar una sola vez y mostrar el mismo PDF mediante una URL temporal.
    const nombreArchivo = `reporte_pedidos_${fecha}.pdf`;
    const blobPDF = doc.output("blob");
    const urlPDF = URL.createObjectURL(blobPDF);
    const visorPDF = document.getElementById("visorPDF");

    if (visorPDF) visorPDF.src = urlPDF;

    doc.save(nombreArchivo);

    mostrarMensaje("El PDF se generó correctamente y se descargó.");
  }

  function mostrarMensaje(texto) {
    if (mensaje) {
      mensaje.textContent = texto;
    }
  }
});

/* =========================================================
   GESTIÓN Y BÚSQUEDA DINÁMICA DE REFERENCIAS
   ========================================================= */

document.addEventListener("DOMContentLoaded", async function () {
  const buscarReferencia = document.getElementById("buscarReferencia");
  const tablaReferencias = document.getElementById("tablaReferencias");
  const formulario = document.getElementById("formActualizarReferencia");
  const modalElemento = document.getElementById("modalActualizarReferencia");

  if (!buscarReferencia || !tablaReferencias || !formulario || !modalElemento) {
    return;
  }

  const modalReferencia = bootstrap.Modal.getOrCreateInstance(modalElemento);

  function escaparHTML(texto) {
    return String(texto).replace(
      /[&<>"']/g,
      (caracter) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[caracter],
    );
  }

  function mostrarReferencias(lista) {
    tablaReferencias.innerHTML = "";

    if (lista.length === 0) {
      tablaReferencias.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center textSecondary">
                        No se encontraron referencias.
                    </td>
                </tr>
            `;
      return;
    }

    lista.forEach((referencia) => {
      const fila = document.createElement("tr");

      fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escaparHTML(referencia.name_ref)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${Number(referencia.price).toLocaleString("es-CO", {
                          style: "currency",
                          currency: "COP",
                          maximumFractionDigits: 0,
                        })}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${referencia.status_ref === "AC" ? "Activo" : "Inactivo"}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        <a href="#"
                           class="editarReferencia"
                           data-id="${referencia.id}"
                           title="Actualizar referencia"
                           aria-label="Actualizar referencia">
                            <i class="bi bi-pencil-square"></i>
                        </a>
                    </h6>
                </td>
            `;

      tablaReferencias.appendChild(fila);
    });
  }

  function filtrarReferencias() {
    const texto = buscarReferencia.value.trim().toLowerCase();

    const lista = ReferenciasAPI.listar().filter((referencia) =>
      referencia.name_ref.toLowerCase().includes(texto),
    );

    mostrarReferencias(lista);
  }

  try {
    await ReferenciasAPI.cargar(true);
    filtrarReferencias();
  } catch (error) {
    console.error("Error al cargar referencias:", error);

    tablaReferencias.innerHTML = `
            <tr>
                <td colspan="4" class="text-center text-danger">
                    No se pudieron cargar las referencias.
                </td>
            </tr>
        `;
  }

  buscarReferencia.addEventListener("input", filtrarReferencias);

  document.addEventListener("referencias:actualizadas", filtrarReferencias);

  tablaReferencias.addEventListener("click", function (evento) {
    const botonEditar = evento.target.closest(".editarReferencia");

    if (!botonEditar) return;

    evento.preventDefault();

    const referencia = ReferenciasAPI.obtener(botonEditar.dataset.id);

    if (!referencia) return;

    document.getElementById("idReferenciaEditar").value = referencia.id;
    document.getElementById("nombreReferenciaEditar").value =
      referencia.name_ref;
    document.getElementById("precioReferenciaEditar").value = referencia.price;
    document.getElementById("estadoReferenciaEditar").value =
      referencia.status_ref;

    document.getElementById("mensajeActualizarReferencia").textContent = "";

    modalReferencia.show();
  });

  formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    const id = Number(document.getElementById("idReferenciaEditar").value);
    const nombre = document
      .getElementById("nombreReferenciaEditar")
      .value.trim();
    const precio = Number(
      document.getElementById("precioReferenciaEditar").value,
    );
    const estado = document.getElementById("estadoReferenciaEditar").value;

    const mensaje = document.getElementById("mensajeActualizarReferencia");

    if (!nombre || !Number.isFinite(precio) || precio <= 0) {
      mensaje.textContent = "Ingresa un nombre y un precio mayor que cero.";
      mensaje.className = "text-danger mb-3";
      return;
    }

    if (!["AC", "IN"].includes(estado)) {
      mensaje.textContent = "Selecciona un estado válido.";
      mensaje.className = "text-danger mb-3";
      return;
    }

    try {
      mensaje.textContent = "Actualizando referencia...";
      mensaje.className = "text-secondary mb-3";

      await ReferenciasAPI.actualizar(id, {
        name_ref: nombre,
        price: precio,
        status_ref: estado,
      });

      modalReferencia.hide();
    } catch (error) {
      mensaje.textContent = error.message;
      mensaje.className = "text-danger mb-3";
    }
  });
});

/* =========================================================
   AGREGAR REFERENCIAS
   ========================================================= */

document.addEventListener("DOMContentLoaded", function () {
  const formulario = document.getElementById("formAddRef");
  const modalElemento = document.getElementById("modalAddRef");

  const campoNombre = document.getElementById("nombreNuevaRef");
  const campoPrecio = document.getElementById("precioNuevaRef");

  if (!formulario || !modalElemento || !campoNombre || !campoPrecio) {
    return;
  }

  formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    const nombre = campoNombre.value.trim();
    const precio = Number(campoPrecio.value);

    if (!nombre || !Number.isFinite(precio) || precio <= 0) {
      alert("Ingresa un nombre y un precio válido mayor que cero.");
      return;
    }

    try {
      await ReferenciasAPI.crear({
        name_ref: nombre,
        price: precio,
      });

      formulario.reset();

      bootstrap.Modal.getOrCreateInstance(modalElemento).hide();

      alert("Referencia agregada correctamente.");
    } catch (error) {
      alert(error.message);
    }
  });
});

/* =========================================================
   EDICIÓN DE PEDIDOS
   ========================================================= */

document.addEventListener("DOMContentLoaded", function () {
  const modalEl = document.getElementById("modalEditarPedido");

  if (!modalEl) return;

  const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

  const idInput = document.getElementById("idPedidoEditar");
  const clienteSelect = document.getElementById("clientePedidoEditar");
  const fechaInput = document.getElementById("fechaPedidoEditar");
  const contenedor = document.getElementById("referenciasPedidoEditar");
  const total = document.getElementById("totalPedidoEditar");
  const mensaje = document.getElementById("mensajeEditarPedido");
  const btnAgregar = document.getElementById("btnAgregarReferenciaEditar");
  const btnGuardar = document.getElementById("btnGuardarEdicionPedido");

  const moneda = (valor) => PedidosStore.formatoCOP(Number(valor) || 0);

  const hoyISO = () => {
    const d = new Date();

    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  function mensajeEditar(texto, tipo = "danger") {
    mensaje.textContent = texto;
    mensaje.className = `mt-2 text-${tipo}`;
  }

  // Agregar una fila de referencia al modal de edición.
  function agregarFilaEditar(detalle = null) {
    const fila = document.createElement("div");

    fila.className =
      "row g-2 align-items-end border-bottom py-2 filaEdicionPedido";

    const select = document.createElement("select");

    select.className = "form-select colReferenciaEditar";

    select.innerHTML = '<option value="">Seleccione referencia</option>';

    ReferenciasAPI.listar()
      .filter(
        (r) =>
          r.status_ref === "AC" ||
          (detalle && Number(r.id) === Number(detalle.id_reference)),
      )
      .forEach((r) => {
        const op = document.createElement("option");

        op.value = r.id;
        op.textContent = r.name_ref;

        select.appendChild(op);
      });

    const cantidad = document.createElement("input");

    cantidad.type = "number";
    cantidad.min = "1";
    cantidad.step = "1";
    cantidad.value = detalle ? detalle.lot : 1;
    cantidad.className = "form-control colCantidadEditar";

    const precio = document.createElement("input");

    precio.type = "number";
    precio.min = "0";
    precio.step = "1";

    precio.value = detalle
      ? Number(
          detalle.unit_price ??
            ReferenciasAPI.obtener(detalle.id_reference)?.price ??
            0,
        )
      : "";

    precio.className = "form-control colPrecioEditar";

    const eliminar = document.createElement("button");

    eliminar.type = "button";
    eliminar.className = "btn btn-outline-danger btnEliminarDetalleEditar";

    eliminar.innerHTML = '<i class="bi bi-trash"></i>';
    eliminar.title = "Quitar referencia";

    const c1 = document.createElement("div");
    c1.className = "col-md-5";
    c1.innerHTML = '<label class="form-label">Referencia</label>';
    c1.appendChild(select);

    const c2 = document.createElement("div");
    c2.className = "col-md-2";
    c2.innerHTML = '<label class="form-label">Cantidad</label>';
    c2.appendChild(cantidad);

    const c3 = document.createElement("div");
    c3.className = "col-md-3";
    c3.innerHTML = '<label class="form-label">Precio unitario</label>';
    c3.appendChild(precio);

    const c4 = document.createElement("div");
    c4.className = "col-md-2";
    c4.appendChild(eliminar);

    fila.append(c1, c2, c3, c4);

    select.value = detalle ? String(detalle.id_reference) : "";

    [select, cantidad, precio].forEach((elemento) => {
      elemento.addEventListener("input", calcularTotal);
    });

    eliminar.addEventListener("click", () => {
      fila.remove();
      calcularTotal();
    });

    contenedor.appendChild(fila);

    calcularTotal();
  }
  // Calcular el total del pedido editado.
  function calcularTotal() {
    let suma = 0;

    contenedor.querySelectorAll(".filaEdicionPedido").forEach((fila) => {
      const cantidad = Number(fila.querySelector(".colCantidadEditar").value);

      const precio = Number(fila.querySelector(".colPrecioEditar").value);

      if (
        Number.isInteger(cantidad) &&
        cantidad > 0 &&
        Number.isFinite(precio) &&
        precio >= 0
      ) {
        suma += cantidad * precio;
      }
    });

    total.textContent = moneda(suma);
  }

  // Abrir el modal con la información del pedido.
  async function abrirEdicion(id) {
    try {
      await ReferenciasAPI.cargar();
    } catch (error) {
      alert("No se pudieron cargar las referencias: " + error.message);
      return;
    }
    const pedido = PedidosStore.pedidos.find(
      (p) => Number(p.id) === Number(id),
    );

    if (!pedido) return;

    if (pedido.date_ord < hoyISO()) {
      alert("Solo se pueden editar pedidos de hoy o fechas futuras.");
      return;
    }

    idInput.value = pedido.id;

    fechaInput.min = hoyISO();
    fechaInput.value = pedido.date_ord;

    clienteSelect.innerHTML = '<option value="">Seleccione un cliente</option>';

    PedidosStore.clientes
      .filter(
        (c) =>
          c.status_ctl === "AC" || Number(c.id) === Number(pedido.id_cliente),
      )
      .forEach((c) => {
        const op = document.createElement("option");

        op.value = c.id;
        op.textContent = c.name_ctl;

        clienteSelect.appendChild(op);
      });

    clienteSelect.value = pedido.id_cliente;

    contenedor.innerHTML = "";

    PedidosStore.obtenerDetallesPedido(pedido.id).forEach((detalle) => {
      agregarFilaEditar(detalle);
    });

    mensajeEditar("");

    modal.show();
  }

  // Escuchar la solicitud de edición desde la tabla.
  document.addEventListener("pedido:editar", (evento) => {
    abrirEdicion(evento.detail.id);
  });

  // Agregar nuevas referencias al pedido.
  btnAgregar.addEventListener("click", () => {
    agregarFilaEditar();
  });

  // Guardar los cambios.
  btnGuardar.addEventListener("click", async () => {
    const id = Number(idInput.value);

    const pedido = PedidosStore.pedidos.find((p) => Number(p.id) === id);

    if (!pedido) {
      return mensajeEditar("No se encontró el pedido.");
    }

    const fecha = fechaInput.value;

    if (!clienteSelect.value || !fecha) {
      return mensajeEditar("Selecciona cliente y fecha.");
    }

    if (fecha < hoyISO()) {
      return mensajeEditar("La fecha debe ser hoy o posterior.");
    }

    const cliente = PedidosStore.clientes.find(
      (c) => Number(c.id) === Number(clienteSelect.value),
    );

    if (
      !cliente ||
      (cliente.status_ctl !== "AC" &&
        Number(cliente.id) !== Number(pedido.id_cliente))
    ) {
      return mensajeEditar("Selecciona un cliente activo.");
    }

    const nuevos = [];

    for (const fila of contenedor.querySelectorAll(".filaEdicionPedido")) {
      const refId = Number(fila.querySelector(".colReferenciaEditar").value);

      const cantidad = Number(fila.querySelector(".colCantidadEditar").value);

      const precio = Number(fila.querySelector(".colPrecioEditar").value);

      const referencia = ReferenciasAPI.obtener(refId);

      if (
        !referencia ||
        !Number.isInteger(cantidad) ||
        cantidad <= 0 ||
        !Number.isFinite(precio) ||
        precio <= 0
      ) {
        return mensajeEditar(
          "Revisa las referencias, cantidades y precios. El precio debe ser mayor que cero.",
        );
      }

      if (nuevos.some((d) => d.id_reference === refId)) {
        return mensajeEditar(
          "No repitas referencias; modifica la cantidad en una sola fila.",
        );
      }

      nuevos.push({
        id_reference: refId,
        id_order: id,
        lot: cantidad,
        unit_price: precio,
      });
    }

    if (nuevos.length === 0) {
      return mensajeEditar("El pedido debe tener al menos una referencia.");
    }

    // Actualizar los datos del pedido.
    const pedidoActualizado = {
      id_cliente: Number(cliente.id),
      date_ord: fecha,
      detalles: nuevos.map((detalle) => ({
        id_reference: detalle.id_reference,
        lot: detalle.lot,
        unit_price: detalle.unit_price,
      })),
    };

    try {
      btnGuardar.disabled = true;

      mensajeEditar("Actualizando pedido...", "secondary");

      await PedidosAPI.actualizar(id, pedidoActualizado);

      await PedidosAPI.cargar();

      modal.hide();

      mensajeEditar("Pedido actualizado correctamente.", "success");
    } catch (error) {
      mensajeEditar(error.message);
    } finally {
      btnGuardar.disabled = false;
    }
  });

  // Limpiar el modal cuando se cierre.
  modalEl.addEventListener("hidden.bs.modal", function () {
    idInput.value = "";
    clienteSelect.innerHTML = '<option value="">Seleccione un cliente</option>';
    fechaInput.value = "";
    contenedor.innerHTML = "";
    total.textContent = moneda(0);
    mensajeEditar("");
  });
});