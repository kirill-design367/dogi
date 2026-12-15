<?php
declare(strict_types=1);
if (PHP_SAPI !== "cli") exit(1);
require dirname(__DIR__) . "/core.php";
require __DIR__ . "/providers.php";
require __DIR__ . "/social.php";
syncSocial();
