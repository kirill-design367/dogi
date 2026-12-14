<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") {
    exit(1);
}
require dirname(__DIR__) . "/core.php";
umask(0077);
$file = $argv[1] ?? throw new RuntimeException("Private file required");
$owner = query(
    "SELECT must_change FROM crm_users WHERE role_id='owner'",
)->fetch();
if ($owner && (!$owner["must_change"] || is_file($file))) {
    exit();
}
$code = bin2hex(random_bytes(16));
if (!file_put_contents($file . ".new", $code . PHP_EOL, LOCK_EX)) {
    exit(1);
}
query(
    "INSERT INTO crm_users(role_id,secret_hash) VALUES ('owner',?) ON DUPLICATE KEY UPDATE secret_hash=IF(must_change,VALUES(secret_hash),secret_hash)",
    [password_hash($code, PASSWORD_DEFAULT)],
);
if (!rename($file . ".new", $file)) {
    exit(1);
}
