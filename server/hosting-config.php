<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli' || $argc !== 4) exit(1);
umask(0077);
[, $private, $credentials, $output] = $argv;
$db = json_decode(file_get_contents($credentials), true, flags: JSON_THROW_ON_ERROR);
if (!preg_match('/^[a-zA-Z0-9_-]+$/D', $db['name'])) throw new RuntimeException('Invalid database name');
$keyfile = $private.'/keys.json';
if (!is_file($keyfile)) {
    $keys = [base64_encode(random_bytes(32)), bin2hex(random_bytes(32))];
    file_put_contents($keyfile.'.tmp', json_encode($keys, JSON_THROW_ON_ERROR));
    rename($keyfile.'.tmp', $keyfile);
}
[$key, $webhook] = json_decode(file_get_contents($keyfile), true, flags: JSON_THROW_ON_ERROR);
$values = ['MODE'=>'sandbox', 'DSN'=>'mysql:host=localhost;dbname='.$db['name'].';charset=utf8mb4',
    'DB_USER'=>$db['user'], 'DB_PASSWORD'=>$db['password'], 'APP_KEY'=>$key, 'WEBHOOK_SECRET'=>$webhook];
$config = "<?php\n";
foreach ($values as $name=>$value) $config .= 'putenv('.var_export('DOGI_'.$name.'='.$value,true).");\n";
file_put_contents($output, $config);
