<?php

namespace App\Jobs;

use App\Models\ShippingLabel;
use App\Services\EasyPost;
use App\Services\LabelGenerationException;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

class GenerateShippingLabel implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 75;

    public bool $failOnTimeout = true;

    private const PURCHASE_ERROR = 'The label could not be completed. Postage may have been purchased. Check the shipment reference before submitting another request.';

    public function __construct(public readonly int $labelId) {}

    public function handle(EasyPost $easyPost): void
    {
        $label = $this->pending()->whereNull('purchase_attempted_at')->first();
        if ($label === null) {
            return;
        }

        try {
            $shipment = $easyPost->prepareShipment($label->shipment_details);
        } catch (LabelGenerationException $exception) {
            $this->pending()->whereNull('purchase_attempted_at')->update([
                'status' => ShippingLabel::FAILED,
                'shipment_details' => null,
                'error_message' => $exception->getMessage(),
            ]);

            return;
        }

        if ($shipment['rateId'] === null) {
            $this->pending()->whereNull('purchase_attempted_at')->update([
                'status' => ShippingLabel::FAILED,
                'easypost_shipment_id' => $shipment['shipmentId'],
                'shipment_details' => null,
                'error_message' => 'EasyPost returned no USPS rate. Check the addresses and parcel measurements.',
            ]);

            return;
        }

        $claimed = $this->pending()->whereNull('purchase_attempted_at')->update([
            'easypost_shipment_id' => $shipment['shipmentId'],
            'purchase_attempted_at' => now(),
        ]);
        if ($claimed !== 1) {
            return;
        }

        $filePath = "labels/request-{$label->id}.png";
        $disk = Storage::disk(config('shipping.label_disk'));

        try {
            $contents = $easyPost->buyLabel($shipment['shipmentId'], $shipment['rateId']);
            if (! $disk->put($filePath, $contents, 'private')) {
                throw new RuntimeException('Could not write private label file.');
            }

            $saved = $this->pending()->update([
                'status' => ShippingLabel::READY,
                'file_path' => $filePath,
                'shipment_details' => null,
            ]);
            if ($saved !== 1) {
                $disk->delete($filePath);
            }
        } catch (Throwable $exception) {
            if ($this->failPending()) {
                $disk->delete($filePath);
            }

            logger()->warning('Failed to complete shipping label issuance.', [
                'label_id' => $this->labelId,
                'shipment_id' => $shipment['shipmentId'],
                'exception_type' => $exception::class,
            ]);
        }
    }

    public function failed(?Throwable $exception): void
    {
        $this->failPending();
    }

    private function failPending(): bool
    {
        $label = $this->pending()->first(['id', 'purchase_attempted_at']);
        if ($label === null) {
            return false;
        }

        return $this->pending()->update([
            'status' => ShippingLabel::FAILED,
            'shipment_details' => null,
            'error_message' => $label->purchase_attempted_at === null
                ? 'Label generation failed. Check the shipping details before trying again.'
                : self::PURCHASE_ERROR,
        ]) === 1;
    }

    private function pending(): Builder
    {
        return ShippingLabel::whereKey($this->labelId)->where('status', ShippingLabel::PENDING);
    }
}
