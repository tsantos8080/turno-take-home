<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

if (! in_array(PHP_SAPI, ['cli', 'cli-server'], true) || getenv('APP_ENV') !== 'testing' || getenv('E2E_ISOLATED') !== '1') {
    http_response_code(404);
    exit;
}

$backend = __DIR__.'/../../backend';
require $backend.'/vendor/autoload.php';
$app = require $backend.'/bootstrap/app.php';

$storagePath = getenv('LARAVEL_STORAGE_PATH');
if ($storagePath === false || $storagePath === '') {
    throw new RuntimeException('The isolated browser test requires a storage path.');
}

// The CLI worker and HTTP server can expose environment variables differently.
$app->useStoragePath($storagePath);

$app->booted(static function (): void {
    $labelUrl = 'https://easypost-files.s3.us-west-2.amazonaws.com/e2e-label.png';
    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAkwAAAAASUVORK5CYII=');

    Http::preventStrayRequests();
    Http::fake([
        'https://api.easypost.com/v2/shipments' => static function (\Illuminate\Http\Client\Request $request) {
            $withoutRate = data_get($request->data(), 'shipment.to_address.name') === 'Recipient Without USPS Rate';

            return Http::response([
                'id' => $withoutRate ? 'shp_e2eNoRate' : 'shp_e2e',
                'mode' => 'test',
                'rates' => $withoutRate ? [] : [['id' => 'rate_e2e', 'carrier' => 'USPS', 'rate' => '5.00']],
            ]);
        },
        'https://api.easypost.com/v2/shipments/shp_e2e/buy' => Http::response([
            'postage_label' => ['label_url' => $labelUrl],
        ]),
        $labelUrl => Http::response($png, 200, ['Content-Type' => 'image/png']),
    ]);
});

if (PHP_SAPI === 'cli') {
    exit($app->handleCommand(new Symfony\Component\Console\Input\ArgvInput));
}

$request = Request::capture();
if ($request->isMethod('POST') && $request->is('__e2e/start-worker')) {
    $signal = getenv('E2E_WORKER_SIGNAL');
    http_response_code($signal && file_put_contents($signal, '') !== false ? 204 : 500);
    exit;
}

$app->handleRequest($request);
