
import pool from "../config/database.js";

// =====================================================
// CONFIGURACIÓN Y FUNCIONES GENERALES
// =====================================================

const obtenerIdUsuario = req =>
    Number(req.usuario?.id ?? req.user?.id ?? req.id_user);

const numeroValido = valor =>
    valor !== undefined &&
    valor !== null &&
    valor !== "" &&
    Number.isFinite(Number(valor));

const cantidadValida = valor =>
    numeroValido(valor) &&
    Number(valor) > 0 &&
    Math.round(Number(valor) * 1000) / 1000 === Number(valor);

const costoValido = valor =>
    numeroValido(valor) &&
    Number(valor) >= 0;

const fechaValida = fecha =>
    typeof fecha === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(fecha) &&
    !Number.isNaN(Date.parse(`${fecha}T12:00:00`));

const calcularTotal = (cantidad, costo) =>
    Number((Number(cantidad) * Number(costo)).toFixed(2));

const obtenerFechaMovimiento = fecha =>
    fecha ? `${fecha} 12:00:00` : null;

const responderError = (res, error, mensaje) => {
    console.error(mensaje, error.message);

    return res.status(500).json({
        mensaje
    });
};

async function obtenerUnidadActiva(conexion, idUnidad) {
    const [unidades] = await conexion.query(
        `SELECT id_unit
         FROM unit_types
         WHERE id_unit = ?
           AND status_unit = 'AC'`,
        [idUnidad]
    );

    return unidades.length > 0;
}

async function obtenerZonaActiva(conexion, idZona) {
    const [zonas] = await conexion.query(
        `SELECT id_zone
         FROM zones
         WHERE id_zone = ?
           AND status_zone = 'AC'`,
        [idZona]
    );

    return zonas.length > 0;
}

// =====================================================
// 1. CONSULTAR UNIDADES DE MEDIDA
// =====================================================

export const listarUnidades = async (req, res) => {
    try {
        const [unidades] = await pool.query(`
            SELECT
                id_unit,
                name_unit,
                descrip,
                status_unit
            FROM unit_types
            ORDER BY name_unit ASC
        `);

        res.json(unidades);

    } catch (error) {
        responderError(
            res,
            error,
            "Error al consultar las unidades de medida."
        );
    }
};

// =====================================================
// 2. CONSULTAR PRODUCTOS PARA LA VENTA
// =====================================================

export const listarProductos = async (req, res) => {
    try {
        const [productos] = await pool.query(`
            SELECT
                p.id_prod,
                p.name_prod,
                p.description,
                p.id_zone,
                z.name_zone,
                p.id_unit_type,
                u.name_unit,
                p.avg_purchase_cost,
                p.sale_price,
                p.stock_current,
                p.min_stock,
                p.status_prod,
                p.created_at,
                p.updated_at
            FROM products p
            INNER JOIN zones z
                ON z.id_zone = p.id_zone
            INNER JOIN unit_types u
                ON u.id_unit = p.id_unit_type
            ORDER BY p.name_prod ASC
        `);

        res.json(productos);

    } catch (error) {
        responderError(
            res,
            error,
            "Error al consultar los productos."
        );
    }
};

// =====================================================
// 3. CONSULTAR INSUMOS
// =====================================================

export const listarInsumos = async (req, res) => {
    try {
        const [insumos] = await pool.query(`
            SELECT
                s.id_supply,
                s.name_supply,
                s.description,
                s.id_unit_type,
                u.name_unit,
                s.avg_purchase_cost,
                s.stock_current,
                s.min_stock,
                s.status_supply,
                s.created_at,
                s.updated_at
            FROM supplies s
            INNER JOIN unit_types u
                ON u.id_unit = s.id_unit_type
            ORDER BY s.name_supply ASC
        `);

        res.json(insumos);

    } catch (error) {
        responderError(
            res,
            error,
            "Error al consultar los insumos."
        );
    }
};

// =====================================================
// 4. CONSULTAR MOVIMIENTOS DE PRODUCTOS E INSUMOS
// =====================================================

