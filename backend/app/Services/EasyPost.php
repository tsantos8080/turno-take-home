<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

class EasyPost
{
    /**
     * @return array{shipmentId: string, contents: string}
     */
    public function buyLabel(array $shipment): array
    {
        $key = config('shipping.easypost_key');

        if (blank($key)) {
            throw new LabelGenerationException('Configure an EasyPost test key on the server to generate labels.');
        }

        $client = Http::baseUrl('https://api.easypost.com/v2')
            ->withBasicAuth($key, '')
            ->acceptJson()
            ->withoutRedirecting()
            ->connectTimeout(5)
            ->timeout(20);

        $created = $this->post($client, 'shipments', ['shipment' => $shipment]);

        if (($created['mode'] ?? null) !== 'test') {
            throw new LabelGenerationException('EasyPost did not return a test shipment. Use a test key.');
        }

        $shipmentId = $created['id'] ?? '';
        if (! is_string($shipmentId) || ! preg_match('/^shp_[a-zA-Z0-9]+$/D', $shipmentId)) {
            throw new LabelGenerationException('EasyPost did not return a valid shipment ID.');
        }

        $rate = collect($created['rates'] ?? [])
            ->filter(fn (mixed $rate) => is_array($rate)
                && ($rate['carrier'] ?? null) === 'USPS'
                && is_numeric($rate['rate'] ?? null) && filled($rate['id'] ?? null))
            ->sortByDesc(fn (array $rate) => (float) $rate['rate'])
            ->first();

        if ($rate === null) {
            throw new LabelGenerationException('EasyPost returned no USPS rate. Check the addresses and parcel measurements.');
        }

        $bought = $this->post($client, "shipments/{$shipmentId}/buy", ['rate' => ['id' => $rate['id']]]);
        $url = data_get($bought, 'postage_label.label_url', '');
        $host = is_string($url) ? parse_url($url, PHP_URL_HOST) : null;

        if (! is_string($host)
            || parse_url($url, PHP_URL_SCHEME) !== 'https'
            || ! preg_match('/^(?:easypost-files\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com|(?:[a-z0-9-]+\.)*easypost\.com)$/D', $host)) {
            throw new LabelGenerationException('EasyPost did not return a supported label download URL.');
        }

        $file = $this->send(fn () => Http::withoutRedirecting()->connectTimeout(5)->timeout(20)->get($url));

        if (! $file->successful() || ! str_starts_with($file->body(), "\x89PNG\r\n\x1a\n")) {
            throw new LabelGenerationException('EasyPost did not return a printable PNG label.');
        }

        return ['shipmentId' => $shipmentId, 'contents' => $file->body()];
    }

    private function post(PendingRequest $client, string $path, array $body): array
    {
        $response = $this->send(fn () => $client->post($path, $body));

        if (! $response->successful() || ! is_array($response->json())) {
            throw new LabelGenerationException('EasyPost could not generate a label. Check the test key and shipping details.');
        }

        return $response->json();
    }

    private function send(callable $request): Response
    {
        try {
            return $request();
        } catch (ConnectionException) {
            throw new LabelGenerationException('EasyPost could not be reached. Check its status before retrying.');
        }
    }
}
