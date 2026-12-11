-- =========================================================
-- BASE DE DATOS: db_softemp
-- Sistema administrativo webAdmEmp
-- MySQL 8.0.16+
-- Todos los ID son AUTO_INCREMENT independientes
-- =========================================================

CREATE DATABASE IF NOT EXISTS db_softemp
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE db_softemp;


-- =========================================================
-- 1. USERS
-- =========================================================

CREATE TABLE USERS (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_user VARCHAR(50) NOT NULL,
    name_ VARCHAR(100) NOT NULL,
    pass VARCHAR(255) NOT NULL,

    PRIMARY KEY (id),
    UNIQUE KEY uq_users_name_user (name_user)
) ENGINE=InnoDB;


-- =========================================================
-- 2. CLIENTS
-- =========================================================

CREATE TABLE CLIENTS (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_ctl VARCHAR(120) NOT NULL,
    phone VARCHAR(20),
    address_ctl VARCHAR(200),
    status_ctl CHAR(2) NOT NULL DEFAULT 'AC',

    PRIMARY KEY (id),

    CONSTRAINT chk_clients_status
        CHECK (status_ctl IN ('AC', 'IN'))
) ENGINE=InnoDB;


-- =========================================================
-- 3. T_ORDERS
-- =========================================================

CREATE TABLE T_ORDERS (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_cliente INT UNSIGNED NOT NULL,
    id_user INT UNSIGNED NOT NULL,
    date_ord DATE NOT NULL,

    PRIMARY KEY (id),

    KEY idx_orders_cliente (id_cliente),
    KEY idx_orders_user (id_user),
    KEY idx_orders_date (date_ord),

    CONSTRAINT fk_orders_clients
        FOREIGN KEY (id_cliente)
        REFERENCES CLIENTS(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_orders_users
        FOREIGN KEY (id_user)
        REFERENCES USERS(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;


-- =========================================================
-- 4. REFERENCESS
-- =========================================================

CREATE TABLE REFERENCESS (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_ref VARCHAR(120) NOT NULL,
    price DECIMAL(14,2) NOT NULL,
    status_ref CHAR(2) NOT NULL DEFAULT 'AC',

    PRIMARY KEY (id),

    CONSTRAINT chk_references_price
        CHECK (price >= 0),

    CONSTRAINT chk_references_status
        CHECK (status_ref IN ('AC', 'IN'))
) ENGINE=InnoDB;


-- =========================================================
-- 5. DETAILS
-- =========================================================

CREATE TABLE DETAILS (
    id_detail INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_reference INT UNSIGNED NOT NULL,
    id_order INT UNSIGNED NOT NULL,
    lot DECIMAL(12,3) NOT NULL,
    unit_price DECIMAL(14,2) NOT NULL,

    PRIMARY KEY (id_detail),

    UNIQUE KEY uq_details_order_reference
        (id_order, id_reference),

    KEY idx_details_reference (id_reference),

    CONSTRAINT chk_details_lot
        CHECK (lot > 0),

    CONSTRAINT chk_details_unit_price
        CHECK (unit_price >= 0),

    CONSTRAINT fk_details_reference
        FOREIGN KEY (id_reference)
        REFERENCES REFERENCESS(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_details_order
        FOREIGN KEY (id_order)
        REFERENCES T_ORDERS(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;


-- =========================================================
-- 6. COLLECTIONS
-- Una cobranza por factura
-- =========================================================

CREATE TABLE COLLECTIONS (
    id_collection INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_order INT UNSIGNED NOT NULL,
    date_cllt DATE NOT NULL,
    status_cllt CHAR(2) NOT NULL DEFAULT 'PE',

    PRIMARY KEY (id_collection),

    UNIQUE KEY uq_collections_order (id_order),

    CONSTRAINT chk_collections_status
        CHECK (status_cllt IN ('PA', 'AB', 'PE')),

    CONSTRAINT fk_collections_order
        FOREIGN KEY (id_order)
        REFERENCES T_ORDERS(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;


-- =========================================================
-- 7. COLLECTION_PAYMENTS
-- Historial de abonos realizados por clientes
-- =========================================================

CREATE TABLE COLLECTION_PAYMENTS (
    id_payment INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_cliente INT UNSIGNED NOT NULL,
    date_payment DATE NOT NULL,
    amount_payment DECIMAL(14,2) NOT NULL,

    PRIMARY KEY (id_payment),

    KEY idx_payments_cliente (id_cliente),
    KEY idx_payments_date (date_payment),

    CONSTRAINT chk_payments_amount
        CHECK (amount_payment > 0),

    CONSTRAINT fk_payments_client
        FOREIGN KEY (id_cliente)
        REFERENCES CLIENTS(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;


-- =========================================================
-- 8. PAYMENT_ALLOCATIONS
-- Distribución de abonos entre facturas
-- =========================================================

CREATE TABLE PAYMENT_ALLOCATIONS (
    id_allocation INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_payment INT UNSIGNED NOT NULL,
    id_collection INT UNSIGNED NOT NULL,
    amount_allocated DECIMAL(14,2) NOT NULL,

    PRIMARY KEY (id_allocation),

    UNIQUE KEY uq_payment_collection
        (id_payment, id_collection),

    KEY idx_allocations_collection (id_collection),

    CONSTRAINT chk_allocations_amount
        CHECK (amount_allocated > 0),

    CONSTRAINT fk_allocations_payment
        FOREIGN KEY (id_payment)
        REFERENCES COLLECTION_PAYMENTS(id_payment)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_allocations_collection
        FOREIGN KEY (id_collection)
        REFERENCES COLLECTIONS(id_collection)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;


-- =========================================================
-- 9. CONCEPT_DETAILS
-- =========================================================

CREATE TABLE CONCEPT_DETAILS (
    id_concept INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_concept VARCHAR(100) NOT NULL,
    type_concept CHAR(3) NOT NULL,
    description VARCHAR(250),
    status_concept CHAR(2) NOT NULL DEFAULT 'AC',

    PRIMARY KEY (id_concept),

    CONSTRAINT chk_concepts_type
        CHECK (type_concept IN ('IN', 'OUT')),

    CONSTRAINT chk_concepts_status
        CHECK (status_concept IN ('AC', 'IN'))
) ENGINE=InnoDB;


-- =========================================================
-- 10. ACCOUNTINGS
-- Movimientos económicos manuales
-- =========================================================

CREATE TABLE ACCOUNTINGS (
    id_accounting INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_concept INT UNSIGNED NOT NULL,
    id_user INT UNSIGNED NOT NULL,
    date_accounting DATE NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    description VARCHAR(250),

    PRIMARY KEY (id_accounting),

    KEY idx_accountings_concept (id_concept),
    KEY idx_accountings_user (id_user),
    KEY idx_accountings_date (date_accounting),

    CONSTRAINT chk_accountings_amount
        CHECK (amount > 0),

    CONSTRAINT fk_accountings_concept
        FOREIGN KEY (id_concept)
        REFERENCES CONCEPT_DETAILS(id_concept)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_accountings_user
        FOREIGN KEY (id_user)
        REFERENCES USERS(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;


-- =========================================================
-- 11. UNIT_TYPES
-- =========================================================

CREATE TABLE UNIT_TYPES (
    id_unit INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_unit VARCHAR(50) NOT NULL,
    descrip VARCHAR(150),

    PRIMARY KEY (id_unit),

    UNIQUE KEY uq_unit_name (name_unit)
) ENGINE=InnoDB;


-- =========================================================
-- 12. PRODUCTS
-- =========================================================

CREATE TABLE PRODUCTS (
    id_prod INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name_prod VARCHAR(120) NOT NULL,
    price DECIMAL(14,2) NOT NULL,
    id_unit_type INT UNSIGNED NOT NULL,
    min_stock DECIMAL(12,3) NOT NULL DEFAULT 0,

    PRIMARY KEY (id_prod),

    KEY idx_products_unit (id_unit_type),

    CONSTRAINT chk_products_price
        CHECK (price >= 0),

    CONSTRAINT chk_products_min_stock
        CHECK (min_stock >= 0),

    CONSTRAINT fk_products_unit
        FOREIGN KEY (id_unit_type)
        REFERENCES UNIT_TYPES(id_unit)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;


-- =========================================================
-- 13. INVENTORYS
-- Movimientos manuales de inventario
-- =========================================================

CREATE TABLE INVENTORYS (
    id_inventory INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_prod INT UNSIGNED NOT NULL,
    date_inv DATE NOT NULL,
    input_inv DECIMAL(12,3) NOT NULL DEFAULT 0,
    output_inv DECIMAL(12,3) NOT NULL DEFAULT 0,
    lot_total DECIMAL(12,3) NOT NULL,

    PRIMARY KEY (id_inventory),

    KEY idx_inventory_product (id_prod),
    KEY idx_inventory_date (date_inv),

    CONSTRAINT chk_inventory_input
        CHECK (input_inv >= 0),

    CONSTRAINT chk_inventory_output
        CHECK (output_inv >= 0),

    CONSTRAINT chk_inventory_total
        CHECK (lot_total >= 0),

    CONSTRAINT fk_inventory_product
        FOREIGN KEY (id_prod)
        REFERENCES PRODUCTS(id_prod)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;


-- =========================================================
-- 14. INVENTORY_MONTHS
-- Resumen / fotografía mensual del inventario
-- =========================================================

CREATE TABLE INVENTORY_MONTHS (
    id_inventory_month INT UNSIGNED NOT NULL AUTO_INCREMENT,
    date_inv_mnth DATE NOT NULL,
    id_prod INT UNSIGNED NOT NULL,
    lot VARCHAR(50) NOT NULL,
    quantity_closing DECIMAL(12,3) NOT NULL,
    price_unit DECIMAL(14,2) NOT NULL,
    price_total DECIMAL(14,2) NOT NULL,

    PRIMARY KEY (id_inventory_month),

    UNIQUE KEY uq_inventory_month_product_lot
        (date_inv_mnth, id_prod, lot),

    KEY idx_inventory_month_product (id_prod),

    CONSTRAINT chk_inventory_month_quantity
        CHECK (quantity_closing >= 0),

    CONSTRAINT chk_inventory_month_price
        CHECK (price_unit >= 0 AND price_total >= 0),

    CONSTRAINT fk_inventory_month_product
        FOREIGN KEY (id_prod)
        REFERENCES PRODUCTS(id_prod)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;
 

 -- CREACION DE UNIDADES 
 INSERT INTO unit_types (id_unit, name_unit, descrip)
VALUES
(1, 'Kilogramo', 'Unidad de peso en kilogramos'),
(2, 'Gramo', 'Unidad de peso en gramos'),
(3, 'Litro', 'Unidad de volumen en litros'),
(4, 'Unidad', 'Producto contado por unidad'),
(5, 'Paquete', 'Producto empacado'),
(6, 'Cubeta', 'Producto almacenado por caja'),
(7, 'Bidon', 'Unidad de volumen en litros'),
(8, 'Bulto', 'Unidad de peso en bultos');