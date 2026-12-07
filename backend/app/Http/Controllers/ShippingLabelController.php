<?php

namespace App\Http\Controllers;

use App\Models\ShippingLabel;
use App\Services\EasyPost;
use App\Services\LabelGenerationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class ShippingLabelController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $labels = ShippingLabel::where('user_id', $request->user()->id)
            ->latest('id')
            ->simplePaginate(20, ['id', 'easypost_shipment_id', 'created_at']);

        return response()->json($labels)->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, EasyPost $easyPost): JsonResponse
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

        try {
            $label = $easyPost->buyLabel($shipment);
        } catch (LabelGenerationException $exception) {
            return response()->json(['message' => $exception->getMessage()], 502);
        }

        $filePath = 'labels/'.Str::uuid().'.png';
        $disk = Storage::disk(config('shipping.label_disk'));

        try {
            if (! $disk->put($filePath, $label['contents'], 'private')) {
                throw new \RuntimeException('Could not write private label file.');
            }

            $storedLabel = ShippingLabel::create([
                'user_id' => $request->user()->id,
                'easypost_shipment_id' => $label['shipmentId'],
                'file_path' => $filePath,
            ]);
        } catch (Throwable $exception) {
            $disk->delete($filePath);
            logger()->error('Failed to persist issued EasyPost label.', [
                'shipment_id' => $label['shipmentId'],
                'exception_type' => $exception::class,
            ]);

            return response()->json([
                'message' => 'The label was issued but could not be saved. Check the server logs before trying again.',
            ], 500);
        }

        return response()->json($storedLabel->only(['id', 'easypost_shipment_id', 'created_at']), 201)
            ->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, int $id): StreamedResponse
    {
        $label = ShippingLabel::where('user_id', $request->user()->id)->findOrFail($id);
        $disk = Storage::disk(config('shipping.label_disk'));

        abort_unless($disk->exists($label->file_path), 404);

        return $disk->response($label->file_path, "usps-label-{$label->id}.png", [
            'Content-Type' => 'image/png',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
