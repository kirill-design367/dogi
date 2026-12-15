<?php
declare(strict_types=1);
ini_set("display_errors", "0");
header("X-Robots-Tag: noindex, nofollow, noarchive");
header("X-Content-Type-Options: nosniff");
header("Referrer-Policy: no-referrer");
header("Cache-Control: no-store");
header(
    "Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'",
);
$host = $_SERVER["HTTP_HOST"] ?? "";
$local =
    PHP_SAPI === "cli-server" && preg_match('/^127\.0\.0\.1:\d+$/D', $host);
if (!$local && $host !== "crm.dogibox.shop") {
    http_response_code(404);
    exit();
}
if (
    !$local &&
    !in_array($_SERVER["HTTPS"] ?? "", ["on", "1"], true) &&
    ($_SERVER["SERVER_PORT"] ?? "") != "443" &&
    ($_SERVER["HTTP_X_FORWARDED_PROTO"] ?? "") !== "https"
) {
    header("Location: https://crm.dogibox.shop/", true, 308);
    exit();
}
$root = dirname(__DIR__, 2);
if (preg_match('/^[a-f0-9]{40}-[0-9]+-[0-9]+$/D', basename($root))) {
    header("X-DOGI-Revision: " . basename($root));
}
if (!isset($_GET["r"])) {
    header("Content-Type: text/html; charset=utf-8");
    readfile($root . "/crm-dist/index.html");
    exit();
}
header("Content-Type: application/json; charset=utf-8");
require dirname(__DIR__) . "/core.php";
require __DIR__ . "/auth.php";
require __DIR__ . "/records.php";
require __DIR__ . "/state.php";
require __DIR__ . "/business.php";
require __DIR__ . "/studio.php";
require __DIR__ . "/providers.php";
require dirname(__DIR__) . "/media.php";
try {
    $cookie = $local ? "dogi_local" : "__Host-dogi";
    $route = $_GET["r"];
    $write = $_SERVER["REQUEST_METHOD"] === "POST";
    if ($write) {
        $origin = ($local ? "http://" : "https://") . $host;
        if (
            ($route !== "chatplace" &&
                ($_SERVER["HTTP_ORIGIN"] ?? "") !== $origin) ||
            !str_starts_with($_SERVER["CONTENT_TYPE"] ?? "", "application/json")
        ) {
            reject(403, "Неверный источник.");
        }
        $raw = file_get_contents("php://input", false, null, 0, 3200001);
        if (strlen($raw) > 3200000) {
            reject(413, "Файл слишком большой.");
        }
        $body = json_decode($raw, true, 12);
        if (!is_array($body)) {
            reject(400, "Проверьте данные.");
        }
    } elseif ($_SERVER["REQUEST_METHOD"] !== "GET") {
        reject(405, "Недопустимый запрос.");
    }
    if ($route === "chatplace" && $write) {
        $out = incomingLead($body);
    } elseif ($route === "login" && $write) {
        $out = login($body, $cookie, $local);
    } else {
        $me = authenticate($cookie, $write);
        if (
            $me["change"] &&
            !in_array($route, ["state", "password", "logout"], true)
        ) {
            reject(403, "Смените временный пароль.");
        }
        if (!$write && $route === "state") {
            $out = ["me" => array_diff_key($me, ["digest" => true])];
            if (!$me["change"]) {
                expireOrders();
                $out += crmState($me);
            }
        } elseif (!$write && $route === "asset") {
            $asset = (int) ($_GET["id"] ?? 0);
            if (
                $me["role"] !== "owner" &&
                !query("SELECT 1 FROM library_assets WHERE id=? AND category<>'review'", [
                    $asset,
                ])->fetch()
            ) {
                reject(403, "Нет доступа.");
            }
            serveMedia($asset, false);
        } elseif (!$write && $route === "photo") {
            $encoded = query("SELECT content FROM crm_photos WHERE pet_id=?", [
                (int) ($_GET["id"] ?? 0),
            ])->fetchColumn();
            if (!$encoded) {
                reject(404, "Нет фото.");
            }
            header("Content-Type: image/jpeg");
            echo base64_decode(unseal($encoded)["jpg"]);
            exit();
        } elseif ($write) {
            limitRequests("crmWrite", 240);
            if ($route === "socialRange") {
                require_once __DIR__ . "/social.php";
                limitRequests("provider", 20);
                $from = requiredDate($body, "from");
                $to = requiredDate($body, "to");
                if ($to > todayMsk() || $from > $to || strtotime($to)-strtotime($from) > 365*86400) {
                    reject(422, "Выберите до 366 дней без будущих дат.");
                }
                [$metrics, $issue] = fetchSocial(connection("chatplace_api")["secret"], $from, $to);
                $out = compact("metrics", "issue");
            } elseif ($route === "socialSync") {
                // Fallback when REG.RU has not yet run the scheduled job.
                require_once __DIR__ . "/social.php";
                syncSocial(true);
                $out = ["ok" => true];
            } elseif ($route === "providerTest" || $route === "assistant") {
                if ($me["role"] !== "owner") {
                    reject(403, "Только для собственника.");
                }
                $out = callProvider($route, $body);
            } elseif (in_array($route, ["order", "simulate"], true)) {
                expireOrders();
                $out = crmCheckout($body, $me["role"], $route);
            } else {
                // Check before opening a write transaction or replacing a working key.
                if (
                    $route === "connection" &&
                    ($body["service"] ?? "") === "chatplace_api" &&
                    ($body["disable"] ?? false) !== true
                ) {
                    if ($me["role"] !== "owner") {
                        reject(403, "Только для собственника.");
                    }
                    limitRequests("provider", 20);
                    $checked = checkChatPlace(chatPlaceKey($body));
                }
                db()->beginTransaction();
                if (in_array($route, OPS, true)) {
                    $out = businessWrite($me, $route, $body);
                    if (isset($checked)) {
                        $out["text"] = $checked;
                    }
                } elseif (
                    in_array($route, ["admin", "password", "logout"], true)
                ) {
                    staffSettings($me, $route, $body);
                    $out = ["ok" => true];
                } else {
                    $out = editRecord($route, $body, $me["role"]);
                    if ($route !== "fulfillment") {
                        audit($me["role"], $route, (string) $out["id"]);
                    }
                }
                db()->commit();
                if (
                    $route === "password" &&
                    $me["role"] === "owner" &&
                    $me["change"] &&
                    defined("DOGI_PRIVATE")
                ) {
                    @unlink(DOGI_PRIVATE . "/crm-start.txt");
                }
            }
        } else {
            reject(404, "Раздел не найден.");
        }
    }
    echo json_encode($out, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    try {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
    } catch (Throwable) {
    }
    $known = $e instanceof ApiError;
    if (!$known) {
        error_log(
            "DOGI CRM " .
                get_class($e) .
                " " .
                basename($e->getFile()) .
                ":" .
                $e->getLine(),
        );
    }
    http_response_code($known ? $e->getCode() : 503);
    echo json_encode([
        "error" => $known
            ? $e->getMessage()
            : "Не удалось выполнить запрос. Обновите страницу.",
    ]);
}