export const listarMovimientos = async (req, res) => {
    try {
        const [movimientos] = await pool.query(`
            SELECT *
            FROM (
                SELECT
                    pm.id_product_movement AS id_movement,
                    'PRODUCTO' AS inventory_type,
                    pm.id_prod AS id_item,
                    p.name_prod AS item_name,
                    pm.id_user,
                    pm.id_sale_detail,
                    pm.date_movement,
                    pm.movement_type,
                    pm.source_type,
                    pm.quantity,
                    pm.unit_cost,
                    pm.total_cost,
                    pm.note
                FROM product_movements pm
                INNER JOIN products p
                    ON p.id_prod = pm.id_prod

                UNION ALL

                SELECT
                    sm.id_supply_movement AS id_movement,
                    'INSUMO' AS inventory_type,
                    sm.id_supply AS id_item,
                    s.name_supply AS item_name,
                    sm.id_user,
                    NULL AS id_sale_detail,
                    sm.date_movement,
                    sm.movement_type,
                    sm.source_type,
                    sm.quantity,
                    sm.unit_cost,
                    sm.total_cost,
                    sm.note
                FROM supply_movements sm
                INNER JOIN supplies s
                    ON s.id_supply = sm.id_supply
            ) AS movimientos
            ORDER BY date_movement DESC, id_movement DESC
        `);

        res.json(movimientos);

    } catch (error) {
        responderError(
            res,
            error,
            "Error al consultar los movimientos de inventario."
        );
    }
};

// =====================================================
// 5. CREAR PRODUCTO PARA LA VENTA
// =====================================================

