<?php
declare(strict_types=1);
const OPS = [
    "material",
    "receipt",
    "stock",
    "recipe",
    "expense",
    "endExpense",
    "publication",
    "asset",
    "review",
    "connection",
    "importStats",
];
const CATEGORIES = [
    "Сырьё",
    "Упаковка",
    "Доставка",
    "Эквайринг",
    "Маркетинг",
    "Контент",
    "Зарплата",
    "Аренда",
    "Налоги",
    "Подписки",
    "Прочее",
];
function amount(mixed $v, int $min = 0, int $max = 100000000): int
{
    if (
        !is_numeric($v) ||
        !preg_match('/^[0-9]+$/D', (string) $v) ||
        $v < $min ||
        $v > $max
    ) {
        reject(422, "Проверьте количество или сумму.");
    }
    return (int) $v;
}
function requiredDate(array $b, string $k): string
{
    $v = optionalDate($b, $k);
    if (!$v || $v < "2000-01-01" || $v > "2100-12-31") {
        reject(422, "Укажите корректную дату.");
    }
    return $v;
}
function businessWrite(array $me, string $route, array $in): array
{
    if (
        $me["role"] !== "owner" &&
        !in_array($route, ["material", "receipt", "stock", "publication", "asset", "importStats"], true)
    ) {
        reject(403, "Только для собственника.");
    }
    $key = uuidKey($in);
    $old = query("SELECT * FROM crm_writes WHERE request_key=? FOR UPDATE", [
        $key,
    ])->fetch();
    if ($old) {
        if ($old["operation"] !== $route) {
            reject(409, "Повторите действие.");
        }
        return ["id" => $old["entity"]];
    }
    if ($route === "publication" && !$me["finance"]) {
        $in["cents"] = 0;
        if (!empty($in["id"])) {
            $oldPost = record(query("SELECT details FROM publications WHERE id=? FOR UPDATE", [(int)$in["id"]])->fetch());
            $in["cents"] = unseal($oldPost["details"])["cents"] ?? 0;
        }
    }
    $id = writeOperation($route, $in);
    query("INSERT INTO crm_writes VALUES (?,?,?)", [$key, $route, $id]);
    audit($me["role"], $route, (string) $id);
    return ["id" => $id];
}
function writeOperation(string $route, array $b): int|string
{
    $id = (int) ($b["id"] ?? 0);
    switch ($route) {
        case "material":
            $params = [
                field($b, "name", 120),
                field($b, "category", 60),
                amount($b["minimum"] ?? 0),
                field($b, "supplier", 120, true),
            ];
            if (
                query("SELECT id FROM materials WHERE name=? AND id<>?", [
                    $params[0],
                    $id,
                ])->fetch()
            ) {
                reject(409, "Такая позиция уже есть.");
            }
            if ($id) {
                $current = record(
                    query("SELECT unit FROM materials WHERE id=? FOR UPDATE", [
                        $id,
                    ])->fetch(),
                );
                // Weight stays in grams across batches, reservations and recipes.
                $unit = isset($b["unit"])
                    ? oneOf($b, "unit", $current["unit"] === "шт" ? ["шт"] : ["г", "кг"])
                    : $current["unit"];
                query(
                    "UPDATE materials SET name=?,category=?,minimum=?,supplier=?,unit=? WHERE id=?",
                    [...$params, $unit, $id],
                );
                return $id;
            }
            query(
                "INSERT INTO materials(name,category,minimum,supplier,unit) VALUES (?,?,?,?,?)",
                [...$params, oneOf($b, "unit", ["г", "кг", "шт"])],
            );
            return db()->lastInsertId();
        case "receipt":
            $qty = amount($b["qty"] ?? null, 1);
            $cost = amount($b["cents"] ?? null, 0, 10000000000);
            $date = requiredDate($b, "received");
            $expires = optionalDate($b, "expires") ?: null;
            if ($date > todayMsk() || ($expires && $expires < $date)) {
                reject(422, "Проверьте дату поступления и срок годности.");
            }
            record(
                query("SELECT id FROM materials WHERE id=?", [$id])->fetch(),
            );
            $label = field($b, "label", 100, true);
            query(
                "INSERT INTO batches(material,label,expires,quantity,initial,cents,received) VALUES (?,?,?,?,?,?,?)",
                [$id, $label, $expires, $qty, $qty, $cost, $date],
            );
            $batch = db()->lastInsertId();
            movement(
                (int) $batch,
                ($b["opening"] ?? false) === true ? "opening" : "purchase",
                $qty,
                0,
                $cost,
                $label,
            );
            return $batch;
        case "stock":
            $l = record(
                query("SELECT * FROM batches WHERE id=? FOR UPDATE", [
                    $id,
                ])->fetch(),
            );
            $type = oneOf($b, "operation", ["count", "waste"]);
            $qty = amount($b["qty"] ?? null, $type === "count" ? 0 : 1);
            if ($l["quantity"] !== ($b["before"] ?? null)) {
                reject(409, "Остаток изменился. Обновите страницу.");
            }
            $delta = $type === "count" ? $qty - $l["quantity"] : -$qty;
            if ($l["quantity"] + $delta < $l["reserved"]) {
                reject(409, "Нельзя списать больше свободного остатка.");
            }
            query("UPDATE batches SET quantity=? WHERE id=?", [
                $l["quantity"] + $delta,
                $id,
            ]);
            movement(
                $id,
                $type,
                $delta,
                0,
                costOf($l, -$delta),
                field($b, "note", 250, true),
            );
            return $id;
        case "recipe":
            $sku = oneOf($b, "sku", ["dogi.01", "dogi.02", "dogi.03"]);
            $enabled = ($b["enabled"] ?? false) === true;
            $parts = [];
            if (!is_array($b["parts"] ?? null) || count($b["parts"]) > 150) {
                reject(422, "Проверьте техкарту.");
            }
            $valid = array_column(
                query("SELECT id FROM materials")->fetchAll(),
                "id",
            );
            foreach ($b["parts"] as $k => $n) {
                if (!in_array((int) $k, $valid, true)) {
                    reject(422, "Материал не найден.");
                }
                $parts[amount($k, 1)] = amount($n, 1, 1000000);
            }
            if (!$parts && $enabled) {
                reject(422, "Укажите хотя бы один компонент.");
            }
            $rev = query(
                "SELECT revision FROM recipes WHERE sku=? FOR UPDATE",
                [$sku],
            )->fetchColumn();
            if ((int) $rev !== ($b["revision"] ?? 0)) {
                reject(409, "Техкарта изменилась. Откройте заново.");
            }
            query(
                "INSERT INTO recipes VALUES (?,?,?,1) ON DUPLICATE KEY UPDATE parts=VALUES(parts),enabled=VALUES(enabled),revision=revision+1",
                [$sku, json_encode((object) $parts), (int) $enabled],
            );
            return $sku;
        case "expense":
            $date = requiredDate($b, "starts");
            $cat = oneOf($b, "category", CATEGORIES);
            query(
                "INSERT INTO book_entries(label,category,cents,starts,monthly) VALUES(?,?,?,?,?)",
                [
                    field($b, "label", 160, true) ?: $cat,
                    $cat,
                    amount($b["cents"] ?? null, 1, 10000000000),
                    $date,
                    (int) (($b["monthly"] ?? false) === true),
                ],
            );
            return db()->lastInsertId();
        case "endExpense":
            $e = record(
                query("SELECT * FROM book_entries WHERE id=? FOR UPDATE", [
                    $id,
                ])->fetch(),
            );
            if ($e["monthly"] && $e["starts"] <= todayMsk()) {
                query("UPDATE book_entries SET ends=? WHERE id=?", [
                    todayMsk(),
                    $id,
                ]);
            } else {
                query("UPDATE book_entries SET voided=1 WHERE id=?", [$id]);
            }
            return $id;
        default:
            return studioWrite($route, $b, $id);
    }
}
function businessState(array $me, array &$result): void
{
    $result["materials"] = query(
        "SELECT * FROM materials ORDER BY name",
    )->fetchAll();
    $result["lots"] = lots();
    $result["recipes"] = [];
    foreach (query("SELECT * FROM recipes") as $r) {
        $r["parts"] = json_decode($r["parts"], true);
        $result["recipes"][$r["sku"]] = $r;
    }
    $result["moves"] = query(
        "SELECT * FROM stock_moves ORDER BY id DESC LIMIT 300",
    )->fetchAll();
    $parts = [];
    foreach (
        query(
            "SELECT a.*,b.material,b.label,b.expires,m.name,m.unit FROM allocations a JOIN batches b ON b.id=a.batch JOIN materials m ON m.id=b.material",
        )
        as $p
    ) {
        if (!$me["finance"]) {
            unset($p["cents"]);
        }
        $parts[$p["order_id"]][] = $p;
    }
    foreach ($result["orders"] as &$order) {
        $lines = $parts[$order["id"]] ?? [];
        $order["parts"] = $lines;
        if (
            $me["finance"] &&
            !array_diff(
                array_keys($order["lines"]),
                array_column($lines, "sku"),
            )
        ) {
            $order["cost"] = array_sum(array_column($lines, "cents")) / 100;
        }
    }
    unset($order);
    if ($me["finance"]) {
        $result["expenses"] = query(
            "SELECT * FROM book_entries WHERE voided=0 ORDER BY starts DESC,id DESC",
        )->fetchAll();
        $result["losses"] = query(
            "SELECT DATE(created+INTERVAL 3 HOUR) AS day,SUM(cents) AS cents FROM stock_moves WHERE operation IN ('waste','count') GROUP BY day",
        )->fetchAll();
        $result["purchases"] = query(
            "SELECT b.received AS day,m.name,s.cents FROM stock_moves s JOIN batches b ON b.id=s.batch JOIN materials m ON m.id=b.material WHERE s.operation='purchase' ORDER BY b.received DESC",
        )->fetchAll();
    } else {
        foreach (["lots", "moves"] as $group) {
            foreach ($result[$group] as &$r) {
                unset($r["cents"]);
            };
        }
        unset($r);
    }
    studioState($result, $me);
}
