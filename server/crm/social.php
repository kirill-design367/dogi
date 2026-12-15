<?php
declare(strict_types=1);

// MCP responses can be structured JSON or JSON wrapped in a text block.
// Only aggregate counters leave this adapter. Do not persist bot or subscriber data.
function socialPayload(array $result): array
{
    if (is_array($result["structuredContent"] ?? null)) {
        return $result["structuredContent"];
    }
    $rows = [];
    foreach ($result["content"] ?? [] as $block) {
        $raw = trim($block["text"] ?? "");
        $data = json_decode(preg_replace('/^\x60{3}(?:json)?\s*|\x60{3}$/i', '', $raw), true);
        if (is_array($data)) $rows[] = $data;
    }
    if (!$rows) throw new UnexpectedValueException("format");
    return count($rows) === 1 ? $rows[0] : $rows;
}

function socialName(string $key): string
{
    return strtolower(preg_replace('/[^a-z0-9]/i', '', $key));
}

function instagramBot(array $data): string
{
    foreach (["bots", "data", "result", "items"] as $key) {
        if (isset($data[$key]) && is_array($data[$key])) return instagramBot($data[$key]);
    }
    $bots = [];
    foreach (array_is_list($data) ? $data : [$data] as $bot) {
        if (!is_array($bot)) continue;
        $id = $bot["id"] ?? $bot["botId"] ?? $bot["bot_id"] ?? null;
        $platform = $bot["platform"] ?? $bot["socialNetwork"] ?? $bot["network"] ?? $bot["type"] ?? "";
        if (is_string($platform) && $platform !== "" && !preg_match('/instagram|^ig$/i', $platform)) continue;
        if (is_int($id) || is_string($id)) $bots[] = (string)$id;
    }
    if (count($bots) !== 1) throw new UnexpectedValueException("bot");
    return $bots[0];
}

// Only supply declared parameters. A lifetime total is never treated as today's value.
function socialArguments(array $schema, string $date, callable $bot): array
{
    $args = [];
    $daily = false;
    foreach ($schema["properties"] ?? [] as $key => $spec) {
        $k = socialName($key);
        $required = in_array($key, $schema["required"] ?? [], true);
        if ($k === "botid") {
            $id = $bot();
            $args[$key] = in_array($spec["type"] ?? "", ["integer", "number"], true) && ctype_digit($id) ? (int)$id : $id;
        } elseif (in_array($k, ["date","datefrom","fromdate","startdate","from","start","starttime","since","dateto","todate","enddate","to","end","endtime","until"], true)) {
            $end = in_array($k, ["dateto","todate","enddate","to","end","endtime","until"], true);
            $iso = $date . ($end ? "T23:59:59" : "T00:00:00") . "+03:00";
            $args[$key] = match ($spec["type"] ?? "string") {
                "integer", "number" => strtotime($iso),
                default => ($spec["format"] ?? "") === "date-time" ? $iso : $date,
            };
            if (!$end) $daily = true;
        } elseif (in_array($k, ["period","range","timerange","daterange"], true) && in_array("today", $spec["enum"] ?? [], true)) {
            $args[$key] = "today";
            $daily = true;
        } elseif ($k === "days" && ($spec["minimum"] ?? 1) <= 1 && !isset($spec["enum"])) {
            $args[$key] = 1;
        } elseif ($k === "timezone" && !isset($spec["enum"])) {
            $args[$key] = "Europe/Moscow";
        } elseif (in_array($k, ["limit","pagesize"], true)) {
            $args[$key] = min(100, $spec["maximum"] ?? 100);
        } elseif ($required && isset($spec["default"])) {
            $args[$key] = $spec["default"];
        } elseif ($required && count($spec["enum"] ?? []) === 1) {
            $args[$key] = $spec["enum"][0];
        }
    }
    foreach ($schema["required"] ?? [] as $k) {
        if (!isset($args[$k])) throw new UnexpectedValueException("parameter");
    }
    return [$args, $daily];
}

