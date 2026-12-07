<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

if (PHP_SAPI !== 'cli-server' || getenv('APP_ENV') !== 'testing' || getenv('E2E_ISOLATED') !== '1') {
    http_response_code(404);
    exit;
}

$backend = __DIR__.'/../../backend';
require $backend.'/vendor/autoload.php';
$app = require $backend.'/bootstrap/app.php';

$app->booted(static function (): void {
    $labelUrl = 'https://easypost-files.s3.us-west-2.amazonaws.com/e2e-label.png';
    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAkwAAAAASUVORK5CYII=');

    Http::preventStrayRequests();
    Http::fake([
        'https://api.easypost.com/v2/shipments' => Http::response([
            'id' => 'shp_e2e',
            'mode' => 'test',
            'rates' => [['id' => 'rate_e2e', 'carrier' => 'USPS', 'rate' => '5.00']],
        ]),
        'https://api.easypost.com/v2/shipments/shp_e2e/buy' => Http::response([
            'postage_label' => ['label_url' => $labelUrl],
        ]),
        $labelUrl => Http::response($png, 200, ['Content-Type' => 'image/png']),
    ]);
});

$app->handleRequest(Request::capture());
