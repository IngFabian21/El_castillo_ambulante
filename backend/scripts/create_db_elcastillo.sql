-- =========================================================
-- BASE DE DATOS: db_elcastillo
-- Sistema administrativo para tienda de regalos
-- MySQL 8.0.16+
--
-- IMPORTANTE:
-- 1. Este script crea una base NUEVA para la tienda.
-- 2. No elimina ni modifica db_softemp ni sus tablas actuales.
-- 3. Antes de conectar el backend, DB_NAME debe apuntar a db_elcastillo.
-- 4. Las existencias se actualizan desde el backend dentro de transacciones.
-- =========================================================

CREATE DATABASE IF NOT EXISTS db_elcastillo
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE db_elcastillo;

-- =========================================================
-- 1. USERS
-- Se conserva la estructura de autenticación del proyecto.
-- =========================================================

CREATE TABLE IF NOT EXISTS USERS (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_user VARCHAR(50) NOT NULL,
    name_ VARCHAR(100) NOT NULL,
    pass VARCHAR(255) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_name_user (name_user)
) ENGINE=InnoDB;

-- =========================================================
-- 2. ZONES
-- Secciones físicas de la tienda.
-- Un producto pertenece a una sola zona.
-- =========================================================

CREATE TABLE IF NOT EXISTS ZONES (
    id_zone INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_zone VARCHAR(80) NOT NULL,
    description VARCHAR(200) NULL,
    status_zone CHAR(2) NOT NULL DEFAULT 'AC',
    PRIMARY KEY (id_zone),
    UNIQUE KEY uq_zones_name (name_zone),
    CONSTRAINT chk_zones_status CHECK (status_zone IN ('AC', 'IN'))
) ENGINE=InnoDB;

-- =========================================================
-- 3. PAYMENT_METHODS
-- Medios configurables. Se desactivan, no se eliminan
-- cuando ya han sido utilizados.
-- =========================================================

CREATE TABLE IF NOT EXISTS PAYMENT_METHODS (
    id_payment_method INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_payment VARCHAR(60) NOT NULL,
    status_payment CHAR(2) NOT NULL DEFAULT 'AC',
    PRIMARY KEY (id_payment_method),
    UNIQUE KEY uq_payment_methods_name (name_payment),
    CONSTRAINT chk_payment_methods_status
        CHECK (status_payment IN ('AC', 'IN'))
) ENGINE=InnoDB;

-- =========================================================
-- 4. UNIT_TYPES
-- Unidades de medida compartidas por productos e insumos.
-- =========================================================

CREATE TABLE IF NOT EXISTS UNIT_TYPES (
    id_unit INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_unit VARCHAR(50) NOT NULL,
    descrip VARCHAR(150) NULL,
    PRIMARY KEY (id_unit),
    UNIQUE KEY uq_unit_name (name_unit)
) ENGINE=InnoDB;

-- =========================================================
-- 5. PRODUCTS
-- Productos que se venden en la tienda.
--
-- avg_purchase_cost: costo promedio ponderado vigente.
-- stock_current: existencia actual, mantenida por el backend.
-- La existencia inicial se registra como movimiento INITIAL.
-- =========================================================

CREATE TABLE IF NOT EXISTS PRODUCTS (
    id_prod INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_prod VARCHAR(120) NOT NULL,
    description VARCHAR(250) NULL,
    id_zone INT UNSIGNED NOT NULL,
    id_unit_type INT UNSIGNED NOT NULL,
    avg_purchase_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
    sale_price DECIMAL(14,2) NOT NULL,
    stock_current DECIMAL(12,3) NOT NULL DEFAULT 0,
    min_stock DECIMAL(12,3) NOT NULL DEFAULT 0,
    status_prod CHAR(2) NOT NULL DEFAULT 'AC',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_prod),
    KEY idx_products_zone (id_zone),
    KEY idx_products_unit (id_unit_type),
    KEY idx_products_status (status_prod),
    CONSTRAINT chk_products_avg_cost CHECK (avg_purchase_cost >= 0),
    CONSTRAINT chk_products_sale_price CHECK (sale_price >= 0),
    CONSTRAINT chk_products_stock CHECK (stock_current >= 0),
    CONSTRAINT chk_products_min_stock CHECK (min_stock >= 0),
    CONSTRAINT chk_products_status CHECK (status_prod IN ('AC', 'IN')),
    CONSTRAINT fk_products_zone FOREIGN KEY (id_zone)
        REFERENCES ZONES(id_zone)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_products_unit FOREIGN KEY (id_unit_type)
        REFERENCES UNIT_TYPES(id_unit)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 6. SUPPLIES
-- Insumos: no tienen zona ni precio de venta.
-- =========================================================