export const crearProducto = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const {
            name_prod,
            description,
            id_zone,
            id_unit_type,
            avg_purchase_cost,
            sale_price,
            min_stock,
            existenciaInicial
        } = req.body;

        const nombre = String(name_prod ?? "").trim();
        const idZona = Number(id_zone);
        const idUnidad = Number(id_unit_type);
        const costo = Number(avg_purchase_cost);
        const precioVenta = Number(sale_price);
        const minimo = Number(min_stock);
        const inicial = Number(existenciaInicial ?? 0);

        if (
            !nombre ||
            nombre.length > 120 ||
            !Number.isInteger(idZona) ||
            idZona <= 0 ||
            !Number.isInteger(idUnidad) ||
            idUnidad <= 0 ||
            !costoValido(costo) ||
            !costoValido(precioVenta) ||
            !costoValido(minimo) ||
            !numeroValido(inicial) ||
            inicial < 0 ||
            Math.round(inicial * 1000) / 1000 !== inicial
        ) {
            return res.status(400).json({
                mensaje: "Verifica los datos obligatorios del producto."
            });
        }

        const idUsuario = obtenerIdUsuario(req);

        if (inicial > 0 && (!Number.isInteger(idUsuario) || idUsuario <= 0)) {
            return res.status(401).json({
                mensaje: "No fue posible identificar al usuario de la sesión."
            });
        }

        await conexion.beginTransaction();

        if (!(await obtenerUnidadActiva(conexion, idUnidad))) {
            await conexion.rollback();

            return res.status(400).json({
                mensaje: "La unidad de medida seleccionada no está activa."
            });
        }

        if (!(await obtenerZonaActiva(conexion, idZona))) {
            await conexion.rollback();

            return res.status(400).json({
                mensaje: "La zona seleccionada no está activa."
            });
        }

        const [duplicados] = await conexion.query(
            `SELECT id_prod
             FROM products
             WHERE LOWER(name_prod) = LOWER(?)
             LIMIT 1`,
            [nombre]
        );

        if (duplicados.length) {
            await conexion.rollback();

            return res.status(409).json({
                mensaje: "Ya existe un producto con ese nombre."
            });
        }

        const [resultado] = await conexion.query(
            `INSERT INTO products (
                name_prod,
                description,
                id_zone,
                id_unit_type,
                avg_purchase_cost,
                sale_price,
                stock_current,
                min_stock
            )
            VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
            [
                nombre,
                description?.trim() || null,
                idZona,
                idUnidad,
                costo,
                precioVenta,
                minimo
            ]
        );

        const idProducto = resultado.insertId;

        if (inicial > 0) {
            await conexion.query(
                `INSERT INTO product_movements (
                    id_prod,
                    id_user,
                    date_movement,
                    movement_type,
                    source_type,
                    quantity,
                    unit_cost,
                    total_cost,
                    note
                )
                VALUES (?, ?, CURRENT_TIMESTAMP, 'ENT', 'INITIAL', ?, ?, ?, ?)`,
                [
                    idProducto,
                    idUsuario,
                    inicial,
                    costo,
                    calcularTotal(inicial, costo),
                    "Existencia inicial del producto."
                ]
            );

            await conexion.query(
                `UPDATE products
                 SET stock_current = ?
                 WHERE id_prod = ?`,
                [inicial, idProducto]
            );
        }

        await conexion.commit();

        res.status(201).json({
            mensaje: "Producto registrado correctamente.",
            id_prod: idProducto
        });

    } catch (error) {
        await conexion.rollback();

        responderError(
            res,
            error,
            "No fue posible registrar el producto."
        );

    } finally {
        conexion.release();
    }
};

// =====================================================
// 6. ACTUALIZAR PRODUCTO
// =====================================================

export const actualizarProducto = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const idProducto = Number(req.params.id);

        const {
            name_prod,
            description,
            id_zone,
            id_unit_type,
            avg_purchase_cost,
            sale_price,
            min_stock
        } = req.body;

        const nombre = String(name_prod ?? "").trim();
        const idZona = Number(id_zone);
        const idUnidad = Number(id_unit_type);
        const costo = Number(avg_purchase_cost);
        const precioVenta = Number(sale_price);
        const minimo = Number(min_stock);

        if (
            !Number.isInteger(idProducto) ||
            idProducto <= 0 ||
            !nombre ||
            nombre.length > 120 ||
            !Number.isInteger(idZona) ||
            idZona <= 0 ||
            !Number.isInteger(idUnidad) ||
            idUnidad <= 0 ||
            !costoValido(costo) ||
            !costoValido(precioVenta) ||
            !costoValido(minimo)
        ) {
            return res.status(400).json({
                mensaje: "Verifica los datos del producto."
            });
        }

        await conexion.beginTransaction();

        const [productos] = await conexion.query(
            `SELECT id_prod
             FROM products
             WHERE id_prod = ?
             FOR UPDATE`,
            [idProducto]
        );

        if (!productos.length) {
            await conexion.rollback();

            return res.status(404).json({
                mensaje: "El producto no existe."
            });
        }

        if (!(await obtenerUnidadActiva(conexion, idUnidad))) {
            await conexion.rollback();

            return res.status(400).json({
                mensaje: "La unidad de medida seleccionada no está activa."
            });
        }

        if (!(await obtenerZonaActiva(conexion, idZona))) {
            await conexion.rollback();

            return res.status(400).json({
                mensaje: "La zona seleccionada no está activa."
            });
        }

        const [duplicados] = await conexion.query(
            `SELECT id_prod
             FROM products
             WHERE LOWER(name_prod) = LOWER(?)
               AND id_prod <> ?
             LIMIT 1`,
            [nombre, idProducto]
        );

        if (duplicados.length) {
            await conexion.rollback();

            return res.status(409).json({
                mensaje: "Ya existe otro producto con ese nombre."
            });
        }

        await conexion.query(
            `UPDATE products
             SET
                name_prod = ?,
                description = ?,
                id_zone = ?,
                id_unit_type = ?,
                avg_purchase_cost = ?,
                sale_price = ?,
                min_stock = ?
             WHERE id_prod = ?`,
            [
                nombre,
                description?.trim() || null,
                idZona,
                idUnidad,
                costo,
                precioVenta,
                minimo,
                idProducto
            ]
        );

        await conexion.commit();

        res.json({
            mensaje: "Producto actualizado correctamente."
        });

    } catch (error) {
        await conexion.rollback();

        responderError(
            res,
            error,
            "No fue posible actualizar el producto."
        );

    } finally {
        conexion.release();
    }
};

// =====================================================
// 7. CREAR INSUMO
// =====================================================

export const crearInsumo = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const {
            name_supply,
            description,
            id_unit_type,
            avg_purchase_cost,
            min_stock,
            existenciaInicial
        } = req.body;

        const nombre = String(name_supply ?? "").trim();
        const idUnidad = Number(id_unit_type);
        const costo = Number(avg_purchase_cost);
        const minimo = Number(min_stock);
        const inicial = Number(existenciaInicial ?? 0);

        if (
            !nombre ||
            nombre.length > 120 ||
            !Number.isInteger(idUnidad) ||
            idUnidad <= 0 ||
            !costoValido(costo) ||
            !costoValido(minimo) ||
            !numeroValido(inicial) ||
            inicial < 0 ||
            Math.round(inicial * 1000) / 1000 !== inicial
        ) {
            return res.status(400).json({
                mensaje: "Verifica los datos obligatorios del insumo."
            });
        }

        const idUsuario = obtenerIdUsuario(req);

        if (inicial > 0 && (!Number.isInteger(idUsuario) || idUsuario <= 0)) {
            return res.status(401).json({
                mensaje: "No fue posible identificar al usuario de la sesión."
            });
        }

        await conexion.beginTransaction();

        if (!(await obtenerUnidadActiva(conexion, idUnidad))) {
            await conexion.rollback();

            return res.status(400).json({
                mensaje: "La unidad de medida seleccionada no está activa."
            });
        }

        const [duplicados] = await conexion.query(
            `SELECT id_supply
             FROM supplies
             WHERE LOWER(name_supply) = LOWER(?)
             LIMIT 1`,
            [nombre]
        );

        if (duplicados.length) {
            await conexion.rollback();

            return res.status(409).json({
                mensaje: "Ya existe un insumo con ese nombre."
            });
        }

        const [resultado] = await conexion.query(
            `INSERT INTO supplies (
                name_supply,
                description,
                id_unit_type,
                avg_purchase_cost,
                stock_current,
                min_stock
            )
            VALUES (?, ?, ?, ?, 0, ?)`,
            [
                nombre,
                description?.trim() || null,
                idUnidad,
                costo,
                minimo
            ]
        );

        const idInsumo = resultado.insertId;

        if (inicial > 0) {
            await conexion.query(
                `INSERT INTO supply_movements (
                    id_supply,
                    id_user,
                    date_movement,
                    movement_type,
                    source_type,
                    quantity,
                    unit_cost,
                    total_cost,
                    note
                )
                VALUES (?, ?, CURRENT_TIMESTAMP, 'ENT', 'INITIAL', ?, ?, ?, ?)`,
                [
                    idInsumo,
                    idUsuario,
                    inicial,
                    costo,
                    calcularTotal(inicial, costo),
                    "Existencia inicial del insumo."
                ]
            );

            await conexion.query(
                `UPDATE supplies
                 SET stock_current = ?
                 WHERE id_supply = ?`,
                [inicial, idInsumo]
            );
        }

        await conexion.commit();

        res.status(201).json({
            mensaje: "Insumo registrado correctamente.",
            id_supply: idInsumo
        });

    } catch (error) {
        await conexion.rollback();

        responderError(
            res,
            error,
            "No fue posible registrar el insumo."
        );

    } finally {
        conexion.release();
    }
};

// =====================================================
// 8. ACTUALIZAR INSUMO
// =====================================================

export const actualizarInsumo = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const idInsumo = Number(req.params.id);

        const {
            name_supply,
            description,
            id_unit_type,
            avg_purchase_cost,
            min_stock
        } = req.body;

        const nombre = String(name_supply ?? "").trim();
        const idUnidad = Number(id_unit_type);
        const costo = Number(avg_purchase_cost);
        const minimo = Number(min_stock);

        if (
            !Number.isInteger(idInsumo) ||
            idInsumo <= 0 ||
            !nombre ||
            nombre.length > 120 ||
            !Number.isInteger(idUnidad) ||
            idUnidad <= 0 ||
            !costoValido(costo) ||
            !costoValido(minimo)
        ) {
            return res.status(400).json({
                mensaje: "Verifica los datos del insumo."
            });
        }

        await conexion.beginTransaction();

        const [insumos] = await conexion.query(
            `SELECT id_supply
             FROM supplies
             WHERE id_supply = ?
             FOR UPDATE`,
            [idInsumo]
        );

        if (!insumos.length) {
            await conexion.rollback();

            return res.status(404).json({
                mensaje: "El insumo no existe."
            });
        }

        if (!(await obtenerUnidadActiva(conexion, idUnidad))) {
            await conexion.rollback();

            return res.status(400).json({
                mensaje: "La unidad de medida seleccionada no está activa."
            });
        }

        const [duplicados] = await conexion.query(
            `SELECT id_supply
             FROM supplies
             WHERE LOWER(name_supply) = LOWER(?)
               AND id_supply <> ?
             LIMIT 1`,
            [nombre, idInsumo]
        );

        if (duplicados.length) {
            await conexion.rollback();

            return res.status(409).json({
                mensaje: "Ya existe otro insumo con ese nombre."
            });
        }

        await conexion.query(
            `UPDATE supplies
             SET
                name_supply = ?,
                description = ?,
                id_unit_type = ?,
                avg_purchase_cost = ?,
                min_stock = ?
             WHERE id_supply = ?`,
            [
                nombre,
                description?.trim() || null,
                idUnidad,
                costo,
                minimo,
                idInsumo
            ]
        );

        await conexion.commit();

        res.json({
            mensaje: "Insumo actualizado correctamente."
        });

    } catch (error) {
        await conexion.rollback();

        responderError(
            res,
            error,
            "No fue posible actualizar el insumo."
        );

    } finally {
        conexion.release();
    }
};

// =====================================================
// 9. ACTIVAR O DESACTIVAR PRODUCTOS
// =====================================================

export const cambiarEstadoProducto = async (req, res) => {
    try {
        const idProducto = Number(req.params.id);
        const estado = String(req.body.estado ?? "").toUpperCase();

        if (
            !Number.isInteger(idProducto) ||
            idProducto <= 0 ||
            !["AC", "IN"].includes(estado)
        ) {
            return res.status(400).json({
                mensaje: "Los datos para cambiar el estado no son válidos."
            });
        }

        const [resultado] = await pool.query(
            `UPDATE products
             SET status_prod = ?
             WHERE id_prod = ?`,
            [estado, idProducto]
        );

        if (!resultado.affectedRows) {
            return res.status(404).json({
                mensaje: "El producto no existe."
            });
        }

        res.json({
            mensaje: estado === "AC"
                ? "Producto activado correctamente."
                : "Producto desactivado correctamente."
        });

    } catch (error) {
        responderError(
            res,
            error,
            "No fue posible cambiar el estado del producto."
        );
    }
};

// =====================================================
// 10. ACTIVAR O DESACTIVAR INSUMOS
// =====================================================

export const cambiarEstadoInsumo = async (req, res) => {
    try {
        const idInsumo = Number(req.params.id);
        const estado = String(req.body.estado ?? "").toUpperCase();

        if (
            !Number.isInteger(idInsumo) ||
            idInsumo <= 0 ||
            !["AC", "IN"].includes(estado)
        ) {
            return res.status(400).json({
                mensaje: "Los datos para cambiar el estado no son válidos."
            });
        }

        const [resultado] = await pool.query(
            `UPDATE supplies
             SET status_supply = ?
             WHERE id_supply = ?`,
            [estado, idInsumo]
        );

        if (!resultado.affectedRows) {
            return res.status(404).json({
                mensaje: "El insumo no existe."
            });
        }

        res.json({
            mensaje: estado === "AC"
                ? "Insumo activado correctamente."
                : "Insumo desactivado correctamente."
        });

    } catch (error) {
        responderError(
            res,
            error,
            "No fue posible cambiar el estado del insumo."
        );
    }
};

// =====================================================
// 11. REGISTRAR MOVIMIENTOS DE PRODUCTOS E INSUMOS
// =====================================================

export const crearMovimiento = async (req, res) => {
    const conexion = await pool.getConnection();
    let transaccionIniciada = false;

    try {
        const {
            inventory_type,
            id_item,
            date_movement,
            tipo,
            source_type,
            cantidad,
            unit_cost,
            note
        } = req.body;

        const tipoInventario = String(inventory_type ?? "").toUpperCase();
        const tipoMovimiento = tipo === "entrada" ? "ENT"
            : tipo === "salida" ? "SAL"
                : "";

        const origen = String(source_type ?? "").toUpperCase();
        const idItem = Number(id_item);
        const cantidadMovimiento = Number(cantidad);
        const idUsuario = obtenerIdUsuario(req);

        const fuentesPermitidas = tipoInventario === "PRODUCTO"
            ? ["PURCHASE", "MANUAL", "ADJUST"]
            : ["PURCHASE", "MANUAL", "ADJUST"];

        if (
            !["PRODUCTO", "INSUMO"].includes(tipoInventario) ||
            !Number.isInteger(idItem) ||
            idItem <= 0 ||
            !fechaValida(date_movement) ||
            !tipoMovimiento ||
            !fuentesPermitidas.includes(origen) ||
            (origen === "PURCHASE" && tipoMovimiento !== "ENT") ||
            !cantidadValida(cantidadMovimiento) ||
            !Number.isInteger(idUsuario) ||
            idUsuario <= 0 ||
            (unit_cost !== undefined && !costoValido(unit_cost))
        ) {
            return res.status(400).json({
                mensaje: "Los datos del movimiento no son válidos."
            });
        }

        await conexion.beginTransaction();
        transaccionIniciada = true;

        const esProducto = tipoInventario === "PRODUCTO";

        const tabla = esProducto ? "products" : "supplies";
        const campoId = esProducto ? "id_prod" : "id_supply";
        const tablaMovimientos = esProducto
            ? "product_movements"
            : "supply_movements";

        const campoStock = "stock_current";
        const campoCosto = "avg_purchase_cost";

        const [elementos] = await conexion.query(
            `SELECT
                ${campoId} AS id,
                ${campoStock} AS stock_current,
                ${campoCosto} AS avg_purchase_cost,
                ${esProducto ? "status_prod" : "status_supply"} AS estado
             FROM ${tabla}
             WHERE ${campoId} = ?
             FOR UPDATE`,
            [idItem]
        );

        if (!elementos.length) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(404).json({
                mensaje: esProducto
                    ? "El producto seleccionado no existe."
                    : "El insumo seleccionado no existe."
            });
        }

        const elemento = elementos[0];

        if (elemento.estado !== "AC") {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "No se pueden registrar movimientos de un elemento inactivo."
            });
        }

        const [ultimos] = await conexion.query(
            `SELECT date_movement
             FROM ${tablaMovimientos}
             WHERE ${campoId} = ?
             ORDER BY date_movement DESC,
                      ${esProducto ? "id_product_movement" : "id_supply_movement"} DESC
             LIMIT 1`,
            [idItem]
        );

        if (
            ultimos.length &&
            date_movement < String(ultimos[0].date_movement).slice(0, 10)
        ) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "La fecha no puede ser anterior al último movimiento registrado."
            });
        }

        const existenciaActual = Number(elemento.stock_current);
        const costoPromedio = Number(elemento.avg_purchase_cost);

        if (
            tipoMovimiento === "SAL" &&
            cantidadMovimiento > existenciaActual
        ) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: `No hay suficiente existencia. Disponible: ${existenciaActual}.`
            });
        }

        const costoMovimiento = tipoMovimiento === "SAL"
            ? costoPromedio
            : Number(unit_cost ?? costoPromedio);

        const totalMovimiento = calcularTotal(
            cantidadMovimiento,
            costoMovimiento
        );

        const nuevaExistencia = tipoMovimiento === "ENT"
            ? existenciaActual + cantidadMovimiento
            : existenciaActual - cantidadMovimiento;

        await conexion.query(
            `INSERT INTO ${tablaMovimientos} (
                ${campoId},
                id_user,
                date_movement,
                movement_type,
                source_type,
                quantity,
                unit_cost,
                total_cost,
                note
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                idItem,
                idUsuario,
                obtenerFechaMovimiento(date_movement),
                tipoMovimiento,
                origen,
                cantidadMovimiento,
                costoMovimiento,
                totalMovimiento,
                note?.trim() || null
            ]
        );

        if (origen === "PURCHASE" && tipoMovimiento === "ENT") {
            const nuevoCostoPromedio = nuevaExistencia > 0
                ? (
                    (existenciaActual * costoPromedio) +
                    (cantidadMovimiento * costoMovimiento)
                ) / nuevaExistencia
                : costoMovimiento;

            await conexion.query(
                `UPDATE ${tabla}
                 SET
                    stock_current = ?,
                    avg_purchase_cost = ?
                 WHERE ${campoId} = ?`,
                [
                    nuevaExistencia,
                    Number(nuevoCostoPromedio.toFixed(2)),
                    idItem
                ]
            );

        } else {
            await conexion.query(
                `UPDATE ${tabla}
                 SET stock_current = ?
                 WHERE ${campoId} = ?`,
                [nuevaExistencia, idItem]
            );
        }

        await conexion.commit();
        transaccionIniciada = false;

        res.status(201).json({
            mensaje: "Movimiento registrado correctamente.",
            movimiento: {
                inventory_type: tipoInventario,
                id_item: idItem,
                date_movement: obtenerFechaMovimiento(date_movement),
                movement_type: tipoMovimiento,
                source_type: origen,
                quantity: cantidadMovimiento,
                unit_cost: costoMovimiento,
                total_cost: totalMovimiento,
                stock_current: nuevaExistencia
            }
        });

    } catch (error) {
        if (transaccionIniciada) {
            await conexion.rollback();
        }

        responderError(
            res,
            error,
            "No fue posible registrar el movimiento."
        );

    } finally {
        conexion.release();
    }
};
