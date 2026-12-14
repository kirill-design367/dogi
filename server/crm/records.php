<?php
declare(strict_types=1);
const CHANNELS = [
    "bio",
    "dm",
    "instagram",
    "telegram",
    "vk",
    "partner",
    "giveaway",
    "search",
    "direct",
    "unknown",
];
function record(array|false $row): array
{
    if (!$row) {
        reject(404, "Запись не найдена.");
    }
    return $row;
}
function client(int $id): array
{
    $c = record(
        query("SELECT contact_encrypted FROM customers WHERE id=?", [
            $id,
        ])->fetch(),
    );
    return unseal($c["contact_encrypted"]);
}
function optionalDate(array $input, string $key): string
{
    $v = field($input, $key, 10, true);
    if (
        $v !== "" &&
        (DateTimeImmutable::createFromFormat("!Y-m-d", $v) ?: null)?->format(
            "Y-m-d",
        ) !== $v
    ) {
        reject(422, "Проверьте дату.");
    }
    return $v;
}
function uuidKey(array $in): string
{
    $v = field($in, "key", 36);
    if (!preg_match('/^[a-f0-9-]{36}$/D', $v)) {
        reject(422, "Обновите страницу.");
    }
    return $v;
}
function saveClient(array $in, int $id): int
{
    $c = [
        "name" => field($in, "name", 100),
        "reminder" => optionalDate($in, "reminder"),
    ];
    foreach (
        [
            "phone" => 30,
            "email" => 180,
            "instagram" => 80,
            "telegram" => 80,
            "city" => 100,
            "note" => 750,
        ]
        as $k => $limit
    ) {
        $c[$k] = field($in, $k, $limit, true);
    }
    if (!$c["phone"] && !$c["email"] && !$c["telegram"] && !$c["instagram"]) {
        reject(422, "Укажите хотя бы один способ связи.");
    }
    if ($c["email"] && !filter_var($c["email"], FILTER_VALIDATE_EMAIL)) {
        reject(422, "Проверьте email.");
    }
    if (
        $c["phone"] &&
        (!preg_match('/^\+?[0-9 ()-]+$/D', $c["phone"]) ||
            !preg_match(
                '/^\d{10,15}$/D',
                preg_replace("/\D/", "", $c["phone"]),
            ))
    ) {
        reject(422, "Проверьте номер телефона.");
    }
    if (!$id) {
        return registerContact($c, true);
    }
    record(
        query(
            "SELECT customer_id FROM crm_identities WHERE customer_id=? FOR UPDATE",
            [$id],
        )->fetch(),
    );
    try {
        query("UPDATE crm_identities SET digest=? WHERE customer_id=?", [
            identity($c),
            $id,
        ]);
    } catch (PDOException $e) {
        if (($e->errorInfo[1] ?? 0) === 1062) {
            reject(409, "Эти контакты принадлежат другой карточке.");
        }
        throw $e;
    }
    query("UPDATE customers SET contact_encrypted=? WHERE id=?", [
        seal($c),
        $id,
    ]);
    return $id;
}
function crmCheckout(array $in, string $role, string $route): array
{
    if (config("MODE") !== "sandbox") {
        reject(403, "Допустим только тестовый режим.");
    }
    if ($route === "simulate") {
        $id = field($in, "id", 24);
        $o = record(
            query("SELECT total_rub FROM orders WHERE id=?", [$id])->fetch(),
        );
        applyTestEvent(
            [
                "order" => $id,
                "event" => "sim-" . $id,
                "result" => "test_paid",
                "currency" => "RUB",
                "amount" => (int) $o["total_rub"],
            ],
            $role,
        );
        return ["id" => $id];
    }
    $cid = (int) ($in["customer"] ?? 0);
    $c = client($cid);
    $lead = (int) ($in["lead"] ?? 0) ?: null;
    $source = $lead
        ? record(
            query("SELECT source_code FROM crm_leads WHERE id=?", [
                $lead,
            ])->fetch(),
        )["source_code"]
        : oneOf($in, "source", CHANNELS);
    $staff = [
        "customer" => $cid,
        "lead" => $lead,
        "source" => $source,
        "role" => $role,
        "due" => optionalDate($in, "due"),
        "note" => field($in, "note", 750, true),
        "discount" => $in["discount"] ?? 0,
    ];
    if (!is_int($staff["discount"])) {
        reject(422, "Проверьте скидку.");
    }
    $c["city"] = field($in, "city", 100);
    $c["pickup"] = field($in, "pickup", 160);
    $c["pet"] = field($in, "pet", 80, true);
    $_SERVER["HTTP_IDEMPOTENCY_KEY"] = uuidKey($in);
    $result = checkout(
        [
            "customer" => $c,
            "items" => $in["items"] ?? null,
            "expectedTotal" => $in["total"] ?? null,
        ],
        $staff,
    );
    return ["id" => $result["id"]];
}
function fulfillment(array $in, string $role): array
{
    $id = field($in, "id", 24);
    $o = record(
        query("SELECT status FROM orders WHERE id=? FOR UPDATE", [
            $id,
        ])->fetch(),
    );
    $row = query("SELECT * FROM crm_fulfillment WHERE order_id=? FOR UPDATE", [
        $id,
    ])->fetch();
    $stage = $row["stage"] ?? "new";
    $data = $row ? unseal($row["details"]) : [];
    if ((int) ($row["revision"] ?? 0) !== ($in["revision"] ?? null)) {
        reject(409, "Заказ изменился. Обновите страницу.");
    }
    $action = oneOf($in, "action", [
        "confirmed",
        "packing",
        "ready",
        "sent",
        "done",
        "cancelled",
        "edit",
    ]);
    if ($action === "edit") {
        $data["due"] = optionalDate($in, "due");
        $data["note"] = field($in, "note", 750, true);
        $data["track"] = field($in, "track", 120, true);
    } else {
        if (!in_array($o["status"], ["pending", "test_paid", "paid"], true)) {
            reject(409, "Заказ уже закрыт.");
        }
        if ($action === "cancelled") {
            if (
                in_array($stage, ["sent", "done", "cancelled"], true) ||
                $o["status"] === "paid"
            ) {
                reject(409, "Отмена недоступна.");
            }
            releaseStock($id);
            query("UPDATE orders SET status='cancelled' WHERE id=?", [$id]);
            query(
                "UPDATE payments SET status='cancelled' WHERE order_id=? AND status='pending'",
                [$id],
            );
            event($id, "cancelled");
        } else {
            $next = [
                "new" => "confirmed",
                "confirmed" => "packing",
                "packing" => "ready",
                "ready" => "sent",
                "sent" => "done",
            ];
            if (
                ($next[$stage] ?? "") !== $action ||
                ($action === "packing" && $o["status"] === "pending")
            ) {
                reject(409, "Проверьте оплату и текущий этап.");
            }
            if ($action === "ready") {
                settleParts(
                    $id,
                    $o["status"] === "paid" ||
                        ($in["consume"] ?? false) === true,
                );
            }
            if ($action === "sent") {
                $data["track"] = field($in, "track", 120);
            }
            if (in_array($action, ["sent", "done"], true)) {
                query("UPDATE shipments SET status=? WHERE order_id=?", [
                    $action,
                    $id,
                ]);
            }
        }
        $stage = $action;
    }
    query(
        "INSERT INTO crm_fulfillment (order_id,stage,details,revision) VALUES(?,?,?,1) ON DUPLICATE KEY UPDATE stage=VALUES(stage),details=VALUES(details),revision=revision+1",
        [$id, $stage, seal($data)],
    );
    audit($role, $action, $id);
    return ["id" => $id];
}
function editRecord(string $route, array $in, string $role): array
{
    $id = (int) ($in["id"] ?? 0);
    if ($route === "fulfillment") {
        return fulfillment($in, $role);
    }
    if ($route === "client") {
        return ["id" => saveClient($in, $id)];
    }
    if (!in_array($route, ["lead", "pet"], true)) {
        reject(404, "Раздел не найден.");
    }
    $cid = (int) ($in["customer"] ?? 0);
    if ($route === "lead") {
        $stage = oneOf($in, "stage", ["new", "working", "lost"]);
        $source = oneOf($in, "source", CHANNELS);
        $details = seal([
            "product" => oneOf($in, "product", [
                "",
                "dogi.01",
                "dogi.02",
                "dogi.03",
            ]),
            "note" => field($in, "note", 750, true),
        ]);
        if (!$id) {
            $key = uuidKey($in);
            $previous = query(
                "SELECT id FROM crm_leads WHERE request_key=? FOR UPDATE",
                [$key],
            )->fetchColumn();
            if ($previous) {
                return ["id" => (int) $previous];
            }
            if (!$cid) {
                $cid = saveClient($in, 0);
            }
            client($cid);
            query(
                "INSERT INTO crm_leads(customer_id,source_code,stage,details,request_key) VALUES(?,?,?,?,?)",
                [$cid, $source, $stage, $details, $key],
            );
            $id = (int) db()->lastInsertId();
        } else {
            $old = record(
                query(
                    "SELECT stage FROM crm_leads WHERE id=? AND customer_id=? FOR UPDATE",
                    [$id, $cid],
                )->fetch(),
            );
            if ($old["stage"] === "converted") {
                reject(409, "У заявки уже есть заказ.");
            }
            query(
                "UPDATE crm_leads SET source_code=?,stage=?,details=? WHERE id=?",
                [$source, $stage, $details, $id],
            );
        }
    } else {
        client($cid);
        $pet = [
            "pet" => field($in, "pet", 80),
            "birthday" => optionalDate($in, "birthday"),
        ];
        foreach (["breed", "weight", "favorites", "allergy"] as $k) {
            $pet[$k] = field($in, $k, 250, true);
        }
        if (!$id) {
            query("INSERT INTO pets(customer_id,name_encrypted) VALUES(?,?)", [
                $cid,
                seal($pet),
            ]);
            $id = (int) db()->lastInsertId();
        } else {
            record(
                query(
                    "SELECT p.id FROM pets p LEFT JOIN crm_aliases a ON a.customer_id=p.customer_id WHERE p.id=? AND COALESCE(a.primary_id,p.customer_id)=? FOR UPDATE",
                    [$id, $cid],
                )->fetch(),
            );
            query("UPDATE pets SET name_encrypted=? WHERE id=?", [
                seal($pet),
                $id,
            ]);
        }
        if (!empty($in["jpg"])) {
            $bytes = base64_decode($in["jpg"], true);
            $size = $bytes ? @getimagesizefromstring($bytes) : false;
            if (!$size || $size[2] !== IMAGETYPE_JPEG || max($size) > 1024) {
                reject(422, "Не удалось прочитать фото.");
            }
            query(
                "INSERT INTO crm_photos VALUES(?,?) ON DUPLICATE KEY UPDATE content=VALUES(content)",
                [$id, seal(["jpg" => $in["jpg"]])],
            );
        }
    }
    return ["id" => $id];
}
