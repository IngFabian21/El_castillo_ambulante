
import pool from "../config/database.js";

// =====================================================
// FUNCIONES GENERALES
// =====================================================

const fechaValida = fecha => {
    if (
        typeof fecha !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
    ) {
        return false;
    }

    const date = new Date(`${fecha}T12:00:00`);

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === fecha;
};

const obtenerFiltrosFecha = (req, res) => {
    const { fechaInicio, fechaFin } = req.query;

    if (
        (fechaInicio && !fechaValida(fechaInicio)) ||
        (fechaFin && !fechaValida(fechaFin))
    ) {
        res.status(400).json({
            mensaje: "Las fechas del reporte no son válidas."
        });

        return null;
    }

    if (fechaInicio && fechaFin && fechaInicio > fechaFin) {
        res.status(400).json({
            mensaje: "La fecha inicial no puede ser posterior a la fecha final."
        });

        return null;
    }

    return { fechaInicio, fechaFin };
};

const agregarFiltroFechas = (
    campo,
    filtros,
    condiciones,
    parametros
) => {
    if (filtros.fechaInicio) {
        condiciones.push(`${campo} >= ?`);
        parametros.push(`${filtros.fechaInicio} 00:00:00`);
    }

    if (filtros.fechaFin) {
        condiciones.push(
            `${campo} < DATE_ADD(?, INTERVAL 1 DAY)`
        );

        parametros.push(filtros.fechaFin);
    }
};

const construirWhere = condiciones =>
    condiciones.length
        ? `WHERE ${condiciones.join(" AND ")}`
        : "";

const redondear = valor =>
    Number(Number(valor || 0).toFixed(2));

const responderError = (res, error, mensaje) => {
    console.error(mensaje, error.message);

    return res.status(500).json({ mensaje });
};


// =====================================================
// 1. REPORTE DE VENTAS
// GET /api/reportes/ventas
// =====================================================

export const reporteVentas = async (req, res) => {
    try {
        const filtros = obtenerFiltrosFecha(req, res);

        if (!filtros) return;

        const condiciones = [];
        const parametros = [];

        agregarFiltroFechas(
            "s.date_sale",
            filtros,
            condiciones,
            parametros
        );

        if (req.query.zona) {
            condiciones.push("sd.zone_name_snapshot = ?");
            parametros.push(req.query.zona);
        }

        if (req.query.medioPago) {
            condiciones.push("s.payment_method_snapshot = ?");
            parametros.push(req.query.medioPago);
        }

        const where = construirWhere(condiciones);

        const [ventas] = await pool.query(
            `SELECT
                s.id_sale,
                s.date_sale,
                s.payment_method_snapshot,
                s.total_sale,
                s.status_sale,

                COUNT(sd.id_sale_detail) AS cantidad_detalles,
                COALESCE(SUM(sd.quantity), 0) AS cantidad_productos

             FROM sales s

             LEFT JOIN sale_details sd
                ON sd.id_sale = s.id_sale

             ${where}

             GROUP BY
                s.id_sale,
                s.date_sale,
                s.payment_method_snapshot,
                s.total_sale,
                s.status_sale

             ORDER BY s.date_sale DESC, s.id_sale DESC`,
            parametros
        );

        const condicionesDetalle = [...condiciones];
        const parametrosDetalle = [...parametros];

        const [porMedioPago] = await pool.query(
            `SELECT
                s.payment_method_snapshot AS medio_pago,
                COUNT(DISTINCT s.id_sale) AS cantidad_ventas,
                COALESCE(SUM(DISTINCT s.total_sale), 0) AS total

             FROM sales s

             LEFT JOIN sale_details sd
                ON sd.id_sale = s.id_sale

             ${where}

             GROUP BY s.payment_method_snapshot
             ORDER BY total DESC`,
            parametros
        );

        const [porZona] = await pool.query(
            `SELECT
                sd.zone_name_snapshot AS zona,
                COUNT(DISTINCT s.id_sale) AS cantidad_ventas,
                COALESCE(SUM(sd.subtotal), 0) AS total

             FROM sales s

             INNER JOIN sale_details sd
                ON sd.id_sale = s.id_sale

             ${where}

             GROUP BY sd.zone_name_snapshot
             ORDER BY total DESC`,
            parametros
        );

        const totalVendido = redondear(
            ventas.reduce(
                (total, venta) => total + Number(venta.total_sale),
                0
            )
        );

        const cantidadVentas = ventas.length;

        const [productos] = await pool.query(
            `SELECT
                sd.product_name_snapshot AS producto,
                sd.zone_name_snapshot AS zona,
                SUM(sd.quantity) AS cantidad,
                SUM(sd.subtotal) AS total

             FROM sales s

             INNER JOIN sale_details sd
                ON sd.id_sale = s.id_sale

             ${where}

             GROUP BY
                sd.product_name_snapshot,
                sd.zone_name_snapshot

             ORDER BY cantidad DESC, total DESC`,
            parametros
        );

        const [zonas] = await pool.query(`
            SELECT DISTINCT zone_name_snapshot AS name_zone
            FROM sale_details
            WHERE zone_name_snapshot IS NOT NULL
            ORDER BY zone_name_snapshot ASC
        `);

        const [medios] = await pool.query(`
            SELECT DISTINCT payment_method_snapshot AS name_payment
            FROM sales
            WHERE payment_method_snapshot IS NOT NULL
            ORDER BY payment_method_snapshot ASC
        `);

        res.json({
            resumen: {
                total_vendido: totalVendido,
                cantidad_ventas: cantidadVentas,
                promedio_venta: cantidadVentas
                    ? redondear(totalVendido / cantidadVentas)
                    : 0
            },
            ventas,
            porMedioPago,
            porZona,
            productos,
            zonas,
            mediosPago: medios
        });

    } catch (error) {
        responderError(
            res,
            error,
            "Error al generar el reporte de ventas."
        );
    }
};


