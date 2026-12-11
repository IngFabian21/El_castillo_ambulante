
import pool from "../config/database.js";

// =====================================================
// 1. CONSULTAR UNIDADES DE MEDIDA
// =====================================================

export const listarUnidades = async (req, res) => {
    try {
        const [unidades] = await pool.query(`
            SELECT
                id_unit,
                name_unit
            FROM unit_types
            ORDER BY name_unit ASC
        `);

        res.json(unidades);

    } catch (error) {
        console.error("Error al consultar unidades:", error.message);

        res.status(500).json({
            mensaje: "Error al consultar las unidades de medida."
        });
    }
};


// =====================================================
// 2. CONSULTAR PRODUCTOS
// =====================================================

export const listarProductos = async (req, res) => {
    try {
        const [productos] = await pool.query(`
            SELECT
                p.id_prod,
                p.name_prod,
                p.price,
                p.id_unit_type,
                p.min_stock,
                u.name_unit
            FROM products p
            INNER JOIN unit_types u
                ON p.id_unit_type = u.id_unit
            ORDER BY p.name_prod ASC
        `);

        res.json(productos);

    } catch (error) {
        console.error("Error al consultar productos:", error.message);

        res.status(500).json({
            mensaje: "Error al consultar los productos."
        });
    }
};


// =====================================================
// 3. CONSULTAR MOVIMIENTOS DE INVENTARIO
// =====================================================

export const listarMovimientos = async (req, res) => {
    try {
        const [movimientos] = await pool.query(`
            SELECT
                i.id_inventory,
                i.id_prod,
                p.name_prod,
                i.date_inv,
                i.input_inv,
                i.output_inv,
                i.lot_total
            FROM inventorys i
            INNER JOIN products p
                ON i.id_prod = p.id_prod
            ORDER BY
                i.date_inv DESC,
                i.id_inventory DESC
        `);

        res.json(movimientos);

    } catch (error) {
        console.error("Error al consultar movimientos:", error.message);

        res.status(500).json({
            mensaje: "Error al consultar los movimientos de inventario."
        });
    }
};

// =====================================================
// 4. CREAR PRODUCTOS
// =====================================================
export const crearProducto = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const {
            name_prod,
            price,
            id_unit_type,
            min_stock,
            existenciaInicial
        } = req.body;

        // Validaciones
        if (
            !name_prod ||
            price === undefined ||
            !id_unit_type ||
            min_stock === undefined ||
            existenciaInicial === undefined
        ) {
            return res.status(400).json({
                mensaje: "Todos los campos obligatorios deben estar completos."
            });
        }

        if (
            Number(price) < 0 ||
            Number(min_stock) < 0 ||
            Number(existenciaInicial) < 0
        ) {
            return res.status(400).json({
                mensaje: "Los valores numéricos no pueden ser negativos."
            });
        }

        await conexion.beginTransaction();

        // Verificar que exista la unidad de medida
        const [unidades] = await conexion.query(
            `SELECT id_unit FROM unit_types WHERE id_unit = ?`,
            [id_unit_type]
        );

        if (unidades.length === 0) {
            await conexion.rollback();

            return res.status(400).json({
                mensaje: "La unidad de medida seleccionada no existe."
            });
        }

        // Registrar producto
        const [resultado] = await conexion.query(
            `INSERT INTO products
            (name_prod, price, id_unit_type, min_stock)
            VALUES (?, ?, ?, ?)`,
            [
                name_prod.trim(),
                Number(price),
                Number(id_unit_type),
                Number(min_stock)
            ]
        );

        const idProducto = resultado.insertId;

        // Registrar existencia inicial únicamente si es mayor que cero
        if (Number(existenciaInicial) > 0) {
            await conexion.query(
                `INSERT INTO inventorys
                (id_prod, date_inv, input_inv, output_inv, lot_total)
                VALUES (?, CURDATE(), ?, 0, ?)`,
                [
                    idProducto,
                    Number(existenciaInicial),
                    Number(existenciaInicial)
                ]
            );
        }

        await conexion.commit();

        res.status(201).json({
            mensaje: "Producto registrado correctamente.",
            id_prod: idProducto
        });

    } catch (error) {
        await conexion.rollback();

        console.error("Error al registrar producto:", error.message);

        res.status(500).json({
            mensaje: "No fue posible registrar el producto."
        });

    } finally {
        conexion.release();
    }
};

