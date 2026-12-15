<?php
declare(strict_types=1);
const STAT_KEYS = [
    "views",
    "reach",
    "likes",
    "comments",
    "saves",
    "shares",
    "follows",
    "starts",
    "leads",
];
function paragraph(
    array $b,
    string $k,
    int $limit,
    bool $optional = true,
): string {
    $value = $b[$k] ?? "";
    if (!is_string($value)) {
        reject(422, "Неверный текст.");
    }
    field(
        [$k => str_replace(["\n", "\r", "\t"], " ", $value)],
        $k,
        $limit,
        $optional,
    );
    return trim($value);
}
function linkField(array $b, string $name): string
{
    $url = field($b, $name, 1024, true);
    if (
        $url &&
        (!filter_var($url, FILTER_VALIDATE_URL) ||
            !str_starts_with($url, "https://") ||
            parse_url($url, PHP_URL_USER) !== null)
    ) {
        reject(422, "Укажите полную ссылку https://");
    }
    return $url;
}
function saveAsset(array $b, bool $review = false): int
{
    $url = $review ? "" : linkField($b, "url");
    if (!$review && ($b["category"] ?? "") === "review") {
        reject(422, "Выберите другую категорию.");
    }
    if ($url && !empty($b["upload"])) {
        reject(422, "Укажите файл или ссылку.");
    }
    $mime = "";
    $payload = null;
    if (!empty($b["upload"])) {
        $raw = base64_decode($b["upload"], true);
        if (!$raw || strlen($raw) > 2097152) {
            reject(422, "Размер файла до 2 МБ.");
        }
        $size = @getimagesizefromstring($raw);
        if (
            $size &&
            $size[2] === IMAGETYPE_JPEG &&
            max($size[0], $size[1]) <= 2000
        ) {
            $mime = "image/jpeg";
        } elseif (
            substr($raw, 4, 4) === "ftyp" &&
            in_array(
                substr($raw, 8, 4),
                ["isom", "mp41", "mp42", "iso2", "avc1"],
                true,
            )
        ) {
            $mime = "video/mp4";
        } else {
            reject(422, "Нужно фото или видео MP4.");
        }
        $payload = seal(["file" => $b["upload"]]);
    } elseif (!$url) {
        reject(422, "Добавьте файл или ссылку.");
    }
    query(
        "INSERT INTO library_assets(name,category,url,mime,payload) VALUES (?,?,?,?,?)",
        [
            $review ? "Отзыв" : field($b, "name", 120),
            $review ? "review" : field($b, "category", 60),
            $url,
            $mime,
            $payload,
        ],
    );
    return (int) db()->lastInsertId();
}
function stats(array $b): array
{
    $data = [];
    foreach (STAT_KEYS as $key) {
        if (isset($b[$key]) && $b[$key] !== "") {
            $data[$key] = amount($b[$key], 0, 2000000000);
        }
    }
    return $data;
}
function studioWrite(string $route, array $b, int $id): int|string
{
    if ($route === "connection") {
        return setConnection($b);
    }
    if ($route === "asset") {
        return saveAsset($b);
    }
    if ($route === "importStats") {
        $rows = $b["rows"] ?? [];
        if (!is_array($rows) || !$rows || count($rows) > 300) {
            reject(422, "От 1 до 300 публикаций за импорт.");
        }
        foreach ($rows as $r) {
            $id = amount($r["id"] ?? 0, 1);
            $old = record(
                query(
                    "SELECT details FROM publications WHERE id=? FOR UPDATE",
                    [$id],
                )->fetch(),
            );
            $d = unseal($old["details"]);
            $stat = stats($r);
            if (!$stat) {
                reject(422, "Не найдены значения статистики.");
            }
            $d["stats"] = $stat + $d["stats"];
            query(
                "UPDATE publications SET details=?,revision=revision+1 WHERE id=?",
                [seal($d), $id],
            );
        }
        return count($rows);
    }
    if ($route === "publication") {
        $data = [
            "title" => field($b, "title", 160),
            "stage" => oneOf($b, "stage", [
                "idea",
                "script",
                "shoot",
                "edit",
                "ready",
                "live",
            ]),
            "date" => optionalDate($b, "date"),
            "shoot" => optionalDate($b, "shoot"),
            "stats" => stats($b),
            "cents" => amount($b["cents"] ?? 0, 0, 10000000000),
        ];
        foreach (
            [
                "format",
                "topic",
                "hook",
                "script",
                "story",
                "caption",
                "description",
            ]
            as $k
        ) {
            $data[$k] = paragraph($b, $k, 6000);
        }
        foreach (["reference", "url", "materials"] as $k) {
            $data[$k] = linkField($b, $k);
        }
        $asset = (int) ($b["asset"] ?? 0);
        if (!empty($b["upload"])) {
            $asset = saveAsset([
                "name" => $data["title"],
                "category" => "Обложки",
                "upload" => $b["upload"],
            ]);
        }
        if ($asset) {
            record(
                query(
                    "SELECT id FROM library_assets WHERE id=? AND category<>'review'",
                    [$asset],
                )->fetch(),
            );
        }
        $data["asset"] = $asset;
        if ($id) {
            if (
                !query(
                    "UPDATE publications SET details=?,revision=revision+1 WHERE id=? AND revision=?",
                    [seal($data), $id, amount($b["revision"] ?? 0)],
                )->rowCount()
            ) {
                reject(409, "Публикация изменена. Откройте её заново.");
            }
            return $id;
        }
        query("INSERT INTO publications(details,revision) VALUES (?,1)", [
            seal($data),
        ]);
        return db()->lastInsertId();
    }
    if ($route === "review") {
        $cid = amount($b["customer"] ?? 0, 1);
        client($cid);
        $order = field($b, "order", 24, true) ?: null;
        if (
            $order &&
            !query(
                "SELECT 1 FROM orders o LEFT JOIN crm_aliases a ON o.customer_id=a.customer_id WHERE o.id=? AND COALESCE(a.primary_id,o.customer_id)=?",
                [$order, $cid],
            )->fetch()
        ) {
            reject(422, "Заказ другого клиента.");
        }
        $consent = ($b["consent"] ?? false) === true;
        $publish = ($b["published"] ?? false) === true;
        if (!$consent && $publish) {
            reject(422, "Сначала получите согласие клиента.");
        }
        $old = $id
            ? record(
                query(
                    "SELECT * FROM review_links WHERE review_id=? FOR UPDATE",
                    [$id],
                )->fetch(),
            )
            : [];
        if (
            $id &&
            ($old["revision"] !== ($b["revision"] ?? null) ||
                $old["customer"] !== $cid)
        ) {
            reject(409, "Откройте исходный отзыв заново.");
        }
        $asset = !empty($b["upload"])
            ? saveAsset($b, true)
            : (!empty($b["remove"])
                ? null
                : $old["asset"] ?? null);
        $mime = $asset
            ? query("SELECT mime FROM library_assets WHERE id=?", [
                $asset,
            ])->fetchColumn()
            : null;
        $params = [
            field($b, "pet_name", 100),
            paragraph($b, "body", 2500, false),
            $mime ? ($mime === "video/mp4" ? "video" : "photo") : null,
            (int) $publish,
        ];
        if ($id) {
            query(
                "UPDATE reviews SET pet_name=?,body=?,media_type=?,published=? WHERE id=?",
                [...$params, $id],
            );
        } else {
            query(
                "INSERT INTO reviews(pet_name,body,media_type,published) VALUES (?,?,?,?)",
                $params,
            );
            $id = (int) db()->lastInsertId();
        }
        query(
            "INSERT INTO review_links VALUES (?,?,?,?,?,1) ON DUPLICATE KEY UPDATE order_id=VALUES(order_id),consent=VALUES(consent),asset=VALUES(asset),revision=revision+1",
            [$id, $cid, $order, (int) $consent, $asset],
        );
        if ($asset) {
            query("UPDATE reviews SET media_path=? WHERE id=?", [
                "/api/index.php?r=reviewMedia&id=" . $id,
                $id,
            ]);
        } else {
            query("UPDATE reviews SET media_path=NULL WHERE id=?", [$id]);
        }
        return $id;
    }
    reject(404, "Неизвестная операция.");
}
function studioState(array &$result, array $me): void
{
    $result["assets"] = query(
        "SELECT id,name,category,url,mime FROM library_assets WHERE category<>'review' ORDER BY id DESC",
    )->fetchAll();
    $result["posts"] = [];
    foreach (query("SELECT * FROM publications ORDER BY id DESC") as $p) {
        $result["posts"][] =
            ["id" => $p["id"], "revision" => $p["revision"]] +
            unseal($p["details"]);
    }
    $result["social"] = [];
    foreach (query("SELECT * FROM crm_social WHERE day_msk>=DATE_SUB(CURDATE(),INTERVAL 2 YEAR) ORDER BY day_msk DESC") as $row) {
        $result["social"][] = [
            "day"=>$row["day_msk"], "at"=>$row["observed_at"],
            "metrics"=>json_decode($row["metrics"],true)
        ];
    }
    $result["sync"] = query("SELECT checked_at AS checked, status_text AS issue FROM crm_sync WHERE service='chatplace_api'")->fetch() ?: null;
    $result["socialConnected"] = (bool)query("SELECT 1 FROM crm_connections WHERE service='chatplace_api'")->fetchColumn();
    if ($me["role"] !== "owner") {
        foreach ($result["posts"] as &$post) {
            unset($post["cents"]);
        }
        return;
    }
    $result["reviews"] = query(
        "SELECT r.id,r.pet_name,r.body,r.published,r.media_type,l.customer,l.order_id AS `order`,l.consent,l.asset,l.revision FROM reviews r JOIN review_links l ON r.id=l.review_id ORDER BY r.id DESC",
    )->fetchAll();
    $result["connections"] = query(
        "SELECT service FROM crm_connections",
    )->fetchAll(PDO::FETCH_COLUMN);
}
