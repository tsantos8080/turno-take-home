<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShippingLabel extends Model
{
    public const PENDING = 'pending';

    public const READY = 'ready';

    public const FAILED = 'failed';

    public const HISTORY_FIELDS = ['id', 'easypost_shipment_id', 'created_at', 'status', 'error_message'];

    protected $casts = ['shipment_details' => 'encrypted:array'];

    protected $hidden = ['shipment_details', 'purchase_attempted_at', 'file_path'];

    protected $fillable = ['user_id', 'easypost_shipment_id', 'file_path', 'status', 'shipment_details'];
}
