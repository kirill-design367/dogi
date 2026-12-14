<?php
if (PHP_SAPI !== "cli-server") {
    exit();
}
if (
    preg_match(
        '~^/(assets/[a-zA-Z0-9_.-]+|manifest.webmanifest|icon.png)$~D',
        parse_url($_SERVER["REQUEST_URI"], PHP_URL_PATH),
    )
) {
    return false;
}
require __DIR__ . "/index.php";
