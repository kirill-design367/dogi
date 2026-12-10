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
