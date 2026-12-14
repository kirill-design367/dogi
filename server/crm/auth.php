<?php
declare(strict_types=1);
function audit(string $role, string $action, string $id = ""): void
{
    query("INSERT INTO crm_log(role_id,action_name,entity) VALUES(?,?,?)", [
        $role,
        $action,
        $id,
    ]);
}
function oneOf(array $data, string $key, array $choices): string
{
    if (!in_array($data[$key] ?? null, $choices, true)) {
        reject(422, "Проверьте значение поля.");
    }
    return $data[$key];
}
function passwordDigest(array $body): string
{
    $v = $body["password"] ?? null;
    if (
        !is_string($v) ||
        strlen($v) > 72 ||
        preg_match_all("/./u", trim($v)) < 12 ||
        preg_match("/[[:cntrl:]]/", $v)
    ) {
        reject(
            422,
            "Пароль должен содержать от 12 символов и занимать до 72 байт.",
        );
    }
    return password_hash($v, PASSWORD_DEFAULT);
}
function login(array $input, string $cookie, bool $local): array
{
    limitRequests("crmLogin", 15);
    $role = oneOf($input, "role", ["owner", "admin"]);
    $staff = query("SELECT * FROM crm_users WHERE role_id=?", [$role])->fetch();
    $pass = $input["password"] ?? "";
    if (
        !$staff ||
        !$staff["enabled"] ||
        !is_string($pass) ||
        strlen($pass) > 72 ||
        !password_verify($pass, $staff["secret_hash"])
    ) {
        reject(401, "Проверьте роль и пароль.");
    }
    $token = bin2hex(random_bytes(32));
    db()->beginTransaction();
    $current = query(
        "SELECT secret_hash FROM crm_users WHERE enabled=1 AND role_id=? FOR UPDATE",
        [$role],
    )->fetchColumn();
    if ($current !== $staff["secret_hash"]) {
        reject(401, "Войдите заново.");
    }
    query("DELETE FROM crm_sessions WHERE expires_at<=UTC_TIMESTAMP()");
    query(
        "INSERT INTO crm_sessions VALUES (?,?,UTC_TIMESTAMP()+INTERVAL 12 HOUR)",
        [fingerprint($token), $role],
    );
    audit($role, "login");
    db()->commit();
    setcookie($cookie, $token, [
        "path" => "/",
        "httponly" => true,
        "secure" => !$local,
        "samesite" => "Strict",
    ]);
    return ["ok" => true];
}
function authenticate(string $cookie, bool $write): array
{
    $token = $_COOKIE[$cookie] ?? "";
    if (!is_string($token) || strlen($token) !== 64) {
        reject(401, "Войдите в CRM.");
    }
    $staff = query(
        "SELECT u.role_id,u.must_change,u.financial,s.digest FROM crm_users u JOIN crm_sessions s USING(role_id) WHERE s.digest=? AND u.enabled=1 AND s.expires_at>UTC_TIMESTAMP()",
        [fingerprint($token)],
    )->fetch();
    if (!$staff) {
        reject(401, "Сессия истекла. Войдите снова.");
    }
    $csrf = fingerprint("csrf/" . $token);
    if ($write && !hash_equals($csrf, $_SERVER["HTTP_X_CRM_CSRF"] ?? "")) {
        reject(403, "Обновите страницу.");
    }
    return [
        "role" => $staff["role_id"],
        "finance" =>
            $staff["role_id"] === "owner" || (bool) $staff["financial"],
        "change" => (bool) $staff["must_change"],
        "csrf" => $csrf,
        "digest" => $staff["digest"],
    ];
}
function staffSettings(array $me, string $route, array $in): void
{
    $role = $me["role"];
    if ($route === "password") {
        $hash = query(
            "SELECT secret_hash FROM crm_users WHERE role_id=? FOR UPDATE",
            [$role],
        )->fetchColumn();
        if (!password_verify($in["current"] ?? "", $hash)) {
            reject(403, "Неверный текущий пароль.");
        }
        if ($in["current"] === ($in["password"] ?? "")) {
            reject(422, "Укажите новый пароль.");
        }
        query(
            "UPDATE crm_users SET secret_hash=?, must_change=0 WHERE role_id=?",
            [passwordDigest($in), $role],
        );
        query("DELETE FROM crm_sessions WHERE role_id=?", [$role]);
    } elseif ($route === "logout") {
        query("DELETE FROM crm_sessions WHERE digest=?", [$me["digest"]]);
    } else {
        if ($role !== "owner") {
            reject(403, "Только для собственника.");
        }
        $enabled = ($in["enabled"] ?? null) === true ? 1 : 0;
        $finance = ($in["finance"] ?? null) === true ? 1 : 0;
        if (!empty($in["password"])) {
            query(
                "INSERT INTO crm_users(role_id,secret_hash) VALUES ('admin',?) ON DUPLICATE KEY UPDATE secret_hash=VALUES(secret_hash),must_change=1",
                [passwordDigest($in)],
            );
        } elseif (
            !query(
                "SELECT 1 FROM crm_users WHERE role_id='admin'",
            )->fetchColumn()
        ) {
            reject(422, "Задайте временный пароль.");
        }
        query(
            "UPDATE crm_users SET enabled=?,financial=? WHERE role_id='admin'",
            [$enabled, $finance],
        );
        query("DELETE FROM crm_sessions WHERE role_id='admin'");
    }
    audit($role, $route);
}
