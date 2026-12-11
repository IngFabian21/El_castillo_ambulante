
/*
 * auth.js
 * Autenticación, protección de páginas y gestión de sesión.
 * Se comunica con el backend de webAdmEmp.
 */

(function () {
    "use strict";

    // ========================================
    // CONFIGURACIÓN
    // ========================================

    const API_URL = "http://localhost:3000/api/auth";

    const CLAVE_TOKEN = "webAdmEmp_token";
    const CLAVE_USUARIO = "webAdmEmp_usuario";

    const PAGINA_INICIO = "index.html";
    const PAGINA_PRINCIPAL = "dashboard.html";


    // ========================================
    // OBTENER DATOS DE SESIÓN
    // ========================================

    function obtenerSesion() {

        try {

            const usuarioGuardado = sessionStorage.getItem(
                CLAVE_USUARIO
            );

            if (!usuarioGuardado) {
                return null;
            }

            return JSON.parse(usuarioGuardado);

        } catch (error) {

            console.error("Error al recuperar la sesión:", error);

            cerrarDatosSesion();

            return null;
        }
    }


    function obtenerToken() {

        return sessionStorage.getItem(CLAVE_TOKEN);
    }


    function cerrarDatosSesion() {

        sessionStorage.removeItem(CLAVE_TOKEN);
        sessionStorage.removeItem(CLAVE_USUARIO);
    }


    // ========================================
    // INICIAR SESIÓN
    // ========================================

    async function iniciarSesion(nombreUsuario, contrasena) {

        try {

            const respuesta = await fetch(`${API_URL}/login`, {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    name_user: nombreUsuario,
                    password: contrasena
                })
            });

            const datos = await respuesta.json();

            if (!respuesta.ok) {

                return {
                    correcto: false,
                    mensaje: datos.mensaje || "Usuario o contraseña incorrectos."
                };
            }

            if (!datos.token || !datos.usuario) {

                return {
                    correcto: false,
                    mensaje: "El servidor no devolvió los datos de sesión esperados."
                };
            }

            // Guardar token y datos básicos del usuario
            sessionStorage.setItem(CLAVE_TOKEN, datos.token);

            sessionStorage.setItem(
                CLAVE_USUARIO,
                JSON.stringify({
                    id: datos.usuario.id,
                    nombre: datos.usuario.nombre,
                    usuario: datos.usuario.nombreUsuario
                })
            );

            return {
                correcto: true,
                mensaje: datos.mensaje
            };

        } catch (error) {

            console.error("Error al iniciar sesión:", error);

            return {
                correcto: false,
                mensaje: "No fue posible conectar con el servidor."
            };
        }
    }


    // ========================================
    // VERIFICAR TOKEN CON EL BACKEND
    // ========================================

    async function verificarSesion() {

        const token = obtenerToken();

        if (!token) {
            return false;
        }

        try {

            const respuesta = await fetch(`${API_URL}/verify`, {

                method: "GET",

                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (!respuesta.ok) {

                if (respuesta.status === 401 || respuesta.status === 403) {
                    cerrarDatosSesion();
                }

                return false;
            }

            return true;

        } catch (error) {

            console.error("Error al verificar la sesión:", error);

            return false;
        }
    }


    // ========================================
    // CERRAR SESIÓN
    // ========================================

    function cerrarSesion() {

        cerrarDatosSesion();

        const paginaActual = window.location.pathname
            .split("/")
            .pop()
            .toLowerCase();

        if (paginaActual !== PAGINA_INICIO) {

            window.location.replace(PAGINA_INICIO);
        }
    }


    // ========================================
    // CAMBIAR CONTRASEÑA
    // ========================================

    async function cambiarContrasena() {
      const contrasenaActual = document
        .getElementById("cont-antg")
        .value.trim();
      const nuevaContrasena = document.getElementById("cont-nuev").value;
      const repetirContrasena = document.getElementById("r-cont-nueva").value;

      // Validar campos
      if (!contrasenaActual || !nuevaContrasena || !repetirContrasena) {
        return {
          correcto: false,
          mensaje: "Debes completar todos los campos",
        };
      }

      // Validar coincidencia
      if (nuevaContrasena !== repetirContrasena) {
        return {
          correcto: false,
          mensaje: "Las nuevas contraseñas no coinciden",
        };
      }

      // Validar longitud
      if (nuevaContrasena.length < 6) {
        return {
          correcto: false,
          mensaje: "La nueva contraseña debe tener al menos 6 caracteres",
        };
      }

      const token = obtenerToken();

      if (!token) {
        return {
          correcto: false,
          mensaje: "Tu sesión ha expirado. Inicia sesión nuevamente",
        };
      }

      try {
        const respuesta = await fetch(`${API_URL}/change-password`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            contrasenaActual,
            nuevaContrasena,
          }),
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
          return {
            correcto: false,
            mensaje: datos.mensaje || "No se pudo cambiar la contraseña",
          };
        }

        // Limpiar formulario
        document.getElementById("formCambioContrasena").reset();

        return {
          correcto: true,
          mensaje: datos.mensaje,
        };
      } catch (error) {
        console.error("Error al cambiar contraseña:", error);

        return {
          correcto: false,
          mensaje: "No fue posible conectar con el servidor",
        };
      }
    }


    // ========================================
    // MOSTRAR DATOS DEL USUARIO
    // ========================================

    function mostrarUsuario() {

        const usuario = obtenerSesion();

        if (!usuario) {
            return;
        }

        const elementoUsuario = document.getElementById(
            "usuarioSesion"
        );

        const elementoNombre = document.getElementById(
            "nombreUsuarioSesion"
        );

        if (elementoUsuario) {
            elementoUsuario.textContent = usuario.nombre;
        }

        if (elementoNombre) {
            elementoNombre.textContent = usuario.usuario;
        }
    }


    // ========================================
    // PROTEGER PÁGINAS
    // ========================================

    async function protegerPagina() {

        const paginaActual = window.location.pathname
            .split("/")
            .pop()
            .toLowerCase();

        const esPaginaInicio =
            paginaActual === PAGINA_INICIO || paginaActual === "";

        const token = obtenerToken();

        // Si no hay token y no estamos en login
        if (!token && !esPaginaInicio) {

            window.location.replace(PAGINA_INICIO);

            return;
        }

        // Si hay token, verificarlo con el servidor
        if (token) {

            const sesionValida = await verificarSesion();

            if (!sesionValida) {

                if (!esPaginaInicio) {
                    window.location.replace(PAGINA_INICIO);
                }

                return;
            }

            // Si ya está autenticado, evitar volver al login
            if (esPaginaInicio) {

                window.location.replace(PAGINA_PRINCIPAL);

                return;
            }

            mostrarUsuario();

        }
    }


    // ========================================
    // EVENTOS
    // ========================================

    document.addEventListener("DOMContentLoaded", function () {

        // ------------------------------------
        // FORMULARIO DE INICIO DE SESIÓN
        // ------------------------------------

        const formularioLogin = document.getElementById(
            "formLogin"
        );

        if (formularioLogin) {

            formularioLogin.addEventListener("submit", async function (e) {

                e.preventDefault();

                const campoUsuario = document.getElementById(
                    "usuarioLogin"
                );

                const campoContrasena = document.getElementById(
                    "contrasenaLogin"
                );

                const mensaje = document.getElementById(
                    "mensajeLogin"
                );

                const botonIngresar = formularioLogin.querySelector(
                    'button[type="submit"]'
                );

                const nombreUsuario = campoUsuario.value.trim();
                const contrasena = campoContrasena.value;

                mensaje.textContent = "";
                mensaje.className = "mt-3";

                if (!nombreUsuario || !contrasena) {

                    mensaje.textContent = "Ingresa tu usuario y contraseña.";
                    mensaje.classList.add("text-danger");

                    return;
                }

                botonIngresar.disabled = true;

                botonIngresar.innerHTML = `
                    <span class="spinner-border spinner-border-sm me-2"
                          aria-hidden="true"></span>
                    Verificando...
                `;

                const resultado = await iniciarSesion(
                    nombreUsuario,
                    contrasena
                );

                if (resultado.correcto) {

                    mensaje.textContent = "Acceso correcto. Ingresando...";
                    mensaje.classList.add("text-success");

                    window.location.replace(PAGINA_PRINCIPAL);

                } else {

                    mensaje.textContent = resultado.mensaje;
                    mensaje.classList.add("text-danger");

                    campoContrasena.value = "";
                    campoContrasena.focus();

                    botonIngresar.disabled = false;

                    botonIngresar.innerHTML = `
                        <i class="bi bi-box-arrow-in-right"></i>
                        Ingresar
                    `;
                }
            });
        }


        // ------------------------------------
        // CERRAR SESIÓN
        // ------------------------------------

        const botonCerrarSesion = document.getElementById(
            "btnCerrarSesion"
        );

        if (botonCerrarSesion) {

            botonCerrarSesion.addEventListener(
                "click",
                cerrarSesion
            );
        }


        // ------------------------------------
        // CAMBIO DE CONTRASEÑA
        // ------------------------------------

        const formCambioContrasena = document.getElementById(
          "formCambioContrasena",
        );

        if (formCambioContrasena) {
          formCambioContrasena.addEventListener(
            "submit",
            async function (event) {
              event.preventDefault();

              const mensaje = document.getElementById(
                "mensajeCambioContrasena",
              );
              const resultado = await cambiarContrasena();

              mensaje.textContent = resultado.mensaje;

              mensaje.classList.remove("text-danger", "text-success");
              mensaje.classList.add(
                resultado.correcto ? "text-success" : "text-danger",
              );
            },
          );
        }


        // ------------------------------------
        // PROTECCIÓN Y VALIDACIÓN DE SESIÓN
        // ------------------------------------

        protegerPagina();

    });


    // ========================================
    // FUNCIONES DISPONIBLES GLOBALMENTE
    // ========================================

    window.Auth = {
        obtenerSesion,
        obtenerToken,
        iniciarSesion,
        verificarSesion,
        cambiarContrasena,
        cerrarSesion
    };

})();
