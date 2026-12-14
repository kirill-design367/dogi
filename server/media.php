<?php
declare(strict_types=1);
function serveMedia(int $id, bool $published): never
{
    $row = query(
        "SELECT a.mime,a.payload FROM library_assets a " .
            ($published
                ? "JOIN review_links l ON a.id=l.asset JOIN reviews r ON l.review_id=r.id WHERE r.published=1 AND l.consent=1 AND r.id=?"
                : "WHERE a.id=?"),
        [$id],
    )->fetch();
    if (!$row || !$row["payload"]) {
        reject(404, "Нет файла.");
    }
    $bytes = base64_decode(unseal($row["payload"])["file"], true);
    $size = strlen($bytes);
    $start = 0;
    $end = $size - 1;
    if (
        isset($_SERVER["HTTP_RANGE"]) &&
        preg_match('/^bytes=(\d+)-(\d*)$/D', $_SERVER["HTTP_RANGE"], $m)
    ) {
        $start = (int) $m[1];
        if ($m[2] !== "") {
            $end = min($end, (int) $m[2]);
        }
        if ($start > $end) {
            http_response_code(416);
            exit();
        }
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
    header("Content-Type: " . $row["mime"]);
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header("Cache-Control: private, no-store");
    header("Accept-Ranges: bytes");
    header("Content-Length: " . ($end - $start + 1));
    echo substr($bytes, $start, $end - $start + 1);
    exit();
}
