<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") {
    exit(1);
}
require __DIR__ . "/core.php";
db()->exec(file_get_contents(dirname(__DIR__) . "/database/schema.sql"));
db()->beginTransaction();
foreach (
    json_decode(
        file_get_contents(dirname(__DIR__) . "/database/catalog.json"),
        true,
        flags: JSON_THROW_ON_ERROR,
    )
    as $p
) {
    query("INSERT IGNORE INTO products VALUES (?,?,?,?)", [
        $p["id"],
        $p["grams"],
        json_encode($p["treats"]),
        json_encode($p["extras"]),
    ]);
    query("INSERT IGNORE INTO product_variants VALUES (?,?,?,1)", [
        $p["id"],
        $p["id"],
        $p["price"],
    ]);
    query("INSERT IGNORE INTO inventory VALUES (?,?)", [
        $p["id"],
        config("MODE") === "sandbox" ? 100 : 0,
    ]);
}
db()->commit();
echo "Каталог подготовлен.\n";

// Preserve original customer/order foreign keys. Backfill the CRM view for legacy checkouts.
foreach (
    query(
        "SELECT c.* FROM customers c LEFT JOIN crm_identities i ON i.customer_id=c.id LEFT JOIN crm_aliases a ON a.customer_id=c.id WHERE i.customer_id IS NULL AND a.customer_id IS NULL ORDER BY c.id",
    )
    as $c
) {
    $digest = identity(unseal($c["contact_encrypted"]));
    query("INSERT IGNORE INTO crm_identities VALUES (?,?)", [
        $c["id"],
        $digest,
    ]);
    $primary = query("SELECT customer_id FROM crm_identities WHERE digest=?", [
        $digest,
    ])->fetchColumn();
    if ($primary && $primary != $c["id"]) {
        query("INSERT IGNORE INTO crm_aliases VALUES (?,?)", [
            $c["id"],
            $primary,
        ]);
    }
}
