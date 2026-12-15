<?php
declare(strict_types=1);
// Run inside the local PHP container. The signing key stays in this process.
if (PHP_SAPI !== "cli" || getenv("DOGI_MODE") !== "sandbox") {
    exit(1);
}
function post(string $route, array $body, array $headers = []): array
{
    $json = json_encode($body, JSON_THROW_ON_ERROR);
    $stream = stream_context_create([
        "http" => [
            "method" => "POST",
            "ignore_errors" => true,
            "header" => implode(
                "\r\n",
                array_merge(["Content-Type: application/json"], $headers),
            ),
            "content" => $json,
            "timeout" => 10,
        ],
    ]);
    $raw = file_get_contents(
        "http://127.0.0.1:8090/api/index.php?r=" . $route,
        false,
        $stream,
    );
    if ($raw === false) {
        throw new RuntimeException("No API response");
    }
    return [
        (int) explode(" ", $http_response_header[0])[1],
        json_decode($raw, true, flags: JSON_THROW_ON_ERROR),
    ];
}
function check(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}
function signed(array $body, int $time): array
{
    $sig = hash_hmac(
        "sha256",
        $time . "." . json_encode($body, JSON_THROW_ON_ERROR),
        getenv("DOGI_WEBHOOK_SECRET"),
    );
    return post("webhook/sandbox", $body, [
        "X-Dogi-Time: " . $time,
        "X-Dogi-Signature: " . $sig,
    ]);
}
$hex = bin2hex(random_bytes(16));
$key =
    substr($hex, 0, 8) .
    "-" .
    substr($hex, 8, 4) .
    "-4" .
    substr($hex, 13, 3) .
    "-a" .
    substr($hex, 17, 3) .
    "-" .
    substr($hex, 20);
[$code, $order] = post(
    "orders",
    [
        "items" => ["dogi.01" => 1],
        "expectedTotal" => 3990,
        "consent" => true,
        "customer" => [
            "name" => "QA",
            "phone" => "+70000000000",
            "city" => "Test",
            "pickup" => "sandbox-center",
            "email" => "qa@example.invalid",
        ],
    ],
    ["Idempotency-Key: " . $key],
);
check($code === 201, "Sandbox order failed with " . $code);
$data = [
    "order" => $order["id"],
    "event" => "qa-" . $order["id"],
    "amount" => 3990,
    "currency" => "RUB",
    "result" => "test_declined",
];
check(signed($data, time() - 400)[0] === 403, "Stale signature accepted");
check(
    signed(array_replace($data, ["amount" => 1]), time())[0] === 409,
    "Incorrect amount accepted",
);
foreach ([1, 2] as $delivery) {
    [$code, $receipt] = signed($data, time());
    check(
        $code === 200 &&
            $receipt["status"] === "test_declined" &&
            count($receipt["events"]) === 2,
        "Signed event or replay failed",
    );
}
echo "Verified signed test notification, timestamp, amount and idempotent replay.\n";

// ChatPlace can send either plain JSON or an SSE stream with notifications.
require_once __DIR__ . "/../server/core.php";
require_once __DIR__ . "/../server/crm/chatplace.php";
$rpc = '{"jsonrpc":"2.0","id":2,"result":{"content":[]}}';
foreach ([$rpc, "data: {}\r\n\r\nevent: message\r\ndata: $rpc\r\n\r\n"] as $response) {
    check(chatPlaceResult($response, 2) === ["content" => []], "Bad MCP response");
}
foreach ([
    $rpc,
    '{"jsonrpc":"2.0","id":1,"result":{"isError":true}}',
    '{"jsonrpc":"2.0","id":1,"error":{"message":"private"}}',
] as $response) {
    try {
        chatPlaceResult($response, 1);
        throw new RuntimeException("Accepted a failed or mismatched MCP response");
    } catch (ApiError $e) {
        check(!str_contains($e->getMessage(), "private"), "Raw provider error");
    }
}
echo "Verified ChatPlace JSON, SSE and error handling.\n";

