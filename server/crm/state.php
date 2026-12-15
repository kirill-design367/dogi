<?php
declare(strict_types=1);
// One snapshot for a small store. Keep blobs, keys, credentials and provider tokens out.
function crmState(array $me): array
{
    db()->beginTransaction();
    $result = [
        "catalog" => catalog(),
        "clients" => [],
        "orders" => [],
        "leads" => [],
    ];
    $clients = [];
    foreach (
        query(
            "SELECT c.* FROM customers c LEFT JOIN crm_aliases a ON c.id=a.customer_id WHERE a.primary_id IS NULL ORDER BY c.id DESC",
        )
        as $row
    ) {
        $clients[$row["id"]] =
            ["id" => (int) $row["id"], "pets" => []] +
            unseal($row["contact_encrypted"]);
    }
    foreach (
        query(
            "SELECT p.id,p.name_encrypted,COALESCE(a.primary_id,p.customer_id) AS cid, ph.pet_id FROM pets p LEFT JOIN crm_aliases a ON a.customer_id=p.customer_id LEFT JOIN crm_photos ph ON ph.pet_id=p.id ORDER BY p.id",
        )
        as $row
    ) {
        $pet = unseal($row["name_encrypted"]);
        $clients[$row["cid"]]["pets"][] =
            ["id" => (int) $row["id"], "photo" => !!$row["pet_id"]] + $pet;
    }
    $lines = [];
    foreach (query("SELECT * FROM order_items") as $i) {
        $lines[$i["order_id"]][$i["variant_id"]] = [
            "qty" => (int) $i["quantity"],
            "price" => (int) $i["price_rub"],
        ];
    }
    $history = [];
    foreach (
        query("SELECT order_id,status,created_at FROM order_events ORDER BY id")
        as $e
    ) {
        $history[$e["order_id"]][] = [
            "action" => $e["status"],
            "date" => $e["created_at"],
        ];
    }
    foreach (
        query(
            "SELECT action_name,entity,happened_at,role_id FROM crm_log WHERE action_name IN ('confirmed','packing','ready','sent','done','edit') ORDER BY id",
        )
        as $e
    ) {
        $history[$e["entity"]][] = [
            "action" => $e["action_name"],
            "date" => $e["happened_at"],
            "role" => $e["role_id"],
        ];
    }
    $sql = "SELECT o.id,o.created_at,o.total_rub,o.status, COALESCE(a.primary_id,o.customer_id) AS cid,
        p.provider,p.status AS payment,s.destination_encrypted,t.utm,f.details,f.stage,f.lead_id,f.revision
        FROM orders o JOIN payments p ON p.order_id=o.id JOIN shipments s ON s.order_id=o.id
        LEFT JOIN attribution t ON t.order_id=o.id LEFT JOIN crm_fulfillment f ON f.order_id=o.id
        LEFT JOIN crm_aliases a ON a.customer_id=o.customer_id ORDER BY o.created_at DESC,o.id DESC";
    foreach (query($sql) as $o) {
        $id = $o["id"];
        $cid = (int) $o["cid"];
        $details = $o["details"] ? unseal($o["details"]) : [];
        $dest = unseal($o["destination_encrypted"]);
        if (empty($clients[$cid]["city"])) {
            $clients[$cid]["city"] = $dest["city"] ?? "";
        }
        $closed = in_array(
            $o["status"],
            ["expired", "cancelled", "test_declined"],
            true,
        );
        $result["orders"][] = [
            "id" => $id,
            "utm" => $me["finance"] ? json_decode($o["utm"] ?? "{}", true) : [],
            "date" => $o["created_at"],
            "total" => (int) $o["total_rub"],
            "customer" => $cid,
            "payment" => $o["payment"],
            "test" => $o["provider"] === "sandbox",
            "stage" => $closed ? "cancelled" : $o["stage"] ?? "new",
            "lead" => (int) $o["lead_id"],
            "lines" => $lines[$id] ?? [],
            "history" => $history[$id] ?? [],
            "revision" => (int) $o["revision"],
        ] +
            $details +
            $dest + [
                "source" => channel(json_decode($o["utm"] ?? "{}", true) ?: []),
            ];
    }
    $result["clients"] = array_values($clients);
    foreach (query("SELECT * FROM crm_leads ORDER BY id DESC") as $l) {
        $result["leads"][] =
            [
                "id" => (int) $l["id"],
                "date" => $l["created_at"],
                "customer" => (int) $l["customer_id"],
                "source" => $l["source_code"],
                "stage" => $l["stage"],
            ] + unseal($l["details"]);
    }
    if ($me["finance"]) {
        $result["journeys"] = query(
            "SELECT j.day_msk AS day,j.source_code AS source,j.campaign,COUNT(*) AS visits,
             SUM(j.step_no>=2) AS carts,SUM(j.step_no>=3) AS checkouts,SUM(j.step_no=4) AS ordered,
             SUM(EXISTS(SELECT 1 FROM crm_web_orders w JOIN payments p ON w.order_id=p.order_id
                JOIN orders o ON o.id=w.order_id WHERE w.journey=j.digest AND p.status='paid'
                AND p.provider<>'sandbox' AND o.status NOT IN ('cancelled','expired','test_declined'))) AS paid
             FROM crm_journeys j GROUP BY j.day_msk,j.source_code,j.campaign",
        )->fetchAll();
        $result["visits"] = query(
            "SELECT day_msk AS day,source_code AS source,hits FROM crm_visits",
        )->fetchAll();
    }
    if ($me["role"] === "owner") {
        if (defined("DOGI_PRIVATE")) {
            $copies =
                glob(DOGI_PRIVATE . "/backups/dogi-????-??-??.sql.gz") ?: [];
            $result["backup"] = $copies
                ? gmdate("Y-m-d H:i:s", filemtime(end($copies)))
                : null;
            $result["scheduled"] = is_file(DOGI_PRIVATE . "/backup.scheduled");
        }
        $result["admin"] =
            query(
                "SELECT enabled FROM crm_users WHERE role_id='admin'",
            )->fetch() ?:
            null;
        $result["audit"] = query(
            "SELECT action_name AS action,role_id AS role,entity,happened_at AS date FROM crm_log ORDER BY id DESC LIMIT 100",
        )->fetchAll();
    }
    businessState($me, $result);
    db()->commit();
    return $result;
}
