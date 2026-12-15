<?php
declare(strict_types=1);

// Only read the available methods and verify access to the bot list.
// Never accept a destination, tool name or arguments from the browser.
const CHATPLACE_MCP = "https://mcp.chatplace.io/mcp";

function chatPlaceKey(array $body): string
{
    $key = field($body, "secret", 500);
    if (!preg_match('/^cpk_[a-zA-Z0-9_-]{24,}$/D', $key)) {
        reject(422, "Нужен API-ключ ChatPlace с префиксом cpk_.");
    }
    return $key;
}

function chatPlaceResult(string $raw, int $id): array
{
    // Streamable HTTP supports both JSON and server-sent events.
    $messages = [json_decode($raw, true)];
    if (!is_array($messages[0])) {
        foreach (preg_split('/\r?\n\r?\n/', $raw) as $event) {
            preg_match_all('/^data: ?(.*)$/m', $event, $lines);
            $messages[] = json_decode(implode("\n", $lines[1]), true);
        }
    }
    foreach ($messages as $msg) {
        if (($msg["id"] ?? null) !== $id || ($msg["jsonrpc"] ?? "") !== "2.0") {
            continue;
        }
        $result = $msg["result"] ?? null;
        if (is_array($result) && empty($result["isError"]) && !isset($msg["error"])) {
            return $result;
        }
    }
    // Provider errors and returned content may contain private data.
    reject(502, "ChatPlace не подтвердил доступ. Проверьте ключ и права на чтение.");
}

function checkChatPlace(string $secret): string
{
    $list = remoteJson(CHATPLACE_MCP, [
        "jsonrpc" => "2.0",
        "id" => 1,
        "method" => "tools/list",
        "params" => new stdClass(),
    ], $secret);
    $methods = array_filter(array_column($list["tools"] ?? [], "name"), "is_string");
    if (!in_array("bots_list", $methods, true)) {
        reject(502, "ChatPlace не предоставил метод чтения списка ботов.");
    }
    $bots = remoteJson(CHATPLACE_MCP, [
        "jsonrpc" => "2.0",
        "id" => 2,
        "method" => "tools/call",
        "params" => ["name" => "bots_list", "arguments" => new stdClass()],
    ], $secret);
    if (!is_array($bots["content"] ?? null) && !is_array($bots["structuredContent"] ?? null)) {
        reject(502, "ChatPlace не вернул данные о ботах.");
    }
    $stats = preg_grep('/^[a-z0-9_]*(?:analytics|stats|insights)[a-z0-9_]*$/iD', $methods);
    return "ChatPlace подтвердил доступ к списку ботов. " .
        ($stats ? "Методы статистики в ответе API — " . implode(", ", $stats) :
            "В ответе API методы статистики не найдены.");
}
