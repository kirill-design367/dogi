<?php
declare(strict_types=1);

function unseal(string $encoded): array
{
    $v = base64_decode($encoded, true);
    $n = SODIUM_CRYPTO_SECRETBOX_NONCEBYTES;
    $json = sodium_crypto_secretbox_open(
        substr($v, $n),
        substr($v, 0, $n),
        keyBytes(),
    );
    if ($json === false) {
        throw new RuntimeException("Unreadable contact");
    }
    return json_decode($json, true, flags: JSON_THROW_ON_ERROR);
}
function identity(array $c): string
{
    $phone = preg_replace("/\D/", "", $c["phone"] ?? "");
    if (strlen($phone) === 10) {
        $phone = "7" . $phone;
    }
    if (strlen($phone) === 11 && str_starts_with($phone, "8")) {
        $phone = "7" . substr($phone, 1);
    }
    $email = strtolower(trim($c["email"] ?? ""));
    $parts = [$phone, $email];
    if (!$phone && !$email) {
        $parts = [
            "social",
            strtolower(ltrim($c["instagram"] ?? "", "@")),
            strtolower(ltrim($c["telegram"] ?? "", "@")),
        ];
    }
    return fingerprint("customer/" . json_encode($parts));
}
// The caller owns the transaction. A concurrent checkout may win the unique key.
function registerContact(array $c, bool $manual = false): int
{
    $digest = identity($c);
    $sql = "SELECT customer_id FROM crm_identities WHERE digest=?";
    $cid = query($sql, [$digest])->fetchColumn();
    if (!$cid) {
        db()->exec("SAVEPOINT contact_creation");
        query("INSERT INTO customers(contact_encrypted) VALUES (?)", [
            seal($c),
        ]);
        $id = (int) db()->lastInsertId();
        try {
            query("INSERT INTO crm_identities VALUES (?,?)", [$id, $digest]);
            return $id;
        } catch (PDOException $e) {
            if (($e->errorInfo[1] ?? 0) !== 1062) {
                throw $e;
            }
            db()->exec("ROLLBACK TO SAVEPOINT contact_creation");
            $cid = query($sql . " FOR UPDATE", [$digest])->fetchColumn();
            if (!$cid) {
                throw $e;
            }
        }
    }
    if ($manual) {
        reject(409, "Такой клиент уже есть. Выберите его в списке.");
    }
    return (int) $cid;
}
function channel(array $utm): string
{
    $source = strtolower($utm["utm_source"] ?? "");
    return match ($source) {
        "instagram", "ig" => match (strtolower($utm["utm_medium"] ?? "")) {
            "bio" => "bio",
            "direct", "chatplace" => "dm",
            default => "instagram",
        },
        "chatplace" => "dm",
        "telegram", "tg" => "telegram",
        "vk" => "vk",
        "partner", "partners" => "partner",
        "giveaway" => "giveaway",
        "google", "yandex", "search" => "search",
        "direct" => "direct",
        default => "unknown",
    };
}

// Ignore delayed or duplicated events. Only checkout() can link a real order.
function journey(mixed $token, array $utm, int $step, ?string $order = null): void
{
    $source = channel($utm);
    if (is_string($token) && preg_match('/^[a-f0-9]{32}$/D', $token)) {
        $digest = fingerprint("visit/" . $token);
        $created = query(
            "INSERT INTO crm_journeys VALUES (?,DATE(UTC_TIMESTAMP()+INTERVAL 3 HOUR),?,?,?)
             ON DUPLICATE KEY UPDATE step_no=GREATEST(step_no, VALUES(step_no))",
            [$digest, $source, $utm["utm_campaign"] ?? "", $step],
        )->rowCount() === 1;
        if ($order !== null) {
            query("INSERT INTO crm_web_orders VALUES (?,?)", [$order, $digest]);
        }
        if (!$created) return;
    } elseif ($order !== null || $step !== 1) {
        return;
    }
    query(
        "INSERT INTO crm_visits VALUES (DATE(UTC_TIMESTAMP()+INTERVAL 3 HOUR),?,1) ON DUPLICATE KEY UPDATE hits=hits+1",
        [$source],
    );
}