CREATE TABLE IF NOT EXISTS SUPPLIES (
    id_supply INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_supply VARCHAR(120) NOT NULL,
    description VARCHAR(250) NULL,
    id_unit_type INT UNSIGNED NOT NULL,
    avg_purchase_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
    stock_current DECIMAL(12,3) NOT NULL DEFAULT 0,
    min_stock DECIMAL(12,3) NOT NULL DEFAULT 0,
    status_supply CHAR(2) NOT NULL DEFAULT 'AC',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_supply),
    KEY idx_supplies_unit (id_unit_type),
    KEY idx_supplies_status (status_supply),
    CONSTRAINT chk_supplies_avg_cost CHECK (avg_purchase_cost >= 0),
    CONSTRAINT chk_supplies_stock CHECK (stock_current >= 0),
    CONSTRAINT chk_supplies_min_stock CHECK (min_stock >= 0),
    CONSTRAINT chk_supplies_status CHECK (status_supply IN ('AC', 'IN')),
    CONSTRAINT fk_supplies_unit FOREIGN KEY (id_unit_type)
        REFERENCES UNIT_TYPES(id_unit)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 7. CASH_REGISTERS
-- Una apertura por fecha. Las ventas se asocian a la caja abierta.
-- expected_cash se calcula al cerrar:
-- base + ventas en efectivo + entradas - salidas de caja.
-- =========================================================