require_once __DIR__ . "/../server/crm/social.php";
$payload = socialPayload(["content"=>[["type"=>"text","text"=>'{"data":{"automations":[{"stats":{"runsCount":5}},{"stats":{"starts":2}}]}}']]]);
check(socialCounters($payload,true) === ["starts"=>7], "ChatPlace runs");
check(socialCounters(["summary"=>["totalViews"=>0,"likes"=>23],"items"=>[["views"=>7]]],false) === ["views"=>0,"likes"=>23], "Double counting views");
check(socialCounters(["data"=>["views"=>["value"=>12],"reach"=>8]],false) === ["views"=>12,"reach"=>8], "ChatPlace counters");
check(socialCounters(["items"=>[["views"=>2]],"hasMore"=>true],false) === [],"Partial results");
[$args,$daily] = socialArguments(["properties"=>["botId"=>["type"=>"integer"],"dateFrom"=>[],"dateTo"=>[]]],"2026-12-14", fn()=>"17");
check($daily && $args === ["botId"=>17,"dateFrom"=>"2026-12-14","dateTo"=>"2026-12-14"],"Daily request");
check(!socialArguments([],"2026-12-14", fn()=>"17")[1], "No date filter");
check(instagramBot(["bots"=>[["id"=>1,"type"=>"telegram"],["id"=>2,"type"=>"instagram"]]])==="2","Instagram bot selection");

// Simulate an MCP server locally. The test never connects to a provider.
function remoteJson(string $url, array $body, string $key): array
{
    check($url === CHATPLACE_MCP && $key === "fixture", "Unexpected target");
    if ($body["method"] === "tools/list") {
        return ["tools"=>[
            ["name"=>"virale_own_insights","inputSchema"=>["properties"=>["botId"=>[], "date"=>[]]]],
            ["name"=>"automations_list_with_stats","inputSchema"=>[]],
        ]];
    }
    $args = (array)$body["params"]->arguments;
    switch ($body["params"]->name) {
        case "bots_list":
            return ["structuredContent"=>["bots"=>[["id"=>"13","type"=>"Instagram"]]]];
        case "virale_own_insights":
            check($args === ["botId"=>"13","date"=>"2026-12-14"], "Unexpected query");
            return ["structuredContent"=>["insights"=>["views"=>103]]];
        case "automations_list_with_stats":
            return ["content"=>[["text"=>'{"automations":[{"stats":{"starts":8}}]}']]];
        default:
            throw new RuntimeException("Unexpected tool");
    }
}
[$values,$issue] = fetchSocial("fixture", "2026-12-14");
check($issue==="" && $values["views"]["value"]===103 && $values["views"]["daily"]
    && $values["starts"]["value"]===8 && !$values["starts"]["daily"], "Unexpected sync");
echo "Verified ChatPlace read-only sync with fixture responses.\n";

$dates = ["properties"=>["date_from"=>[], "date_to"=>[]]];
[$args,$daily,$scope] = socialArguments($dates,"2026-12-01",fn()=>"17","2026-12-07");
check(!$daily && $args["date_to"] === "2026-12-07" && $scope["from"] === "2026-12-01","Explicit range");
check(socialWindow(["meta"=>["dateFrom"=>"2026-11-01","dateTo"=>"2026-11-30"]],$scope)["from"]==="2026-11-01", "Provider interval takes precedence");
check(socialWindow(["views"=>138000],[])===[], "Do not infer dates from counts");
try {
    socialArguments([],"2026-12-01",fn()=>"17","2026-12-07");
    throw new RuntimeException("Unexpected undated result");
} catch (UnexpectedValueException $e) {
    check($e->getMessage()==="range", "Unsupported period");
}

check(socialWindow(["meta"=>["period"=>"last_30_days"]],$scope) === ["rolling"=>30], "Rolling window");
check(socialWindow(["period"=>"lifetime"],$scope) === ["lifetime"=>true], "Lifetime counter");
check(socialArguments(["properties"=>["days"=>["type"=>"integer"]]], todayMsk(), fn()=>"17")[2]===["rolling"=>1], "Last 24 hours are not a calendar day");
