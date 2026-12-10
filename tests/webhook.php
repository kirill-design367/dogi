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