CREATE TABLE IF NOT EXISTS CASH_REGISTERS (
    id_cash_register INT UNSIGNED NOT NULL AUTO_INCREMENT,
    cash_date DATE NOT NULL,
    opening_cash DECIMAL(14,2) NOT NULL DEFAULT 0,
    expected_cash DECIMAL(14,2) NULL,
    counted_cash DECIMAL(14,2) NULL,
    difference_cash DECIMAL(14,2) NULL,
    opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_at DATETIME NULL,
    opened_by INT UNSIGNED NOT NULL,
    closed_by INT UNSIGNED NULL,
    status_cash CHAR(2) NOT NULL DEFAULT 'OP',
    notes VARCHAR(250) NULL,
    PRIMARY KEY (id_cash_register),
    UNIQUE KEY uq_cash_register_date (cash_date),
    KEY idx_cash_register_status (status_cash),
    CONSTRAINT chk_cash_opening CHECK (opening_cash >= 0),
    CONSTRAINT chk_cash_expected CHECK (expected_cash IS NULL OR expected_cash >= 0),
    CONSTRAINT chk_cash_counted CHECK (counted_cash IS NULL OR counted_cash >= 0),
    CONSTRAINT chk_cash_status CHECK (status_cash IN ('OP', 'CL')),
    CONSTRAINT fk_cash_opened_by FOREIGN KEY (opened_by)
        REFERENCES USERS(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_cash_closed_by FOREIGN KEY (closed_by)
        REFERENCES USERS(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 8. SALES
-- Una venta usa exactamente un medio de pago.
-- Se guarda el nombre del medio como fotografía histórica.
-- No se registra cliente.
-- =========================================================

CREATE TABLE IF NOT EXISTS SALES (
    id_sale INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_cash_register INT UNSIGNED NOT NULL,
    id_user INT UNSIGNED NOT NULL,
    id_payment_method INT UNSIGNED NOT NULL,
    payment_method_snapshot VARCHAR(60) NOT NULL,
    date_sale DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total_sale DECIMAL(14,2) NOT NULL DEFAULT 0,
    status_sale CHAR(2) NOT NULL DEFAULT 'AC',
    PRIMARY KEY (id_sale),
    KEY idx_sales_cash_register (id_cash_register),
    KEY idx_sales_user (id_user),
    KEY idx_sales_payment_method (id_payment_method),
    KEY idx_sales_date (date_sale),
    KEY idx_sales_status (status_sale),
    CONSTRAINT chk_sales_total CHECK (total_sale >= 0),
    CONSTRAINT chk_sales_status CHECK (status_sale IN ('AC', 'AN')),
    CONSTRAINT fk_sales_cash_register FOREIGN KEY (id_cash_register)
        REFERENCES CASH_REGISTERS(id_cash_register)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_sales_user FOREIGN KEY (id_user)
        REFERENCES USERS(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_sales_payment_method FOREIGN KEY (id_payment_method)
        REFERENCES PAYMENT_METHODS(id_payment_method)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 9. SALE_DETAILS
-- Guarda fotografías del nombre, zona, precio y costo al vender.
-- Una misma venta tendrá una sola línea por producto;
-- si se agregan unidades, se acumula la cantidad de esa línea.
-- =========================================================

CREATE TABLE IF NOT EXISTS SALE_DETAILS (
    id_sale_detail INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_sale INT UNSIGNED NOT NULL,
    id_prod INT UNSIGNED NOT NULL,
    product_name_snapshot VARCHAR(120) NOT NULL,
    zone_name_snapshot VARCHAR(80) NOT NULL,
    quantity DECIMAL(12,3) NOT NULL,
    unit_sale_price DECIMAL(14,2) NOT NULL,
    unit_cost_snapshot DECIMAL(14,2) NOT NULL,
    subtotal DECIMAL(14,2) NOT NULL,
    PRIMARY KEY (id_sale_detail),
    UNIQUE KEY uq_sale_product (id_sale, id_prod),
    KEY idx_sale_details_product (id_prod),
    CONSTRAINT chk_sale_detail_quantity CHECK (quantity > 0),
    CONSTRAINT chk_sale_detail_sale_price CHECK (unit_sale_price >= 0),
    CONSTRAINT chk_sale_detail_cost CHECK (unit_cost_snapshot >= 0),
    CONSTRAINT chk_sale_detail_subtotal CHECK (subtotal >= 0),
    CONSTRAINT fk_sale_details_sale FOREIGN KEY (id_sale)
        REFERENCES SALES(id_sale)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_sale_details_product FOREIGN KEY (id_prod)
        REFERENCES PRODUCTS(id_prod)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 10. PRODUCT_MOVEMENTS
-- Entradas, salidas manuales, stock inicial y salidas por venta.
-- Para una salida por venta, id_sale_detail identifica su origen.
-- unit_cost registra el costo promedio vigente en ese movimiento.
-- =========================================================

CREATE TABLE IF NOT EXISTS PRODUCT_MOVEMENTS (
    id_product_movement INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_prod INT UNSIGNED NOT NULL,
    id_user INT UNSIGNED NOT NULL,
    id_sale_detail INT UNSIGNED NULL,
    date_movement DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    movement_type CHAR(3) NOT NULL,
    source_type VARCHAR(12) NOT NULL,
    quantity DECIMAL(12,3) NOT NULL,
    unit_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
    total_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
    note VARCHAR(250) NULL,
    PRIMARY KEY (id_product_movement),
    KEY idx_product_movements_product_date (id_prod, date_movement),
    KEY idx_product_movements_sale_detail (id_sale_detail),
    KEY idx_product_movements_user (id_user),
    CONSTRAINT chk_product_movement_type CHECK (movement_type IN ('ENT', 'SAL')),
    CONSTRAINT chk_product_movement_source
        CHECK (source_type IN ('INITIAL', 'PURCHASE', 'MANUAL', 'SALE', 'ADJUST')),
    CONSTRAINT chk_product_movement_quantity CHECK (quantity > 0),
    CONSTRAINT chk_product_movement_cost CHECK (unit_cost >= 0 AND total_cost >= 0),
    -- La regla source_type='SALE' requiere movement_type='SAL'
    -- e id_sale_detail no nulo; se valida en el backend para evitar
    -- la incompatibilidad de MySQL entre CHECK y FK con acciones referenciales.
    CONSTRAINT fk_product_movements_product FOREIGN KEY (id_prod)
        REFERENCES PRODUCTS(id_prod)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_product_movements_user FOREIGN KEY (id_user)
        REFERENCES USERS(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_product_movements_sale_detail FOREIGN KEY (id_sale_detail)
        REFERENCES SALE_DETAILS(id_sale_detail)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 11. SUPPLY_MOVEMENTS
-- Entradas y salidas manuales de insumos.
-- Los insumos no se descuentan por ventas de productos.
-- =========================================================

CREATE TABLE IF NOT EXISTS SUPPLY_MOVEMENTS (
    id_supply_movement INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_supply INT UNSIGNED NOT NULL,
    id_user INT UNSIGNED NOT NULL,
    date_movement DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    movement_type CHAR(3) NOT NULL,
    source_type VARCHAR(12) NOT NULL,
    quantity DECIMAL(12,3) NOT NULL,
    unit_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
    total_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
    note VARCHAR(250) NULL,
    PRIMARY KEY (id_supply_movement),
    KEY idx_supply_movements_supply_date (id_supply, date_movement),
    KEY idx_supply_movements_user (id_user),
    CONSTRAINT chk_supply_movement_type CHECK (movement_type IN ('ENT', 'SAL')),
    CONSTRAINT chk_supply_movement_source
        CHECK (source_type IN ('INITIAL', 'PURCHASE', 'MANUAL', 'ADJUST')),
    CONSTRAINT chk_supply_movement_quantity CHECK (quantity > 0),
    CONSTRAINT chk_supply_movement_cost CHECK (unit_cost >= 0 AND total_cost >= 0),
    CONSTRAINT fk_supply_movements_supply FOREIGN KEY (id_supply)
        REFERENCES SUPPLIES(id_supply)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_supply_movements_user FOREIGN KEY (id_user)
        REFERENCES USERS(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 12. CASH_MOVEMENTS
-- Movimientos manuales de efectivo distintos de las ventas.
-- Ejemplos: retiro de caja, ingreso de dinero para cambio.
-- =========================================================

CREATE TABLE IF NOT EXISTS CASH_MOVEMENTS (
    id_cash_movement INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_cash_register INT UNSIGNED NOT NULL,
    id_user INT UNSIGNED NOT NULL,
    date_movement DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    movement_type CHAR(3) NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    description VARCHAR(250) NOT NULL,
    PRIMARY KEY (id_cash_movement),
    KEY idx_cash_movements_register (id_cash_register),
    KEY idx_cash_movements_date (date_movement),
    CONSTRAINT chk_cash_movement_type CHECK (movement_type IN ('ENT', 'SAL')),
    CONSTRAINT chk_cash_movement_amount CHECK (amount > 0),
    CONSTRAINT fk_cash_movements_register FOREIGN KEY (id_cash_register)
        REFERENCES CASH_REGISTERS(id_cash_register)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_cash_movements_user FOREIGN KEY (id_user)
        REFERENCES USERS(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 13. CONCEPT_DETAILS
-- Se conserva el catálogo de conceptos de economía.
-- =========================================================

CREATE TABLE IF NOT EXISTS CONCEPT_DETAILS (
    id_concept INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_concept VARCHAR(100) NOT NULL,
    type_concept CHAR(3) NOT NULL,
    description VARCHAR(250) NULL,
    status_concept CHAR(2) NOT NULL DEFAULT 'AC',
    PRIMARY KEY (id_concept),
    CONSTRAINT chk_concepts_type CHECK (type_concept IN ('IN', 'OUT')),
    CONSTRAINT chk_concepts_status CHECK (status_concept IN ('AC', 'IN'))
) ENGINE=InnoDB;

-- =========================================================
-- 14. ACCOUNTINGS
-- Se conserva el registro económico manual del proyecto.
-- =========================================================

CREATE TABLE IF NOT EXISTS ACCOUNTINGS (
    id_accounting INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_concept INT UNSIGNED NOT NULL,
    id_user INT UNSIGNED NOT NULL,
    date_accounting DATE NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    description VARCHAR(250) NULL,
    PRIMARY KEY (id_accounting),
    KEY idx_accountings_concept (id_concept),
    KEY idx_accountings_user (id_user),
    KEY idx_accountings_date (date_accounting),
    CONSTRAINT chk_accountings_amount CHECK (amount > 0),
    CONSTRAINT fk_accountings_concept FOREIGN KEY (id_concept)
        REFERENCES CONCEPT_DETAILS(id_concept)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_accountings_user FOREIGN KEY (id_user)
        REFERENCES USERS(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- =========================================================
-- 15. DATOS INICIALES
-- =========================================================

INSERT IGNORE INTO UNIT_TYPES (name_unit, descrip) VALUES
('Kilogramo', 'Unidad de peso en kilogramos'),
('Gramo', 'Unidad de peso en gramos'),
('Litro', 'Unidad de volumen en litros'),
('Mililitro', 'Unidad de volumen en mililitros'),
('Unidad', 'Producto contado por unidad'),
('Paquete', 'Producto empacado'),
('Caja', 'Producto almacenado por caja'),
('Metro', 'Unidad de longitud en metros'),
('Centímetro', 'Unidad de longitud en centímetros');

INSERT IGNORE INTO PAYMENT_METHODS (name_payment, status_payment) VALUES
('Efectivo', 'AC'),
('Daviplata', 'AC'),
('Nequi', 'AC');

INSERT INTO ZONES (name_zone, description, status_zone)
VALUES
('Zona 1', 'Espacio destinado a ropa, pocillos y termos', 'AC'),
('Zona 2', 'Espacio destinado a cultara anime otaku', 'AC'),
('Zona 3', 'Espacio destinado a todo lo relacionado con gamer', 'AC'),
('Zona 4', 'Espacio destinado a todo lo relacionado con cultara Koreana y comida asiatica', 'AC'),
('Zona 5', 'Espacio de juegos de mesa y rompecabezas.', 'AC'),
('Zona 6', 'Espacio destinado a la cultura geek.', 'AC'),
('Zona 7', 'Espacio destinado a productos de papeleria y kawaii.', 'AC'),
('Zona 8', 'Espacio destinado a productos por impuslo.', 'AC'),
('Zona 9', 'Espacio destinado a productos que pueden ubicarse en varias zonas, como peluches, maletas y laminas sublimables', 'AC'),
('Zona Coleccionables', 'Espacio destinado a figuras de alta gama', 'AC'),
('Zona 3D', 'Espacio destinado a productos realizados en impresion 3D.', 'AC');

-- =========================================================
-- FIN DEL SCRIPT
-- =========================================================

ALTER TABLE unit_types
ADD COLUMN status_unit CHAR(2) NOT NULL DEFAULT 'AC';