// =====================================================
// 2. REPORTE DE GANANCIAS
// GET /api/reportes/ganancias
// =====================================================

export const reporteGanancias = async (req, res) => {
    try {
        const filtros = obtenerFiltrosFecha(req, res);

        if (!filtros) return;

        const condiciones = [];
        const parametros = [];

        agregarFiltroFechas(
            "s.date_sale",
            filtros,
            condiciones,
            parametros
        );

        if (req.query.zona) {
            condiciones.push("sd.zone_name_snapshot = ?");
            parametros.push(req.query.zona);
        }

        const where = construirWhere(condiciones);

        const [productos] = await pool.query(
            `SELECT
                sd.product_name_snapshot AS producto,
                sd.zone_name_snapshot AS zona,
                SUM(sd.quantity) AS cantidad,

                SUM(
                    sd.quantity * sd.unit_cost_snapshot
                ) AS inversion,

                SUM(sd.subtotal) AS venta,

                SUM(
                    sd.subtotal -
                    (sd.quantity * sd.unit_cost_snapshot)
                ) AS ganancia

             FROM sales s

             INNER JOIN sale_details sd
                ON sd.id_sale = s.id_sale

             ${where}

             GROUP BY
                sd.product_name_snapshot,
                sd.zone_name_snapshot

             ORDER BY ganancia DESC`,
            parametros
        );

        const [totales] = await pool.query(
            `SELECT
                COALESCE(
                    SUM(sd.quantity * sd.unit_cost_snapshot),
                    0
                ) AS inversion,

                COALESCE(SUM(sd.subtotal), 0) AS venta,

                COALESCE(
                    SUM(
                        sd.subtotal -
                        (sd.quantity * sd.unit_cost_snapshot)
                    ),
                    0
                ) AS ganancia

             FROM sales s

             INNER JOIN sale_details sd
                ON sd.id_sale = s.id_sale

             ${where}`,
            parametros
        );

        const inversion = redondear(totales[0].inversion);
        const venta = redondear(totales[0].venta);
        const ganancia = redondear(totales[0].ganancia);

        const [porZona] = await pool.query(
            `SELECT
                sd.zone_name_snapshot AS zona,

                SUM(
                    sd.quantity * sd.unit_cost_snapshot
                ) AS inversion,

                SUM(sd.subtotal) AS venta,

                SUM(
                    sd.subtotal -
                    (sd.quantity * sd.unit_cost_snapshot)
                ) AS ganancia

             FROM sales s

             INNER JOIN sale_details sd
                ON sd.id_sale = s.id_sale

             ${where}

             GROUP BY sd.zone_name_snapshot
             ORDER BY ganancia DESC`,
            parametros
        );

        res.json({
            resumen: {
                inversion,
                venta,
                ganancia,
                margen: venta > 0
                    ? redondear((ganancia / venta) * 100)
                    : 0
            },
            productos: productos.map(producto => ({
                ...producto,
                inversion: redondear(producto.inversion),
                venta: redondear(producto.venta),
                ganancia: redondear(producto.ganancia)
            })),
            porZona: porZona.map(zona => ({
                ...zona,
                inversion: redondear(zona.inversion),
                venta: redondear(zona.venta),
                ganancia: redondear(zona.ganancia)
            }))
        });

    } catch (error) {
        responderError(
            res,
            error,
            "Error al generar el reporte de ganancias."
        );
    }
};


