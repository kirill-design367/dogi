CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(16) PRIMARY KEY,
    grams SMALLINT UNSIGNED NOT NULL,
    treats JSON NOT NULL,
    extras JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS product_variants (
    id VARCHAR(16) PRIMARY KEY,
    product_id VARCHAR(16) NOT NULL,
    price_rub INT UNSIGNED NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inventory (
    variant_id VARCHAR(16) PRIMARY KEY,
    available INT UNSIGNED NOT NULL,
    FOREIGN KEY (variant_id) REFERENCES product_variants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS customers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contact_encrypted TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pets (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NOT NULL,
    name_encrypted TEXT NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
    id CHAR(24) PRIMARY KEY,
    request_key CHAR(36) NOT NULL UNIQUE,
    payload_hash CHAR(64) NOT NULL,
    customer_id BIGINT UNSIGNED NOT NULL,
    total_rub INT UNSIGNED NOT NULL,
    status VARCHAR(24) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX(status,created_at),
    FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_items (
    order_id CHAR(24) NOT NULL,
    variant_id VARCHAR(16) NOT NULL,
    quantity SMALLINT UNSIGNED NOT NULL,
    price_rub INT UNSIGNED NOT NULL,
    PRIMARY KEY(order_id,variant_id),
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (variant_id) REFERENCES product_variants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payments (
    order_id CHAR(24) PRIMARY KEY,
    provider VARCHAR(32) NOT NULL,
    status VARCHAR(24) NOT NULL,
    amount_rub INT UNSIGNED NOT NULL,
    event_id VARCHAR(80) UNIQUE,
    FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS shipments (
    order_id CHAR(24) PRIMARY KEY,
    destination_encrypted TEXT NOT NULL,
    provider VARCHAR(32) NOT NULL,
    status VARCHAR(24) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attribution (
    order_id CHAR(24) PRIMARY KEY,
    utm JSON NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reviews (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    pet_name VARCHAR(100) NOT NULL,
    body TEXT NOT NULL,
    media_path VARCHAR(255),
    media_type VARCHAR(16),
    published BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id CHAR(24) NOT NULL,
    status VARCHAR(24) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(order_id,status),
    FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rate_limits (
    bucket CHAR(64) PRIMARY KEY,
    hits INT NOT NULL,
    expires_at DATETIME NOT NULL,
    INDEX(expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Staff accounts are provisioned privately. Neither credentials nor sessions enter the storefront API.
CREATE TABLE IF NOT EXISTS crm_users (
    role_id VARCHAR(12) PRIMARY KEY,
    secret_hash VARCHAR(255) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    must_change BOOLEAN NOT NULL DEFAULT TRUE,
    financial BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS crm_sessions (
    digest CHAR(64) PRIMARY KEY,
    role_id VARCHAR(12) NOT NULL,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (role_id) REFERENCES crm_users(role_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS crm_log (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    role_id VARCHAR(12) NOT NULL,
    action_name VARCHAR(40) NOT NULL,
    entity VARCHAR(40) NOT NULL,
    happened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX(entity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS crm_identities (
    customer_id BIGINT UNSIGNED PRIMARY KEY,
    digest CHAR(64) NOT NULL UNIQUE,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS crm_aliases (
    customer_id BIGINT UNSIGNED PRIMARY KEY,
    primary_id BIGINT UNSIGNED NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (primary_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS crm_leads (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NOT NULL,
    source_code VARCHAR(24) NOT NULL,
    stage VARCHAR(16) NOT NULL DEFAULT 'new',
    details TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    request_key CHAR(36) UNIQUE NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS crm_fulfillment (
    order_id CHAR(24) PRIMARY KEY,
    stage VARCHAR(16) NOT NULL DEFAULT 'new',
    lead_id BIGINT UNSIGNED UNIQUE,
    details TEXT NOT NULL,
    revision INT UNSIGNED NOT NULL DEFAULT 0,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (lead_id) REFERENCES crm_leads(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS crm_photos (
    pet_id BIGINT UNSIGNED PRIMARY KEY,
    content MEDIUMTEXT NOT NULL,
    FOREIGN KEY (pet_id) REFERENCES pets(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS crm_visits (
    day_msk DATE NOT NULL,
    source_code VARCHAR(24) NOT NULL,
    hits INT UNSIGNED NOT NULL,
    PRIMARY KEY(day_msk,source_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
