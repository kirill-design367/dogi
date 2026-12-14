<?php
declare(strict_types=1);
// CLI only. Restore to an empty database using the same application key.
if (PHP_SAPI !== "cli" || $argc !== 2) {
    exit(1);
}
require __DIR__ . "/core.php";
umask(0077);
$dir = $argv[1];
if (!is_dir($dir) && !mkdir($dir, 0700, true)) {
    exit(1);
}
$lock = fopen($dir . "/backup.lock", "c");
if (!flock($lock, LOCK_EX | LOCK_NB)) {
    exit(1);
}
$target = $dir . "/dogi-" . gmdate("Y-m-d") . ".sql.gz";
if (is_file($target)) {
    exit();
}
$schema = file_get_contents(dirname(__DIR__) . "/database/schema.sql");
preg_match_all("/CREATE TABLE IF NOT EXISTS (\w+) /", $schema, $matches);
$tables = array_intersect(
    $matches[1],
    query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN),
);
if (!$tables) {
    exit();
}
$tmp = $target . ".part";
$out = gzopen($tmp, "wb6");
$write = static function (string $s) use ($out) {
    if (gzwrite($out, $s) !== strlen($s)) {
        throw new RuntimeException("Backup write failed");
    }
};
$write(
    "SET NAMES utf8mb4; SET time_zone='+00:00'; SET FOREIGN_KEY_CHECKS=0; SET sql_mode='';\n",
);
db()->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
db()->exec("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
db()->beginTransaction();
foreach ($tables as $name) {
    $q = query("SHOW CREATE TABLE `$name`");
    $write($q->fetchColumn(1) . ";\n");
    $q->closeCursor();
    if (in_array($name, ["crm_sessions", "rate_limits"], true)) {
        continue;
    }
    foreach (query("SELECT * FROM `$name`") as $row) {
        $values = array_map(
            static fn($v) => is_null($v) ? "NULL" : db()->quote((string) $v),
            $row,
        );
        $write("INSERT INTO `$name` VALUES (" . implode(",", $values) . ");\n");
    }
}
db()->commit();
$write("SET FOREIGN_KEY_CHECKS=1;\n");
if (!gzclose($out) || !rename($tmp, $target)) {
    exit(1);
}
foreach (glob($dir . "/dogi-????-??-??.sql.gz") as $old) {
    if (
        preg_match('/^dogi-\d{4}-\d{2}-\d{2}\.sql\.gz$/D', basename($old)) &&
        filemtime($old) < time() - 7 * 86400
    ) {
        unlink($old);
    }
}
echo "DOGI backup OK\n";