// =====================================================
// 5. CREAR MOVIMIENTO
// =====================================================
export const crearMovimiento = async (req, res) => {
    const conexion = await pool.getConnection();
    let transaccionIniciada = false;

    try {
        const { id_prod, date_inv, tipo, cantidad } = req.body;

        const idProducto = Number(id_prod);
        const cantidadMovimiento = Number(cantidad);

        // Validaciones
        if (
            !Number.isInteger(idProducto) ||
            idProducto <= 0 ||
            !date_inv ||
            !["entrada", "salida"].includes(tipo) ||
            !Number.isFinite(cantidadMovimiento) ||
            cantidadMovimiento <= 0
        ) {
            return res.status(400).json({
                mensaje: "Los datos del movimiento no son válidos."
            });
        }

        // La cantidad admite máximo tres decimales.
        if (
            Math.round(cantidadMovimiento * 1000) / 1000 !==
            cantidadMovimiento
        ) {
            return res.status(400).json({
                mensaje: "La cantidad admite máximo tres decimales."
            });
        }

        await conexion.beginTransaction();
        transaccionIniciada = true;

        // Bloquear el producto para evitar movimientos simultáneos
        // que calculen existencias incorrectas.
        const [productos] = await conexion.query(
            `SELECT id_prod
             FROM products
             WHERE id_prod = ?
             FOR UPDATE`,
            [idProducto]
        );

        if (!productos.length) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(404).json({
                mensaje: "El producto seleccionado no existe."
            });
        }

        // Consultar el último movimiento cronológico.
        const [ultimos] = await conexion.query(
            `SELECT id_inventory, date_inv
             FROM inventorys
             WHERE id_prod = ?
             ORDER BY date_inv DESC, id_inventory DESC
             LIMIT 1`,
            [idProducto]
        );

        if (
            ultimos.length &&
            date_inv < String(ultimos[0].date_inv).slice(0, 10)
        ) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "La fecha no puede ser anterior al último movimiento registrado."
            });
        }

        // Calcular la existencia a partir de todo el historial.
        const [saldos] = await conexion.query(
            `SELECT
                COALESCE(SUM(input_inv), 0) AS total_entradas,
                COALESCE(SUM(output_inv), 0) AS total_salidas
             FROM inventorys
             WHERE id_prod = ?`,
            [idProducto]
        );

        const existenciaActual =
            Number(saldos[0].total_entradas) -
            Number(saldos[0].total_salidas);

        let entrada = 0;
        let salida = 0;

        if (tipo === "entrada") {
            entrada = cantidadMovimiento;
        } else {
            salida = cantidadMovimiento;

            if (salida > existenciaActual) {
                await conexion.rollback();
                transaccionIniciada = false;

                return res.status(400).json({
                    mensaje: `No hay suficiente existencia. Disponible: ${existenciaActual}.`
                });
            }
        }

        const nuevoSaldo = existenciaActual + entrada - salida;

        // Registrar movimiento.
        const [resultado] = await conexion.query(
            `INSERT INTO inventorys
                (id_prod, date_inv, input_inv, output_inv, lot_total)
             VALUES (?, ?, ?, ?, ?)`,
            [
                idProducto,
                date_inv,
                entrada,
                salida,
                nuevoSaldo
            ]
        );

        await conexion.commit();
        transaccionIniciada = false;

        res.status(201).json({
            mensaje: "Movimiento registrado correctamente.",
            movimiento: {
                id_inventory: resultado.insertId,
                id_prod: idProducto,
                date_inv,
                input_inv: entrada,
                output_inv: salida,
                lot_total: nuevoSaldo
            }
        });

    } catch (error) {

        if (transaccionIniciada) {
            await conexion.rollback();
        }

        console.error("Error al registrar movimiento:", error.message);

        res.status(500).json({
            mensaje: "No fue posible registrar el movimiento."
        });

    } finally {
        conexion.release();
    }
};