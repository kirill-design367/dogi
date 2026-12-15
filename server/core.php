<?php
declare(strict_types=1);

require_once __DIR__ . "/contacts.php";
require_once __DIR__ . "/stock.php";
final class ApiError extends RuntimeException {}
function reject(int $code, string $message): never
{
    throw new ApiError($message, $code);
}
function config(string $name): string
{
    $value = getenv("DOGI_" . $name);
    if ($value === false || $value === "") {
        throw new RuntimeException("Configuration required");
    }
    return $value;
}
// Shared hosts may provide a PHP configuration file outside the document root.
if (is_file(__DIR__ . "/local.php")) {
    require __DIR__ . "/local.php";
}
function db(): PDO
{
    static $pdo;
    return $pdo ??= new PDO(
        config("DSN"),
        config("DB_USER"),
        config("DB_PASSWORD"),
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET time_zone = '+00:00'",
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ],
    );
}
function query(string $sql, array $values = []): PDOStatement
{
    $q = db()->prepare($sql);
    $q->execute($values);
    return $q;
}
function keyBytes(): string
{
    $key = base64_decode(config("APP_KEY"), true);
    if ($key === false || strlen($key) !== SODIUM_CRYPTO_SECRETBOX_KEYBYTES) {
        throw new RuntimeException("Invalid key");
    }
    return $key;
}
function fingerprint(string $value): string
{
    return hash_hmac("sha256", $value, keyBytes());
}
function seal(array $data): string
{
    $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
    return base64_encode(
        $nonce .
            sodium_crypto_secretbox(
                json_encode($data, JSON_THROW_ON_ERROR),
                $nonce,
                keyBytes(),
            ),
    );
}
function accessToken(array $order): string
{
    return fingerprint("access/" . $order["id"] . "/" . $order["request_key"]);
}
function field(
    array $input,
    string $name,
    int $limit,
    bool $optional = false,
): string {
    $v = $input[$name] ?? "";
    if (
        !is_string($v) ||
        (!$optional && trim($v) === "") ||
        !preg_match("//u", $v) ||
        preg_match("/[[:cntrl:]]/u", $v) ||
        preg_match_all("/./us", $v) > $limit
    ) {
        reject(422, "Проверьте поля заказа.");
    }
    return trim($v);
}
function catalog(): array
{
    $rows = query(
        "SELECT p.id,p.grams,p.treats,p.extras,v.price_rub AS price,v.active,IF(v.active=1,i.available,0) AS available FROM products p JOIN product_variants v ON v.product_id=p.id JOIN inventory i ON i.variant_id=v.id ORDER BY p.id",
    )->fetchAll();
    $catalog = json_decode(
        file_get_contents(dirname(__DIR__) . "/database/catalog.json"),
        true,
        flags: JSON_THROW_ON_ERROR,
    );
    $products = array_column($catalog, null, "id");
    $limits = capacity(activeRecipes());
    foreach ($rows as &$p) {
        if ($p["active"] && isset($limits[$p["id"]])) {
            $p["available"] = $limits[$p["id"]];
        }
        unset($p["active"]);
        $p["extras"] = json_decode($p["extras"], true);
        $p["treats"] = json_decode($p["treats"], true);
        $source = $products[$p["id"]] ?? null;
        $p["weightGrams"] =
            ($source["treats"] ?? null) === $p["treats"]
                ? $source["weightGrams"]
                : array_fill(0, count($p["treats"]), null);
        foreach (["grams", "price", "available"] as $k) {
            $p[$k] = (int) $p[$k];
        }
    }
    return $rows;
}
function limitRequests(string $group, int $max): void
{
    $bucket = fingerprint(
        $group .
            "|" .
            ($_SERVER["REMOTE_ADDR"] ?? "local") .
            "|" .
            intdiv(time(), 600),
    );
    query(
        "DELETE FROM rate_limits WHERE expires_at < UTC_TIMESTAMP() LIMIT 100",
    );
    query(
        "INSERT INTO rate_limits VALUES (?,1,UTC_TIMESTAMP()+INTERVAL 11 MINUTE) ON DUPLICATE KEY UPDATE hits=hits+1",
        [$bucket],
    );
    if (
        (int) query("SELECT hits FROM rate_limits WHERE bucket=?", [
            $bucket,
        ])->fetchColumn() > $max
    ) {
        reject(429, "Слишком много запросов. Попробуйте позже.");
    }
}
function event(string $id, string $status): void
{
    query("INSERT INTO order_events(order_id,status) VALUES (?,?)", [
        $id,
        $status,
    ]);
}
function releaseStock(string $id): void
{
    settleParts($id);
    query(
        "UPDATE inventory i JOIN order_items oi ON oi.variant_id=i.variant_id SET i.available=i.available+oi.quantity WHERE oi.order_id=? AND NOT EXISTS (SELECT 1 FROM allocations a WHERE a.order_id=oi.order_id AND a.sku=oi.variant_id)",
        [$id],
    );
}
function expireOrders(): void
{
    db()->beginTransaction();
    $ids = query(
        "SELECT id FROM orders WHERE status='pending' AND created_at < UTC_TIMESTAMP()-INTERVAL 30 MINUTE ORDER BY id LIMIT 100 FOR UPDATE",
    )->fetchAll(PDO::FETCH_COLUMN);
    foreach ($ids as $id) {
        releaseStock($id);
        query("UPDATE orders SET status='expired' WHERE id=?", [$id]);
        query("UPDATE payments SET status='expired' WHERE order_id=?", [$id]);
        event($id, "expired");
    }
    db()->commit();
}
function snapshot(array $o): array
{
    return [
        "id" => $o["id"],
        "total" => (int) $o["total_rub"],
        "status" => $o["status"],
        "mode" => "sandbox",
        "events" => query(
            "SELECT status,created_at FROM order_events WHERE order_id=? ORDER BY id",
            [$o["id"]],
        )->fetchAll(),
    ];
}
function authorised(string $id): array
{
    $o = query("SELECT * FROM orders WHERE id=?", [$id])->fetch();
    if (
        !$o ||
        !hash_equals(
            "Bearer " . accessToken($o),
            $_SERVER["HTTP_AUTHORIZATION"] ?? "",
        )
    ) {
        reject(404, "Заказ не найден.");
    }
    return $o;
}
function checkout(array $in, ?array $staff = null): array
{
    $key = $_SERVER["HTTP_IDEMPOTENCY_KEY"] ?? "";
    if (
        !preg_match(
            '/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D',
            $key,
        )
    ) {
        reject(422, "Некорректный идентификатор заказа.");
    }
    $items = $in["items"] ?? null;
    if (!is_array($items) || !count($items) || count($items) > 3) {
        reject(422, "Проверьте корзину.");
    }
    ksort($items);
    foreach ($items as $id => $n) {
        if (
            !is_string($id) ||
            !preg_match('/^dogi\.0[1-3]$/D', $id) ||
            !is_int($n) ||
            $n < 1 ||
            $n > 10
        ) {
            reject(422, "Недопустимое количество.");
        }
    }
    $c = $in["customer"] ?? null;
    if (!is_array($c)) {
        reject(422, "Заполните контакты.");
    }
    $name = field($c, "name", 100);
    $phone = field($c, "phone", 30);
    $email = field($c, "email", 180, (bool) $staff);
    if (
        ((!$staff || $email) && !filter_var($email, FILTER_VALIDATE_EMAIL)) ||
        !preg_match('/^\+?[0-9 ()-]+$/D', $phone) ||
        !preg_match('/^\d{10,15}$/D', preg_replace("/\D/", "", $phone))
    ) {
        reject(422, "Проверьте телефон и email.");
    }
    $pet = field($c, "pet", 80, true);
    $city = field($c, "city", 100);
    $pickup = field($c, "pickup", $staff ? 160 : 40);
    if (
        !$staff &&
        (!in_array($pickup, ["sandbox-center", "sandbox-station"], true) ||
            ($in["consent"] ?? false) !== true)
    ) {
        reject(422, "Выберите тестовый пункт выдачи и подтвердите согласие.");
    }
    $utm = [];
    foreach (
        ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]
        as $k
    ) {
        $v = field(
            is_array($in["utm"] ?? null) ? $in["utm"] : [],
            $k,
            160,
            true,
        );
        if ($v !== "") {
            $utm[$k] = $v;
        }
    }
    $signature = [$items, $name, $phone, $email, $pet, $city, $pickup, $utm];
    if ($staff) {
        $signature[] = $staff;
    }
    $hash = fingerprint(json_encode($signature, JSON_THROW_ON_ERROR));
    // A connection-scoped lock serialises retries before any inventory or customer write.
    if (
        (int) query("SELECT GET_LOCK(?,5)", ["dogi:" . $key])->fetchColumn() !==
        1
    ) {
        reject(409, "Заказ обрабатывается. Повторите попытку.");
    }
    try {
        db()->beginTransaction();
        $old = query("SELECT * FROM orders WHERE request_key=?", [
            $key,
        ])->fetch();
        if ($old) {
            if (!hash_equals($old["payload_hash"], $hash)) {
                reject(409, "Состав повторного запроса изменился.");
            }
            db()->commit();
            return snapshot($old) + ["token" => accessToken($old)];
        }
        $total = 0;
        $lines = [];
        $recipes = activeRecipes(true);
        foreach ($items as $id => $n) {
            $v = query(
                "SELECT v.price_rub,i.available FROM product_variants v JOIN inventory i ON i.variant_id=v.id WHERE v.id=? AND v.active=1 FOR UPDATE",
                [$id],
            )->fetch();
            if (!$v || (!isset($recipes[$id]) && $n > (int) $v["available"])) {
                reject(
                    409,
                    "Недостаточно боксов " . $id . ". Измените количество.",
                );
            }
            $price = (int) $v["price_rub"];
            $total += $n * $price;
            $lines[] = [$id, $n, $price];
        }
        if (($in["expectedTotal"] ?? null) !== $total) {
            reject(409, "Цена изменилась. Обновите каталог.");
        }
        $discount = $staff["discount"] ?? 0;
        if ($discount < 0 || $discount >= $total) {
            reject(422, "Скидка должна быть меньше суммы заказа.");
        }
        $total -= $discount;
        $cid =
            $staff["customer"] ??
            registerContact(compact("name", "phone", "email", "city"));
        if ($pet !== "" && !$staff) {
            $found = false;
            foreach (
                query(
                    "SELECT name_encrypted FROM pets WHERE customer_id=? FOR UPDATE",
                    [$cid],
                )
                as $row
            ) {
                if (unseal($row["name_encrypted"])["pet"] === $pet) {
                    $found = true;
                }
            }
            if (!$found) {
                query(
                    "INSERT INTO pets(customer_id,name_encrypted) VALUES (?,?)",
                    [$cid, seal(compact("pet"))],
                );
            }
        }
        $id = bin2hex(random_bytes(12));
        query(
            "INSERT INTO orders(id,request_key,payload_hash,customer_id,total_rub,status) VALUES (?,?,?,?,?,'pending')",
            [$id, $key, $hash, $cid, $total],
        );
        foreach ($lines as [$sku, $n, $price]) {
            query("INSERT INTO order_items VALUES (?,?,?,?)", [
                $id,
                $sku,
                $n,
                $price,
            ]);
            if (!isset($recipes[$sku])) {
                query(
                    "UPDATE inventory SET available=available-? WHERE variant_id=?",
                    [$n, $sku],
                );
            }
        }
        reserveParts($id, $lines, $recipes);
        query("INSERT INTO payments VALUES (?,'sandbox','pending',?,NULL)", [
            $id,
            $total,
        ]);
        query("INSERT INTO shipments VALUES (?,?,'sandbox','test_pickup')", [
            $id,
            seal(compact("city", "pickup")),
        ]);
        query("INSERT INTO attribution VALUES (?,?)", [
            $id,
            json_encode((object) $utm),
        ]);
        if (!$staff) {
            journey($in["visit"] ?? null, $utm, 4, $id);
        }
        $lead = $staff["lead"] ?? null;
        if (
            $lead &&
            !query(
                "UPDATE crm_leads SET stage='converted' WHERE id=? AND customer_id=? AND stage IN ('new','working')",
                [$lead, $cid],
            )->rowCount()
        ) {
            reject(409, "Заявка уже обработана или клиент изменился.");
        }
        $details = compact("name", "phone", "email", "pet", "discount") + [
            "note" => $staff["note"] ?? "",
            "due" => $staff["due"] ?? "",
            "source" => $staff["source"] ?? channel($utm),
        ];
        query(
            "INSERT INTO crm_fulfillment(order_id,lead_id,details) VALUES (?,?,?)",
            [$id, $lead, seal($details)],
        );
        if ($staff) {
            audit($staff["role"], "createOrder", $id);
        }
        event($id, "pending");
        db()->commit();
        $order = query("SELECT * FROM orders WHERE id=?", [$id])->fetch();
        return snapshot($order) + ["token" => accessToken($order)];
    } finally {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        query("SELECT RELEASE_LOCK(?)", ["dogi:" . $key]);
    }
}
function applyTestEvent(array $data, ?string $actor = null): array
{
    $id = field($data, "order", 24);
    $eventId = field($data, "event", 80);
    $result = field($data, "result", 16);
    if (!in_array($result, ["test_paid", "test_declined"], true)) {
        reject(422, "Неизвестный статус.");
    }
    db()->beginTransaction();
    $o = query(
        "SELECT *,created_at < UTC_TIMESTAMP()-INTERVAL 30 MINUTE AS stale FROM orders WHERE id=? FOR UPDATE",
        [$id],
    )->fetch();
    if (!$o) {
        reject(404, "Заказ не найден.");
    }
    $p = query("SELECT * FROM payments WHERE order_id=?", [$id])->fetch();
    if (
        $p["provider"] !== "sandbox" ||
        ($data["amount"] ?? null) !== (int) $o["total_rub"] ||
        ($data["currency"] ?? null) !== "RUB"
    ) {
        reject(409, "Параметры платежа не совпадают.");
    }
    if ($o["status"] === "pending" && (int) $o["stale"] === 1) {
        reject(409, "Время резерва истекло.");
    }
    if ($o["status"] === "pending") {
        if (
            query("SELECT 1 FROM payments WHERE event_id=?", [
                $eventId,
            ])->fetchColumn()
        ) {
            reject(409, "Событие уже использовано.");
        }
        query("UPDATE payments SET status=?,event_id=? WHERE order_id=?", [
            $result,
            $eventId,
            $id,
        ]);
        query("UPDATE orders SET status=? WHERE id=?", [$result, $id]);
        if ($result === "test_declined") {
            releaseStock($id);
        }
        if ($actor) {
            audit($actor, "testPayment", $id);
        }
        event($id, $result);
        $o["status"] = $result;
    } elseif ($p["event_id"] !== $eventId || $o["status"] !== $result) {
        reject(409, "Заказ уже обработан.");
    }
    db()->commit();
    return snapshot($o);
}
