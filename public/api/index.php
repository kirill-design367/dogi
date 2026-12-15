<?php
declare(strict_types=1);
header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store");
header("X-Content-Type-Options: nosniff");
require dirname(__DIR__, 2) . "/server/core.php";
try {
    if (config("MODE") !== "sandbox") {
        reject(503, "Оформление временно недоступно.");
    }
    $route = $_GET["r"] ?? "";
    $method = $_SERVER["REQUEST_METHOD"];
    $body = [];
    $raw = "";
    if ($method === "POST") {
        if (
            !str_starts_with($_SERVER["CONTENT_TYPE"] ?? "", "application/json")
        ) {
            reject(415, "Требуется JSON.");
        }
        $raw = file_get_contents("php://input", false, null, 0, 16385);
        if (strlen($raw) > 16384) {
            reject(413, "Слишком большой запрос.");
        }
        try {
            $body = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            reject(400, "Некорректный JSON.");
        }
        if (!is_array($body)) {
            reject(400, "Некорректные данные.");
        }
    }
    if ($route === "products" && $method === "GET") {
        expireOrders();
        $out = catalog();
    } elseif ($route === "visit" && $method === "POST") {
        limitRequests("visit", 100);
        $step = array_search($body["step"] ?? "visit", ["visit", "cart", "checkout"], true);
        if ($step === false) reject(422, "Неизвестный этап.");
        db()->beginTransaction();
        journey($body["visit"] ?? null, [
            "utm_source" => field($body, "utm_source", 160, true),
            "utm_medium" => field($body, "utm_medium", 160, true),
            "utm_campaign" => field($body, "utm_campaign", 160, true),
        ], $step + 1);
        db()->commit();
        $out = ["ok" => true];
    } elseif ($route === "reviewMedia" && $method === "GET") {
        require dirname(__DIR__, 2) . "/server/media.php";
        serveMedia((int) ($_GET["id"] ?? 0), true);
    } elseif ($route === "reviews" && $method === "GET") {
        $out = query(
            "SELECT id,pet_name,body,media_path,media_type FROM reviews WHERE published=1 ORDER BY created_at DESC,id DESC LIMIT 200",
        )->fetchAll();
    } elseif ($route === "orders" && $method === "POST") {
        limitRequests("checkout", 25);
        expireOrders();
        $out = checkout($body);
        http_response_code(201);
    } elseif ($route === "status" && $method === "GET") {
        limitRequests("status", 400);
        expireOrders();
        $out = snapshot(authorised($_GET["id"] ?? ""));
    } elseif ($route === "simulate" && $method === "POST") {
        limitRequests("simulate", 45);
        expireOrders();
        $o = authorised(field($body, "id", 24));
        $out = applyTestEvent([
            "order" => $o["id"],
            "event" => "sim-" . $o["id"],
            "amount" => (int) $o["total_rub"],
            "currency" => "RUB",
            "result" => $body["result"] ?? "",
        ]);
    } elseif ($route === "webhook/sandbox" && $method === "POST") {
        limitRequests("webhook", 100);
        $ts = $_SERVER["HTTP_X_DOGI_TIME"] ?? "";
        $sig = hash_hmac("sha256", $ts . "." . $raw, config("WEBHOOK_SECRET"));
        if (
            !ctype_digit($ts) ||
            abs(time() - (int) $ts) > 300 ||
            !hash_equals($sig, $_SERVER["HTTP_X_DOGI_SIGNATURE"] ?? "")
        ) {
            reject(403, "Подпись отклонена.");
        }
        expireOrders();
        $out = applyTestEvent($body);
    } else {
        reject(404, "Маршрут не найден.");
    }
    echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    try {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
    } catch (Throwable) {
    }
    $known = $e instanceof ApiError;
    http_response_code($known ? $e->getCode() : 503);
    echo json_encode(
        [
            "error" => $known
                ? $e->getMessage()
                : "Сервис временно недоступен. Попробуйте позже.",
        ],
        JSON_UNESCAPED_UNICODE,
    );
}
