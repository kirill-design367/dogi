<?php
declare(strict_types=1);
function todayMsk(): string
{
    return gmdate("Y-m-d", time() + 10800);
}
function lots(bool $lock = false): array
{
    return query(
        "SELECT * FROM batches ORDER BY expires IS NULL,expires,id" .
            ($lock ? " FOR UPDATE" : ""),
    )->fetchAll();
}
function usable(array $lot): bool
{
    return !$lot["expires"] || $lot["expires"] >= todayMsk();
}
function activeRecipes(bool $lock = false): array
{
    $out = [];
    foreach (
        query(
            "SELECT * FROM recipes WHERE enabled=1 ORDER BY sku" .
                ($lock ? " FOR UPDATE" : ""),
        )
        as $r
    ) {
        $out[$r["sku"]] = json_decode($r["parts"], true);
    }
    return $out;
}
function capacity(array $recipes): array
{
    if (!$recipes) {
        return [];
    }
    $free = $totals = [];
    foreach (lots() as $l) {
        if (usable($l)) {
            $free[$l["material"]] =
                ($free[$l["material"]] ?? 0) + $l["quantity"] - $l["reserved"];
        }
    }
    foreach ($recipes as $sku => $parts) {
        $limits = [];
        foreach ($parts as $id => $n) {
            $limits[] = intdiv($free[$id] ?? 0, $n);
        }
        $totals[$sku] = min($limits);
    }
    return $totals;
}
function costOf(array $lot, int $qty): int
{
    return (int) round(($lot["cents"] * $qty) / $lot["initial"]);
}
function movement(
    int $batch,
    string $action,
    int $delta,
    int $held,
    int $cost,
    string $note,
): void {
    query(
        "INSERT INTO stock_moves(batch,operation,delta,held,cents,note) VALUES (?,?,?,?,?,?)",
        [$batch, $action, $delta, $held, $cost, $note],
    );
}
// Stock and order writes share one transaction. Allocate in earliest-expiry order across the whole cart.
function reserveParts(string $order, array $lines, array $recipes): void
{
    if (!$recipes) {
        return;
    }
    $lots = lots(true);
    foreach ($lines as [$sku, $qty]) {
        foreach ($recipes[$sku] ?? [] as $id => $amount) {
            $left = $amount * $qty;
            foreach ($lots as &$lot) {
                if ($lot["material"] != $id || !usable($lot)) {
                    continue;
                }
                $take = min($left, $lot["quantity"] - $lot["reserved"]);
                if (!$take) {
                    continue;
                }
                $cost = costOf($lot, $take);
                query("UPDATE batches SET reserved=reserved+? WHERE id=?", [
                    $take,
                    $lot["id"],
                ]);
                query("INSERT INTO allocations VALUES (?,?,?,?,?,'held')", [
                    $order,
                    $sku,
                    $lot["id"],
                    $take,
                    $cost,
                ]);
                movement($lot["id"], "reserve", 0, $take, 0, $order);
                $lot["reserved"] += $take;
                $left -= $take;
                if (!$left) {
                    break;
                }
            }
            unset($lot);
            if ($left) {
                reject(
                    409,
                    "Общих компонентов недостаточно для всего заказа. Уменьшите количество боксов.",
                );
            }
        }
    }
}
function settleParts(string $order, bool $consume = false): void
{
    $items = query(
        "SELECT a.*,b.expires FROM allocations a JOIN batches b ON b.id=a.batch WHERE a.order_id=? AND a.status='held' ORDER BY batch FOR UPDATE",
        [$order],
    )->fetchAll();
    foreach ($items as $i) {
        if ($consume && !usable($i)) {
            reject(
                409,
                "Срок годности партии истёк. Отмените заказ и оформите заново.",
            );
        }
        $delta = $consume ? $i["qty"] : 0;
        query(
            "UPDATE batches SET reserved=reserved-?,quantity=quantity-? WHERE id=?",
            [$i["qty"], $delta, $i["batch"]],
        );
        movement(
            $i["batch"],
            $consume ? "packed" : "release",
            -$delta,
            -$i["qty"],
            $consume ? $i["cents"] : 0,
            $order,
        );
    }
    if ($items) {
        query(
            "UPDATE allocations SET status=? WHERE order_id=? AND status='held'",
            [$consume ? "used" : "returned", $order],
        );
    }
}