function socialCounters(array $data, bool $automations, int $depth = 0): array
{
    if ($depth > 7) return [];
    $fields = $automations ? [
        "starts" => ["starts","start","launches","runs","triggers","activations","executions","started","automationstarts","automationruns","automationsstarted","startsamount","launch","triggered","launched","run"],
    ] : [
        "views" => ["views","view","plays","videoviews","reelsviews","play","impressionsviews"],
        "reach" => ["reach","accountsreached"],
        "likes" => ["likes","like"],
        "comments" => ["comments","comment"],
        "shares" => ["shares","share"],
        "saves" => ["saves","saved"],
        "follows" => ["follows","newfollowers"],
    ];
    if (array_is_list($data)) {
        $sum = [];
        foreach ($data as $item) {
            if (!is_array($item)) continue;
            $part = socialCounters($item, $automations, $depth+1);
            // Per-publication reach is not unique account reach.
            if (count($data)>1) unset($part["reach"]);
            foreach ($part as $k=>$n) $sum[$k] = ($sum[$k] ?? 0) + $n;
        }
        return $sum;
    }
    if (isset($data["name"], $data["values"]) && is_array($data["values"]) && count($data["values"]) === 1) {
        $data["value"] = $data["values"][0]["value"] ?? null;
    }
    if (isset($data["name"], $data["value"]) && is_string($data["name"])) {
        $data[$data["name"]] = $data["value"];
    }
    $out = [];
    foreach ($data as $key=>$v) {
        $key = preg_replace('/^total|count$|total$/', '', socialName((string)$key));
        if (is_array($v)) $v = $v["value"] ?? $v["total"] ?? $v["count"] ?? null;
        if (!is_int($v) && !(is_string($v) && ctype_digit($v))) continue;
        if ($v < 0 || $v > 1000000000000) continue;
        foreach ($fields as $metric=>$names) {
            if (in_array($key,$names,true)) $out[$metric] = (int)$v;
        }
    }
    foreach (["summary","totals","total","stats","statistics","metrics","analytics","insights","overview","data","result","items","automations","media","posts","reels","results"] as $k) {
        if (!is_array($data[$k] ?? null)) continue;
        if (array_is_list($data[$k]) && (!empty($data["hasMore"]) || !empty($data["has_more"]) || !empty($data["nextCursor"]) || ($data["total"] ?? 0) > count($data[$k]))) continue;
        $child = socialCounters($data[$k],$automations,$depth+1);
        if ($child) return $out + $child;
    }
    return $out;
}

function fetchSocial(string $key, string $date): array
{
    $rpc = function (string $method, array $params = []) use ($key) {
        static $id = 0;
        return remoteJson(CHATPLACE_MCP, [
            "jsonrpc"=>"2.0", "id"=>++$id, "method"=>$method, "params"=>(object)$params,
        ], $key);
    };
    $tools = array_column($rpc("tools/list")["tools"] ?? [],null,"name");
    $bot = function () use ($rpc) {
        static $id = null;
        return $id ??= instagramBot(socialPayload($rpc("tools/call",["name"=>"bots_list","arguments"=>(object)[]])));
    };
    $rows = [];
    $errors = [];
    foreach (["virale_own_insights", "automations_list_with_stats", "automations_analytics"] as $method) {
        $auto = $method !== "virale_own_insights";
        $metric = $auto ? "starts" : "views";
        if (isset($rows[$metric]) || !isset($tools[$method])) continue;
        try {
            [$args, $daily] = socialArguments($tools[$method]["inputSchema"] ?? [], $date, $bot);
            $payload = socialPayload($rpc("tools/call", ["name"=>$method,"arguments"=>(object)$args]));
            $values = socialCounters($payload,$auto);
            foreach ($values as $k=>$v) {
                $rows[$k] = ["value"=>$v, "daily"=>$daily, "at"=>gmdate("Y-m-d H:i:s")];
            }
            if (!isset($rows[$metric])) $errors[$metric] = "format";
        } catch (UnexpectedValueException $e) {
            $errors[$metric] = $e->getMessage();
        } catch (Throwable $e) {
            $errors[$metric] = "api";
        }
    }
    $issues = [];
    foreach (["views"=>"Просмотры","starts"=>"Запуски"] as $k=>$label) {
        if (isset($rows[$k])) continue;
        $issues[] = $label . " — " . match ($errors[$k] ?? "") {
            "bot" => "нужно выбрать аккаунт Instagram",
            "parameter" => "нужны дополнительные параметры API",
            "api" => "нет ответа или доступа",
            "format" => "нет распознанных счётчиков",
            default => "метод недоступен",
        };
    }
    return [$rows, implode(". ",$issues)];
}

function syncSocial(bool $fallback = false): void
{
    $lock = fopen(__FILE__, "r");
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return;
    if ($fallback && query("SELECT 1 FROM crm_sync WHERE service='chatplace_api' AND checked_at>UTC_TIMESTAMP()-INTERVAL 5 MINUTE")->fetchColumn()) return;
    $connection = query("SELECT settings FROM crm_connections WHERE service='chatplace_api'")->fetchColumn();
    if (!$connection) return;
    $date = todayMsk();
    try {
        [$rows,$status] = fetchSocial(unseal($connection)["secret"],$date);
    } catch (Throwable $e) {
        $rows = [];
        $status = "Не удалось получить данные. Проверьте доступ к API ChatPlace.";
    }
    db()->beginTransaction();
    if ($connection !== query("SELECT settings FROM crm_connections WHERE service='chatplace_api' FOR UPDATE")->fetchColumn()) {
        db()->rollBack();
        return;
    }
    if ($rows) {
        $existing = query("SELECT metrics FROM crm_social WHERE day_msk=?",[$date])->fetchColumn();
        $metrics = $rows + ($existing ? json_decode($existing,true) : []);
        query("INSERT INTO crm_social VALUES (?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE metrics=VALUES(metrics),observed_at=UTC_TIMESTAMP()",[$date,json_encode($metrics,JSON_THROW_ON_ERROR)]);
    }
    query("INSERT INTO crm_sync VALUES ('chatplace_api',UTC_TIMESTAMP(),?) ON DUPLICATE KEY UPDATE checked_at=UTC_TIMESTAMP(),status_text=VALUES(status_text)",[$status]);
    db()->commit();
}