// =====================================================
// 3. REPORTE DE INVENTARIO
// GET /api/reportes/inventario
// =====================================================

export const reporteInventario = async (req, res) => {
    try {
        const tipo = String(
            req.query.tipo ?? "PRODUCTOS"
        ).toUpperCase();

        if (!["PRODUCTOS", "INSUMOS"].includes(tipo)) {
            return res.status(400).json({
                mensaje: "El tipo de inventario no es válido."
            });
        }

        const esProducto = tipo === "PRODUCTOS";

        const condiciones = [];
        const parametros = [];

        if (req.query.zona && esProducto) {
            condiciones.push("p.id_zone = ?");
            parametros.push(Number(req.query.zona));
        }

        if (req.query.estado === "BAJO") {
            condiciones.push("item.stock_current <= item.min_stock");
        } else if (req.query.estado === "NORMAL") {
            condiciones.push("item.stock_current > item.min_stock");
        } else if (req.query.estado) {
            return res.status(400).json({
                mensaje: "El estado de inventario no es válido."
            });
        }

        let consulta;

        if (esProducto) {
            consulta = `
                SELECT
                    p.id_prod AS id_item,
                    p.name_prod AS nombre,
                    'PRODUCTO' AS tipo,
                    p.id_zone,
                    z.name_zone AS zona,
                    u.name_unit AS unidad,
                    p.stock_current,
                    p.min_stock,
                    p.avg_purchase_cost AS costo_unitario,
                    p.sale_price AS precio_venta,
                    p.status_prod AS estado,
                    (p.stock_current * p.avg_purchase_cost) AS valor

                FROM products p

                INNER JOIN zones z
                    ON z.id_zone = p.id_zone

                INNER JOIN unit_types u
                    ON u.id_unit = p.id_unit_type

                INNER JOIN products item
                    ON item.id_prod = p.id_prod
            `;
        } else {
            consulta = `
                SELECT
                    s.id_supply AS id_item,
                    s.name_supply AS nombre,
                    'INSUMO' AS tipo,
                    NULL AS id_zone,
                    NULL AS zona,
                    u.name_unit AS unidad,
                    s.stock_current,
                    s.min_stock,
                    s.avg_purchase_cost AS costo_unitario,
                    NULL AS precio_venta,
                    s.status_supply AS estado,
                    (s.stock_current * s.avg_purchase_cost) AS valor

                FROM supplies s

                INNER JOIN unit_types u
                    ON u.id_unit = s.id_unit_type

                INNER JOIN supplies item
                    ON item.id_supply = s.id_supply
            `;
        }

        const where = construirWhere(condiciones);

        const [elementos] = await pool.query(
            `${consulta}
             ${where}
             ORDER BY nombre ASC`,
            parametros
        );

        const cantidad = elementos.length;

        const bajoStock = elementos.filter(
            item => Number(item.stock_current) <= Number(item.min_stock)
        ).length;

        const valorInventario = redondear(
            elementos.reduce(
                (total, item) => total + Number(item.valor),
                0
            )
        );

        res.json({
            tipo,
            resumen: {
                cantidad,
                bajo_stock: bajoStock,
                valor_inventario: valorInventario
            },
            elementos
        });

    } catch (error) {
        responderError(
            res,
            error,
            "Error al generar el reporte de inventario."
        );
    }
};


