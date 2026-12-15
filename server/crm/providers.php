<?php
declare(strict_types=1);
require_once __DIR__ . "/chatplace.php";
// Provider URLs are fixed. This release has no live acquiring or shipping calls.
function connection(string $name): array
{
    $v = query("SELECT settings FROM crm_connections WHERE service=?", [
        $name,
    ])->fetchColumn();
    if (!$v) {
        reject(403, "Подключение не настроено.");
    }
    return unseal($v);
}
function setConnection(array $b): string
{
    $name = oneOf($b, "service", ["chatplace", "chatplace_api", "ai", "cdek", "bank"]);
    if (($b["disable"] ?? false) === true) {
        query("DELETE FROM crm_connections WHERE service=?", [$name]);
        if ($name === "chatplace_api") query("DELETE FROM crm_sync WHERE service=?", [$name]);
        return $name;
    }
    $secret = field($b, "secret", 500);
    if (strlen($secret) < 8 || preg_match('/[\x00-\x20]/', $secret)) {
        reject(422, "Проверьте ключ.");
    }
    $id = in_array($name, ["chatplace", "chatplace_api"], true)
        ? ""
        : field($b, "account", 120);
    if ($name === "chatplace") {
        if (str_starts_with($secret, "cpk_")) {
            reject(422, "Сохраните API-ключ в разделе «ChatPlace · API».");
        }
        if (strlen($secret) < 32) {
            reject(422, "Нужен ключ от 32 символов.");
        }
        $secret = fingerprint("hook/" . $secret);
    }
    if ($name === "bank" && !str_ends_with($id, "DEMO")) {
        reject(422, "Укажите тестовый терминал DEMO.");
    }
    query(
        "INSERT INTO crm_connections VALUES (?,?) ON DUPLICATE KEY UPDATE settings=VALUES(settings)",
        [$name, seal(compact("id", "secret"))],
    );
    return $name;
}
function incomingLead(array $b): array
{
    limitRequests("chatplace", 100);
    $secret = connection("chatplace")["secret"];
    if (
        !hash_equals(
            $secret,
            fingerprint("hook/" . ($_SERVER["HTTP_X_DOGI_TOKEN"] ?? "")),
        )
    ) {
        reject(403, "Доступ закрыт.");
    }
    $hash = fingerprint("event/" . field($b, "event_id", 160));
    // Only a configured automation can submit absolute statistics. Retries replace the same values.
    if (($b["type"] ?? "") === "stats") {
        db()->beginTransaction();
        $id = amount($b["publication_id"] ?? 0, 1);
        $values = stats($b);
        if (!$values) {
            reject(422, "Нет статистики.");
        }
        studioWrite("importStats", ["rows" => [["id" => $id] + $values]], 0);
        audit("system", "importStats", (string) $id);
        db()->commit();
        return ["ok" => true];
    }
    $ig = ltrim(field($b, "instagram", 64), "@");
    if (!preg_match('/^[A-Za-z0-9_.]{1,64}$/D', $ig)) {
        reject(422, "Проверьте Instagram.");
    }
    db()->beginTransaction();
    if (
        !query(
            "INSERT IGNORE INTO inbound_events(event_hash,lead_id) VALUES (?,NULL)",
            [$hash],
        )->rowCount()
    ) {
        db()->commit();
        return ["ok" => true];
    }
    $cid = registerContact([
        "name" => field($b, "name", 100, true) ?: $ig,
        "instagram" => $ig,
    ]);
    $note = paragraph($b, "message", 750);
    query(
        "INSERT INTO crm_leads(customer_id,source_code,stage,details,request_key) VALUES (?,'dm','new',?,UUID())",
        [$cid, seal(["note" => $note, "product" => ""])],
    );
    $id = db()->lastInsertId();
    query("UPDATE inbound_events SET lead_id=? WHERE event_hash=?", [
        $id,
        $hash,
    ]);
    audit("system", "inbound", $id);
    db()->commit();
    return ["ok" => true];
}
function remoteJson(
    string $url,
    ?array $body = null,
    string $token = "",
    bool $form = false,
): array {
    if (!function_exists("curl_init")) {
        reject(503, "Включите расширение PHP cURL на хостинге.");
    }
    $curl = curl_init($url);
    $headers = [$url === CHATPLACE_MCP
        ? "Accept: application/json, text/event-stream"
        : "Accept: application/json"];
    if ($token) {
        $headers[] = "Authorization: Bearer " . $token;
    }
    if ($body !== null) {
        $headers[] =
            "Content-Type: " .
            ($form ? "application/x-www-form-urlencoded" : "application/json");
        curl_setopt(
            $curl,
            CURLOPT_POSTFIELDS,
            $form
                ? http_build_query($body)
                : json_encode($body, JSON_THROW_ON_ERROR),
        );
    }
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 35,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_FOLLOWLOCATION => false,
    ]);
    $result = curl_exec($curl);
    $code = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    if ($url === CHATPLACE_MCP) {
        if ($code !== 200 || !is_string($result)) {
            reject(502, "Нет доступа к ChatPlace (HTTP $code). Проверьте ключ и доступность API.");
        }
        return chatPlaceResult($result, $body["id"]);
    }
    $json = $result ? json_decode($result, true) : null;
    if (!is_array($json) || $code < 200 || $code >= 300) {
        reject(
            502,
            "Сервис не ответил или отклонил запрос (HTTP $code). Проверьте ключ и доступность API.",
        );
    }
    return $json;
}
function bankToken(array $fields, string $password): string
{
    $fields["Password"] = $password;
    ksort($fields, SORT_STRING);
    return hash("sha256", implode("", $fields));
}
function callProvider(string $route, array $b): array
{
    limitRequests("provider", 20);
    $service =
        $route === "assistant" ? "ai" : oneOf($b, "service", ["bank", "cdek", "chatplace_api"]);
    $config = connection($service);
    $id = $config["id"];
    $secret = $config["secret"];
    if ($service === "chatplace_api") {
        return ["text" => checkChatPlace($secret)];
    }
    if ($service === "ai") {
        $task = paragraph($b, "prompt", 3000, false);
        $input =
            "DOGI — премиальные натуральные лакомства для собак. Пиши по-русски. Не давай ветеринарных рекомендаций, не выдумывай состав и результаты. Каталог: " .
            file_get_contents(dirname(__DIR__, 2) . "/database/catalog.json");
        $answer = remoteJson(
            "https://api.openai.com/v1/responses",
            [
                "model" => $id,
                "store" => false,
                "instructions" => $input,
                "input" => $task,
                "max_output_tokens" => 1200,
            ],
            $secret,
        );
        foreach ($answer["output"] ?? [] as $message) {
            foreach ($message["content"] ?? [] as $part) {
                if ($part["type"] === "output_text") {
                    return ["text" => $part["text"]];
                }
            };
        }
        reject(502, "Нет ответа с текстом.");
    }
    if ($service === "bank") {
        if (isset($b["id"])) {
            return demoPayment($b, $id, $secret);
        }
        $params = [
            "TerminalKey" => $id,
            "PaymentId" => field($b, "payment", 60),
        ];
        $params["Token"] = bankToken($params, $secret);
        $state = remoteJson(
            "https://rest-api-test.tinkoff.ru/v2/GetState",
            $params,
        );
        if (empty($state["Success"])) {
            reject(422, "Проверьте DEMO-терминал и номер тестового платежа.");
        }
        return [
            "text" => "Статус в тестовой среде · " . ($state["Status"] ?? "—"),
        ];
    }
    $city = amount($b["city"] ?? null, 1);
    $auth = remoteJson(
        "https://api.edu.cdek.ru/v2/oauth/token",
        [
            "grant_type" => "client_credentials",
            "client_id" => $id,
            "client_secret" => $secret,
        ],
        "",
        true,
    );
    if (empty($auth["access_token"])) {
        reject(502, "Проверьте тестовые ключи СДЭК.");
    }
    $points = remoteJson(
        "https://api.edu.cdek.ru/v2/deliverypoints?type=PVZ&city_code=$city",
        null,
        $auth["access_token"],
    );
    return [
        "points" => array_map(
            fn($v) => substr($v["code"], 0, 30) .
                " · " .
                ($v["location"]["address"] ?? ""),
            array_slice($points, 0, 50),
        ),
        "text" =>
            implode(
                "\n",
                array_map(
                    fn($v) => $v["code"] .
                        " · " .
                        ($v["location"]["address"] ?? ""),
                    array_slice($points, 0, 50),
                ),
            ) ?:
            "Нет тестовых ПВЗ.",
    ];
}

