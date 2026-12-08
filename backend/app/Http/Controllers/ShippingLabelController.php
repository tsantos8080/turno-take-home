<?php

namespace App\Http\Controllers;

use App\Jobs\GenerateShippingLabel;
use App\Models\ShippingLabel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Queue\DatabaseQueue;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use LogicException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ShippingLabelController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $labels = ShippingLabel::where('user_id', $request->user()->id)
            ->latest('id')
            ->simplePaginate(20, ShippingLabel::HISTORY_FIELDS);

        return response()->json($labels)->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $rules = ['parcel' => ['required', 'array:weight,length,width,height']];
        foreach (['weight', 'length', 'width', 'height'] as $field) {
            $rules["parcel.{$field}"] = ['required', 'numeric', 'gt:0'];
        }

        foreach (['from_address', 'to_address'] as $address) {
            $rules[$address] = ['required', 'array:name,street1,street2,city,state,zip,country'];
            $rules["{$address}.country"] = ['required', 'in:US'];
            $rules["{$address}.zip"] = ['required', 'regex:/^[0-9]{5}(?:-[0-9]{4})?$/D'];
            $rules["{$address}.state"] = ['required', 'alpha:ascii', 'size:2'];
            $rules["{$address}.street2"] = ['nullable', 'string', 'max:100'];
            foreach (['name', 'street1', 'city'] as $field) {
                $rules["{$address}.{$field}"] = ['required', 'string', 'max:100'];
            }
        }

        $shipment = $request->validate($rules);

        $connection = (new ShippingLabel)->getConnection();
        $queue = Queue::connection('database');
        if (! $queue instanceof DatabaseQueue || $queue->getDatabase() !== $connection) {
            throw new LogicException('The label queue must use the shipping labels database connection.');
        }

        $label = $connection->transaction(function () use ($request, $shipment, $queue): ShippingLabel {
            $label = ShippingLabel::create([
                'user_id' => $request->user()->id,
                'status' => ShippingLabel::PENDING,
                'shipment_details' => $shipment,
            ]);

            $queue->push((new GenerateShippingLabel($label->id))->beforeCommit());

            return $label;
        });

        return response()->json($label->only(ShippingLabel::HISTORY_FIELDS), 202)
            ->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, int $id): StreamedResponse
    {
        $label = ShippingLabel::where('user_id', $request->user()->id)
            ->where('status', ShippingLabel::READY)
            ->findOrFail($id);
        $disk = Storage::disk(config('shipping.label_disk'));

        abort_unless($disk->exists($label->file_path), 404);

        return $disk->response($label->file_path, "usps-label-{$label->id}.png", [
            'Content-Type' => 'image/png',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