// =====================================================
// 4. MOVIMIENTOS DE INVENTARIO
// GET /api/reportes/movimientos-inventario
// =====================================================

export const reporteMovimientosInventario = async (req, res) => {
    try {
        const filtros = obtenerFiltrosFecha(req, res);

        if (!filtros) return;

        const condicionesProducto = [];
        const parametrosProducto = [];

        const condicionesInsumo = [];
        const parametrosInsumo = [];

        agregarFiltroFechas(
            "pm.date_movement",
            filtros,
            condicionesProducto,
            parametrosProducto
        );

        agregarFiltroFechas(
            "sm.date_movement",
            filtros,
            condicionesInsumo,
            parametrosInsumo
        );

        const tipo = String(req.query.tipo ?? "").toUpperCase();

        if (tipo && !["PRODUCTO", "INSUMO"].includes(tipo)) {
            return res.status(400).json({
                mensaje: "El tipo de movimiento no es válido."
            });
        }

        if (!tipo || tipo === "PRODUCTO") {
            const [productos] = await pool.query(
                `SELECT
                    pm.id_product_movement AS id_movement,
                    'PRODUCTO' AS inventory_type,
                    p.name_prod AS item_name,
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

                 ${construirWhere(condicionesProducto)}`,
                parametrosProducto
            );

            var movimientosProducto = productos;
        } else {
            var movimientosProducto = [];
        }

        if (!tipo || tipo === "INSUMO") {
            const [insumos] = await pool.query(
                `SELECT
                    sm.id_supply_movement AS id_movement,
                    'INSUMO' AS inventory_type,
                    s.name_supply AS item_name,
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

                 ${construirWhere(condicionesInsumo)}`,
                parametrosInsumo
            );

            var movimientosInsumo = insumos;
        } else {
            var movimientosInsumo = [];
        }

        const movimientos = [
            ...movimientosProducto,
            ...movimientosInsumo
        ].sort(
            (a, b) =>
                new Date(b.date_movement) -
                new Date(a.date_movement)
        );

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
// 5. REPORTE DE ECONOMÍA
// GET /api/reportes/economia
// =====================================================

export const reporteEconomia = async (req, res) => {
    try {
        const filtros = obtenerFiltrosFecha(req, res);

        if (!filtros) return;

        const condiciones = [];
        const parametros = [];

        agregarFiltroFechas(
            "a.date_accounting",
            filtros,
            condiciones,
            parametros
        );

        if (req.query.tipo) {
            if (!["IN", "OUT"].includes(req.query.tipo)) {
                return res.status(400).json({
                    mensaje: "El tipo de movimiento económico no es válido."
                });
            }

            condiciones.push("c.type_concept = ?");
            parametros.push(req.query.tipo);
        }

        const where = construirWhere(condiciones);

        const [movimientos] = await pool.query(
            `SELECT
                a.id_accounting,
                a.date_accounting,
                a.id_concept,
                c.name_concept,
                c.type_concept,
                a.amount,
                a.description

             FROM accountings a

             INNER JOIN concept_details c
                ON c.id_concept = a.id_concept

             ${where}

             ORDER BY a.date_accounting DESC, a.id_accounting DESC`,
            parametros
        );

        const [resumen] = await pool.query(
            `SELECT
                COALESCE(
                    SUM(
                        CASE WHEN c.type_concept = 'IN'
                        THEN a.amount ELSE 0 END
                    ),
                    0
                ) AS ingresos,

                COALESCE(
                    SUM(
                        CASE WHEN c.type_concept = 'OUT'
                        THEN a.amount ELSE 0 END
                    ),
                    0
                ) AS gastos

             FROM accountings a

             INNER JOIN concept_details c
                ON c.id_concept = a.id_concept

             ${where}`,
            parametros
        );

        const [porConcepto] = await pool.query(
            `SELECT
                c.name_concept,
                c.type_concept,
                SUM(a.amount) AS total,
                COUNT(a.id_accounting) AS cantidad

             FROM accountings a

             INNER JOIN concept_details c
                ON c.id_concept = a.id_concept

             ${where}

             GROUP BY c.id_concept, c.name_concept, c.type_concept
             ORDER BY total DESC`,
            parametros
        );

        const ingresos = redondear(resumen[0].ingresos);
        const gastos = redondear(resumen[0].gastos);

        res.json({
            resumen: {
                ingresos,
                gastos,
                balance: redondear(ingresos - gastos)
            },
            movimientos,
            porConcepto
        });

    } catch (error) {
        responderError(
            res,
            error,
            "Error al generar el reporte de economía."
        );
    }
};


// =====================================================
// 6. REPORTE DE CAJA
// GET /api/reportes/caja
// =====================================================

export const reporteCaja = async (req, res) => {
    try {
        const filtros = obtenerFiltrosFecha(req, res);

        if (!filtros) return;

        const condiciones = [];
        const parametros = [];

        agregarFiltroFechas(
            "cr.cash_date",
            filtros,
            condiciones,
            parametros
        );

        const where = construirWhere(condiciones);

        const [cajas] = await pool.query(
            `SELECT
                cr.id_cash_register,
                cr.cash_date,
                cr.opening_cash,
                cr.expected_cash,
                cr.counted_cash,
                cr.difference_cash,
                cr.opened_at,
                cr.closed_at,
                cr.status_cash,
                cr.notes

             FROM cash_registers cr

             ${where}

             ORDER BY cr.cash_date DESC, cr.id_cash_register DESC`,
            parametros
        );

        const cerradas = cajas.filter(
            caja => caja.status_cash !== "OP"
        );

        const resumen = {
            cantidad_cajas: cerradas.length,

            diferencia_total: redondear(
                cerradas.reduce(
                    (total, caja) =>
                        total + Number(caja.difference_cash || 0),
                    0
                )
            ),

            efectivo_esperado: redondear(
                cerradas.reduce(
                    (total, caja) =>
                        total + Number(caja.expected_cash || 0),
                    0
                )
            )
        };

        res.json({
            resumen,
            cajas
        });

    } catch (error) {
        responderError(
            res,
            error,
            "Error al generar el reporte de caja."
        );
    }
};


// =====================================================
// 7. MOVIMIENTOS DE CAJA
// GET /api/reportes/movimientos-caja
// =====================================================

export const reporteMovimientosCaja = async (req, res) => {
    try {
        const filtros = obtenerFiltrosFecha(req, res);

        if (!filtros) return;

        const condiciones = [];
        const parametros = [];

        agregarFiltroFechas(
            "cm.date_movement",
            filtros,
            condiciones,
            parametros
        );

        if (req.query.idCaja) {
            const idCaja = Number(req.query.idCaja);

            if (!Number.isInteger(idCaja) || idCaja <= 0) {
                return res.status(400).json({
                    mensaje: "El identificador de caja no es válido."
                });
            }

            condiciones.push("cm.id_cash_register = ?");
            parametros.push(idCaja);
        }

        const [movimientos] = await pool.query(
            `SELECT
                cm.id_cash_movement,
                cm.id_cash_register,
                cm.date_movement,
                cm.movement_type,
                cm.amount,
                cm.description

             FROM cash_movements cm

             ${construirWhere(condiciones)}

             ORDER BY cm.date_movement DESC, cm.id_cash_movement DESC`,
            parametros
        );

        res.json(movimientos);

    } catch (error) {
        responderError(
            res,
            error,
            "Error al consultar los movimientos de caja."
        );
    }
};