function testBankOrder(string $order): array
{
    if (config("MODE") !== "sandbox") {
        reject(403, "Реальные платежи отключены.");
    }
    return record(
        query(
            "SELECT o.id,o.total_rub FROM orders o JOIN payments p ON p.order_id=o.id WHERE o.id=? AND p.provider='sandbox' AND o.status='pending' AND o.created_at>=UTC_TIMESTAMP()-INTERVAL 30 MINUTE",
            [$order],
        )->fetch(),
    );
}
function demoPayment(array $b, string $terminal, string $secret): array
{
    if (!str_ends_with($terminal, "DEMO")) {
        reject(403, "Только DEMO.");
    }
    $order = testBankOrder(field($b, "id", 24));
    $prefix = "DOGI-" . $order["id"];
    $base = "https://rest-api-test.tinkoff.ru/v2/";
    if (empty($b["payment"])) {
        $request = [
            "TerminalKey" => $terminal,
            "OrderId" => $prefix,
            "Amount" => $order["total_rub"] * 100,
            "Description" => "DOGI DEMO",
        ];
        $request["Token"] = bankToken($request, $secret);
        $res = remoteJson($base . "Init", $request);
        $url = $res["PaymentURL"] ?? "";
        if (
            empty($res["Success"]) ||
            empty($res["PaymentId"]) ||
            !preg_match("~^https://[a-z0-9.-]+\.(tinkoff|tbank)\.ru/~iD", $url)
        ) {
            reject(502, "Тестовый терминал не вернул ссылку.");
        }
        return ["url" => $url, "payment" => (string) $res["PaymentId"]];
    }
    $request = [
        "TerminalKey" => $terminal,
        "PaymentId" => field($b, "payment", 60),
    ];
    $request["Token"] = bankToken($request, $secret);
    $res = remoteJson($base . "GetState", $request);
    if (
        empty($res["Success"]) ||
        ($res["OrderId"] ?? "") !== $prefix ||
        ($res["Amount"] ?? null) !== $order["total_rub"] * 100 ||
        (string) ($res["PaymentId"] ?? "") !== $request["PaymentId"]
    ) {
        reject(409, "Данные тестового платежа не совпали.");
    }
    if (($res["Status"] ?? "") !== "CONFIRMED") {
        return ["text" => "Статус DEMO · " . ($res["Status"] ?? "—")];
    }
    applyTestEvent(
        [
            "order" => $order["id"],
            "amount" => $order["total_rub"],
            "currency" => "RUB",
            "event" => "bank-demo-" . $request["PaymentId"],
            "result" => "test_paid",
        ],
        "owner",
    );
    return ["confirmed" => true];
}
